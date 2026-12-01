package api

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"testing"

	"github.com/aegis-secops/aegis/internal/ingest/schema"
	"github.com/aegis-secops/aegis/internal/platform/config"
)

func newTestServer(t *testing.T) *Server {
	t.Helper()
	fixturePath := filepath.Join("..", "..", "..", "fixtures", "synthetic", "demo_events_v0.1.json")
	bundle, err := schema.LoadFixtureBundle(fixturePath)
	if err != nil {
		t.Fatalf("load fixture bundle: %v", err)
	}
	cfg := config.LoadFromEnv()
	return NewServer(cfg, bundle)
}

func TestHealthEndpoint(t *testing.T) {
	srv := newTestServer(t)
	req := httptest.NewRequest(http.MethodGet, "/api/v1/health", nil)
	rec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	if rec.Header().Get("X-Content-Type-Options") != "nosniff" {
		t.Fatalf("missing nosniff security header")
	}
}

func TestListEventsAndQueryBounds(t *testing.T) {
	srv := newTestServer(t)

	// Valid filtered request
	req := httptest.NewRequest(http.MethodGet, "/api/v1/events?outcome=failure&limit=2", nil)
	rec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, req)

	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	var resp struct {
		DemoOnly bool                   `json:"demo_only"`
		Count    int                    `json:"count"`
		Items    []schema.EventEnvelope `json:"items"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &resp); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if !resp.DemoOnly {
		t.Fatalf("expected demo_only=true")
	}
	if resp.Count != 2 || len(resp.Items) != 2 {
		t.Fatalf("expected 2 failure events due to limit=2, got %d", resp.Count)
	}

	// Out-of-bounds limit rejected (SEC-04)
	badReq := httptest.NewRequest(http.MethodGet, "/api/v1/events?limit=5000", nil)
	badRec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(badRec, badReq)
	if badRec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for out-of-bounds limit, got %d", badRec.Code)
	}
}

func TestRawEventEndpointFailsClosed(t *testing.T) {
	srv := newTestServer(t)
	req := httptest.NewRequest(http.MethodGet, "/api/v1/events/11111111-1111-4111-8111-111111111101/raw", nil)
	rec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, req)

	if rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 fail-closed for anonymous raw event request, got %d", rec.Code)
	}
}

func TestValidateEndpointRejectsMalformedInput(t *testing.T) {
	srv := newTestServer(t)
	body := bytes.NewBufferString(`{"schema_version":"0.1","event_id":"bad-id"}`)
	req := httptest.NewRequest(http.MethodPost, "/api/v1/events/validate", body)
	rec := httptest.NewRecorder()
	srv.Handler().ServeHTTP(rec, req)

	if rec.Code != http.StatusBadRequest {
		t.Fatalf("expected 400 for invalid envelope, got %d", rec.Code)
	}
}
