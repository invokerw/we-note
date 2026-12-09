package store

import (
	"context"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"path"
	"slices"
	"strings"
	"unicode/utf8"
)

type mcpNoteArgs struct {
	FileID      string       `json:"file_id,omitempty"`
	BasePath    string       `json:"base_path,omitempty"`
	BaseVersion string       `json:"base_version_id,omitempty"`
	NewPath     string       `json:"new_path,omitempty"`
	Text        *string      `json:"text,omitempty"`
	RootTopic   string       `json:"root_topic,omitempty"`
	Kind        string       `json:"kind,omitempty"`
	Query       string       `json:"query,omitempty"`
	Limit       int          `json:"limit,omitempty"`
	Cursor      string       `json:"cursor,omitempty"`
	NodeID      string       `json:"node_id,omitempty"`
	Edit        *mcpTextEdit `json:"edit,omitempty"`
	Operations  []mcpMapEdit `json:"operations,omitempty"`
}
type mcpTextEdit struct {
	Mode string  `json:"mode"`
	Old  string  `json:"old_text,omitempty"`
	New  *string `json:"new_text,omitempty"`
	Text *string `json:"text,omitempty"`
}

func mcpKind(p string) string {
	if path.Base(p) == folderMarker {
		return ""
	}
	if strings.HasSuffix(strings.ToLower(p), ".mind.json") {
		return "mindmap"
	}
	switch strings.ToLower(path.Ext(p)) {
	case ".md":
		return "markdown"
	case ".txt":
		return "text"
	default:
		return ""
	}
}
func mcpFind(ctx context.Context, tx *sql.Tx, vault, id string) (f mcpFile, err error) {
	err = tx.QueryRowContext(ctx, `SELECT id,path,current_version_id,current_content_hash,current_content_size FROM files WHERE vault_id=? AND id=? AND is_deleted=0`, vault, id).Scan(&f.ID, &f.Path, &f.Version, &f.Hash, &f.Size)
	if err == sql.ErrNoRows || err == nil && mcpKind(f.Path) == "" {
		return f, ErrNotFound
	}
	if err == nil {
		err = checkReadingTargets(ctx, tx, vault, id, f.Path)
	}
	return
}
func noteInfo(f mcpFile) map[string]any {
	return map[string]any{"file_id": f.ID, "path": f.Path, "kind": mcpKind(f.Path), "version_id": f.Version, "remote_version_id": f.Version, "content_hash": f.Hash, "sync_status": "synced"}
}
func notePage(rows []map[string]any, scope string, a MCPArgs, max, defaultLimit int, field string) (map[string]any, error) {
	limit := a.Limit
	if limit == 0 {
		limit = defaultLimit
	}
	if limit < 1 || limit > max {
		return nil, mcpArg("分页数量超限")
	}
	type cursor struct {
		Scope  string
		Offset int
	}
	start := 0
	if a.Cursor != "" {
		data, e := base64.RawURLEncoding.DecodeString(a.Cursor)
		var c cursor
		if e != nil || json.Unmarshal(data, &c) != nil || c.Scope != scope || c.Offset < 0 || c.Offset > len(rows) {
			return nil, fileError(400, "INVALID_CURSOR", "请重新查询")
		}
		start = c.Offset
	}
	end := min(start+limit, len(rows))
	out := map[string]any{field: rows[start:end]}
	if end < len(rows) {
		b, _ := json.Marshal(cursor{scope, end})
		out["next_cursor"] = base64.RawURLEncoding.EncodeToString(b)
	}
	return out, nil
}
func (r *Repository) readMCPNotes(ctx context.Context, tx *sql.Tx, g MCPConnection, tool string, a MCPArgs) (map[string]any, error) {
	if err := g.access(a.Vault, false); err != nil {
		return nil, err
	}
	if tool == "search_notes" {
		files, e := mcpFiles(ctx, tx, a.Vault)
		if e != nil {
			return nil, e
		}
		rules, e := loadReadingRules(ctx, tx, a.Vault)
		if e != nil {
			return nil, e
		}
		hits := []map[string]any{}
		q := strings.ToLower(a.Query)
		for _, f := range files {
			kind := mcpKind(f.Path)
			if kind == "" || a.Kind != "" && kind != a.Kind || rules.FileBlocker(f.Path, f.ID) != nil {
				continue
			}
			match := strings.Contains(strings.ToLower(f.Path), q)
			if !match && f.Size <= maxNoteBytes {
				data, e := r.readNoteBlobWithQuery(ctx, tx, a.Vault, f.Hash, f.Size)
				if e != nil {
					return nil, e
				}
				if kind == "mindmap" {
					m, e := parseMCPMap(data)
					if e == nil {
						for _, node := range m.tree {
							if strings.Contains(strings.ToLower(node.node["topic"].(string)), q) {
								match = true
								break
							}
						}
					}
				} else {
					match = utf8.Valid(data) && strings.Contains(strings.ToLower(string(data)), q)
				}
			}
			if match {
				hits = append(hits, noteInfo(f))
			}
		}
		scope, _ := FingerprintRequest([]any{g.ID, a.Vault, a.Query, a.Kind})
		out, e := notePage(hits, scope, a, 50, 20, "items")
		if e == nil {
			out["cached_only"] = false
		}
		return out, e
	}
	f, err := mcpFind(ctx, tx, a.Vault, a.FileID)
	if err != nil {
		return nil, err
	}
	data, err := r.readNoteBlobWithQuery(ctx, tx, a.Vault, f.Hash, f.Size)
	if err != nil {
		return nil, err
	}
	out := noteInfo(f)
	if mcpKind(f.Path) != "mindmap" {
		if tool != "read_note" {
			return nil, fileError(400, "UNSUPPORTED_FORMAT", "请选择原生导图")
		}
		if len(data) > 65536 {
			return nil, fileError(413, "NOTE_TOO_LARGE", "正文超过 64 KiB")
		}
		if err = validateTextContent(data); err != nil {
			return nil, err
		}
		out["text"] = string(data)
		return out, nil
	}
	m, err := parseMCPMap(data)
	if err != nil {
		return nil, err
	}
	root := m.tree[m.order[0]].node
	out["root_node_id"], out["root_topic"], out["node_count"] = root["id"], root["topic"], len(m.order)
	if tool == "read_note" {
		return out, nil
	}
	if a.NodeID != "" && m.tree[a.NodeID].node == nil {
		return nil, fileError(404, "NODE_NOT_FOUND", "找不到指定节点")
	}
	rows := []map[string]any{}
	for _, id := range m.order {
		n := m.tree[id]
		if a.NodeID != "" && a.NodeID != id && !slices.Contains(n.ancestors, a.NodeID) {
			continue
		}
		var parent any
		if n.parent != nil {
			parent = n.parent["id"]
		}
		note, _ := n.node["note"].(string)
		tags := []string{}
		if values, ok := n.node["tags"].([]any); ok {
			for _, tag := range values {
				if s, ok := tag.(string); ok {
					tags = append(tags, s)
				} else if obj, ok := tag.(map[string]any); ok {
					if s, ok := obj["text"].(string); ok {
						tags = append(tags, s)
					}
				}
			}
		}
		if !strings.Contains(strings.ToLower(strings.Join(append([]string{n.node["topic"].(string), note}, tags...), "\n")), strings.ToLower(a.Query)) {
			continue
		}
		children, _ := n.node["children"].([]any)
		rows = append(rows, map[string]any{"node_id": id, "parent_id": parent, "ancestors": append([]string{}, n.ancestors...), "position": n.position, "topic": n.node["topic"], "note": note, "tags": tags, "child_count": len(children)})
	}
	scope, _ := FingerprintRequest([]any{g.ID, a.Vault, f.ID, f.Version, a.NodeID, a.Query})
	page, e := notePage(rows, scope, a, 200, 50, "nodes")
	if e != nil {
		return nil, e
	}
	for k, v := range page {
		out[k] = v
	}
	return out, nil
}
func changeMCPText(src string, e *mcpTextEdit) (string, error) {
	if len(src) > 65536 {
		return "", fileError(413, "NOTE_TOO_LARGE", "正文超过 64 KiB")
	}
	if e == nil {
		return "", mcpArg("需要 edit")
	}
	switch e.Mode {
	case "append", "replace_all":
		if e.Text == nil || e.Mode == "append" && *e.Text == "" {
			return "", mcpArg("需要 text")
		}
		if e.Mode == "append" {
			return src + *e.Text, nil
		}
		return *e.Text, nil
	case "replace_text":
		if e.Old == "" || e.New == nil {
			return "", mcpArg("请提供原文和替换文本")
		}
		i := strings.Index(src, e.Old)
		if i < 0 {
			return "", fileError(409, "TEXT_NOT_FOUND", "原文片段不存在")
		}
		if strings.Contains(src[i+1:], e.Old) {
			return "", fileError(409, "TEXT_AMBIGUOUS", "原文片段有多处匹配")
		}
		return src[:i] + *e.New + src[i+len(e.Old):], nil
	default:
		return "", mcpArg("未知文本编辑操作")
	}
}
func (r *Repository) writeMCPNote(ctx context.Context, tx *sql.Tx, g MCPConnection, tool string, a MCPArgs) (map[string]any, error) {
	out := map[string]any{}
	p := a.Path
	var file mcpFile
	var err error
	change := "create_file"
	if tool != "create_note" {
		file, err = mcpFind(ctx, tx, a.Vault, a.FileID)
		if err != nil {
			return nil, err
		}
		p = file.Path
		if a.BasePath == "" || a.BaseVersion == "" || a.BasePath != p || a.BaseVersion != file.Version {
			return nil, fileError(409, "FILE_VERSION_CONFLICT", "请重新读取笔记")
		}
	}
	kind := mcpKind(p)
	if !validEntryPath(p) || kind == "" {
		return nil, mcpArg("不支持的笔记路径")
	}
	var data []byte
	switch tool {
	case "create_note":
		if kind != a.Kind {
			return nil, mcpArg("文件类型与扩展名不符")
		}
		if kind == "mindmap" {
			if a.RootTopic == "" || a.Text != nil {
				return nil, mcpArg("需要根节点标题")
			}
			id, err := newID("node")
			if err != nil {
				return nil, err
			}
			out["root_node_id"] = id
			data, _ = json.Marshal(map[string]any{"nodeData": map[string]string{"id": id, "topic": a.RootTopic}})
		} else {
			if a.Text == nil || a.RootTopic != "" {
				return nil, mcpArg("需要 text 正文")
			}
			data = []byte(*a.Text)
		}
	case "edit_note", "edit_mindmap":
		change = "update_file_content"
		raw, err := r.readNoteBlobWithQuery(ctx, tx, a.Vault, file.Hash, file.Size)
		if err != nil {
			return nil, err
		}
		if (kind == "mindmap") != (tool == "edit_mindmap") {
			return nil, fileError(400, "UNSUPPORTED_FORMAT", "工具与文件格式不匹配")
		}
		if tool == "edit_note" {
			text, e := changeMCPText(string(raw), a.Edit)
			if e != nil {
				return nil, e
			}
			data = []byte(text)
		} else {
			data, out, err = editMCPMap(raw, a.Operations)
			if err != nil {
				return nil, err
			}
		}
	case "move_note":
		change = "move_file"
		if !validEntryPath(a.NewPath) || mcpKind(a.NewPath) != kind {
			return nil, mcpArg("目标路径与文件格式不匹配")
		}
		p = a.NewPath
	case "delete_note":
		change = "delete_file"
		out["trashed"] = true
	}
	var ref storedContent
	if data != nil {
		if kind != "mindmap" && len(data) > 65536 || len(data) > maxNoteBytes {
			return nil, fileError(413, "NOTE_TOO_LARGE", "正文超过工具限制")
		}
		if err = validateTextContent(data); err != nil {
			return nil, err
		}
		if _, err = r.mcpResources(ctx, tx, g, a.Vault, mcpFile{Version: file.Version, Path: p}, data); err != nil {
			return nil, err
		}
		ref, err = r.putBytes(ctx, a.Vault, data)
		if err != nil {
			return nil, err
		}
	}
	key, err := newID("op")
	if err != nil {
		return nil, err
	}
	result, err := r.writeFileTx(ctx, tx, a.Vault, file.ID, change, key, FileWrite{Path: p, BaseVersion: a.BaseVersion, BasePath: a.BasePath, Device: "web_" + g.User, Content: data}, ref)
	if err != nil {
		return nil, err
	}
	for k, v := range noteInfo(mcpFile{ID: result.FileID, Path: result.Path, Version: result.Version, Hash: result.Hash}) {
		out[k] = v
	}
	out["vault_revision"] = result.Revision
	return out, nil
}
