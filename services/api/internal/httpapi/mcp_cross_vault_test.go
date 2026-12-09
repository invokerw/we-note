package httpapi

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"path/filepath"
	"testing"

	"github.com/weifei/we-note/services/api/internal/blob"
	"github.com/weifei/we-note/services/api/internal/sqlite"
	"github.com/weifei/we-note/services/api/internal/store"
)

type mcpFixture struct {
	handler                            http.Handler
	repo                               *store.Repository
	db                                 *sqlite.Database
	user, session, token, private, job string
}

func newMCPFixture(t *testing.T) mcpFixture {
	t.Helper()
	ctx := context.Background()
	db, err := sqlite.Open(ctx, filepath.Join(t.TempDir(), "notes.db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	if err = db.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	enableOpenRegistration(t, db)
	storage, err := blob.NewLocalStore(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	repo := store.NewRepository(db, storage)
	mux := NewMux(repo)
	user := registerUser(t, mux, "organizer@test.invalid", "test-organizer-pass")
	session := loginUser(t, mux, user.Email, "test-organizer-pass")
	f := mcpFixture{handler: mux, repo: repo, db: db, user: user.ID, session: session}
	for _, item := range []struct {
		name string
		id   *string
	}{{"private", &f.private}, {"Job", &f.job}} {
		v, err := repo.CreateVault(ctx, user.ID, item.name)
		if err != nil {
			t.Fatal(err)
		}
		*item.id = v.ID
	}
	f.token = f.grant(t, true, true)
	return f
}
func (f mcpFixture) grant(t *testing.T, write, create bool) string {
	t.Helper()
	r := requestJSON(t, f.handler, "POST", "/api/v1/me/mcp-connections", f.session, map[string]any{"name": "整理", "can_create": create, "vaults": []any{map[string]any{"vault_id": f.job, "write": write}}})
	if r.Code != 201 {
		t.Fatalf("grant: %d %s", r.Code, r.Body.String())
	}
	var reply struct{ Token string }
	decodeResponse(t, r, &reply)
	if reply.Token == "" {
		t.Fatal("missing connection token")
	}
	return "Bearer " + reply.Token
}
func (f mcpFixture) call(t *testing.T, name string, args map[string]any) map[string]any {
	t.Helper()
	r := requestJSON(t, f.handler, "POST", "/mcp", f.token, map[string]any{"jsonrpc": "2.0", "id": 1, "method": "tools/call", "params": map[string]any{"name": name, "arguments": args}})
	if r.Code != 200 {
		t.Fatalf("%s: %d %s", name, r.Code, r.Body.String())
	}
	var out struct {
		Result struct {
			Data map[string]any `json:"structuredContent"`
		}
	}
	decodeResponse(t, r, &out)
	if out.Result.Data == nil {
		t.Fatalf("%s: %s", name, r.Body.String())
	}
	return out.Result.Data
}
func (f mcpFixture) file(t *testing.T, v, p string, data []byte) store.FileResult {
	t.Helper()
	out, err := f.repo.WriteFile(context.Background(), f.user, v, "", "create_file", "", store.FileWrite{Path: p, Content: data})
	if err != nil {
		t.Fatal(err)
	}
	return out
}
func TestMCPMultiVaultTransfer(t *testing.T) {
	f := newMCPFixture(t)
	ctx := context.Background()
	mapBytes := []byte("{\r\n \"nodeData\":{\"id\":\"r\",\"topic\":\"机器人\"},\"theme\":{\"name\":\"blue\"},\"arrows\":[] }")
	src := f.file(t, f.job, "Betta/机器人profile.mind.json", mapBytes)
	f.file(t, f.job, "Betta/空/.wenote-folder.json", []byte(`{"wenote":"directory","version":1}`))
	f.file(t, f.job, "保留.md", []byte("original"))
	list := f.call(t, "list_vaults", nil)
	vaults, ok := list["vaults"].([]any)
	if !ok || len(vaults) != 1 || vaults[0].(map[string]any)["vault_id"] != f.job {
		t.Fatal(list)
	}
	create := map[string]any{"name": "Betta", "operation_id": "new"}
	v := f.call(t, "create_vault", create)
	target, ok := v["vault_id"].(string)
	if !ok || target == "" || f.call(t, "create_vault", create)["vault_id"] != target {
		t.Fatal(v)
	}
	if r := f.call(t, "create_vault", map[string]any{"name": "other", "operation_id": "new"}); r["code"] != "IDEMPOTENCY_KEY_REUSED" {
		t.Fatal(r)
	}
	ls := f.call(t, "list_entries", map[string]any{"vault_id": f.job, "directory": "Betta", "recursive": true})
	raw, _ := json.Marshal(ls)
	if !bytes.Contains(raw, []byte("Betta/空")) || bytes.Contains(raw, []byte(".wenote-folder.json")) {
		t.Fatal(ls)
	}
	args := map[string]any{"source_vault_id": f.job, "target_vault_id": target, "paths": []string{"Betta"}, "mode": "contents", "target_directory": "", "operation_id": "move"}
	result := f.call(t, "transfer_entries", args)
	if result["status"] != "completed" || result["target_synced"] != true || result["source_trashed"] != true || result["target_vault_id"] != target || result["source_vault_id"] != f.job || result["conflicts"] == nil {
		t.Fatal(result)
	}
	f.handler = NewMux(f.repo)
	for _, reply := range []map[string]any{f.call(t, "get_operation", map[string]any{"operation_id": "move"}), f.call(t, "transfer_entries", args)} {
		if reply["source_trashed"] != true || reply["target_written"] != true {
			t.Fatal(reply)
		}
	}
	files, err := f.repo.ListFiles(ctx, target)
	if err != nil || len(files) != 2 {
		t.Fatalf("target: %v %v", files, err)
	}
	found := false
	for _, file := range files {
		if file.Path == "机器人profile.mind.json" && file.CurrentContentHash == src.Hash {
			found = true
		}
	}
	if !found {
		t.Fatal(files)
	}
	trash, err := f.repo.Trash(ctx, f.job)
	if err != nil || len(trash) != 2 {
		t.Fatal(trash, err)
	}
	files, _ = f.repo.ListFiles(ctx, f.job)
	if len(files) != 2 {
		t.Fatal(files)
	}
	blind := f.call(t, "list_entries", map[string]any{"vault_id": f.private})
	if blind["code"] != "ACCESS_DENIED" {
		t.Fatal(blind)
	}
	f.token = f.grant(t, false, false)
	if r := f.call(t, "create_vault", create); r["code"] != "ACCESS_DENIED" {
		t.Fatal(r)
	}
	if r := f.call(t, "get_operation", map[string]any{"operation_id": "move"}); r["status"] != nil {
		t.Fatal(r)
	}
}
func TestMCPBundleAndNativeTree(t *testing.T) {
	f := newMCPFixture(t)
	enc := base64.StdEncoding.EncodeToString
	png := []byte("\x89PNG\r\n\x1a\nexample")
	md := []byte("# obsidian\r\n![](../images/pic.png)\r\n![[pic.png|预览]]\r\n`![[pic.png]]`\r\n")
	bundle := map[string]any{"entries": []any{map[string]any{"kind": "file", "path": "Notes/test.md", "data": enc(md)}, map[string]any{"kind": "asset", "path": "images/pic.png", "data": enc(png)}, map[string]any{"kind": "directory", "path": "empty"}}}
	in := f.call(t, "import_bundle", map[string]any{"operation_id": "import", "vault_id": f.job, "bundle": bundle})
	if in["status"] != "completed" {
		t.Fatal(in)
	}
	exp := f.call(t, "export_entries", map[string]any{"vault_id": f.job, "paths": []string{"Notes", "empty"}})
	raw, _ := json.Marshal(exp)
	if !bytes.Contains(raw, []byte(enc(png))) || !bytes.Contains(raw, []byte("images/pic.png")) || !bytes.Contains(raw, []byte("empty")) {
		t.Fatal(exp)
	}
	var portable store.MCPBundle
	bundleJSON, _ := json.Marshal(exp["bundle"])
	if err := json.Unmarshal(bundleJSON, &portable); err != nil {
		t.Fatal(err)
	}
	for _, entry := range portable.Entries {
		if entry.Path == "Notes/test.md" {
			expected := []byte("# obsidian\r\n![](../images/pic.png)\r\n![预览](../images/pic.png)\r\n`![[pic.png]]`\r\n")
			if !bytes.Equal(entry.Data, expected) {
				t.Fatalf("portable markdown: %q", entry.Data)
			}
		}
	}
	doc := map[string]any{"nodeData": map[string]any{"id": "root", "topic": "Root", "children": []any{map[string]any{"id": "c", "topic": "C", "style": map[string]string{"color": "#123456"}}}}, "theme": map[string]any{"name": "blue"}, "arrows": []any{map[string]any{"id": "a", "from": "root", "to": "c"}}}
	op := map[string]any{"vault_id": f.job, "path": "图.mind.json", "document": doc, "operation_id": "tree"}
	out := f.call(t, "import_mindmap", op)
	if out["node_count"] != float64(2) || out["status"] != "completed" {
		t.Fatal(out)
	}
}

func TestMCPExistingToolsUseExplicitVault(t *testing.T) {
	f := newMCPFixture(t)
	file := f.file(t, f.job, "目录/一.md", []byte("hello\r\n"))
	args := map[string]any{"vault_id": f.job, "query": "hello"}
	hits := f.call(t, "search_notes", args)
	if hits["items"] == nil {
		t.Fatal(hits)
	}
	args = map[string]any{"vault_id": f.job, "file_id": file.FileID}
	if read := f.call(t, "read_note", args); read["text"] != "hello\r\n" {
		t.Fatal(read)
	}
	args = map[string]any{"vault_id": f.job, "kind": "mindmap", "path": "结构.mind.json", "root_topic": "根", "operation_id": "root"}
	m := f.call(t, "create_note", args)
	if m["root_node_id"] == nil {
		t.Fatal(m)
	}
	op := map[string]any{"vault_id": f.job, "file_id": m["file_id"], "base_path": m["path"], "base_version_id": m["version_id"], "operation_id": "add", "operations": []any{map[string]any{"op": "add_node", "parent_id": m["root_node_id"], "topic": "子", "ref": "$child"}, map[string]any{"op": "update_node", "node_id": "$child", "note": "details"}}}
	updated := f.call(t, "edit_mindmap", op)
	if updated["version_id"] == nil || updated["version_id"] == m["version_id"] {
		t.Fatal(updated)
	}
	if replay := f.call(t, "edit_mindmap", op); replay["version_id"] != updated["version_id"] {
		t.Fatal(replay)
	}
	nodes := f.call(t, "read_mindmap_nodes", map[string]any{"vault_id": f.job, "file_id": m["file_id"], "query": "details"})
	if rows, ok := nodes["nodes"].([]any); !ok || len(rows) != 1 {
		t.Fatal(nodes)
	}
	denied := f.call(t, "read_note", map[string]any{"vault_id": f.private, "file_id": file.FileID})
	if denied["code"] != "ACCESS_DENIED" {
		t.Fatal(denied)
	}
}

func TestMCPUpdateScopesOnSameConnection(t *testing.T) {
	f := newMCPFixture(t)
	const path = "/api/v1/me/mcp-connections"
	listing := requestJSON(t, f.handler, "GET", path, f.session, nil)
	var list struct{ Connections []store.MCPConnection }
	decodeResponse(t, listing, &list)
	id := list.Connections[0].ID
	patch := func(session string, fields map[string]any, want int) {
		t.Helper()
		fields["id"] = id
		res := requestJSON(t, f.handler, "PATCH", path, session, fields)
		if res.Code != want {
			t.Fatalf("patch: %d, want %d: %s", res.Code, want, res.Body.String())
		}
		if want == 200 {
			var body struct {
				Connection store.MCPConnection
				Token      string
			}
			decodeResponse(t, res, &body)
			if body.Connection.ID != id || body.Token != "" {
				t.Fatal("expected original connection without a new token")
			}
		}
	}
	created := f.call(t, "create_vault", map[string]any{"name": "Betta", "operation_id": "new"})
	betta := created["vault_id"]
	// An earlier settings form may still be open when the assistant creates this vault.
	patch(f.session, map[string]any{"name": "Codex", "can_create": false, "remove_vaults": []string{f.job}, "vaults": []any{map[string]any{"vault_id": f.private, "write": false}}}, 200)
	if r := f.call(t, "list_entries", map[string]any{"vault_id": f.job}); r["code"] != "ACCESS_DENIED" {
		t.Fatal(r)
	}
	if r := f.call(t, "create_vault", map[string]any{"name": "Other", "operation_id": "forbidden"}); r["code"] != "ACCESS_DENIED" {
		t.Fatal(r)
	}
	if r := f.call(t, "get_operation", map[string]any{"operation_id": "new"}); r["vault_id"] != betta || betta == nil {
		t.Fatal(r)
	}
	note := map[string]any{"vault_id": f.private, "kind": "markdown", "path": "memo.md", "text": "hello", "operation_id": "memo"}
	if r := f.call(t, "create_note", note); r["code"] != "ACCESS_DENIED" {
		t.Fatal(r)
	}
	other := registerUser(t, f.handler, "another@test.invalid", "another-test-pass")
	otherSession := loginUser(t, f.handler, other.Email, "another-test-pass")
	patch(otherSession, map[string]any{"can_create": true}, 404)
	patch(f.token, map[string]any{"can_create": true}, 401)
	otherVault, err := f.repo.CreateVault(context.Background(), other.ID, "other")
	if err != nil {
		t.Fatal(err)
	}
	patch(f.session, map[string]any{"can_create": true, "vaults": []any{map[string]any{"vault_id": f.private, "write": true}, map[string]any{"vault_id": otherVault.ID, "write": true}}}, 403)
	if r := f.call(t, "create_note", note); r["code"] != "ACCESS_DENIED" {
		t.Fatal("partial update", r)
	}
	patch(f.session, map[string]any{"remove_vaults": []any{f.private, betta}}, 400)
	patch(f.session, map[string]any{"vaults": []any{map[string]any{"vault_id": f.private, "write": true}}}, 200)
	if r := f.call(t, "create_note", note); r["file_id"] == nil {
		t.Fatal(r)
	}
}
