import { createHash, randomUUID } from "node:crypto";
import { validateEventEnvelope, type EventEnvelope, type EventOutcome, type EventSeverity } from "@/lib/eventSchema";

export const PARSER_VERSION = "0.3";
export const CLOCK_SKEW_THRESHOLD_MS = 5 * 60 * 1000; // 5 minutes per AEGIS-SPEC §5

export interface RawIngestRecord {
  source_channel: string;
  epoch?: number;
  source_event_id?: string;
  observed_at?: string;
  hostname?: string;
  os?: string;
  raw_payload?: string | Record<string, unknown>;
  demo_only?: boolean;
}

export interface PreparedDbRecord {
  event_id: string;
  source_channel: string;
  epoch: number;
  source_event_id: string;
  observed_at: string;
  raw_bytes_b64: string;
  sha256_hex: string;
  quarantine_error: string | null;
  schema_version: string;
  parser_version: string;
  hostname: string;
  clock_skew_flagged: boolean;
  source: string;
  category: string;
  action: string;
  outcome: EventOutcome;
  severity: EventSeverity;
  actor_user: string | null;
  source_ip: string | null;
  envelope: Record<string, unknown>;
}

const IPV4_OR_IPV6_REGEX = /^(?:(?:\d{1,3}\.){3}\d{1,3}|[0-9a-fA-F:]{2,45})$/;
const RFC3339_REGEX = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function sha256Hex(buf: Buffer): string {
  return createHash("sha256").update(buf).digest("hex");
}

