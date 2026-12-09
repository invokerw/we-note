package store

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"path"
	"slices"
	"sort"
	"strings"
)

type MCPArgs struct {
	mcpNoteArgs
	Vault       string          `json:"vault_id,omitempty"`
	Name        string          `json:"name,omitempty"`
	Operation   string          `json:"operation_id,omitempty"`
	Directory   string          `json:"directory,omitempty"`
	Recursive   bool            `json:"recursive,omitempty"`
	Source      string          `json:"source_vault_id,omitempty"`
	Target      string          `json:"target_vault_id,omitempty"`
	Destination string          `json:"target_directory,omitempty"`
	Paths       []string        `json:"paths,omitempty"`
	Mode        string          `json:"mode,omitempty"`
	Bundle      *MCPBundle      `json:"bundle,omitempty"`
	Path        string          `json:"path,omitempty"`
	Document    json.RawMessage `json:"document,omitempty"`
}
type mcpFile struct {
	ID      string `json:"file_id"`
	Path    string `json:"path"`
	Version string `json:"version_id"`
	Hash    string `json:"content_hash"`
	Size    int64  `json:"size"`
}
type mcpEntry struct {
	Kind    string `json:"kind"`
	Path    string `json:"path"`
	ID      string `json:"file_id,omitempty"`
	Version string `json:"version_id,omitempty"`
	Hash    string `json:"content_hash,omitempty"`
	Size    int64  `json:"size,omitempty"`
}

func mcpFiles(ctx context.Context, tx *sql.Tx, vault string) ([]mcpFile, error) {
	rows, err := tx.QueryContext(ctx, `SELECT id,path,current_version_id,current_content_hash,current_content_size FROM files WHERE vault_id=? AND is_deleted=0 ORDER BY path,id`, vault)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := []mcpFile{}
	for rows.Next() {
		var f mcpFile
		if err = rows.Scan(&f.ID, &f.Path, &f.Version, &f.Hash, &f.Size); err != nil {
			return nil, err
		}
		out = append(out, f)
	}
	return out, rows.Err()
}
func mcpArg(msg string) error { return fileError(400, "INVALID_ARGUMENTS", msg) }
func directoryPath(dir string) (string, error) {
	dir = strings.TrimSuffix(dir, "/")
	if dir != "" && !validEntryPath(dir) {
		return "", mcpArg("目录必须是库内相对路径")
	}
	return dir, nil
}
func validEntryPath(p string) bool {
	if !PortablePath(p) {
		return false
	}
	for _, part := range strings.Split(p, "/") {
		if strings.EqualFold(part, folderMarker) {
			return false
		}
	}
	return true
}
func within(p, root string) bool { return root == "" || p == root || strings.HasPrefix(p, root+"/") }
func subpath(p, root string) string {
	if root == "" {
		return p
	}
	return strings.TrimPrefix(p, root+"/")
}
func listMCPEntries(ctx context.Context, tx *sql.Tx, a MCPArgs) (map[string]any, error) {
	dir, err := directoryPath(a.Directory)
	if err != nil {
		return nil, err
	}
	rules, err := loadReadingRules(ctx, tx, a.Vault)
	if err != nil {
		return nil, err
	}
	if err = rules.Check(dir + "/"); err != nil {
		return nil, err
	}
	files, err := mcpFiles(ctx, tx, a.Vault)
	if err != nil {
		return nil, err
	}
	items := map[string]mcpEntry{}
	exists := dir == ""
	for _, f := range files {
		if dir != "" && !strings.HasPrefix(f.Path, dir+"/") {
			continue
		}
		if rules.FileBlocker(f.Path, f.ID) != nil {
			continue
		}
		exists = true
		parts := strings.Split(subpath(f.Path, dir), "/")
		for i, part := range parts {
			if part == folderMarker {
				break
			}
			p := path.Join(dir, strings.Join(parts[:i+1], "/"))
			if i == len(parts)-1 {
				items[p] = mcpEntry{Kind: "file", Path: p, ID: f.ID, Version: f.Version, Hash: f.Hash, Size: f.Size}
			} else {
				items[p] = mcpEntry{Kind: "directory", Path: p}
			}
			if !a.Recursive {
				break
			}
		}
	}
	if !exists {
		return nil, ErrNotFound
	}
	out := make([]mcpEntry, 0, len(items))
	for _, v := range items {
		out = append(out, v)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Path < out[j].Path })
	return map[string]any{"entries": out, "vault_id": a.Vault}, nil
}

