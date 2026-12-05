package httpapi

import (
	"context"
	"github.com/weifei/we-note/services/api/internal/blob"
	"github.com/weifei/we-note/services/api/internal/sqlite"
	"github.com/weifei/we-note/services/api/internal/store"
	"testing"
)

func TestBatchEntriesReplayAndEmptyParent(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err = db.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	enableOpenRegistration(t, db)
	blobs, err := blob.NewLocalStore(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	repo := store.NewRepository(db, blobs)
	mux := NewMux(repo)
	user := registerUser(t, mux, "batch@test.invalid", "batch password")
	token := loginUser(t, mux, user.Email, "batch password")
	v, err := repo.CreateVault(ctx, user.ID, "整理")
	if err != nil {
		t.Fatal(err)
	}
	write := func(path string) store.FileResult {
		f, e := repo.WriteFile(ctx, user.ID, v.ID, "", "create_file", "", store.FileWrite{Path: path, Content: []byte("note")})
		if e != nil {
			t.Fatal(e)
		}
		return f
	}
	a := write("in/a.md")
	b := write("b.md")
	write("out/other.md")
	item := func(key, source, destination, version string) map[string]any {
		return map[string]any{"key": key, "source": source, "destination": destination, "expected": map[string]string{source: version}}
	}
	items := []map[string]any{item("move-a", a.Path, "out/a.md", a.Version), item("move-b", b.Path, "out/other.md", b.Version)}
	run := func(items []map[string]any) []struct {
		Error    string
		Versions map[string]string
	} { resp := requestJSON(t, mux, "POST", "/api/v1/vaults/"+v.ID+"/entries", token, map[string]any{"operation": "move", "items": items}); if resp.Code != 200 {
		t.Fatalf("batch %d: %s", resp.Code, resp.Body.String())
	}; var result struct {
		Results []struct {
			Error    string
			Versions map[string]string
		}
	}; decodeResponse(t, resp, &result); return result.Results }
	first := run(items)
	if len(first) != 2 || first[0].Versions["out/a.md"] == "" || first[1].Error == "" {
		t.Fatal(first)
	}
	if replay := run(items); replay[0].Versions["out/a.md"] != first[0].Versions["out/a.md"] {
		t.Fatal(replay)
	}
	var id, marker string
	if err = db.QueryRow(`SELECT id FROM files WHERE path='out/a.md' AND is_deleted=0`).Scan(&id); err != nil || id != a.FileID {
		t.Fatal(id, err)
	}
	if err = db.QueryRow(`SELECT current_content_hash FROM files WHERE path='in/.wenote-folder.json' AND is_deleted=0`).Scan(&marker); err != nil || marker != digest([]byte(`{"wenote":"directory","version":1}`)) {
		t.Fatal(marker, err)
	}
	undo := run([]map[string]any{item("undo-a", "out/a.md", "in/a.md", first[0].Versions["out/a.md"])})
	if undo[0].Versions["in/a.md"] == "" {
		t.Fatal(undo)
	}
}
