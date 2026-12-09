package httpapi

import (
	"bytes"
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/url"
	"slices"
	"strings"

	"github.com/weifei/we-note/services/api/internal/store"
)

func (a *API) mcpGrants(w http.ResponseWriter, r *http.Request) {
	u, ok := a.authenticatedUser(w, r)
	if !ok {
		return
	}
	ctx := r.Context()
	w.Header().Set("Cache-Control", "no-store")
	switch r.Method {
	case "GET":
		list, e := a.repository.MCPConnections(ctx, u.ID)
		if e != nil {
			resourceError(w, e)
			return
		}
		vaults, e := a.repository.MCPAvailableVaults(ctx, u.ID)
		if e != nil {
			resourceError(w, e)
			return
		}
		writeJSON(w, 200, map[string]any{"connections": list, "vaults": vaults})
	case "POST":
		var in store.MCPConnection
		if e := decodeJSON(w, r, &in); e != nil {
			writeError(w, 400, "INVALID_ARGUMENTS", e.Error())
			return
		}
		g, token, e := a.repository.CreateMCPConnection(ctx, u.ID, in)
		if e != nil {
			resourceError(w, e)
			return
		}
		writeJSON(w, 201, map[string]any{"connection": g, "token": token})
	case "PATCH":
		var in store.MCPConnectionChanges
		if e := decodeJSON(w, r, &in); e != nil {
			writeError(w, 400, "INVALID_ARGUMENTS", e.Error())
			return
		}
		g, e := a.repository.UpdateMCPConnection(ctx, u.ID, in)
		if e != nil {
			resourceError(w, e)
			return
		}
		writeJSON(w, 200, map[string]any{"connection": g})
	case "DELETE":
		var in struct {
			ID string `json:"id"`
		}
		if e := decodeJSON(w, r, &in); e != nil || in.ID == "" {
			writeError(w, 400, "INVALID_ARGUMENTS", "需要连接 ID")
			return
		}
		if e := a.repository.RevokeMCPConnection(ctx, u.ID, in.ID); e != nil {
			resourceError(w, e)
			return
		}
		w.WriteHeader(204)
	}
}

type mcpTool struct {
	Name        string          `json:"name"`
	Description string          `json:"description"`
	Schema      map[string]any  `json:"inputSchema"`
	Annotations map[string]bool `json:"annotations"`
}
type toolSpec struct {
	name, description  string
	required, optional []string
	write              bool
}

var crossTools = []toolSpec{
	{"search_notes", "按 vault_id 检索路径、正文或导图主题。", []string{"vault_id", "query"}, []string{"kind", "limit", "cursor"}, false},
	{"read_note", "读取指定库的笔记或导图摘要及版本。", []string{"vault_id", "file_id"}, nil, false},
	{"read_mindmap_nodes", "在指定库按子树或关键词读取原生导图节点。", []string{"vault_id", "file_id"}, []string{"node_id", "query", "limit", "cursor"}, false},
	{"create_note", "新建 Markdown、文本或原生导图，返回同步版本。", []string{"vault_id", "kind", "path", "operation_id"}, []string{"text", "root_topic"}, true},
	{"edit_note", "按版本编辑 Markdown 或文本。", []string{"vault_id", "file_id", "base_path", "base_version_id", "operation_id", "edit"}, nil, true},
	{"move_note", "在同一库内按版本移动或重命名文件。", []string{"vault_id", "file_id", "base_path", "base_version_id", "operation_id", "new_path"}, nil, true},
	{"delete_note", "将指定库内指定版本的文件移入回收站。", []string{"vault_id", "file_id", "base_path", "base_version_id", "operation_id"}, nil, true},
	{"edit_mindmap", "在一个文件版本内按顺序编辑原生导图节点。", []string{"vault_id", "file_id", "base_path", "base_version_id", "operation_id", "operations"}, nil, true},
	{"list_vaults", "列出当前连接授权的笔记库与有效权限。", nil, nil, false},
	{"create_vault", "新建库并授予本连接读写权限。重试复用 operation_id。", []string{"name", "operation_id"}, nil, true},
	{"list_entries", "列出库根或 directory 中的文件、子目录和空目录。", []string{"vault_id"}, []string{"directory", "recursive"}, false},
	{"transfer_entries", "在两库之间移动 paths。folder 搬整个文件夹或文件，contents 只搬目录内容，空目标目录代表根。确认目标同步后把来源移入回收站，重试复用同一操作 ID。", []string{"source_vault_id", "target_vault_id", "paths", "mode", "operation_id"}, []string{"target_directory"}, true},
	{"get_operation", "按本连接的操作 ID 查询写入、服务端同步、回收和冲突。", []string{"operation_id"}, nil, false},
	{"export_entries", "导出相对路径、原生文件和引用附件。返回 bundle 可用于 import_bundle。", []string{"vault_id"}, []string{"paths"}, false},
	{"import_bundle", "导入导出包或相对路径文件组。file 与 asset 的 data 是 Base64，directory 表示空目录。同名冲突时回滚。", []string{"vault_id", "bundle", "operation_id"}, []string{"directory"}, true},
	{"import_mindmap", "一次提交完整原生 Mind Elixir 对象，包括 nodeData、主题、布局、关系线和可选的附件包。返回保留字段与节点数。", []string{"vault_id", "path", "document", "operation_id"}, []string{"bundle"}, true},
}

