-- AEGIS Migration 0001: Core platform, assets, SIEM raw/normalized store, detection, cases, and audit trail.
-- Target: PostgreSQL 17+ (UTC timestamps everywhere; logical dedup via agent/channel/epoch/source_event_id).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Identity, RBAC & User Preferences (FR-01, SEC-02, SEC-03)
CREATE TABLE IF NOT EXISTS users (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username        TEXT NOT NULL UNIQUE,
    email           TEXT NOT NULL UNIQUE,
    password_hash   TEXT NOT NULL,
    is_active       BOOLEAN NOT NULL DEFAULT TRUE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS roles (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name            TEXT NOT NULL UNIQUE,
    description     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS permissions (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code            TEXT NOT NULL UNIQUE,
    description     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS role_permissions (
    role_id         UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_id   UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
    PRIMARY KEY (role_id, permission_id)
);

CREATE TABLE IF NOT EXISTS user_roles (
    user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id         UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    assigned_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE IF NOT EXISTS user_preferences (
    user_id         UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    theme           TEXT NOT NULL DEFAULT 'dark' CHECK (theme IN ('light', 'dark')),
    spatial_mode    TEXT NOT NULL DEFAULT 'auto' CHECK (spatial_mode IN ('auto', 'cursor', 'gyro', 'off')),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Seed baseline roles (deny-by-default; response approver is an explicit permission, never implicit)
INSERT INTO roles (name, description) VALUES
    ('administrator', 'Platform configuration, RBAC, and agent enrollment'),
    ('analyst', 'Event search, alert triage, and incident case management'),
    ('investigator', 'Deep investigation, timeline analysis, and evidence handling'),
    ('viewer', 'Restricted read-only access without raw-log or rule mutations')
ON CONFLICT (name) DO NOTHING;

INSERT INTO permissions (code, description) VALUES
    ('events:read', 'Search normalized security events'),
    ('events:read_raw', 'Read restricted raw telemetry bytes'),
    ('rules:read', 'View detection rules'),
    ('rules:write', 'Create or edit detection rules'),
    ('findings:triage', 'Update finding triage status and rationale'),
    ('cases:write', 'Create, update, and close incident cases'),
    ('agents:enroll', 'Issue and revoke agent enrollment tokens'),
    ('response:approve', 'Explicit permission to approve controlled response actions'),
    ('audit:read', 'Inspect append-only security audit entries')
ON CONFLICT (code) DO NOTHING;

-- 2. Assets & Agents (FR-02, FR-08, SEC-01)
CREATE TABLE IF NOT EXISTS assets (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hostname        TEXT NOT NULL,
    os_family       TEXT NOT NULL,
    os_version      TEXT NOT NULL DEFAULT '',
    status          TEXT NOT NULL DEFAULT 'unknown' CHECK (status IN ('online', 'stale', 'offline', 'unknown')),
    first_seen_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_seen_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metadata        JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE TABLE IF NOT EXISTS asset_identifiers (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_id        UUID NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
    id_type         TEXT NOT NULL,
    id_value        TEXT NOT NULL,
    observed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (id_type, id_value)
);

CREATE TABLE IF NOT EXISTS agents (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_id            UUID NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
    agent_version       TEXT NOT NULL,
    status              TEXT NOT NULL DEFAULT 'enrolled' CHECK (status IN ('enrolled', 'active', 'revoked', 'offline')),
    last_heartbeat_at   TIMESTAMPTZ,
    spool_depth         BIGINT NOT NULL DEFAULT 0,
    enrolled_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agent_credentials (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_id            UUID NOT NULL REFERENCES agents(id) ON DELETE CASCADE,
    cert_fingerprint    TEXT NOT NULL UNIQUE,
    issued_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at          TIMESTAMPTZ NOT NULL,
    revoked_at          TIMESTAMPTZ,
    revocation_reason   TEXT
);

-- 3. Durable SIEM Ingestion, Outbox & Normalized Events (FR-03, NFR-04, NFR-08)
CREATE TABLE IF NOT EXISTS raw_events (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    agent_id            UUID NOT NULL REFERENCES agents(id) ON DELETE RESTRICT,
    asset_id            UUID NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
    source_channel      TEXT NOT NULL,
    epoch               BIGINT NOT NULL DEFAULT 0,
    source_event_id     TEXT NOT NULL,
    observed_at         TIMESTAMPTZ NOT NULL,
    received_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    raw_bytes           BYTEA NOT NULL,
    sha256_hex          CHAR(64) NOT NULL,
    retention_hold      BOOLEAN NOT NULL DEFAULT FALSE,
    UNIQUE (agent_id, source_channel, epoch, source_event_id)
);

CREATE INDEX IF NOT EXISTS idx_raw_events_received_at ON raw_events (received_at DESC);

CREATE TABLE IF NOT EXISTS ingestion_outbox (
    id                  BIGSERIAL PRIMARY KEY,
    raw_event_id        UUID NOT NULL REFERENCES raw_events(id) ON DELETE CASCADE,
    state               TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'processing', 'done', 'quarantined')),
    attempts            INTEGER NOT NULL DEFAULT 0,
    last_error          TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at        TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_outbox_pending ON ingestion_outbox (state, created_at) WHERE state = 'pending';

CREATE TABLE IF NOT EXISTS normalized_events (
    event_id            UUID PRIMARY KEY,
    raw_ref             UUID NOT NULL REFERENCES raw_events(id) ON DELETE RESTRICT,
    schema_version      TEXT NOT NULL,
    parser_version      TEXT NOT NULL,
    agent_id            UUID NOT NULL REFERENCES agents(id) ON DELETE RESTRICT,
    asset_id            UUID NOT NULL REFERENCES assets(id) ON DELETE RESTRICT,
    source_event_id     TEXT NOT NULL,
    observed_at         TIMESTAMPTZ NOT NULL,
    received_at         TIMESTAMPTZ NOT NULL,
    clock_skew_flagged  BOOLEAN NOT NULL DEFAULT FALSE,
    source              TEXT NOT NULL,
    category            TEXT NOT NULL,
    action              TEXT NOT NULL,
    outcome             TEXT NOT NULL CHECK (outcome IN ('success', 'failure', 'unknown')),
    severity            TEXT NOT NULL DEFAULT 'info' CHECK (severity IN ('info', 'low', 'medium', 'high', 'critical')),
    actor_user          TEXT,
    source_ip           INET,
    envelope            JSONB NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_norm_events_observed_at ON normalized_events (observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_norm_events_source_outcome ON normalized_events (source, outcome, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_norm_events_asset_time ON normalized_events (asset_id, observed_at DESC);
CREATE INDEX IF NOT EXISTS idx_norm_events_actor_user ON normalized_events (actor_user) WHERE actor_user IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_norm_events_envelope_gin ON normalized_events USING GIN (envelope jsonb_path_ops);

-- 4. Detection Rules & Findings (FR-04)
CREATE TABLE IF NOT EXISTS detection_rules (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    slug                TEXT NOT NULL UNIQUE,
    title               TEXT NOT NULL,
    status              TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'enabled', 'disabled', 'archived')),
    created_by          UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rule_versions (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_id             UUID NOT NULL REFERENCES detection_rules(id) ON DELETE CASCADE,
    version_number      INTEGER NOT NULL,
    severity            TEXT NOT NULL CHECK (severity IN ('info', 'low', 'medium', 'high', 'critical')),
    dsl_definition      JSONB NOT NULL,
    attack_techniques   TEXT[] NOT NULL DEFAULT '{}',
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (rule_id, version_number)
);

CREATE TABLE IF NOT EXISTS findings (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    rule_version_id     UUID NOT NULL REFERENCES rule_versions(id) ON DELETE RESTRICT,
    asset_id            UUID REFERENCES assets(id) ON DELETE SET NULL,
    title               TEXT NOT NULL,
    severity            TEXT NOT NULL CHECK (severity IN ('info', 'low', 'medium', 'high', 'critical')),
    status              TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'triaging', 'false_positive', 'resolved', 'escalated')),
    match_rationale     TEXT NOT NULL,
    triage_reason       TEXT,
    assigned_to         UUID REFERENCES users(id) ON DELETE SET NULL,
    first_matched_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_matched_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS finding_events (
    finding_id          UUID NOT NULL REFERENCES findings(id) ON DELETE CASCADE,
    event_id            UUID NOT NULL REFERENCES normalized_events(event_id) ON DELETE RESTRICT,
    PRIMARY KEY (finding_id, event_id)
);

-- 5. Incident Cases (FR-07)
CREATE TABLE IF NOT EXISTS cases (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_number         BIGSERIAL UNIQUE,
    title               TEXT NOT NULL,
    severity            TEXT NOT NULL CHECK (severity IN ('info', 'low', 'medium', 'high', 'critical')),
    status              TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'contained', 'closed')),
    closure_reason      TEXT,
    owner_id            UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    closed_at           TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS case_findings (
    case_id             UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    finding_id          UUID NOT NULL REFERENCES findings(id) ON DELETE RESTRICT,
    linked_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (case_id, finding_id)
);

CREATE TABLE IF NOT EXISTS case_notes (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    case_id             UUID NOT NULL REFERENCES cases(id) ON DELETE CASCADE,
    author_id           UUID REFERENCES users(id) ON DELETE SET NULL,
    body                TEXT NOT NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Append-Only-By-Policy Security Audit Log (FR-01, SEC-06)
CREATE TABLE IF NOT EXISTS audit_entries (
    id                  BIGSERIAL PRIMARY KEY,
    occurred_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    actor_type          TEXT NOT NULL CHECK (actor_type IN ('user', 'agent', 'system')),
    actor_id            TEXT NOT NULL,
    action              TEXT NOT NULL,
    resource_type       TEXT NOT NULL,
    resource_id         TEXT NOT NULL,
    outcome             TEXT NOT NULL CHECK (outcome IN ('allow', 'deny', 'error')),
    details             JSONB NOT NULL DEFAULT '{}'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_audit_entries_time ON audit_entries (occurred_at DESC);

CREATE OR REPLACE FUNCTION prevent_audit_mutation() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'audit_entries is append-only by policy (SEC-06)';
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_entries_no_update ON audit_entries;
CREATE TRIGGER trg_audit_entries_no_update
    BEFORE UPDATE OR DELETE ON audit_entries
    FOR EACH ROW EXECUTE FUNCTION prevent_audit_mutation();
