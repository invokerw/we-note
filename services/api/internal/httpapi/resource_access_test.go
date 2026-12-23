package httpapi

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestShareSubmissionOrigin(t *testing.T) {
	mux := testMux(t)
	const origin = "https://notes.example.test:2333"
	for _, tc := range []struct {
		name, host, site, origin string
		allowed                  bool
	}{
		{"proxy rewrites host", "upstream:8080", "same-origin", origin, true},
		{"proxy drops port", "notes.example.test", "same-origin", origin, true},
		{"other site", "notes.example.test:2333", "cross-site", origin, false},
		{"other origin on same site", "notes.example.test:2333", "same-site", "", false},
		{"legacy same host", "notes.example.test:2333", "", origin, true},
		{"legacy different port", "notes.example.test", "", origin, false},
		{"opaque origin", "notes.example.test", "", "null", false},
		{"non-browser", "upstream:8080", "", "", true},
	} {
		t.Run(tc.name, func(t *testing.T) {
			// Without a valid link or cookie, a same-origin request still needs authorization.
			for path, want := range map[string]int{"session": 404, "import": 401, "download": 401, "files/version/download": 401} {
				req := httptest.NewRequest("POST", "/s/missing/"+path, strings.NewReader(`{"token":"test"}`))
				req.Host = tc.host
				req.Header.Set("Content-Type", "application/json")
				req.Header.Set("Origin", tc.origin)
				req.Header.Set("Sec-Fetch-Site", tc.site)
				req.Header.Set("X-Forwarded-Host", "notes.example.test:2333")
				w := httptest.NewRecorder()
				mux.ServeHTTP(w, req)
				if !tc.allowed {
					want = http.StatusForbidden
				}
				if w.Code != want || (!tc.allowed && !strings.Contains(w.Body.String(), "INVALID_ORIGIN")) {
					t.Errorf("%s: got %d %s, want %d", path, w.Code, w.Body.String(), want)
				}
			}
		})
	}
}

func TestResourceReadsRejectOtherBrowserOrigins(t *testing.T) {
	mux := testMux(t)
	for _, path := range []string{"/assets/asset_example", "/assets/2026/11/25/deadbeef", "/assets/user_one/vault_one/2026/11/25/deadbeef", "/s/example/assets/asset_example"} {
		for _, site := range []string{"same-site", "cross-site"} {
			req := httptest.NewRequest(http.MethodGet, path, nil)
			req.Header.Set("Sec-Fetch-Site", site)
			w := httptest.NewRecorder()
			mux.ServeHTTP(w, req)
			if w.Code != http.StatusForbidden || w.Header().Get("Cross-Origin-Resource-Policy") != "same-origin" {
				t.Errorf("%s %s: status %d, CORP %q", site, path, w.Code, w.Header().Get("Cross-Origin-Resource-Policy"))
			}
		}
	}
}
