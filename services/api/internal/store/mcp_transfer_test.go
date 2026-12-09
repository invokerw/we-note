package store

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"path/filepath"
	"strings"
	"sync"
	"testing"

	"github.com/weifei/we-note/services/api/internal/blob"
	"github.com/weifei/we-note/services/api/internal/sqlite"
)

type transferFixture struct {
	repo                        *Repository
	db                          *sqlite.Database
	objects                     blob.Store
	token, user, source, target string
	input                       MCPArgs
	file                        FileResult
}

func newTransferFixture(t *testing.T) transferFixture {
	t.Helper()
	ctx := context.Background()
	db, err := sqlite.Open(ctx, filepath.Join(t.TempDir(), "db"))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	if err = db.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	objects, err := blob.NewLocalStore(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	r := NewRepository(db, objects)
	user, err := r.CreateUser(ctx, "mcp@example.invalid", "hash")
	if err != nil {
		t.Fatal(err)
	}
	src, err := r.CreateVault(ctx, user.ID, "private")
	if err != nil {
		t.Fatal(err)
	}
	dst, err := r.CreateVault(ctx, user.ID, "Job")
	if err != nil {
		t.Fatal(err)
	}
	_, token, err := r.CreateMCPConnection(ctx, user.ID, MCPConnection{Name: "one", CanCreate: true, Vaults: []MCPVault{{ID: src.ID, Write: true}, {ID: dst.ID, Write: true}}})
	if err != nil {
		t.Fatal(err)
	}
	file, err := r.WriteFile(ctx, user.ID, src.ID, "", "create_file", "", FileWrite{Path: "思维导图/机器人.mind.json", Content: []byte(`{"nodeData":{"id":"r","topic":"root"}}`)})
	if err != nil {
		t.Fatal(err)
	}
	return transferFixture{r, db, objects, token, user.ID, src.ID, dst.ID, MCPArgs{Source: src.ID, Target: dst.ID, Mode: "folder", Paths: []string{"思维导图"}, Operation: "move"}, file}
}
func (f *transferFixture) stage(t *testing.T) {
	t.Helper()
	hash, _ := FingerprintRequest([]any{"transfer_entries", f.input})
	for _, phase := range []string{"planned", "target_synced"} {
		out, again, e := f.repo.mcpStep(context.Background(), f.token, "transfer_entries", f.input, hash)
		if e != nil || !again || out["status"] != phase {
			t.Fatal(out, again, e)
		}
	}
}
func TestMCPResumeAfterTargetCommit(t *testing.T) {
	for _, scenario := range []string{"restart", "source edit", "source addition", "target edit", "permission loss", "connection made read-only"} {
		t.Run(scenario, func(t *testing.T) {
			ctx := context.Background()
			f := newTransferFixture(t)
			f.stage(t)
			targets, err := f.repo.ListFiles(ctx, f.target)
			if err != nil || len(targets) != 1 || targets[0].Path != f.file.Path {
				t.Fatal(targets, err)
			}
			switch scenario {
			case "source edit":
				_, err = f.repo.WriteFile(ctx, f.user, f.source, f.file.FileID, "update_file_content", "", FileWrite{BaseVersion: f.file.Version, Content: []byte("new bytes")})
			case "source addition":
				_, err = f.repo.WriteFile(ctx, f.user, f.source, "", "create_file", "", FileWrite{Path: "思维导图/后来.md", Content: []byte("new")})
			case "target edit":
				_, err = f.repo.WriteFile(ctx, f.user, f.target, targets[0].ID, "update_file_content", "", FileWrite{BaseVersion: *targets[0].CurrentVersionID, Content: []byte("edited destination")})
			case "connection made read-only":
				grant, e := f.repo.MCPConnection(ctx, f.token)
				if e != nil {
					t.Fatal(e)
				}
				_, err = f.repo.UpdateMCPConnection(ctx, f.user, MCPConnectionChanges{ID: grant.ID, Vaults: []MCPVault{{ID: f.source}}})
			case "permission loss":
				_, err = f.db.Exec(`UPDATE workspace_members SET role='viewer' WHERE user_id=? AND vault_id=?`, f.user, f.source)
			}
			if err != nil {
				t.Fatal(err)
			}
			filename := f.db.Filename
			f.db.Close()
			db, e := sqlite.Open(ctx, filename)
			if e != nil {
				t.Fatal(e)
			}
			defer db.Close()
			f.repo = NewRepository(db, f.objects)
			out, e := f.repo.RunMCP(ctx, f.token, "transfer_entries", f.input)
			if scenario == "permission loss" || scenario == "connection made read-only" {
				if e == nil {
					t.Fatal(out)
				}
			} else if e != nil {
				t.Fatal(e)
			} else if scenario == "restart" {
				if out["source_trashed"] != true || out["status"] != "completed" {
					t.Fatal(out)
				}
			} else {
				if out["status"] != "conflict" || out["target_synced"] != true || out["source_trashed"] != false {
					t.Fatal(out)
				}
				receipt, e := f.repo.RunMCP(ctx, f.token, "get_operation", MCPArgs{Operation: "move"})
				if e != nil || receipt["code"] != out["code"] {
					t.Fatal(receipt, e)
				}
			}
			trash, e := f.repo.Trash(ctx, f.source)
			if e != nil || (len(trash) > 0) != (scenario == "restart") {
				t.Fatal(trash, e)
			}
		})
	}
}
func TestMCPFolderConflictAndConcurrentCreate(t *testing.T) {
	f := newTransferFixture(t)
	ctx := context.Background()
	_, e := f.repo.WriteFile(ctx, f.user, f.target, "", "create_file", "", FileWrite{Path: "思维导图/另一个.md", Content: []byte("keep")})
	if e != nil {
		t.Fatal(e)
	}
	out, e := f.repo.RunMCP(ctx, f.token, "transfer_entries", f.input)
	if e != nil || out["code"] != "PATH_CONFLICT" || out["target_written"] != false {
		t.Fatal(out, e)
	}
	var workers sync.WaitGroup
	ids := make(chan string, 6)
	for i := 0; i < 6; i++ {
		workers.Add(1)
		go func() {
			defer workers.Done()
			result, e := f.repo.RunMCP(ctx, f.token, "create_vault", MCPArgs{Name: "Betta", Operation: "new"})
			if e != nil {
				t.Error(e)
				return
			}
			ids <- fmt.Sprint(result["vault_id"])
		}()
	}
	workers.Wait()
	close(ids)
	first := ""
	for id := range ids {
		if first != "" && first != id {
			t.Fatal(first, id)
		}
		first = id
	}
	vaults, err := f.repo.ListVaults(ctx, f.user)
	if err != nil || len(vaults) != 3 {
		t.Fatal(vaults, err)
	}
}

func TestMCPNativeImageSurvivesSourceDeletion(t *testing.T) {
	ctx := context.Background()
	f := newTransferFixture(t)
	png := []byte("\x89PNG\r\n\x1a\nimage payload")
	a, e := f.repo.CreateAsset(ctx, f.user, f.source, "机器人.png", "image/png", contentDigest(png), "", int64(len(png)))
	if e != nil {
		t.Fatal(e)
	}
	if _, e = f.repo.CompleteUploadSession(ctx, f.source, a.Upload, bytes.NewReader(png)); e != nil {
		t.Fatal(e)
	}
	raw := []byte(fmt.Sprintf(`{ "nodeData": {"id":"r","topic":"图","image":{"url":%q,"width":30,"height":40}},"direction":1 }`, a.URL))
	note, e := f.repo.WriteFile(ctx, f.user, f.source, f.file.FileID, "update_file_content", "", FileWrite{BaseVersion: f.file.Version, Content: raw})
	if e != nil {
		t.Fatal(e)
	}
	md := fmt.Sprintf("![image](%s)\n`%s`", a.URL, a.URL)
	if _, e = f.repo.WriteFile(ctx, f.user, f.source, "", "create_file", "", FileWrite{Path: "思维导图/图片.md", Content: []byte(md)}); e != nil {
		t.Fatal(e)
	}
	out, e := f.repo.RunMCP(ctx, f.token, "transfer_entries", f.input)
	if e != nil || out["source_trashed"] != true {
		t.Fatal(out, e)
	}
	if e = f.repo.DeleteVault(ctx, f.user, f.source); e != nil {
		t.Fatal(e)
	}
	guest, e := f.repo.CreateUser(ctx, "viewer@example.invalid", "hash")
	if e != nil {
		t.Fatal(e)
	}
	if _, e = f.db.Exec(`INSERT INTO workspace_members VALUES(?,?,'viewer',CURRENT_TIMESTAMP)`, f.target, guest.ID); e != nil {
		t.Fatal(e)
	}
	scoped, _ := f.repo.assetPath(a.URL)
	parts := strings.Split(scoped, "/")
	lookup := func(user string) (Asset, error) {
		return f.repo.AssetForScopedPath(ctx, user, parts[0], parts[1], parts[2], parts[3], parts[4], parts[5])
	}
	copied, e := lookup(guest.ID)
	if e != nil || copied.Vault != f.target || copied.Hash != a.Hash {
		t.Fatal(copied, e)
	}
	stream, e := f.repo.OpenAsset(ctx, copied)
	if e != nil {
		t.Fatal(e)
	}
	data, e := io.ReadAll(stream)
	stream.Close()
	if e != nil || !bytes.Equal(data, png) {
		t.Fatal(data, e)
	}
	if _, e = lookup("unrelated"); e != ErrNotFound {
		t.Fatal(e)
	}
	files, e := f.repo.ListFiles(ctx, f.target)
	if e != nil || len(files) != 2 {
		t.Fatal(files, e)
	}
	for _, v := range files {
		_, body, e := f.repo.OpenFileContent(ctx, f.target, v.ID)
		if e != nil {
			t.Fatal(e)
		}
		data, e = io.ReadAll(body)
		body.Close()
		if e != nil {
			t.Fatal(e)
		}
		if v.Path == note.Path {
			if !bytes.Equal(data, raw) || v.CurrentContentHash != note.Hash {
				t.Fatal(string(data))
			}
			data = bytes.Replace(data, []byte(`"topic":"图"`), []byte(`"topic":"编辑"`), 1)
			if _, e = f.repo.WriteFile(ctx, f.user, f.target, v.ID, "update_file_content", "", FileWrite{BaseVersion: *v.CurrentVersionID, Content: data}); e != nil {
				t.Fatal(e)
			}
		} else if string(data) != fmt.Sprintf("![image](%s)\n`%s`", copied.URL, a.URL) {
			t.Errorf("Markdown = %s", data)
		}
	}
	if _, e = f.repo.RunMCP(ctx, f.token, "export_entries", MCPArgs{Vault: f.target}); e != nil {
		t.Fatal(e)
	}
}
func TestMCPImportWholeMapAndResourceReport(t *testing.T) {
	ctx := context.Background()
	f := newTransferFixture(t)
	nodes := []map[string]any{}
	for i := 1; i <= 855; i++ {
		nodes = append(nodes, map[string]any{"id": fmt.Sprint(i), "topic": fmt.Sprint(i)})
	}
	nodes[0]["style"] = map[string]any{"color": "blue"}
	nodes[0]["image"] = map[string]any{"url": "images/test.png"}
	nodes[1]["image"] = map[string]any{"url": "https://example.invalid/outside.png"}
	nodes[2]["image"] = map[string]any{"url": "images/missing.png"}
	raw, _ := json.Marshal(map[string]any{"nodeData": map[string]any{"id": "root", "topic": "856", "children": nodes}, "theme": map[string]any{"name": "blue"}, "direction": 2, "arrows": []any{map[string]any{"from": "1", "to": "855"}}})
	out, e := f.repo.RunMCP(ctx, f.token, "import_mindmap", MCPArgs{Vault: f.target, Operation: "tree", Path: "robot.mind.json", Document: raw, Bundle: &MCPBundle{Entries: []MCPBundleEntry{{Kind: "asset", Path: "images/test.png", Data: []byte("\x89PNG\r\n\x1a\nPNG")}}}})
	report, _ := json.Marshal(out)
	if e != nil || out["node_count"] != 856 || out["styled_nodes"] != 1 || !bytes.Contains(report, []byte("images/missing.png")) || !bytes.Contains(report, []byte("https://example.invalid/outside.png")) {
		t.Fatal(string(report), e)
	}
}

func TestMCPReadingRulesApplyToTransfersAndReceipts(t *testing.T) {
	ctx := context.Background()
	f := newTransferFixture(t)
	args := MCPArgs{Vault: f.target, Operation: "import", Bundle: &MCPBundle{Entries: []MCPBundleEntry{{Kind: "file", Path: "protected.md", Data: []byte("read me")}}}}
	result, e := f.repo.RunMCP(ctx, f.token, "import_bundle", args)
	if e != nil {
		t.Fatal(e)
	}
	id := result["files"].([]FileResult)[0].FileID
	if _, e = f.db.Exec(`INSERT INTO reading_rules(vault,file_id) VALUES(?,?),(?,?)`, f.target, id, f.source, f.file.FileID); e != nil {
		t.Fatal(e)
	}
	for tool, in := range map[string]MCPArgs{"get_operation": {Operation: "import"}, "import_bundle": args, "transfer_entries": f.input} {
		if _, e = f.repo.RunMCP(ctx, f.token, tool, in); e == nil {
			t.Errorf("%s ignored the reading rule", tool)
		}
	}
	files, e := f.repo.ListFiles(ctx, f.source)
	if e != nil || len(files) != 1 {
		t.Fatal(files, e)
	}
}
func TestMCPConflictingImportIsAtomic(t *testing.T) {
	ctx := context.Background()
	f := newTransferFixture(t)
	_, e := f.repo.WriteFile(ctx, f.user, f.target, "", "create_file", "", FileWrite{Path: "existing/stay.md", Content: []byte("unchanged")})
	if e != nil {
		t.Fatal(e)
	}
	_, e = f.repo.RunMCP(ctx, f.token, "import_bundle", MCPArgs{Vault: f.target, Operation: "import", Bundle: &MCPBundle{Entries: []MCPBundleEntry{{Kind: "file", Path: "first.md", Data: []byte("first")}, {Kind: "directory", Path: "existing"}, {Kind: "asset", Path: "a.png", Data: []byte("image")}}}})
	if e == nil {
		t.Fatal("existing directory was overwritten or silently merged")
	}
	files, e := f.repo.ListFiles(ctx, f.target)
	if e != nil || len(files) != 1 {
		t.Fatal(files, e)
	}
	assets, e := f.repo.ListAssets(ctx, f.target)
	if e != nil || len(assets) != 0 {
		t.Fatal(assets, e)
	}
}
