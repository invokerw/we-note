package httpapi

import (
	"net/http"
	"testing"
)

func TestJournalSettingsSync(t *testing.T) {
	mux := testMux(t)
	alice := registerUser(t, mux, "journal-alice@example.invalid", "journal password")
	bob := registerUser(t, mux, "journal-bob@example.invalid", "journal password")
	token := loginUser(t, mux, alice.Email, "journal password")
	other := loginUser(t, mux, bob.Email, "journal password")
	newVault := func() string {
		var vault struct{ ID string }
		decodeResponse(t, requestJSON(t, mux, http.MethodPost, "/api/v1/vaults", token, map[string]string{"name": "日记库"}), &vault)
		return "/api/v1/vaults/" + vault.ID + "/journal-settings"
	}
	path := newVault()
	call := func(path, method, token string, body any, want int) map[string]any {
		t.Helper()
		res := requestJSON(t, mux, method, path, token, body)
		if res.Code != want {
			t.Fatalf("%s %s: %d %s", method, path, res.Code, res.Body.String())
		}
		var result map[string]any
		if want == 200 {
			decodeResponse(t, res, &result)
		}
		return result
	}
	if got := call(path, "GET", token, nil, 200); len(got) != 0 {
		t.Fatal(got)
	}
	call(path, "GET", other, nil, 404)
	call(path, "PATCH", other, map[string]any{"changes": map[string]any{"visible": false}}, 404)
	for _, shortcut := range []string{"day", "month", "year"} {
		call(path, "PATCH", token, map[string]any{"changes": map[string]any{"shortcut": shortcut}}, 200)
		if got := call(path, "GET", token, nil, 200); got["shortcut"] != shortcut {
			t.Fatal(got)
		}
	}
	for _, invalid := range []any{"", "week", true, nil, []string{"day", "year"}} {
		call(path, "PATCH", token, map[string]any{"changes": map[string]any{"shortcut": invalid}}, 400)
	}
	call(path, "PATCH", token, map[string]any{"changes": map[string]any{"visible": false, "dayTemplate": "day"}}, 200)
	got := call(path, "PATCH", token, map[string]any{"seed": map[string]any{"visible": true, "directory": "旧日记", "shortcut": "day"}, "changes": map[string]any{"yearTemplate": "year"}}, 200)
	if got["shortcut"] != "year" || got["visible"] != false || got["dayTemplate"] != "day" || got["yearTemplate"] != "year" || got["directory"] != "旧日记" {
		t.Fatal(got)
	}
	call(path, "PATCH", token, map[string]any{"changes": map[string]any{"dayFormat": []int{1}}}, 400)
	if got := call(newVault(), "GET", token, nil, 200); len(got) != 0 {
		t.Fatal(got)
	}
}
