package httpapi

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/weifei/we-note/services/api/internal/sqlite"
	"github.com/weifei/we-note/services/api/internal/store"
)

func TestClientVersionGateRejectsMissingAndOldClients(t *testing.T) {
	policy, err := NewClientVersionPolicy("1.2.0", "1.0.0", "https://download.example.com/wenote")
	if err != nil {
		t.Fatal(err)
	}
	mux := testMuxWithClientVersionPolicy(t, policy)

	for _, test := range []struct {
		name    string
		version string
	}{
		{name: "missing", version: ""},
		{name: "old", version: "0.9.9"},
		{name: "invalid", version: "1.0"},
	} {
		t.Run(test.name, func(t *testing.T) {
			response := requestWithClientVersion(t, mux, http.MethodGet, "/api/v1/vaults", "", test.version)
			if response.Code != http.StatusUpgradeRequired {
				t.Fatalf("status = %d, want %d", response.Code, http.StatusUpgradeRequired)
			}
			var body struct {
				Error struct {
					Code          string `json:"code"`
					Message       string `json:"message"`
					ClientVersion string `json:"client_version"`
					MinimumClient string `json:"min_client_version"`
					ServerVersion string `json:"server_version"`
					UpgradeURL    string `json:"upgrade_url"`
				} `json:"error"`
			}
			decodeResponse(t, response, &body)
			if body.Error.Code != "CLIENT_UPGRADE_REQUIRED" {
				t.Fatalf("error code = %q", body.Error.Code)
			}
			if body.Error.Message == "" || body.Error.MinimumClient != "1.0.0" || body.Error.ServerVersion != "1.2.0" || body.Error.UpgradeURL == "" {
				t.Fatalf("upgrade error = %#v", body.Error)
			}
			if body.Error.ClientVersion != test.version {
				t.Fatalf("client version = %q, want %q", body.Error.ClientVersion, test.version)
			}
		})
	}
}

func TestClientVersionGateAllowsSupportedClientAndHealthCheck(t *testing.T) {
	policy, err := NewClientVersionPolicy("1.2.0", "1.0.0", "")
	if err != nil {
		t.Fatal(err)
	}
	mux := testMuxWithClientVersionPolicy(t, policy)

	supported := requestWithClientVersion(t, mux, http.MethodGet, "/api/v1/vaults", "", "1.0.0")
	if supported.Code != http.StatusUnauthorized {
		t.Fatalf("supported client status = %d, want %d", supported.Code, http.StatusUnauthorized)
	}

	health := requestJSON(t, mux, http.MethodGet, "/healthz", "", nil)
	if health.Code != http.StatusOK {
		t.Fatalf("health status = %d, want %d", health.Code, http.StatusOK)
	}
}

func TestNewClientVersionPolicyRejectsInvalidVersions(t *testing.T) {
	for _, test := range []struct {
		name   string
		server string
		min    string
	}{
		{name: "missing server", server: "", min: "1.0.0"},
		{name: "invalid server", server: "1.2", min: "1.0.0"},
		{name: "invalid minimum", server: "1.2.0", min: "1.0"},
		{name: "leading zero", server: "1.2.0", min: "1.02.0"},
	} {
		t.Run(test.name, func(t *testing.T) {
			if _, err := NewClientVersionPolicy(test.server, test.min, ""); err == nil {
				t.Fatal("expected invalid policy error")
			}
		})
	}
}

func testMuxWithClientVersionPolicy(t *testing.T, policy ClientVersionPolicy) http.Handler {
	t.Helper()
	database, err := sqlite.Open(context.Background(), ":memory:")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { database.Close() })
	if err := database.Migrate(context.Background()); err != nil {
		t.Fatal(err)
	}
	return NewMuxWithClientVersionPolicy(store.NewRepository(database), policy)
}

func requestWithClientVersion(t *testing.T, handler http.Handler, method, path, authorization, version string) *httptest.ResponseRecorder {
	t.Helper()
	request := httptest.NewRequest(method, path, nil)
	if authorization != "" {
		request.Header.Set("Authorization", authorization)
	}
	if version != "" {
		request.Header.Set(clientVersionHeader, version)
	}
	response := httptest.NewRecorder()
	handler.ServeHTTP(response, request)
	return response
}
