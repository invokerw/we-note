package httpapi

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/weifei/we-note/services/api/internal/blob"
	"github.com/weifei/we-note/services/api/internal/sqlite"
	"github.com/weifei/we-note/services/api/internal/store"
)

func TestReadingPasswordProtectsFolderAndNestedFile(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err = db.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	blobs, err := blob.NewLocalStore(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	repo := store.NewRepository(db, blobs)
	mux := NewMux(repo)
	user := registerUser(t, mux, "reader@example.org", "login passphrase")
	login := loginUser(t, mux, user.Email, "login passphrase")
	vault, err := repo.CreateVault(ctx, user.ID, "工作")
	if err != nil {
		t.Fatal(err)
	}
	note, err := repo.WriteFile(ctx, user.ID, vault.ID, "", "create_file", "", store.FileWrite{Path: "folder/contract.md", Content: []byte("private phrase")})
	if err != nil {
		t.Fatal(err)
	}
	child, err := repo.WriteFile(ctx, user.ID, vault.ID, "", "create_file", "", store.FileWrite{Path: "folder/nested/child.md", Content: []byte("child")})
	if err != nil {
		t.Fatal(err)
	}
	base := "/api/v1/vaults/" + vault.ID
	call := func(method, path, grant string, body any, status int) *httptest.ResponseRecorder {
		t.Helper()
		var raw []byte
		if body != nil {
			raw, _ = json.Marshal(body)
		}
		req := httptest.NewRequest(method, base+path, bytes.NewReader(raw))
		req.Header.Set("Authorization", login)
		req.Header.Set("X-WeNote-Reading", grant)
		if path == "/entry" {
			req.Header.Set("Idempotency-Key", rand.Text())
		}
		res := httptest.NewRecorder()
		mux.ServeHTTP(res, req)
		if res.Code != status {
			t.Fatalf("%s %s: got %d, want %d: %s", method, path, res.Code, status, res.Body.String())
		}
		return res
	}
	protect := map[string]string{"action": "protect", "path": "folder/contract.md", "new_password": "shared reading password"}
	call("POST", "/reading-password", "", protect, 403)
	if _, err = db.Exec(`UPDATE users SET email_verified_at=created_at WHERE id=?`, user.ID); err != nil {
		t.Fatal(err)
	}
	days := 0
	link, err := repo.CreateLink(ctx, user.ID, "reading-share", store.LinkOptions{Vault: vault.ID, TokenHash: strings.Repeat("a", 64), Paths: []string{"folder/contract.md"}, DurationDays: &days})
	if err != nil {
		t.Fatal(err)
	}
	call("POST", "/reading-password", "", protect, 409)
	protect["shares"] = "keep"
	call("POST", "/reading-password", "", protect, 200)
	var revoked bool
	if err = db.QueryRow(`SELECT revoked FROM share_links WHERE id=?`, link.ID).Scan(&revoked); err != nil || revoked {
		t.Fatal("share should remain available", err)
	}
	call("POST", "/reading-password", "", map[string]string{"action": "protect", "path": "folder/", "shares": "stop"}, 200)
	if err = db.QueryRow(`SELECT revoked FROM share_links WHERE id=?`, link.ID).Scan(&revoked); err != nil || !revoked {
		t.Fatal("share should be stopped", err)
	}
	if got := call("GET", "/files", "", nil, 200).Body.String(); strings.Contains(got, "contract.md") {
		t.Fatal("locked folder disclosed its child")
	}
	call("GET", "/files/"+note.FileID+"/content", "", nil, 423)
	call("POST", "/reading-password", "", map[string]string{"action": "unlock", "path": "folder/", "password": "bad"}, 403)
	unlock := func(path, grant string) string {
		t.Helper()
		res := call("POST", "/reading-password", grant, map[string]string{"action": "unlock", "path": path, "password": "shared reading password"}, 200)
		var out struct{ Grant string }
		decodeResponse(t, res, &out)
		if out.Grant == "" {
			t.Fatal("missing scoped grant")
		}
		return out.Grant
	}
	if hit := call("GET", "/search?q=private", "", nil, 200); strings.Contains(hit.Body.String(), "contract") {
		t.Fatal("locked search hit")
	}
	call("GET", "/files/"+note.FileID+"/versions", "", nil, 423)
	call("POST", "/exports", "", map[string]string{"scope": "all"}, 423)
	located := call("GET", "/reading-password?note="+note.FileID, "", nil, 200)
	if !strings.Contains(located.Body.String(), `"locked":"folder/"`) {
		t.Fatal(located.Body.String())
	}
	folder := unlock("folder/", "")
	call("GET", "/files/"+note.FileID+"/content", folder, nil, 423)
	both := folder + "," + unlock("folder/contract.md", folder)
	if got := call("GET", "/files/"+note.FileID+"/content", both, nil, 200).Body.String(); got != "private phrase" {
		t.Fatal("wrong content")
	}
	// A batch copy follows the same unlock and exposure choices as a single entry.
	copyChild := func(grant string, confirmed bool) store.EntryResult {
		t.Helper()
		item := map[string]any{"key": "copy-inherited", "source": child.Path, "destination": "child.md", "expected": map[string]string{child.Path: child.Version}, "confirm_exposure": confirmed}
		res := call("POST", "/entries", grant, map[string]any{"operation": "copy", "items": []any{item}}, 200)
		var out struct{ Results []store.EntryResult }
		decodeResponse(t, res, &out)
		return out.Results[0]
	}
	if result := copyChild("", true); result.Error == "" {
		t.Fatal("locked copy succeeded")
	}
	if result := copyChild(folder, false); result.Error == "" {
		t.Fatal("missing exposure confirmation")
	}
	if result := copyChild(folder, true); result.Error != "" || result.Versions["child.md"] == "" {
		t.Fatal(result)
	}
	if result := copyChild("", true); result.Error == "" {
		t.Fatal("a replay must respect the current reading grant")
	}

	// Move a whole inherited folder out, then restore its child through the file API.
	moveFolder := store.EntryChange{Operation: "move", Source: "folder/nested/", Destination: "nested/", Expected: map[string]string{child.Path: child.Version}}
	call("POST", "/entry", "", moveFolder, 423)
	call("POST", "/entry", folder, moveFolder, 204)
	childURL := "/files/" + child.FileID
	if got := call("GET", childURL+"/content", "", nil, 200).Body.String(); got != "child" {
		t.Fatal(got)
	}
	restore := store.FileWrite{BasePath: "nested/child.md", Path: child.Path, BaseHash: child.Hash}
	call("PATCH", childURL, "", restore, 423)
	call("PATCH", childURL, folder, restore, 200)
	call("GET", childURL+"/content", "", nil, 423)
	call("PATCH", childURL, folder, store.FileWrite{BasePath: child.Path, Path: "published.md", BaseHash: child.Hash}, 200)
	call("GET", childURL+"/content", "", nil, 200)

	// A file's own reading password still follows its ID into the public folder.
	noteURL := "/files/" + note.FileID
	moveNote := store.FileWrite{BasePath: note.Path, Path: "contract.md", BaseHash: note.Hash}
	call("PATCH", noteURL, folder, moveNote, 423)
	call("PATCH", noteURL, both, moveNote, 200)
	call("GET", noteURL+"/content", "", nil, 423)
	call("GET", noteURL+"/content", both, nil, 200)
	call("PATCH", noteURL, both, store.FileWrite{BasePath: "contract.md", Path: note.Path, BaseHash: note.Hash}, 200)

	call("POST", "/reading-password", both, map[string]string{"action": "remove", "path": "folder/", "password": "bad"}, 403)
	call("POST", "/reading-password", both, map[string]string{"action": "remove", "path": "folder/", "password": "shared reading password"}, 200)
	call("GET", "/files/"+note.FileID+"/content", "", nil, 423)
}

func TestReadingResetKeepsLoginAndInvalidatesEveryVaultGrant(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err = db.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	blobs, err := blob.NewLocalStore(t.TempDir())
	if err != nil {
		t.Fatal(err)
	}
	repo := store.NewRepository(db, blobs)
	mux := NewMux(repo)
	user := registerUser(t, mux, "reset@example.org", "login passphrase")
	bearer := loginUser(t, mux, user.Email, "login passphrase")
	ctx = store.WithReadingSession(ctx, strings.TrimPrefix(bearer, "Bearer "), "")
	if _, err = db.Exec(`UPDATE users SET email_verified_at=created_at WHERE id=?`, user.ID); err != nil {
		t.Fatal(err)
	}
	var vaults []string
	var grants []string
	const old = "123"
	const next = "读🔐本"
	for i, name := range []string{"个人", "工作"} {
		v, e := repo.CreateVault(ctx, user.ID, name)
		if e != nil {
			t.Fatal(e)
		}
		_, e = repo.WriteFile(ctx, user.ID, v.ID, "", "create_file", "", store.FileWrite{Path: "draft.md", Content: []byte("private")})
		if e != nil {
			t.Fatal(e)
		}
		input := store.ReadingInput{Action: "protect", Path: "draft.md"}
		if i == 0 {
			for _, short := range []string{"1", "读🔐"} {
				input.NewPassword = short
				if _, e = repo.ChangeReading(ctx, user.ID, v.ID, input); e == nil {
					t.Fatalf("accepted a short reading password %q", short)
				}
			}
			input.NewPassword = old
		}
		if _, e = repo.ChangeReading(ctx, user.ID, v.ID, input); e != nil {
			t.Fatal(e)
		}
		g, e := repo.ChangeReading(ctx, user.ID, v.ID, store.ReadingInput{Action: "unlock", Path: "draft.md", Password: old})
		if e != nil {
			t.Fatal(e)
		}
		grants = append(grants, g.Grant)
		vaults = append(vaults, v.ID)
	}
	issue := func(sent bool) string {
		t.Helper()
		token, e := repo.NewReadingReset(ctx, user.ID)
		if e != nil {
			t.Fatal(e)
		}
		if e = repo.FinishReadingMail(ctx, token, sent); e != nil {
			t.Fatal(e)
		}
		return token
	}
	expired := issue(true)
	if _, err = db.Exec(`UPDATE reading_reset_tokens SET expires=0`); err != nil {
		t.Fatal(err)
	}
	if repo.ResetReading(ctx, expired, next) == nil {
		t.Fatal("expired link accepted")
	}
	replaced := issue(true)
	fresh := issue(true)
	failed := issue(false)
	for _, bad := range []string{replaced, failed, "account_reset_token"} {
		if repo.ResetReading(ctx, bad, next) == nil {
			t.Fatal("invalid reset accepted")
		}
	}
	if err = repo.ResetReading(ctx, fresh, "🔐锁"); err == nil {
		t.Fatal("reset accepted a two-character password")
	}
	if err = repo.ResetReading(ctx, fresh, next); err != nil {
		t.Fatal(err)
	}
	if repo.ResetReading(ctx, fresh, old) == nil {
		t.Fatal("token replayed")
	}
	loginUser(t, mux, user.Email, "login passphrase")
	for i, v := range vaults {
		session := store.WithReadingSession(ctx, strings.TrimPrefix(bearer, "Bearer "), grants[i])
		s, e := repo.ReadingState(session, user.ID, v)
		if e != nil || s.Version != 2 || len(s.Rules) != 1 || s.Rules[0].Open {
			t.Fatalf("grant survived reset: %+v %v", s, e)
		}
		if _, e = repo.ChangeReading(session, user.ID, v, store.ReadingInput{Action: "unlock", Path: "draft.md", Password: old}); e == nil {
			t.Fatal("old password accepted")
		}
		if _, e = repo.ChangeReading(session, user.ID, v, store.ReadingInput{Action: "unlock", Path: "draft.md", Password: next}); e != nil {
			t.Fatal(e)
		}
	}
}
