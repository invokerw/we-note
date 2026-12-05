package httpapi

import (
	"context"
	"strings"
	"testing"

	"github.com/weifei/we-note/services/api/internal/sqlite"
	"github.com/weifei/we-note/services/api/internal/store"
)

func TestAssistantSettings(t *testing.T) {
	ctx := context.Background()
	db, err := sqlite.Open(ctx, ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	if err = db.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	mux := NewMux(store.NewRepository(db))
	user := registerUser(t, mux, "assistant@example.org", "password1")
	alice := loginUser(t, mux, user.Email, "password1")
	other := registerUser(t, mux, "other@example.org", "password2")
	bob := loginUser(t, mux, other.Email, "password2")
	const path = "/api/v1/me/assistant-settings"
	const key = "synthetic-credential"
	cfg := map[string]any{"api": "openai-responses", "baseUrl": "https://model.example/v1", "model": "alpha", "webSearch": true, "webSearchModel": "search"}
	put := func(secret string) {
		t.Helper()
		if r := requestJSON(t, mux, "PUT", path, alice, map[string]any{"model": cfg, "key": secret}); r.Code != 204 {
			t.Fatal("save", r.Code)
		}
	}
	for _, method := range []string{"GET", "PUT", "PATCH"} {
		if r := requestJSON(t, mux, method, path, "", nil); r.Code != 401 {
			t.Fatalf("%s without session: %d", method, r.Code)
		}
	}
	put(key)
	var cipher string
	if err = db.QueryRow(`SELECT key_cipher FROM user_assistant_settings WHERE user_id=?`, user.ID).Scan(&cipher); err != nil || cipher == "" || strings.Contains(cipher, key) {
		t.Fatal("expected encrypted key", err)
	}
	if r := requestJSON(t, mux, "GET", "/api/v1/me/plugin-settings", alice, nil); r.Code != 200 || strings.Contains(r.Body.String(), key) {
		t.Fatal("key in plugin preferences")
	}
	if r := requestJSON(t, mux, "GET", path, bob, nil); r.Code != 200 || strings.TrimSpace(r.Body.String()) != "null" {
		t.Fatal("user isolation", r.Code)
	}
	cfg["model"] = "beta"
	if r := requestJSON(t, mux, "PATCH", path, alice, cfg); r.Code != 204 {
		t.Fatal("selection", r.Code)
	}
	get := func(want string) {
		t.Helper()
		r := requestJSON(t, mux, "GET", path, alice, nil)
		var saved struct {
			Key   string
			Model map[string]any
		}
		decodeResponse(t, r, &saved)
		if r.Code != 200 || r.Header().Get("Cache-Control") != "no-store" || saved.Key != want || saved.Model["model"] != "beta" || saved.Model["webSearch"] != true || saved.Model["webSearchModel"] != "search" {
			t.Fatal("read settings")
		}
	}
	get(key)
	cfg["baseUrl"] = "https://other.example/v1"
	if r := requestJSON(t, mux, "PATCH", path, alice, cfg); r.Code != 409 {
		t.Fatal("stale selection", r.Code)
	}
	put("")
	get("")
}