type moveItem struct {
	Source  mcpFile    `json:"source"`
	Target  string     `json:"target"`
	Keep    bool       `json:"keep,omitempty"`
	Written FileResult `json:"written,omitzero"`
}
type receiptFile struct {
	ID   string `json:"file_id"`
	Path string `json:"path"`
}
type movePlan struct {
	Receipts  []receiptFile `json:"receipt_files,omitempty"`
	Paths     []string      `json:"paths"`
	Mode      string        `json:"mode"`
	Directory string        `json:"directory"`
	Items     []moveItem    `json:"items"`
}

func makeMovePlan(ctx context.Context, tx *sql.Tx, vault string, paths []string, mode, dir string) (movePlan, error) {
	plan := movePlan{Mode: mode, Directory: dir}
	if len(paths) == 0 || len(paths) > 1000 || (mode != "folder" && mode != "contents") {
		return plan, mcpArg("请选择文件或目录以及 folder 或 contents 模式")
	}
	var err error
	if plan.Directory, err = directoryPath(dir); err != nil {
		return plan, err
	}
	files, err := mcpFiles(ctx, tx, vault)
	if err != nil {
		return plan, err
	}
	rules, err := loadReadingRules(ctx, tx, vault)
	if err != nil {
		return plan, err
	}
	for _, raw := range paths {
		p, e := directoryPath(raw)
		if e != nil {
			return plan, e
		}
		if p == "" && mode != "contents" {
			return plan, mcpArg("库根目录只支持移动内容")
		}
		for _, other := range plan.Paths {
			if within(pathKey(p), pathKey(other)) || within(pathKey(other), pathKey(p)) {
				return plan, mcpArg("所选路径重复或互相包含")
			}
		}
		plan.Paths = append(plan.Paths, p)
		found := p == ""
		for _, f := range files {
			if !within(f.Path, p) {
				continue
			}
			found = true
			if rules.FileBlocker(f.Path, f.ID) != nil {
				return plan, lockedReading()
			}
			leaf := subpath(f.Path, p)
			if f.Path == p {
				if mode == "contents" {
					return plan, mcpArg("contents 仅适用于目录")
				}
				leaf = path.Base(p)
			} else if mode == "folder" {
				leaf = path.Join(path.Base(p), leaf)
			}
			keep := mode == "contents" && leaf == folderMarker
			plan.Items = append(plan.Items, moveItem{Source: f, Target: path.Join(plan.Directory, leaf), Keep: keep})
		}
		if !found {
			return plan, ErrNotFound
		}
	}
	return plan, nil
}
func checkMoveDestination(ctx context.Context, tx *sql.Tx, vault string, p movePlan) error {
	files, err := mcpFiles(ctx, tx, vault)
	if err != nil {
		return err
	}
	rules, err := loadReadingRules(ctx, tx, vault)
	if err != nil {
		return err
	}
	if err = rules.Check(p.Directory + "/"); err != nil {
		return err
	}
	parentExists := p.Directory == ""
	occupied := map[string]bool{}
	for _, f := range files {
		if !strings.HasPrefix(f.Path, p.Directory+"/") && p.Directory != "" {
			continue
		}
		parentExists = true
		top, _, _ := strings.Cut(subpath(f.Path, p.Directory), "/")
		occupied[pathKey(top)] = true
	}
	if !parentExists {
		return fileError(409, "PATH_CONFLICT", "目标父目录不存在")
	}
	roots := map[string]string{}
	seen := map[string]bool{}
	for _, item := range p.Items {
		if item.Keep {
			continue
		}
		if err = rules.Check(item.Target); err != nil {
			return err
		}
		rel := subpath(item.Target, p.Directory)
		top, _, _ := strings.Cut(rel, "/")
		key := pathKey(top)
		root := strings.TrimSuffix(item.Source.Path, strings.TrimPrefix(rel, top))
		if occupied[key] || seen[pathKey(rel)] || (roots[key] != "" && roots[key] != root) {
			return fileError(409, "PATH_CONFLICT", "目标同名项："+path.Join(p.Directory, top))
		}
		seen[pathKey(rel)] = true
		roots[key] = root
	}
	return nil
}
func checkSourceSnapshot(ctx context.Context, tx *sql.Tx, vault string, p movePlan) error {
	current, err := makeMovePlan(ctx, tx, vault, p.Paths, p.Mode, p.Directory)
	if err != nil {
		var validation *SyncError
		if err == ErrNotFound || errors.As(err, &validation) && validation.Code == "INVALID_ARGUMENTS" {
			return fileError(409, "FILE_VERSION_CONFLICT", "来源已移动或删除")
		}
		return err
	}
	if !slices.EqualFunc(p.Items, current.Items, func(a, b moveItem) bool { return a.Source == b.Source && a.Target == b.Target }) {
		return fileError(409, "FILE_VERSION_CONFLICT", "来源内容或目录成员已改变")
	}
	return nil
}
