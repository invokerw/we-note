package httpapi

import (
	"context"
	"encoding/json"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/weifei/we-note/services/api/internal/blob"
	"github.com/weifei/we-note/services/api/internal/model"
	"github.com/weifei/we-note/services/api/internal/sqlite"
	"github.com/weifei/we-note/services/api/internal/store"
)

func TestRenameVault(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err := db.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	enableOpenRegistration(t, db)
	root := t.TempDir()
	blobs, err := blob.NewLocalStore(root)
	if err != nil {
		t.Fatal(err)
	}
	repo := store.NewRepository(db, blobs)
	mux := NewMux(repo)
	owner := registerUser(t, mux, "owner@test.invalid", "test-owner-password")
	member := registerUser(t, mux, "editor@test.invalid", "test-editor-password")
	auth := loginUser(t, mux, owner.Email, "test-owner-password")
	other := loginUser(t, mux, member.Email, "test-editor-password")
	v, err := repo.CreateVault(ctx, owner.ID, "工作")
	if err != nil {
		t.Fatal(err)
	}
	second, err := repo.CreateVault(ctx, owner.ID, "归档")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec(`INSERT INTO workspace_members VALUES(?,?,'editor',CURRENT_TIMESTAMP)`, v.ID, member.ID); err != nil {
		t.Fatal(err)
	}
	note, err := repo.WriteFile(ctx, owner.ID, v.ID, "", "create_file", "", store.FileWrite{Path: "保留.md", Content: []byte("hello")})
	if err != nil {
		t.Fatal(err)
	}
	const secret = "rename-link"
	created := requestJSON(t, mux, "POST", "/api/v1/share-links", auth, map[string]any{
		"vault_id": v.ID, "paths": []string{"保留.md"}, "duration_days": 1,
		"token_hash": strings.TrimPrefix(digest([]byte(secret)), "sha256:"),
	})
	if created.Code != 201 {
		t.Fatal(created.Body.String())
	}
	var link store.ShareLink
	decodeResponse(t, created, &link)
	session, err := repo.ExchangeLink(ctx, link.ID, secret, "")
	if err != nil {
		t.Fatal(err)
	}
	if err = repo.PublishVaults(ctx); err != nil {
		t.Fatal(err)
	}
	before, err := repo.VaultForUser(ctx, owner.ID, v.ID)
	if err != nil {
		t.Fatal(err)
	}
	path := "/api/v1/vaults/" + v.ID
	for _, tc := range []struct {
		token, id, name string
		status          int
	}{
		{"", v.ID, "禁止", 401}, {other, v.ID, "禁止", 404}, {other, second.ID, "禁止", 404},
		{auth, "missing", "禁止", 404}, {auth, v.ID, " \t　", 400}, {auth, v.ID, "", 400},
	} {
		res := requestJSON(t, mux, "PATCH", "/api/v1/vaults/"+tc.id, tc.token, map[string]string{"name": tc.name})
		if res.Code != tc.status {
			t.Fatalf("PATCH status %d want %d: %s", res.Code, tc.status, res.Body.String())
		}
	}
	if current, err := repo.VaultForUser(ctx, owner.ID, v.ID); err != nil || current != before {
		t.Fatalf("rejected update changed vault: %+v %v", current, err)
	}
	want := before
	want.Name = second.Name
	for _, name := range []string{"  归档　", "归档"} {
		res := requestJSON(t, mux, "PATCH", path, auth, map[string]string{"name": name})
		if res.Code != 200 {
			t.Fatalf("PATCH status %d: %s", res.Code, res.Body.String())
		}
		var renamed model.Vault
		decodeResponse(t, res, &renamed)
		if renamed != want {
			t.Fatalf("renamed = %+v, want %+v", renamed, want)
		}
	}
	for _, token := range []string{auth, other} {
		var list struct {
			Vaults []model.Vault
		}
		decodeResponse(t, requestJSON(t, mux, "GET", "/api/v1/vaults", token, nil), &list)
		index := slices.IndexFunc(list.Vaults, func(item model.Vault) bool { return item.ID == v.ID })
		if index < 0 || list.Vaults[index].Name != want.Name || list.Vaults[index].CanRename != (token == auth) {
			t.Fatalf("vault visibility: %+v", list)
		}
	}
	if current, err := repo.VaultForUser(ctx, owner.ID, second.ID); err != nil || current != second {
		t.Fatalf("other vault changed: %+v %v", current, err)
	}
	if res := requestJSON(t, mux, "GET", path+"/files/"+note.FileID+"/content", other, nil); res.Code != 200 || res.Body.String() != "hello" {
		t.Fatal(res.Code, res.Body.String())
	}
	if _, err = repo.LinkSnapshot(ctx, link.ID, session, false); err != nil {
		t.Fatal(err)
	}
	if err = repo.PublishVaults(ctx); err != nil {
		t.Fatal(err)
	}
	data, err := os.ReadFile(filepath.Join(root, "users", owner.ID, "vaults", v.ID, "manifest.json"))
	if err != nil {
		t.Fatal(err)
	}
	var manifest struct {
		Name     string
		Revision int64
	}
	if err = json.Unmarshal(data, &manifest); err != nil || manifest.Name != want.Name || manifest.Revision != before.CurrentRevision {
		t.Fatalf("stale recovery manifest: %s, %v", data, err)
	}
}
