package config

import (
	"os"
	"strconv"
	"strings"
)

// ServerConfig holds runtime settings loaded strictly from environment variables (SEC-05).
type ServerConfig struct {
	ListenAddr       string
	DemoFixturePath  string
	AllowedOrigin    string
	MaxRequestBytes  int64
	DemoModeEnabled  bool
	ServiceVersion   string
}

// LoadFromEnv loads configuration with secure local-first defaults.
// ListenAddr defaults to loopback (127.0.0.1:8080) to avoid accidental public exposure.
func LoadFromEnv() ServerConfig {
	listenAddr := strings.TrimSpace(os.Getenv("AEGIS_LISTEN_ADDR"))
	if listenAddr == "" {
		listenAddr = "127.0.0.1:8080"
	}

	fixturePath := strings.TrimSpace(os.Getenv("AEGIS_DEMO_FIXTURE_PATH"))
	if fixturePath == "" {
		fixturePath = "fixtures/synthetic/demo_events_v0.1.json"
	}

	allowedOrigin := strings.TrimSpace(os.Getenv("AEGIS_ALLOWED_ORIGIN"))
	if allowedOrigin == "" {
		allowedOrigin = "http://localhost:3000"
	}

	maxBytes := int64(64 * 1024)
	if raw := strings.TrimSpace(os.Getenv("AEGIS_MAX_REQUEST_BYTES")); raw != "" {
		if parsed, err := strconv.ParseInt(raw, 10, 64); err == nil && parsed > 0 && parsed <= 1024*1024 {
			maxBytes = parsed
		}
	}

	demoMode := true
	if raw := strings.TrimSpace(os.Getenv("AEGIS_DEMO_MODE")); raw != "" {
		if parsed, err := strconv.ParseBool(raw); err == nil {
			demoMode = parsed
		}
	}

	return ServerConfig{
		ListenAddr:      listenAddr,
		DemoFixturePath: fixturePath,
		AllowedOrigin:   allowedOrigin,
		MaxRequestBytes: maxBytes,
		DemoModeEnabled: demoMode,
		ServiceVersion:  "0.1.0-m0",
	}
}
