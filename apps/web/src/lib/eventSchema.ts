import demoFixtureJson from "@fixtures/synthetic/demo_events_v0.1.json";

export type EventOutcome = "success" | "failure" | "unknown";
export type EventSeverity = "info" | "low" | "medium" | "high" | "critical";

export interface EventEnvelope {
  schema_version: string;
  event_id: string;
  source_event_id: string;
  agent_id: string;
  asset_id: string;
  observed_at: string;
  received_at: string;
  source: string;
  category: string;
  action: string;
  outcome: EventOutcome;
  severity?: EventSeverity;
  host?: {
    hostname?: string;
    os?: string;
  };
  actor?: {
    user?: string;
    domain?: string;
    process?: string;
    parent_process?: string;
  };
  network?: {
    source_ip?: string;
    dest_ip?: string;
    dest_port?: number;
  };
  tags?: string[];
  raw_ref: string;
  parser_version: string;
  demo_only?: boolean;
  raw_preview?: string;
}

export interface FixtureBundle {
  schema_version: string;
  demo_only: boolean;
  label: string;
  generated_at: string;
  events: EventEnvelope[];
}

export interface SchemaValidationResult {
  valid: boolean;
  field?: string;
  message?: string;
}

const UUID_REGEX = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;
const RFC3339_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;
const VALID_OUTCOMES = new Set(["success", "failure", "unknown"]);
const VALID_SEVERITIES = new Set(["info", "low", "medium", "high", "critical"]);

export function validateEventEnvelope(input: unknown): SchemaValidationResult {
  if (!input || typeof input !== "object") {
    return { valid: false, field: "root", message: "Event must be a JSON object" };
  }
  const e = input as Record<string, unknown>;

  if (e.schema_version !== "0.1") {
    return { valid: false, field: "schema_version", message: "must equal 0.1" };
  }
  if (typeof e.event_id !== "string" || !UUID_REGEX.test(e.event_id)) {
    return { valid: false, field: "event_id", message: "must be a valid UUID" };
  }
  if (typeof e.source_event_id !== "string" || e.source_event_id.trim().length === 0 || e.source_event_id.length > 256) {
    return { valid: false, field: "source_event_id", message: "must be non-empty string <= 256 chars" };
  }
  if (typeof e.agent_id !== "string" || !UUID_REGEX.test(e.agent_id)) {
    return { valid: false, field: "agent_id", message: "must be a valid UUID" };
  }
  if (typeof e.asset_id !== "string" || !UUID_REGEX.test(e.asset_id)) {
    return { valid: false, field: "asset_id", message: "must be a valid UUID" };
  }
  if (typeof e.observed_at !== "string" || !RFC3339_REGEX.test(e.observed_at) || Number.isNaN(Date.parse(e.observed_at))) {
    return { valid: false, field: "observed_at", message: "must be RFC3339 UTC timestamp" };
  }
  if (typeof e.received_at !== "string" || !RFC3339_REGEX.test(e.received_at) || Number.isNaN(Date.parse(e.received_at))) {
    return { valid: false, field: "received_at", message: "must be RFC3339 UTC timestamp" };
  }
  if (typeof e.source !== "string" || e.source.trim().length === 0 || e.source.length > 128) {
    return { valid: false, field: "source", message: "must be non-empty string <= 128 chars" };
  }
  if (typeof e.category !== "string" || e.category.trim().length === 0 || e.category.length > 64) {
    return { valid: false, field: "category", message: "must be non-empty string <= 64 chars" };
  }
  if (typeof e.action !== "string" || e.action.trim().length === 0 || e.action.length > 64) {
    return { valid: false, field: "action", message: "must be non-empty string <= 64 chars" };
  }
  if (typeof e.outcome !== "string" || !VALID_OUTCOMES.has(e.outcome)) {
    return { valid: false, field: "outcome", message: "must be success, failure, or unknown" };
  }
  if (e.severity !== undefined && (typeof e.severity !== "string" || !VALID_SEVERITIES.has(e.severity))) {
    return { valid: false, field: "severity", message: "must be info, low, medium, high, or critical" };
  }
  if (typeof e.raw_ref !== "string" || !UUID_REGEX.test(e.raw_ref)) {
    return { valid: false, field: "raw_ref", message: "must be a valid UUID" };
  }
  if (typeof e.parser_version !== "string" || e.parser_version.trim().length === 0 || e.parser_version.length > 32) {
    return { valid: false, field: "parser_version", message: "must be non-empty string <= 32 chars" };
  }

  return { valid: true };
}

export function getDemoFixtureBundle(): FixtureBundle {
  const bundle = demoFixtureJson as FixtureBundle;
  return bundle;
}
