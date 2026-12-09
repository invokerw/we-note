package httpapi

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"

	"github.com/weifei/we-note/services/api/internal/blob"
	"github.com/weifei/we-note/services/api/internal/sqlite"
	"github.com/weifei/we-note/services/api/internal/store"
)

func TestOwnerPermanentlyDeletesOneVault(t *testing.T) {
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
	root := t.TempDir()
	blobs, err := blob.NewLocalStore(root)
	if err != nil {
		t.Fatal(err)
	}
	repo := store.NewRepository(db, blobs)
	mux := NewMux(repo)
	owner := registerUser(t, mux, "owner@test.invalid", "test-owner-password")
	member := registerUser(t, mux, "member@test.invalid", "test-member-password")
	auth := loginUser(t, mux, owner.Email, "test-owner-password")
	other := loginUser(t, mux, member.Email, "test-member-password")
	makeVault := func(name string) string {
		v, e := repo.CreateVault(ctx, owner.ID, name)
		if e != nil {
			t.Fatal(e)
		}
		_, e = repo.WriteFile(ctx, owner.ID, v.ID, "", "create_file", "", store.FileWrite{Path: "note.md", Content: []byte("hello")})
		if e != nil {
			t.Fatal(e)
		}
		return v.ID
	}
	gone, keep := makeVault("remove"), makeVault("keep")
	if _, err = db.Exec(`INSERT INTO workspace_members VALUES(?,?,'editor',CURRENT_TIMESTAMP)`, gone, member.ID); err != nil {
		t.Fatal(err)
	}
	memberVault, err := repo.CreateVault(ctx, member.ID, "member")
	if err != nil {
		t.Fatal(err)
	}
	const secret = "test-link-secret"
	created := requestJSON(t, mux, "POST", "/api/v1/share-links", auth, map[string]any{
		"vault_id": gone, "paths": []string{"note.md"}, "duration_days": 1,
		"token_hash": strings.TrimPrefix(digest([]byte(secret)), "sha256:"),
	})
	if created.Code != 201 {
		t.Fatalf("create link: %d %s", created.Code, created.Body.String())
	}
	var link store.ShareLink
	decodeResponse(t, created, &link)
	session, err := repo.ExchangeLink(ctx, link.ID, secret, "")
	if err != nil {
		t.Fatal(err)
	}
	if _, err = repo.LinkSnapshot(ctx, link.ID, session, false); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec(`INSERT INTO share_link_imports VALUES(?,?,'[]')`, link.ID, memberVault.ID); err != nil {
		t.Fatal(err)
	}
	for _, tc := range []struct {
		user      string
		canDelete bool
	}{{owner.ID, true}, {member.ID, false}} {
		v, err := repo.VaultForUser(ctx, tc.user, gone)
		if err != nil || v.CanDelete != tc.canDelete {
			t.Fatalf("deletion permission: got %v, %v", v.CanDelete, err)
		}
	}
	t.Setenv("TMPDIR", t.TempDir())
	const stagedName = "wenote-portable-deletion.zip"
	staged := filepath.Join(os.TempDir(), stagedName)
	if err = os.WriteFile(staged, []byte("staged import"), 0600); err != nil {
		t.Fatal(err)
	}
	if _, err = db.Exec(`INSERT INTO portable_imports(id,vault,user,digest,summary,staged) VALUES('import_test',?,?,'hash','{}',?)`, gone, owner.ID, stagedName); err != nil {
		t.Fatal(err)
	}
	path := "/api/v1/vaults/" + gone
	for _, tc := range []struct {
		token  string
		status int
	}{{"", 401}, {other, 404}, {auth, 204}, {auth, 404}} {
		res := requestJSON(t, mux, "DELETE", path, tc.token, nil)
		if res.Code != tc.status {
			t.Fatalf("DELETE status %d want %d: %s", res.Code, tc.status, res.Body.String())
		}
	}
	if r := requestJSON(t, mux, "GET", path+"/files", auth, nil); r.Code != 404 {
		t.Fatalf("deleted files: %d", r.Code)
	}
	if r := requestJSON(t, mux, "GET", "/api/v1/vaults/"+keep+"/files", auth, nil); r.Code != 200 {
		t.Fatal(r.Code)
	}
	if _, err = repo.ExchangeLink(ctx, link.ID, secret, ""); err == nil {
		t.Fatal("link to the deleted vault still opens")
	}
	if _, err = repo.LinkSnapshot(ctx, link.ID, session, false); err == nil {
		t.Fatal("an existing share session still reads the deleted vault")
	}
	if err = repo.RunCleanup(ctx); err != nil {
		t.Fatal(err)
	}
	outsider := registerUser(t, mux, "outsider@test.invalid", "test-outsider-password")
	stranger := loginUser(t, mux, outsider.Email, "test-outsider-password")
	for _, tc := range []struct {
		token   string
		visible bool
	}{{auth, true}, {other, true}, {stranger, false}} {
		res := requestJSON(t, mux, "GET", "/api/v1/vaults?include_deleted=1", tc.token, nil)
		var ids struct {
			Deleted []string `json:"deleted"`
		}
		decodeResponse(t, res, &ids)
		if res.Code != 200 || ids.Deleted == nil || slices.Contains(ids.Deleted, gone) != tc.visible || slices.Contains(ids.Deleted, keep) {
			t.Fatalf("unexpected deletion history after storage cleanup: %s", res.Body.String())
		}
	}
	if _, err = os.Stat(staged); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("deleted import staging: %v", err)
	}
	if _, err = os.Stat(filepath.Join(root, "users", owner.ID, "vaults", gone)); !errors.Is(err, os.ErrNotExist) {
		t.Fatalf("deleted storage: %v", err)
	}
	if _, err = os.Stat(filepath.Join(root, "users", owner.ID, "vaults", keep)); err != nil {
		t.Fatal(err)
	}
}