func mcpProperty(key string) map[string]any {
	s := func(t string) map[string]any { return map[string]any{"type": t} }
	switch key {
	case "limit":
		return map[string]any{"type": "integer", "minimum": 1, "maximum": 200}
	case "kind":
		return map[string]any{"type": "string", "enum": []string{"markdown", "text", "mindmap"}}
	case "edit", "operations":
		return noteEditSchemas[key]
	case "recursive":
		return s("boolean")
	case "paths":
		return map[string]any{"type": "array", "items": s("string"), "minItems": 1, "maxItems": 1000}
	case "mode":
		return map[string]any{"type": "string", "enum": []string{"folder", "contents"}}
	case "document":
		return map[string]any{"type": "object", "required": []string{"nodeData"}, "properties": map[string]any{"nodeData": s("object")}}
	case "bundle":
		entry := map[string]any{"type": "object", "additionalProperties": false, "required": []string{"kind", "path"}, "properties": map[string]any{"kind": map[string]any{"type": "string", "enum": []string{"file", "directory", "asset"}}, "path": s("string"), "data": map[string]any{"type": "string", "contentEncoding": "base64"}, "content_hash": s("string"), "references": map[string]any{"type": "object", "additionalProperties": s("string")}}}
		return map[string]any{"type": "object", "additionalProperties": false, "required": []string{"entries"}, "properties": map[string]any{"entries": map[string]any{"type": "array", "items": entry}}}
	default:
		return s("string")
	}
}
func (s toolSpec) render() mcpTool {
	props := map[string]any{}
	for _, k := range slices.Concat(s.required, s.optional) {
		property := mcpProperty(k)
		if k == "limit" && s.name == "search_notes" {
			property["maximum"] = 50
		}
		props[k] = property
	}
	schema := map[string]any{"type": "object", "properties": props, "additionalProperties": false}
	if len(s.required) > 0 {
		schema["required"] = s.required
	}
	return mcpTool{s.name, s.description, schema, map[string]bool{"readOnlyHint": !s.write, "destructiveHint": slices.Contains([]string{"transfer_entries", "delete_note", "edit_mindmap", "edit_note"}, s.name)}}
}
func (s toolSpec) args(raw json.RawMessage) (out store.MCPArgs, err error) {
	var fields map[string]json.RawMessage
	if len(raw) == 0 || string(raw) == "null" {
		raw = []byte("{}")
	}
	if err = json.Unmarshal(raw, &fields); err != nil {
		return
	}
	for _, k := range s.required {
		if _, ok := fields[k]; !ok {
			return out, errors.New("缺少参数 " + k)
		}
	}
	for k, v := range fields {
		if string(v) == "null" || (!slices.Contains(s.required, k) && !slices.Contains(s.optional, k)) {
			return out, errors.New("无效参数 " + k)
		}
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	err = dec.Decode(&out)
	return
}
func (a *API) mcp(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Cache-Control", "no-store")
	if origin := r.Header.Get("Origin"); origin != "" {
		u, e := url.Parse(origin)
		if e != nil || u.Host != r.Host || u.Scheme != "http" && u.Scheme != "https" || u.User != nil || u.Path != "" {
			writeError(w, 403, "INVALID_ORIGIN", "请求来源无效")
			return
		}
	}
	token, ok := strings.CutPrefix(r.Header.Get("Authorization"), "Bearer ")
	if !ok {
		token = ""
	}
	g, err := a.repository.MCPConnection(r.Context(), token)
	if err != nil {
		if errors.Is(err, store.ErrUnauthorized) {
			w.Header().Set("WWW-Authenticate", `Bearer realm="WeNote MCP"`)
			writeError(w, 401, "UNAUTHORIZED", "需要有效的 MCP 连接令牌")
		} else {
			resourceError(w, err)
		}
		return
	}
	var msg struct {
		JSONRPC string          `json:"jsonrpc"`
		ID      json.RawMessage `json:"id"`
		Method  string          `json:"method"`
		Params  json.RawMessage `json:"params"`
	}
	reply := func(key string, result any) {
		writeJSON(w, 200, map[string]any{"jsonrpc": "2.0", "id": msg.ID, key: result})
	}
	rpcErr := func(code int, s string) { reply("error", map[string]any{"code": code, "message": s}) }
	reader := http.MaxBytesReader(w, r.Body, 48<<20)
	defer reader.Close()
	d := json.NewDecoder(reader)
	if err = d.Decode(&msg); err != nil || d.Decode(new(any)) != io.EOF {
		rpcErr(-32700, "Invalid JSON")
		return
	}
	if msg.JSONRPC != "2.0" || msg.Method == "" {
		rpcErr(-32600, "Invalid Request")
		return
	}
	if msg.ID == nil && strings.HasPrefix(msg.Method, "notifications/") {
		w.WriteHeader(202)
		return
	}
	if msg.ID == nil || msg.ID[0] != '"' && (msg.ID[0] < '0' || msg.ID[0] > '9') && msg.ID[0] != '-' {
		rpcErr(-32600, "Invalid request ID")
		return
	}
	versions := []string{"2025-11-25", "2025-06-18", "2025-03-26"}
	if version := r.Header.Get("MCP-Protocol-Version"); version != "" && !slices.Contains(versions, version) {
		writeError(w, 400, "UNSUPPORTED_VERSION", "MCP 协议版本不受支持")
		return
	}
	switch msg.Method {
	case "initialize":
		var init struct {
			Version string `json:"protocolVersion"`
		}
		_ = json.Unmarshal(msg.Params, &init)
		version := init.Version
		if !slices.Contains(versions, version) {
			version = versions[0]
		}
		reply("result", map[string]any{"protocolVersion": version, "capabilities": map[string]any{"tools": map[string]any{}}, "serverInfo": map[string]string{"name": "wenote", "version": "1.0.0"}})
	case "ping":
		reply("result", map[string]any{})
	case "tools/list":
		list := []mcpTool{}
		writable := g.CanCreate || slices.ContainsFunc(g.Vaults, func(v store.MCPVault) bool { return v.Write })
		for _, s := range crossTools {
			if s.name == "create_vault" {
				if !g.CanCreate {
					continue
				}
			} else if s.write && !writable {
				continue
			}
			list = append(list, s.render())
		}
		reply("result", map[string]any{"tools": list})
	case "tools/call":
		var p struct {
			Name      string          `json:"name"`
			Arguments json.RawMessage `json:"arguments"`
		}
		if json.Unmarshal(msg.Params, &p) != nil {
			rpcErr(-32602, "Invalid params")
			return
		}
		i := slices.IndexFunc(crossTools, func(s toolSpec) bool { return s.name == p.Name })
		if i < 0 {
			rpcErr(-32602, "Unknown tool")
			return
		}
		args, e := crossTools[i].args(p.Arguments)
		var result map[string]any
		if e != nil {
			result = map[string]any{"code": "INVALID_ARGUMENTS", "message": e.Error()}
		} else {
			result, e = a.repository.RunMCP(r.Context(), token, p.Name, args)
			if e != nil {
				code, message := "TOOL_ERROR", "操作未完成，可使用相同 operation_id 重试"
				var specific *store.SyncError
				if errors.As(e, &specific) {
					code, message = specific.Code, specific.Message
				} else if errors.Is(e, store.ErrNotFound) || errors.Is(e, sql.ErrNoRows) {
					code, message = "NOT_FOUND", "条目或操作不存在"
				} else if errors.Is(e, store.ErrUnauthorized) {
					code, message = "ACCESS_DENIED", "连接已撤销"
				}
				result = map[string]any{"code": code, "message": message}
			}
		}
		raw, _ := json.Marshal(result)
		reply("result", map[string]any{"structuredContent": result, "isError": e != nil || (p.Name != "get_operation" && result["status"] == "conflict"), "content": []any{map[string]any{"type": "text", "text": string(raw)}}})
	default:
		rpcErr(-32601, "Method not found")
	}
}
