package schema

import (
	"encoding/json"
	"errors"
	"fmt"
	"net/netip"
	"os"
	"regexp"
	"strings"
	"time"
)

const CurrentSchemaVersion = "0.1"

var uuidPattern = regexp.MustCompile(`^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$`)

// ValidationError identifies a schema contract failure without echoing untrusted values or secrets.
type ValidationError struct {
	Field   string
	Message string
}

func (e *ValidationError) Error() string {
	return fmt.Sprintf("validation failed on %s: %s", e.Field, e.Message)
}

type HostInfo struct {
	Hostname string `json:"hostname,omitempty"`
	OS       string `json:"os,omitempty"`
}

type ActorInfo struct {
	User          string `json:"user,omitempty"`
	Domain        string `json:"domain,omitempty"`
	Process       string `json:"process,omitempty"`
	ParentProcess string `json:"parent_process,omitempty"`
}

type NetworkInfo struct {
	SourceIP string `json:"source_ip,omitempty"`
	DestIP   string `json:"dest_ip,omitempty"`
	DestPort int    `json:"dest_port,omitempty"`
}

// EventEnvelope defines the internal OCSF-inspired AEGIS normalized event contract (v0.1).
type EventEnvelope struct {
	SchemaVersion string       `json:"schema_version"`
	EventID       string       `json:"event_id"`
	SourceEventID string       `json:"source_event_id"`
	AgentID       string       `json:"agent_id"`
	AssetID       string       `json:"asset_id"`
	ObservedAt    string       `json:"observed_at"`
	ReceivedAt    string       `json:"received_at"`
	Source        string       `json:"source"`
	Category      string       `json:"category"`
	Action        string       `json:"action"`
	Outcome       string       `json:"outcome"`
	Severity      string       `json:"severity,omitempty"`
	Host          *HostInfo    `json:"host,omitempty"`
	Actor         *ActorInfo   `json:"actor,omitempty"`
	Network       *NetworkInfo `json:"network,omitempty"`
	Tags          []string     `json:"tags,omitempty"`
	RawRef        string       `json:"raw_ref"`
	ParserVersion string       `json:"parser_version"`
	DemoOnly      bool         `json:"demo_only,omitempty"`
	RawPreview    string       `json:"raw_preview,omitempty"`
}

// FixtureBundle wraps synthetic demo events with explicit demo-only provenance.
type FixtureBundle struct {
	SchemaVersion string          `json:"schema_version"`
	DemoOnly      bool            `json:"demo_only"`
	Label         string          `json:"label"`
	GeneratedAt   string          `json:"generated_at"`
	Events        []EventEnvelope `json:"events"`
}

// Validate enforces AEGIS EventEnvelope v0.1 contract and SEC-04 input bounds.
func (e EventEnvelope) Validate() error {
	if e.SchemaVersion != CurrentSchemaVersion {
		return &ValidationError{Field: "schema_version", Message: "must equal 0.1"}
	}
	if !isUUID(e.EventID) {
		return &ValidationError{Field: "event_id", Message: "must be a valid UUID"}
	}
	if err := validateRequiredString("source_event_id", e.SourceEventID, 256); err != nil {
		return err
	}
	if !isUUID(e.AgentID) {
		return &ValidationError{Field: "agent_id", Message: "must be a valid UUID"}
	}
	if !isUUID(e.AssetID) {
		return &ValidationError{Field: "asset_id", Message: "must be a valid UUID"}
	}
	if _, err := time.Parse(time.RFC3339, e.ObservedAt); err != nil {
		return &ValidationError{Field: "observed_at", Message: "must be RFC3339 UTC timestamp"}
	}
	if _, err := time.Parse(time.RFC3339, e.ReceivedAt); err != nil {
		return &ValidationError{Field: "received_at", Message: "must be RFC3339 UTC timestamp"}
	}
	if err := validateRequiredString("source", e.Source, 128); err != nil {
		return err
	}
	if err := validateRequiredString("category", e.Category, 64); err != nil {
		return err
	}
	if err := validateRequiredString("action", e.Action, 64); err != nil {
		return err
	}
	switch e.Outcome {
	case "success", "failure", "unknown":
	default:
		return &ValidationError{Field: "outcome", Message: "must be one of success, failure, unknown"}
	}
	if e.Severity != "" {
		switch e.Severity {
		case "info", "low", "medium", "high", "critical":
		default:
			return &ValidationError{Field: "severity", Message: "must be one of info, low, medium, high, critical"}
		}
	}
	if !isUUID(e.RawRef) {
		return &ValidationError{Field: "raw_ref", Message: "must be a valid UUID"}
	}
	if err := validateRequiredString("parser_version", e.ParserVersion, 32); err != nil {
		return err
	}
	if len(e.RawPreview) > 1024 {
		return &ValidationError{Field: "raw_preview", Message: "exceeds 1024 bytes"}
	}
	if e.Network != nil {
		if e.Network.SourceIP != "" {
			if _, err := netip.ParseAddr(e.Network.SourceIP); err != nil {
				return &ValidationError{Field: "network.source_ip", Message: "must be a valid IP address"}
			}
		}
		if e.Network.DestIP != "" {
			if _, err := netip.ParseAddr(e.Network.DestIP); err != nil {
				return &ValidationError{Field: "network.dest_ip", Message: "must be a valid IP address"}
			}
		}
		if e.Network.DestPort < 0 || e.Network.DestPort > 65535 {
			return &ValidationError{Field: "network.dest_port", Message: "must be between 0 and 65535"}
		}
	}
	return nil
}

// LoadFixtureBundle reads and validates a synthetic fixture bundle from disk.
func LoadFixtureBundle(path string) (FixtureBundle, error) {
	data, err := os.ReadFile(path)
	if err != nil {
		return FixtureBundle{}, fmt.Errorf("read fixture bundle: %w", err)
	}
	var bundle FixtureBundle
	if err := json.Unmarshal(data, &bundle); err != nil {
		return FixtureBundle{}, fmt.Errorf("decode fixture bundle: %w", err)
	}
	if !bundle.DemoOnly {
		return FixtureBundle{}, errors.New("synthetic fixture bundle must set demo_only=true")
	}
	for i, evt := range bundle.Events {
		if !evt.DemoOnly {
			return FixtureBundle{}, fmt.Errorf("fixture event[%d] must set demo_only=true", i)
		}
		if err := evt.Validate(); err != nil {
			return FixtureBundle{}, fmt.Errorf("fixture event[%d]: %w", i, err)
		}
	}
	return bundle, nil
}

func isUUID(s string) bool {
	return uuidPattern.MatchString(s)
}

func validateRequiredString(field, val string, maxLen int) error {
	trimmed := strings.TrimSpace(val)
	if trimmed == "" {
		return &ValidationError{Field: field, Message: "must not be empty"}
	}
	if len(val) > maxLen {
		return &ValidationError{Field: field, Message: fmt.Sprintf("exceeds %d bytes", maxLen)}
	}
	return nil
}
