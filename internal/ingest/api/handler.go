package api

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/aegis-secops/aegis/internal/ingest/schema"
	"github.com/aegis-secops/aegis/internal/platform/config"
)

type Server struct {
	cfg    config.ServerConfig
	bundle schema.FixtureBundle
	mux    *http.ServeMux
}

type apiErrorBody struct {
	Error apiErrorDetail `json:"error"`
}

type apiErrorDetail struct {
	Code    string `json:"code"`
	Message string `json:"message"`
	Field   string `json:"field,omitempty"`
}

func NewServer(cfg config.ServerConfig, bundle schema.FixtureBundle) *Server {
	s := &Server{
		cfg:    cfg,
		bundle: bundle,
		mux:    http.NewServeMux(),
	}
	s.routes()
	return s
}

func (s *Server) Handler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Cache-Control", "no-store")
		if origin := r.Header.Get("Origin"); origin != "" && origin == s.cfg.AllowedOrigin {
			w.Header().Set("Access-Control-Allow-Origin", s.cfg.AllowedOrigin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
			w.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		s.mux.ServeHTTP(w, r)
	})
}

func (s *Server) routes() {
	s.mux.HandleFunc("GET /api/v1/health", s.handleHealth)
	s.mux.HandleFunc("GET /api/v1/auth/me", s.handleAuthRequired)
	s.mux.HandleFunc("POST /api/v1/auth/login", s.handleNotImplemented("M2 Core Platform"))
	s.mux.HandleFunc("POST /api/v1/auth/logout", s.handleNotImplemented("M2 Core Platform"))
	s.mux.HandleFunc("POST /api/v1/agents/enroll", s.handleNotImplemented("M3 SIEM Pipeline"))
	s.mux.HandleFunc("GET /api/v1/events", s.handleListEvents)
	s.mux.HandleFunc("POST /api/v1/events/validate", s.handleValidateEvent)
	s.mux.HandleFunc("GET /api/v1/events/{id}/raw", s.handleRawEventRestricted)
}

func (s *Server) handleHealth(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"status":        "ok",
		"service":       "aegis-server",
		"version":       s.cfg.ServiceVersion,
		"demo_mode":     s.cfg.DemoModeEnabled,
		"timestamp_utc": time.Now().UTC().Format(time.RFC3339),
	})
}

func (s *Server) handleAuthRequired(w http.ResponseWriter, _ *http.Request) {
	writeError(w, http.StatusUnauthorized, "UNAUTHENTICATED", "Authentication is required (fail-closed default)", "")
}

func (s *Server) handleRawEventRestricted(w http.ResponseWriter, _ *http.Request) {
	// Raw event retrieval is strictly restricted and fails closed until M2 RBAC/session auth is active.
	writeError(w, http.StatusUnauthorized, "RAW_ACCESS_RESTRICTED", "Authenticated principal with raw-event permission is required", "")
}

func (s *Server) handleNotImplemented(milestone string) http.HandlerFunc {
	return func(w http.ResponseWriter, _ *http.Request) {
		writeError(w, http.StatusNotImplemented, "NOT_IMPLEMENTED", "Endpoint scheduled for "+milestone, "")
	}
}

func (s *Server) handleListEvents(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query()
	limit := 50
	if rawLimit := strings.TrimSpace(q.Get("limit")); rawLimit != "" {
		parsed, err := strconv.Atoi(rawLimit)
		if err != nil || parsed < 1 || parsed > 100 {
			writeError(w, http.StatusBadRequest, "INVALID_QUERY", "limit must be an integer between 1 and 100", "limit")
			return
		}
		limit = parsed
	}

	outcomeFilter := strings.TrimSpace(q.Get("outcome"))
	if outcomeFilter != "" && outcomeFilter != "success" && outcomeFilter != "failure" && outcomeFilter != "unknown" {
		writeError(w, http.StatusBadRequest, "INVALID_QUERY", "outcome must be success, failure, or unknown", "outcome")
		return
	}

	sourceFilter := strings.ToLower(strings.TrimSpace(q.Get("source")))
	userFilter := strings.ToLower(strings.TrimSpace(q.Get("user")))
	hostFilter := strings.ToLower(strings.TrimSpace(q.Get("hostname")))
	searchFilter := strings.ToLower(strings.TrimSpace(q.Get("q")))

	if len(searchFilter) > 256 {
		writeError(w, http.StatusBadRequest, "INVALID_QUERY", "q exceeds 256 characters", "q")
		return
	}

	items := make([]schema.EventEnvelope, 0, len(s.bundle.Events))
	for _, evt := range s.bundle.Events {
		if outcomeFilter != "" && evt.Outcome != outcomeFilter {
			continue
		}
		if sourceFilter != "" && strings.ToLower(evt.Source) != sourceFilter {
			continue
		}
		if userFilter != "" {
			actorUser := ""
			if evt.Actor != nil {
				actorUser = strings.ToLower(evt.Actor.User)
			}
			if actorUser != userFilter {
				continue
			}
		}
		if hostFilter != "" {
			hostName := ""
			if evt.Host != nil {
				hostName = strings.ToLower(evt.Host.Hostname)
			}
			if hostName != hostFilter {
				continue
			}
		}
		if searchFilter != "" && !matchesQuery(evt, searchFilter) {
			continue
		}
		items = append(items, evt)
		if len(items) >= limit {
			break
		}
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"demo_only": true,
		"notice":    s.bundle.Label,
		"count":     len(items),
		"items":     items,
	})
}

func (s *Server) handleValidateEvent(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w, r.Body, s.cfg.MaxRequestBytes)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()

	var evt schema.EventEnvelope
	if err := dec.Decode(&evt); err != nil {
		writeError(w, http.StatusBadRequest, "MALFORMED_JSON", "Request body must be valid EventEnvelope JSON within size limits", "")
		return
	}
	if err := evt.Validate(); err != nil {
		var vErr *schema.ValidationError
		if errors.As(err, &vErr) {
			writeError(w, http.StatusBadRequest, "SCHEMA_VALIDATION_FAILED", vErr.Message, vErr.Field)
			return
		}
		writeError(w, http.StatusBadRequest, "SCHEMA_VALIDATION_FAILED", "Event envelope failed validation", "")
		return
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"valid":          true,
		"schema_version": evt.SchemaVersion,
	})
}

func matchesQuery(evt schema.EventEnvelope, needle string) bool {
	if strings.Contains(strings.ToLower(evt.Source), needle) ||
		strings.Contains(strings.ToLower(evt.Category), needle) ||
		strings.Contains(strings.ToLower(evt.Action), needle) ||
		strings.Contains(strings.ToLower(evt.SourceEventID), needle) {
		return true
	}
	if evt.Actor != nil && (strings.Contains(strings.ToLower(evt.Actor.User), needle) ||
		strings.Contains(strings.ToLower(evt.Actor.Process), needle)) {
		return true
	}
	if evt.Host != nil && strings.Contains(strings.ToLower(evt.Host.Hostname), needle) {
		return true
	}
	if evt.Network != nil && strings.Contains(strings.ToLower(evt.Network.SourceIP), needle) {
		return true
	}
	return false
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeError(w http.ResponseWriter, status int, code, message, field string) {
	writeJSON(w, status, apiErrorBody{
		Error: apiErrorDetail{
			Code:    code,
			Message: message,
			Field:   field,
		},
	})
}
