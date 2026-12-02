package httpapi

import (
	"context"
	"io"
	"net/http"
	"net/netip"
	"strings"
	"testing"

	"github.com/weifei/we-note/services/api/internal/sqlite"
	"github.com/weifei/we-note/services/api/internal/store"
)

func TestPublicPagePolicy(t *testing.T) {
	for _, addr := range []string{"127.0.0.1", "10.0.0.1", "169.254.169.254", "::ffff:127.0.0.1", "100.64.0.1", "2001:db8::1", "fe80::1", "ff02::1"} {
		if publicPageIP(netip.MustParseAddr(addr)) {
			t.Errorf("allowed %s", addr)
		}
	}
	for _, addr := range []string{"93.184.215.14", "2606:4700::1111"} {
		if !publicPageIP(netip.MustParseAddr(addr)) {
			t.Errorf("blocked %s", addr)
		}
	}
}
func TestPublicPageRoute(t *testing.T) {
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
	path := "/api/v1/me/webpage"
	body := map[string]string{"url": "http://127.0.0.1/test"}
	if r := requestJSON(t, mux, "POST", path, "", body); r.Code != 401 {
		t.Fatal(r.Code)
	}
	u := registerUser(t, mux, "reader@example.org", "password1")
	token := loginUser(t, mux, u.Email, "password1")
	if r := requestJSON(t, mux, "POST", path, token, body); r.Code != 400 {
		t.Fatal(r.Code, r.Body.String())
	}
}

type pageFixture func(*http.Request) (*http.Response, error)

func (f pageFixture) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestPageRedirectAndBounds(t *testing.T) {
	calls := 0
	client := &http.Client{CheckRedirect: pageHTTP.CheckRedirect, Transport: pageFixture(func(r *http.Request) (*http.Response, error) {
		calls++
		if r.Header.Get("Authorization") != "" || r.Header.Get("Cookie") != "" {
			t.Fatal("unexpected credentials")
		}
		h := http.Header{"Content-Type": []string{"text/plain"}}
		if r.URL.Path == "/redirect" {
			h.Set("Location", "http://127.0.0.1/")
			return &http.Response{StatusCode: 302, Header: h, Body: http.NoBody}, nil
		}
		return &http.Response{StatusCode: 200, Header: h, Body: io.NopCloser(strings.NewReader(strings.Repeat("x", pageByteLimit+7)))}, nil
	})}
	if _, err := downloadPage(context.Background(), client, "https://example.org/redirect", ""); err != errPageAddress || calls != 1 {
		t.Fatalf("redirect: %v, %d calls", err, calls)
	}
	page, err := downloadPage(context.Background(), client, "https://example.org/article", "")
	if err != nil || !page.Truncated || len(page.Body) != pageByteLimit {
		t.Fatalf("size bound: %d, %v", len(page.Body), err)
	}
}
