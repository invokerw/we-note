package store

import (
	"bytes"
	"context"
	"database/sql"
	"io"
	"net/http"
	"path"
	"sort"
	"strings"
)

const maxMCPBundleBytes = 32 << 20

type MCPBundle struct {
	Entries []MCPBundleEntry `json:"entries"`
}
type MCPBundleEntry struct {
	Kind string            `json:"kind"`
	Path string            `json:"path"`
	Data []byte            `json:"data,omitempty"`
	Hash string            `json:"content_hash,omitempty"`
	Refs map[string]string `json:"references,omitempty"`
}

func (r *Repository) exportMCP(ctx context.Context, tx *sql.Tx, g MCPConnection, a MCPArgs) (map[string]any, error) {
	paths := a.Paths
	if len(paths) == 0 {
		paths = []string{""}
	}
	mode := "folder"
	if len(paths) == 1 && paths[0] == "" {
		mode = "contents"
	}
	plan, err := makeMovePlan(ctx, tx, a.Vault, paths, mode, "")
	if err != nil {
		return nil, err
	}
	out := MCPBundle{Entries: []MCPBundleEntry{}}
	assets := map[string]string{}
	directories := map[string]bool{}
	var total int64
	for _, item := range plan.Items {
		f := item.Source
		if path.Base(f.Path) == folderMarker {
			directories[path.Dir(f.Path)] = true
			continue
		}
		if f.Size > maxMCPBundleBytes-total {
			return nil, fileError(413, "BUNDLE_TOO_LARGE", "请缩小导出范围")
		}
		data, e := r.readNoteBlobWithQuery(ctx, tx, a.Vault, f.Hash, f.Size)
		if e != nil {
			return nil, e
		}
		refs, e := r.mcpResources(ctx, tx, g, a.Vault, f, data)
		if e != nil {
			return nil, e
		}
		entry := MCPBundleEntry{Kind: "file", Path: f.Path, Data: data, Hash: f.Hash}
		urls := map[string]string{}
		for original, res := range refs {
			p, asset := res.path, res.asset
			if prev, ok := assets[p]; ok && prev != asset.Hash {
				return nil, fileError(409, "PATH_CONFLICT", "同一相对路径引用了不同附件："+p)
			}
			if assets[p] == "" {
				if asset.Size > maxMCPBundleBytes-total-f.Size {
					return nil, fileError(413, "BUNDLE_TOO_LARGE", "请缩小导出范围")
				}
				body, e := r.blobStore.OpenContext(ctx, a.Vault, asset.Hash, asset.StorageKey)
				if e != nil {
					return nil, e
				}
				raw, e := io.ReadAll(io.LimitReader(body, asset.Size+1))
				body.Close()
				if e != nil {
					return nil, e
				}
				if int64(len(raw)) != asset.Size || contentDigest(raw) != asset.Hash {
					return nil, fileError(409, "HASH_MISMATCH", "附件校验失败")
				}
				out.Entries = append(out.Entries, MCPBundleEntry{Kind: "asset", Path: p, Data: raw, Hash: asset.Hash})
				total += asset.Size
				assets[p] = asset.Hash
			}
			urls[original] = p
		}
		if strings.EqualFold(path.Ext(f.Path), ".md") {
			var b bytes.Buffer
			if _, e = writePortableMarkdown(&b, data, f.Path, urls); e != nil {
				return nil, e
			}
			entry.Data = b.Bytes()
			entry.Hash = contentDigest(entry.Data)
		} else if len(urls) > 0 {
			entry.Refs = urls
		}
		total += int64(len(entry.Data))
		if total > maxMCPBundleBytes {
			return nil, fileError(413, "BUNDLE_TOO_LARGE", "请缩小导出范围")
		}
		out.Entries = append(out.Entries, entry)
	}
	for p := range directories {
		out.Entries = append(out.Entries, MCPBundleEntry{Kind: "directory", Path: p})
	}
	sort.Slice(out.Entries, func(i, j int) bool { return out.Entries[i].Path < out.Entries[j].Path })
	return map[string]any{"bundle": out}, nil
}
func validateMCPBundle(b *MCPBundle) error {
	if b == nil || len(b.Entries) == 0 || len(b.Entries) > maxImportEntries {
		return mcpArg("需要 1 到 10000 个包内条目")
	}
	items := map[string]string{}
	dirs := map[string]bool{}
	size := 0
	for _, e := range b.Entries {
		if !validEntryPath(e.Path) || (e.Kind != "file" && e.Kind != "asset" && e.Kind != "directory") {
			return mcpArg("无效的包内路径或类型")
		}
		k := pathKey(e.Path)
		if items[k] != "" || dirs[k] && e.Kind != "directory" {
			return fileError(409, "PATH_CONFLICT", "包内路径重复或冲突："+e.Path)
		}
		items[k] = e.Kind
		for parent := path.Dir(k); parent != "."; parent = path.Dir(parent) {
			if items[parent] != "" && items[parent] != "directory" {
				return fileError(409, "PATH_CONFLICT", "包内父路径是文件")
			}
			dirs[parent] = true
		}
		if e.Kind == "directory" && (len(e.Data) > 0 || len(e.Refs) > 0) {
			return mcpArg("目录不能含文件内容")
		}
		if e.Hash != "" && e.Hash != contentDigest(e.Data) {
			return fileError(409, "HASH_MISMATCH", "包内文件哈希不符："+e.Path)
		}
		if e.Kind == "file" && len(e.Data) > maxNoteBytes {
			return fileError(413, "NOTE_TOO_LARGE", "笔记超过 16 MiB")
		}
		size += len(e.Data)
		if size > maxMCPBundleBytes {
			return fileError(413, "BUNDLE_TOO_LARGE", "导入总量超过 32 MiB")
		}
	}
	return nil
}
func (r *Repository) importMCP(ctx context.Context, tx *sql.Tx, g MCPConnection, a MCPArgs, tool string) (map[string]any, error) {
	b := a.Bundle
	details := map[string]any{}
	if tool == "import_mindmap" {
		if !strings.HasSuffix(strings.ToLower(a.Path), ".mind.json") {
			return nil, mcpArg("请选择 .mind.json 路径")
		}
		summary, err := inspectMCPMap(a.Document)
		if err != nil {
			return nil, err
		}
		details = summary
		b = &MCPBundle{Entries: []MCPBundleEntry{{Kind: "file", Path: a.Path, Data: a.Document}}}
		if a.Bundle != nil {
			for _, e := range a.Bundle.Entries {
				if e.Kind != "asset" {
					return nil, mcpArg("导图的资源包只能包含附件")
				}
				b.Entries = append(b.Entries, e)
			}
		}
	}
	if err := validateMCPBundle(b); err != nil {
		return nil, err
	}
	dir, err := directoryPath(a.Directory)
	if err != nil {
		return nil, err
	}
	rules, err := loadReadingRules(ctx, tx, a.Vault)
	if err != nil {
		return nil, err
	}
	files, err := mcpFiles(ctx, tx, a.Vault)
	if err != nil {
		return nil, err
	}
	occupied := map[string]string{}
	for _, f := range files {
		k := pathKey(f.Path)
		occupied[k] = "file"
		for parent := path.Dir(k); parent != "."; parent = path.Dir(parent) {
			occupied[parent] = "directory"
		}
	}
	for _, entry := range b.Entries {
		p := path.Join(dir, entry.Path)
		if err = rules.Check(p); err != nil {
			return nil, err
		}
		k := pathKey(p)
		if occupied[k] != "" {
			return nil, fileError(409, "PATH_CONFLICT", "目标已有同名项："+p)
		}
		for parent := path.Dir(k); parent != "."; parent = path.Dir(parent) {
			if occupied[parent] == "file" {
				return nil, fileError(409, "PATH_CONFLICT", "目标父路径是文件："+p)
			}
		}
	}
	resources := map[string]mcpResource{}
	urls := map[string]string{}
	list := []FileResult{}
	warnings := map[string]bool{}
	for _, entry := range b.Entries {
		if entry.Kind != "asset" {
			continue
		}
		asset := Asset{Name: path.Base(entry.Path), Type: http.DetectContentType(entry.Data), Hash: contentDigest(entry.Data), Size: int64(len(entry.Data))}
		url, e := r.storeCopiedAsset(ctx, tx, a.Vault, asset, bytes.NewReader(entry.Data))
		if e != nil {
			return nil, e
		}
		dest, e := r.assetForReference(ctx, tx, g.User, a.Vault, url)
		if e != nil {
			return nil, e
		}
		resources[entry.Path] = mcpResource{path.Join(dir, entry.Path), dest}
		urls[entry.Path] = url
	}
	for _, entry := range b.Entries {
		if entry.Kind == "asset" {
			continue
		}
		p := path.Join(dir, entry.Path)
		if entry.Kind == "directory" {
			if err = checkAvailablePath(ctx, tx, a.Vault, "", p+"/"+folderMarker); err != nil {
				return nil, err
			}
			f, e := r.markDirectory(ctx, tx, g.User, a.Vault, p+"/")
			if e != nil {
				return nil, e
			}
			list = append(list, f)
			continue
		}
		data := entry.Data
		refs := map[string]mcpResource{}
		for original, alias := range entry.Refs {
			res, ok := resources[alias]
			if !ok || original == "" || !bytes.Contains(data, []byte(original)) {
				return nil, mcpArg("未找到文件声明的关联资源")
			}
			refs[original] = res
		}
		if strings.EqualFold(path.Ext(p), ".md") {
			used := map[string]bool{}
			data = importMarkdown(data, entry.Path, "", urls, nil, used, warnings)
			for name := range used {
				res := resources[name]
				refs[res.asset.URL] = res
			}
		} else if strings.HasSuffix(strings.ToLower(p), ".mind.json") {
			if _, err = inspectMCPMap(data); err != nil {
				return nil, err
			}
			links, report := mindResources(data, entry.Path, resources)
			if tool == "import_mindmap" {
				for key, value := range report {
					details[key] = value
				}
			}
			for ref, asset := range links {
				refs[ref] = asset
			}
		}
		f, e := r.writeMCPBytes(ctx, tx, g, a.Vault, p, data, refs)
		if e != nil {
			return nil, e
		}
		list = append(list, f)
	}
	if tool == "import_bundle" {
		details["ambiguous_links"] = sortedImportKeys(warnings)
	}
	details["files"] = list
	details["resources"] = len(resources)
	return details, nil
}