function sanitizeIp(candidate: unknown): string | null {
  if (typeof candidate !== "string") return null;
  const trimmed = candidate.trim();
  if (!trimmed || trimmed === "-" || trimmed === "::" || !IPV4_OR_IPV6_REGEX.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function parseTimestamp(value: unknown): { iso: string | null; error?: string } {
  if (typeof value !== "string" || !value.trim()) {
    return { iso: null, error: "observed_at is required (RFC3339 UTC)" };
  }
  const trimmed = value.trim();
  if (!RFC3339_REGEX.test(trimmed)) {
    return { iso: null, error: "observed_at must be valid RFC3339 timestamp" };
  }
  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) {
    return { iso: null, error: "observed_at timestamp could not be parsed" };
  }
  return { iso: new Date(parsed).toISOString() };
}

function normalizeWindowsSecurity(
  payload: Record<string, unknown>,
  rawText: string
): {
  category: string;
  action: string;
  outcome: EventOutcome;
  severity: EventSeverity;
  actor: Record<string, string>;
  network: Record<string, unknown>;
  tags: string[];
} {
  const eventId = Number(payload.EventID ?? payload.event_id ?? payload.id ?? 0);
  const user = String(
    payload.TargetUserName ?? payload.SubjectUserName ?? payload.user ?? ""
  ).trim();
  const domain = String(
    payload.TargetDomainName ?? payload.SubjectDomainName ?? payload.domain ?? ""
  ).trim();
  const ip = sanitizeIp(payload.IpAddress ?? payload.source_ip ?? payload.WorkstationIp);

  const actor: Record<string, string> = {};
  if (user) actor.user = user.slice(0, 128);
  if (domain) actor.domain = domain.slice(0, 128);

  const network: Record<string, unknown> = {};
  if (ip) network.source_ip = ip;
  if (payload.LogonType === 10 || payload.LogonType === "10") network.dest_port = 3389;

  if (eventId === 4625) {
    return {
      category: "authentication",
      action: "logon",
      outcome: "failure",
      severity: "medium",
      actor,
      network,
      tags: ["windows-4625", "DET-01", "DET-04"]
    };
  }
  if (eventId === 4624) {
    return {
      category: "authentication",
      action: "logon",
      outcome: "success",
      severity: "info",
      actor,
      network,
      tags: ["windows-4624", "DET-04"]
    };
  }
  if (eventId === 4720) {
    return {
      category: "iam",
      action: "account_create",
      outcome: "success",
      severity: "medium",
      actor,
      network,
      tags: ["windows-4720", "DET-03"]
    };
  }
  if (eventId === 4672) {
    return {
      category: "iam",
      action: "special_privileges_assigned",
      outcome: "success",
      severity: "low",
      actor,
      network,
      tags: ["windows-4672"]
    };
  }
  if (eventId === 4726) {
    return {
      category: "iam",
      action: "account_delete",
      outcome: "success",
      severity: "medium",
      actor,
      network,
      tags: ["windows-4726"]
    };
  }

  // Fallback for raw text Security lines (e.g. EventID=4625 ...)
  if (/EventID=4625\b/.test(rawText)) {
    return {
      category: "authentication",
      action: "logon",
      outcome: "failure",
      severity: "medium",
      actor,
      network,
      tags: ["windows-4625", "DET-01"]
    };
  }

  return {
    category: "system",
    action: eventId > 0 ? `windows_event_${eventId}` : "windows_security_event",
    outcome: "unknown",
    severity: "info",
    actor,
    network,
    tags: eventId > 0 ? [`windows-${eventId}`] : ["windows-security"]
  };
}

function normalizeWindowsSysmon(payload: Record<string, unknown>): {
  category: string;
  action: string;
  outcome: EventOutcome;
  severity: EventSeverity;
  actor: Record<string, string>;
  network: Record<string, unknown>;
  tags: string[];
} {
  const eventId = Number(payload.EventID ?? payload.event_id ?? 1);
  const image = String(payload.Image ?? payload.process ?? "").trim();
  const parentImage = String(payload.ParentImage ?? payload.parent_process ?? "").trim();
  const user = String(payload.User ?? payload.user ?? "").trim();
  const cmdLine = String(payload.CommandLine ?? "").trim();
  const srcIp = sanitizeIp(payload.SourceIp ?? payload.source_ip);
  const dstIp = sanitizeIp(payload.DestinationIp ?? payload.dest_ip);
  const dstPort = Number(payload.DestinationPort ?? payload.dest_port ?? 0);

  const actor: Record<string, string> = {};
  if (user) actor.user = user.slice(0, 128);
  if (image) actor.process = image.split(/[\\/]/).pop()?.slice(0, 256) || image.slice(0, 256);
  if (parentImage) {
    actor.parent_process =
      parentImage.split(/[\\/]/).pop()?.slice(0, 256) || parentImage.slice(0, 256);
  }

  const network: Record<string, unknown> = {};
  if (srcIp) network.source_ip = srcIp;
  if (dstIp) network.dest_ip = dstIp;
  if (Number.isInteger(dstPort) && dstPort > 0 && dstPort <= 65535) network.dest_port = dstPort;

  if (eventId === 1) {
    const suspicious = /powershell|encodedcommand|whoami|mimikatz|certutil|aegis-lab-test/i.test(
      `${image} ${cmdLine}`
    );
    return {
      category: "process",
      action: "process_create",
      outcome: "success",
      severity: suspicious ? "high" : "info",
      actor,
      network,
      tags: suspicious ? ["sysmon-1", "DET-02"] : ["sysmon-1"]
    };
  }
  if (eventId === 3) {
    return {
      category: "network",
      action: "network_connect",
      outcome: "success",
      severity: "low",
      actor,
      network,
      tags: ["sysmon-3"]
    };
  }
  if (eventId === 11) {
    return {
      category: "file",
      action: "file_create",
      outcome: "success",
      severity: "low",
      actor,
      network,
      tags: ["sysmon-11"]
    };
  }

  return {
    category: "endpoint",
    action: `sysmon_${eventId}`,
    outcome: "success",
    severity: "info",
    actor,
    network,
    tags: [`sysmon-${eventId}`]
  };
}

function normalizeLinuxAuth(rawText: string, payload: Record<string, unknown>): {
  category: string;
  action: string;
  outcome: EventOutcome;
  severity: EventSeverity;
  actor: Record<string, string>;
  network: Record<string, unknown>;
  tags: string[];
} {
  const message = String(payload.MESSAGE ?? payload.message ?? rawText);
  const actor: Record<string, string> = {};
  const network: Record<string, unknown> = {};

  const failedMatch = message.match(
    /Failed\s+(?:password|publickey)\s+for\s+(?:invalid user\s+)?([^\s]+)\s+from\s+([^\s]+)(?:\s+port\s+(\d+))?/i
  );
  if (failedMatch) {
    actor.user = failedMatch[1].slice(0, 128);
    actor.process = "sshd";
    const ip = sanitizeIp(failedMatch[2]);
    if (ip) network.source_ip = ip;
    network.dest_port = 22;
    return {
      category: "authentication",
      action: "ssh_login",
      outcome: "failure",
      severity: "medium",
      actor,
      network,
      tags: ["linux-journald", "DET-01", "DET-04"]
    };
  }

  const acceptedMatch = message.match(
    /Accepted\s+(?:password|publickey)\s+for\s+([^\s]+)\s+from\s+([^\s]+)/i
  );
  if (acceptedMatch) {
    actor.user = acceptedMatch[1].slice(0, 128);
    actor.process = "sshd";
    const ip = sanitizeIp(acceptedMatch[2]);
    if (ip) network.source_ip = ip;
    network.dest_port = 22;
    return {
      category: "authentication",
      action: "ssh_login",
      outcome: "success",
      severity: "info",
      actor,
      network,
      tags: ["linux-journald", "DET-04"]
    };
  }

  const sudoMatch = message.match(/sudo:\s*([^\s:]+)\s*:/i);
  if (sudoMatch) {
    actor.user = sudoMatch[1].slice(0, 128);
    actor.process = "sudo";
    return {
      category: "iam",
      action: "sudo_exec",
      outcome: /NOT in sudoers|authentication failure/i.test(message) ? "failure" : "success",
      severity: "low",
      actor,
      network,
      tags: ["linux-journald", "sudo"]
    };
  }

  const useraddMatch = message.match(/useradd\[\d+\]:\s*new user:\s*name=([^,\s]+)/i);
  if (useraddMatch) {
    actor.user = useraddMatch[1].slice(0, 128);
    actor.process = "useradd";
    return {
      category: "iam",
      action: "account_create",
      outcome: "success",
      severity: "medium",
      actor,
      network,
      tags: ["linux-journald", "DET-03"]
    };
  }

  return {
    category: "system",
    action: "journald_event",
    outcome: "unknown",
    severity: "info",
    actor,
    network,
    tags: ["linux-journald"]
  };
}

/**
 * Normalizes a single raw ingest record into a durable database record.
 * Never throws on malformed data — instead marks `quarantine_error` so raw bytes are
 * preserved and isolated in `ingestion_outbox (state = 'quarantined')` per FR-03.
 */
export function normalizeIngestRecord(
  input: RawIngestRecord,
  context: {
    defaultHostname?: string;
    defaultOs?: string;
    nowMs?: number;
  } = {}
): PreparedDbRecord {
  const nowMs = context.nowMs ?? Date.now();
  const receivedIso = new Date(nowMs).toISOString();

  const rawChannel =
    typeof input.source_channel === "string" && input.source_channel.trim()
      ? input.source_channel.trim().toLowerCase().slice(0, 128)
      : "unknown";
  const epoch =
    typeof input.epoch === "number" && Number.isInteger(input.epoch) && input.epoch >= 0
      ? input.epoch
      : 0;
  const sourceEventId =
    typeof input.source_event_id === "string" && input.source_event_id.trim()
      ? input.source_event_id.trim().slice(0, 256)
      : "";

  const rawString =
    typeof input.raw_payload === "string"
      ? input.raw_payload
      : JSON.stringify(input.raw_payload ?? input);
  const rawBuffer = Buffer.from(rawString, "utf8");
  const rawBytesB64 = rawBuffer.toString("base64");
  const digest = sha256Hex(rawBuffer);

  const makeQuarantine = (reason: string): PreparedDbRecord => ({
    event_id: randomUUID(),
    source_channel: rawChannel,
    epoch,
    source_event_id: sourceEventId || `quarantine-${digest.slice(0, 16)}`,
    observed_at: receivedIso,
    raw_bytes_b64: rawBytesB64,
    sha256_hex: digest,
    quarantine_error: reason,
    schema_version: "0.1",
    parser_version: PARSER_VERSION,
    hostname: (input.hostname ?? context.defaultHostname ?? "").slice(0, 255),
    clock_skew_flagged: false,
    source: rawChannel,
    category: "quarantined",
    action: "parse_error",
    outcome: "unknown",
    severity: "info",
    actor_user: null,
    source_ip: null,
    envelope: {}
  });

  if (!sourceEventId) {
    return makeQuarantine("source_event_id: must be a non-empty stable source identifier");
  }
  if (rawChannel === "unknown") {
    return makeQuarantine("source_channel: must specify collector channel (e.g. windows.security, windows.sysmon, linux.auth)");
  }

  // Case A: Pre-normalized AEGIS EventEnvelope v0.1 (e.g. lab fixture replay or Go agent)
  if (
    rawChannel === "aegis.envelope" &&
    input.raw_payload &&
    typeof input.raw_payload === "object"
  ) {
    const candidate = input.raw_payload as Partial<EventEnvelope>;
    const verdict = validateEventEnvelope(candidate);
    if (!verdict.valid) {
      return makeQuarantine(`${verdict.field ?? "envelope"}: ${verdict.message ?? "schema validation failed"}`);
    }
    const env = candidate as EventEnvelope;
    const obsMs = Date.parse(env.observed_at);
    const clockSkew = Math.abs(nowMs - obsMs) > CLOCK_SKEW_THRESHOLD_MS;
    const hostname = (env.host?.hostname ?? input.hostname ?? context.defaultHostname ?? "").slice(0, 255);
    const sourceIp = sanitizeIp(env.network?.source_ip);

    return {
      event_id: randomUUID(),
      source_channel: env.source.toLowerCase().slice(0, 128),
      epoch,
      source_event_id: env.source_event_id,
      observed_at: env.observed_at,
      raw_bytes_b64: rawBytesB64,
      sha256_hex: digest,
      quarantine_error: null,
      schema_version: env.schema_version,
      parser_version: PARSER_VERSION,
      hostname,
      clock_skew_flagged: clockSkew,
      source: env.source,
      category: env.category,
      action: env.action,
      outcome: env.outcome,
      severity: env.severity ?? "info",
      actor_user: env.actor?.user ? env.actor.user.slice(0, 128) : null,
      source_ip: sourceIp,
      envelope: {
        ...env,
        parser_version: PARSER_VERSION,
        clock_skew_flagged: clockSkew,
        demo_only: Boolean(input.demo_only ?? env.demo_only)
      }
    };
  }

  // Case B: Raw Windows Security / Windows Sysmon / Linux auth / journald collector events
  const ts = parseTimestamp(input.observed_at);
  if (!ts.iso) {
    return makeQuarantine(`observed_at: ${ts.error}`);
  }

  const payloadObj: Record<string, unknown> =
    input.raw_payload && typeof input.raw_payload === "object"
      ? (input.raw_payload as Record<string, unknown>)
      : {};

  let normalized: {
    category: string;
    action: string;
    outcome: EventOutcome;
    severity: EventSeverity;
    actor: Record<string, string>;
    network: Record<string, unknown>;
    tags: string[];
  };

  if (rawChannel === "windows.security") {
    normalized = normalizeWindowsSecurity(payloadObj, rawString);
  } else if (rawChannel === "windows.sysmon") {
    normalized = normalizeWindowsSysmon(payloadObj);
  } else if (rawChannel === "linux.auth" || rawChannel === "linux.journald") {
    normalized = normalizeLinuxAuth(rawString, payloadObj);
  } else {
    return makeQuarantine(`source_channel: unsupported channel '${rawChannel}'`);
  }

  const obsMs = Date.parse(ts.iso);
  const clockSkew = Math.abs(nowMs - obsMs) > CLOCK_SKEW_THRESHOLD_MS;
  const hostname = (input.hostname ?? context.defaultHostname ?? "unknown-host").slice(0, 255);
  const os = (
    input.os ??
    context.defaultOs ??
    (rawChannel.startsWith("windows") ? "windows" : "linux")
  ).slice(0, 64);

  const eventId = randomUUID();
  const sourceIp = sanitizeIp(normalized.network.source_ip);
  const rawPreview = rawString.slice(0, 512);

  return {
    event_id: eventId,
    source_channel: rawChannel,
    epoch,
    source_event_id: sourceEventId,
    observed_at: ts.iso,
    raw_bytes_b64: rawBytesB64,
    sha256_hex: digest,
    quarantine_error: null,
    schema_version: "0.1",
    parser_version: PARSER_VERSION,
    hostname,
    clock_skew_flagged: clockSkew,
    source: rawChannel,
    category: normalized.category,
    action: normalized.action,
    outcome: normalized.outcome,
    severity: normalized.severity,
    actor_user: normalized.actor.user ?? null,
    source_ip: sourceIp,
    envelope: {
      schema_version: "0.1",
      event_id: eventId,
      source_event_id: sourceEventId,
      observed_at: ts.iso,
      received_at: receivedIso,
      source: rawChannel,
      category: normalized.category,
      action: normalized.action,
      outcome: normalized.outcome,
      severity: normalized.severity,
      host: { hostname, os },
      actor: Object.keys(normalized.actor).length > 0 ? normalized.actor : undefined,
      network: Object.keys(normalized.network).length > 0 ? normalized.network : undefined,
      tags: normalized.tags,
      parser_version: PARSER_VERSION,
      clock_skew_flagged: clockSkew,
      demo_only: Boolean(input.demo_only),
      raw_preview: rawPreview
    }
  };
}

/**
 * Decodes PostgreSQL bytea hex format (`\\x...`) returned by PostgREST into UTF-8 text.
 */
export function decodePostgresBytea(raw: unknown): string {
  if (typeof raw !== "string") return "";
  if (raw.startsWith("\\x") || raw.startsWith("\\X")) {
    try {
      return Buffer.from(raw.slice(2), "hex").toString("utf8");
    } catch {
      return raw;
    }
  }
  return raw;
}
