package schema

import (
	"encoding/json"
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestDemoFixtureBundleContract(t *testing.T) {
	fixturePath := filepath.Join("..", "..", "..", "fixtures", "synthetic", "demo_events_v0.1.json")
	bundle, err := LoadFixtureBundle(fixturePath)
	if err != nil {
		t.Fatalf("expected valid demo fixture bundle, got error: %v", err)
	}
	if !bundle.DemoOnly {
		t.Fatalf("expected bundle.DemoOnly to be true")
	}
	if len(bundle.Events) < 5 {
		t.Fatalf("expected at least 5 synthetic events, got %d", len(bundle.Events))
	}
}

func TestNegativeContractFixturesRejected(t *testing.T) {
	fixturePath := filepath.Join("..", "..", "..", "fixtures", "synthetic", "invalid_events_v0.1.json")
	raw, err := os.ReadFile(fixturePath)
	if err != nil {
		t.Fatalf("read negative fixtures: %v", err)
	}

	var doc struct {
		DemoOnly bool `json:"demo_only"`
		Cases    []struct {
			Name          string        `json:"name"`
			ExpectedError string        `json:"expected_error"`
			Payload       EventEnvelope `json:"payload"`
		} `json:"cases"`
	}
	if err := json.Unmarshal(raw, &doc); err != nil {
		t.Fatalf("decode negative fixtures: %v", err)
	}
	if !doc.DemoOnly {
		t.Fatalf("negative fixtures must be marked demo_only=true")
	}

	for _, tc := range doc.Cases {
		t.Run(tc.Name, func(t *testing.T) {
			err := tc.Payload.Validate()
			if err == nil {
				t.Fatalf("expected validation error on %q, got nil", tc.ExpectedError)
			}
			var vErr *ValidationError
			if !errors.As(err, &vErr) {
				t.Fatalf("expected *ValidationError, got %T: %v", err, err)
			}
			if vErr.Field != tc.ExpectedError {
				t.Fatalf("expected failing field %q, got %q", tc.ExpectedError, vErr.Field)
			}
		})
	}
}
