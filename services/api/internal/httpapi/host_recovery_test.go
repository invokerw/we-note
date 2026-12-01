package httpapi

import (
	"archive/tar"
	"bytes"
	"compress/gzip"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/weifei/we-note/services/api/internal/blob"
	"github.com/weifei/we-note/services/api/internal/sqlite"
	"github.com/weifei/we-note/services/api/internal/store"
)

func TestHostRecovery(t *testing.T) {
	ctx := context.Background()
	host := func(dir string) (*store.Repository, *http.ServeMux, *sqlite.Database) {
		db, err := sqlite.Open(ctx, filepath.Join(dir, "wenote.db"))
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { db.Close() })
		if err = db.Migrate(ctx); err != nil {
			t.Fatal(err)
		}
		local, err := blob.NewLocalStore(filepath.Join(dir, "storage"))
		if err != nil {
			t.Fatal(err)
		}
		repo := store.NewRepository(db, local)
		key, err := os.ReadFile(filepath.Join(dir, "settings.key"))
		if os.IsNotExist(err) {
			key = []byte(digest([]byte(dir))[:32])
			err = os.WriteFile(filepath.Join(dir, "settings.key"), key, 0600)
		}
		if err != nil {
			t.Fatal(err)
		}
		if err = repo.SetSettingsKey(key); err != nil {
			t.Fatal(err)
		}
		if err = repo.LoadOnlineStorage(ctx); err != nil {
			t.Fatal(err)
		}
		return repo, NewMux(repo), db
	}
	dir := t.TempDir()
	src, a, adb := host(dir)
	t.Setenv("WENOTE_SETUP_TOKEN", "setup-for-test")
	res := requestJSON(t, a, "POST", "/api/v1/admin/bootstrap", "", map[string]string{"setup_token": "setup-for-test", "email": "admin@test.invalid", "password": "source-password"})
	if res.Code != 201 {
		t.Fatal(res.Body.String())
	}
	admin := loginUser(t, a, "admin@test.invalid", "source-password")
	owner, _, err := src.UserByEmail(ctx, "admin@test.invalid")
	if err != nil {
		t.Fatal(err)
	}
	if err = src.SetSetting(ctx, owner.ID, "backup_root", dir); err != nil {
		t.Fatal(err)
	}
	user := registerUser(t, a, "writer@test.invalid", "writer-password")
	assistantModel := store.AssistantModel{API: "openai-responses", BaseURL: "https://model.example/v1", Model: "chosen"}
	if err = src.SetAssistantSettings(ctx, user.ID, store.AssistantSettings{Model: assistantModel, Key: "example-key"}); err != nil {
		t.Fatal(err)
	}
	vault, err := src.CreateVault(ctx, user.ID, "工作")
	if err != nil {
		t.Fatal(err)
	}
	v1, err := src.WriteFile(ctx, user.ID, vault.ID, "", "create_file", "", store.FileWrite{Path: "记录.md", Content: []byte("before")})
	if err != nil {
		t.Fatal(err)
	}
	v2, err := src.WriteFile(ctx, user.ID, vault.ID, v1.FileID, "update_file_content", "", store.FileWrite{Path: "记录.md", BaseVersion: v1.Version, Content: []byte("after")})
	if err != nil {
		t.Fatal(err)
	}
	job, err := src.CreateBackup(ctx, owner.ID)
	if err != nil {
		t.Fatal(err)
	}
	path := "/api/v1/admin/backups/" + job.ID + "/download"
	res = requestJSON(t, a, "GET", path, admin, nil)
	if res.Code != 200 {
		t.Fatalf("download: %d %s", res.Code, res.Body.String())
	}
	archive := res.Body.Bytes()
	adb.Close()
	if err = os.Rename(dir, dir+".offline"); err != nil {
		t.Fatal(err)
	}
	defer os.Rename(dir+".offline", dir)
	bdir := t.TempDir()
	dst, b, bdb := host(bdir)
	call := func(action, token string, data []byte, id string) *httptest.ResponseRecorder {
		req := httptest.NewRequest("POST", "/api/v1/admin/bootstrap/recovery/"+action, bytes.NewReader(data))
		req.Header.Set("X-Setup-Token", token)
		req.Header.Set("X-Recovery-ID", id)
		w := httptest.NewRecorder()
		b.ServeHTTP(w, req)
		return w
	}
	if w := call("preview", "wrong", archive, ""); w.Code != 403 {
		t.Fatalf("wrong token %d", w.Code)
	}
	if w := call("preview", "setup-for-test", archive[:len(archive)/2], ""); w.Code != 400 {
		t.Fatalf("damaged %d", w.Code)
	}
	// Repack synthetic test data to exercise compatibility and object-level checks
	// independently of the outer gzip checksum.
	for _, kind := range []string{"missing database", "missing object", "wrong bytes", "unknown format", "unexpected entry"} {
		damaged := changeRecoveryArchive(t, archive, kind)
		if w := call("preview", "setup-for-test", damaged, ""); w.Code != 400 {
			t.Fatalf("%s was accepted: %d", kind, w.Code)
		}
	}
	archive = changeRecoveryArchive(t, archive, "legacy manifest")
	w := call("preview", "setup-for-test", archive, "")
	if w.Code != 200 {
		t.Fatalf("preview: %d %s", w.Code, w.Body.String())
	}
	var preview struct {
		ID            string
		Users, Vaults int
	}
	decodeResponse(t, w, &preview)
	if preview.Users != 2 || preview.Vaults != 1 || preview.ID == "" {
		t.Fatal(preview)
	}
	if w = call("apply", "setup-for-test", nil, "obsolete"); w.Code != 400 {
		t.Fatal("stale confirmation accepted")
	}
	if _, err = dst.CreateUser(ctx, "new@test.invalid", "hash"); err != nil {
		t.Fatal(err)
	}
	if w = call("apply", "setup-for-test", nil, preview.ID); w.Code != 409 {
		t.Fatal("existing user overwritten")
	}
	if _, err = bdb.Exec(`DELETE FROM users WHERE email='new@test.invalid'`); err != nil {
		t.Fatal(err)
	}
	if w = call("apply", "setup-for-test", nil, preview.ID); w.Code != 200 {
		t.Fatalf("apply: %d %s", w.Code, w.Body.String())
	}
	if w = call("apply", "setup-for-test", nil, preview.ID); w.Code != 409 {
		t.Fatal("replay", w.Code)
	}
	loginUser(t, b, "admin@test.invalid", "source-password")
	token := loginUser(t, b, "writer@test.invalid", "writer-password")
	settings, err := dst.AssistantSettings(ctx, user.ID)
	if err != nil || settings == nil || settings.Model.BaseURL != assistantModel.BaseURL || settings.Key != "" || !settings.Model.UsesAPIKey {
		t.Fatal("expected recovered model settings to prompt for the source host's credential", err)
	}
	base := "/api/v1/vaults/" + vault.ID + "/files/" + v1.FileID
	for url, want := range map[string]string{base + "/content": "after", base + "/versions/" + v1.Version + "/content": "before"} {
		got := requestJSON(t, b, "GET", url, token, nil)
		if got.Code != 200 || got.Body.String() != want {
			t.Fatalf("read %d %q", got.Code, got.Body.String())
		}
	}
	if _, err = dst.WriteFile(ctx, user.ID, vault.ID, v1.FileID, "update_file_content", "", store.FileWrite{BaseVersion: v2.Version, Content: []byte("new host")}); err != nil {
		t.Fatal(err)
	}
	bdb.Close()
	dst, b, _ = host(bdir)
	loginUser(t, b, "writer@test.invalid", "writer-password")
	if err = dst.SetSetting(ctx, owner.ID, "backup_root", bdir); err != nil {
		t.Fatal(err)
	}
	second, err := dst.CreateBackup(ctx, owner.ID)
	if err != nil {
		t.Fatal(err)
	}
	if err = dst.VerifyBackup(ctx, second.ID); err != nil {
		t.Fatal(err)
	}
}

func changeRecoveryArchive(t *testing.T, original []byte, mode string) []byte {
	t.Helper()
	gz, err := gzip.NewReader(bytes.NewReader(original))
	if err != nil {
		t.Fatal(err)
	}
	defer gz.Close()
	tr := tar.NewReader(gz)
	var buf bytes.Buffer
	out := gzip.NewWriter(&buf)
	tw := tar.NewWriter(out)
	for {
		h, err := tr.Next()
		if err == io.EOF {
			break
		}
		if err != nil {
			t.Fatal(err)
		}
		data, err := io.ReadAll(tr)
		if err != nil {
			t.Fatal(err)
		}
		if h.Name == "wenote.db" && mode == "missing database" {
			continue
		}
		if strings.HasPrefix(h.Name, "storage/") {
			switch mode {
			case "missing object":
				continue
			case "wrong bytes":
				data[0] ^= 1
			case "unexpected entry":
				h.Name = "unexpected.txt"
			}
		}
		if h.Name == "manifest.json" {
			var m map[string]any
			if err = json.Unmarshal(data, &m); err != nil {
				t.Fatal(err)
			}
			switch mode {
			case "legacy manifest":
				delete(m, "database_sha256")
			case "unknown format":
				m["version"] = 99
			}
			data, err = json.Marshal(m)
			if err != nil {
				t.Fatal(err)
			}
		}
		h.Size = int64(len(data))
		if err = tw.WriteHeader(h); err != nil {
			t.Fatal(err)
		}
		if _, err = tw.Write(data); err != nil {
			t.Fatal(err)
		}
	}
	if err = tw.Close(); err != nil {
		t.Fatal(err)
	}
	if err = out.Close(); err != nil {
		t.Fatal(err)
	}
	return buf.Bytes()
}
