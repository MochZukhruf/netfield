-- AEGIS Migration 0004: M3 SIEM Pipeline — Agent Credential Hashes, Source Checkpoints,
-- Durable Raw Ingestion + Logical Dedup + Quarantine Outbox, Normalized Search, and Retention.
-- Requirements: FR-02, FR-03, NFR-04, NFR-08, US-02, SEC-03, SEC-04, SEC-06.

-- 1. Schema extensions for M3 agent auth, host search, checkpoints, and retention tombstones
ALTER TABLE public.agent_credentials
    ADD COLUMN IF NOT EXISTS credential_secret_hash CHAR(64) UNIQUE;

ALTER TABLE public.raw_events
    ADD COLUMN IF NOT EXISTS purged_at TIMESTAMPTZ;

ALTER TABLE public.normalized_events
    ADD COLUMN IF NOT EXISTS hostname TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS purged_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS idx_norm_events_hostname_time
    ON public.normalized_events (hostname, observed_at DESC)
    WHERE purged_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_norm_events_active_cursor
    ON public.normalized_events (observed_at DESC, event_id DESC)
    WHERE purged_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_outbox_quarantined
    ON public.ingestion_outbox (created_at DESC)
    WHERE state = 'quarantined';

CREATE TABLE IF NOT EXISTS public.agent_source_checkpoints (
    agent_id            UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
    source_channel      TEXT NOT NULL,
    epoch               BIGINT NOT NULL DEFAULT 0,
    last_source_event_id TEXT NOT NULL,
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (agent_id, source_channel)
);

ALTER TABLE public.agent_source_checkpoints ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.agent_source_checkpoints FROM PUBLIC, anon;
GRANT SELECT ON public.agent_source_checkpoints TO authenticated;

CREATE POLICY "agent_checkpoints_select_perm" ON public.agent_source_checkpoints
    FOR SELECT TO authenticated
    USING (aegis_auth.has_permission('assets:read'));

-- 2. Extend enrollment token redemption to bind hashed agent API credential (US-01 / FR-02)
CREATE OR REPLACE FUNCTION aegis_auth.redeem_enrollment_token_v2(
    p_token_hash TEXT,
    p_hostname TEXT,
    p_os_family TEXT,
    p_os_version TEXT,
    p_machine_id TEXT,
    p_agent_version TEXT,
    p_cert_fingerprint TEXT,
    p_credential_secret_hash TEXT
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_result jsonb;
    v_agent_id UUID;
BEGIN
    IF p_credential_secret_hash IS NULL OR p_credential_secret_hash !~ '^[0-9a-f]{64}$' THEN
        RAISE EXCEPTION 'INVALID_CREDENTIAL_HASH';
    END IF;

    v_result := aegis_auth.redeem_enrollment_token(
        p_token_hash, p_hostname, p_os_family, p_os_version, p_machine_id, p_agent_version, p_cert_fingerprint
    );

    v_agent_id := (v_result->>'agent_id')::uuid;

    UPDATE public.agent_credentials
    SET credential_secret_hash = p_credential_secret_hash
    WHERE agent_id = v_agent_id
      AND cert_fingerprint = p_cert_fingerprint;

    RETURN v_result;
END;
$$;

-- 3. Authenticated agent heartbeat RPC (validates non-revoked, non-expired credential)
CREATE OR REPLACE FUNCTION aegis_auth.record_agent_heartbeat(
    p_secret_hash TEXT,
    p_spool_depth BIGINT DEFAULT 0,
    p_agent_version TEXT DEFAULT NULL,
    p_hostname TEXT DEFAULT NULL,
    p_os_version TEXT DEFAULT NULL,
    p_checkpoints JSONB DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_agent RECORD;
    v_cp JSONB;
BEGIN
    IF p_secret_hash IS NULL OR p_secret_hash !~ '^[0-9a-f]{64}$' THEN
        RAISE EXCEPTION 'INVALID_AGENT_CREDENTIAL';
    END IF;

    SELECT a.id AS agent_id, a.asset_id, a.status AS agent_status, c.revoked_at, c.expires_at
    INTO v_agent
    FROM public.agent_credentials c
    JOIN public.agents a ON a.id = c.agent_id
    WHERE c.credential_secret_hash = p_secret_hash;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'INVALID_AGENT_CREDENTIAL';
    END IF;

    IF v_agent.revoked_at IS NOT NULL OR v_agent.agent_status = 'revoked' THEN
        RAISE EXCEPTION 'AGENT_REVOKED';
    END IF;

    IF v_agent.expires_at <= NOW() THEN
        RAISE EXCEPTION 'AGENT_CREDENTIAL_EXPIRED';
    END IF;

    UPDATE public.agents
    SET status = 'active',
        last_heartbeat_at = NOW(),
        spool_depth = GREATEST(0, COALESCE(p_spool_depth, 0)),
        agent_version = COALESCE(NULLIF(trim(p_agent_version), ''), agent_version)
    WHERE id = v_agent.agent_id;

    UPDATE public.assets
    SET status = 'online',
        last_seen_at = NOW(),
        updated_at = NOW(),
        hostname = COALESCE(NULLIF(trim(p_hostname), ''), hostname),
        os_version = COALESCE(NULLIF(trim(p_os_version), ''), os_version)
    WHERE id = v_agent.asset_id;

    IF p_checkpoints IS NOT NULL AND jsonb_typeof(p_checkpoints) = 'array' THEN
        FOR v_cp IN SELECT * FROM jsonb_array_elements(p_checkpoints)
        LOOP
            IF COALESCE(v_cp->>'source_channel', '') <> '' AND COALESCE(v_cp->>'last_source_event_id', '') <> '' THEN
                INSERT INTO public.agent_source_checkpoints (agent_id, source_channel, epoch, last_source_event_id, updated_at)
                VALUES (
                    v_agent.agent_id,
                    left(v_cp->>'source_channel', 128),
                    COALESCE((v_cp->>'epoch')::bigint, 0),
                    left(v_cp->>'last_source_event_id', 256),
                    NOW()
                )
                ON CONFLICT (agent_id, source_channel) DO UPDATE
                    SET epoch = EXCLUDED.epoch,
                        last_source_event_id = EXCLUDED.last_source_event_id,
                        updated_at = NOW();
            END IF;
        END LOOP;
    END IF;

    RETURN jsonb_build_object(
        'agent_id', v_agent.agent_id,
        'asset_id', v_agent.asset_id,
        'status', 'active',
        'spool_depth', GREATEST(0, COALESCE(p_spool_depth, 0)),
        'server_time_utc', NOW()
    );
END;
$$;

-- 4. Durable SIEM batch ingestion core (raw_events + logical dedup + outbox quarantine + normalized_events)
CREATE OR REPLACE FUNCTION aegis_auth.persist_normalized_batch(
    p_agent_id UUID,
    p_asset_id UUID,
    p_records JSONB
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_rec JSONB;
    v_raw_id UUID;
    v_event_id UUID;
    v_source_channel TEXT;
    v_epoch BIGINT;
    v_source_event_id TEXT;
    v_observed_at TIMESTAMPTZ;
    v_received_at TIMESTAMPTZ := NOW();
    v_raw_bytes BYTEA;
    v_sha256 TEXT;
    v_quarantine_err TEXT;
    v_source_ip INET;
    v_accepted INTEGER := 0;
    v_deduplicated INTEGER := 0;
    v_quarantined INTEGER := 0;
    v_rejected JSONB := '[]'::jsonb;
BEGIN
    IF p_records IS NULL OR jsonb_typeof(p_records) <> 'array' THEN
        RAISE EXCEPTION 'INVALID_BATCH';
    END IF;

    IF jsonb_array_length(p_records) > 100 THEN
        RAISE EXCEPTION 'BATCH_TOO_LARGE';
    END IF;

    FOR v_rec IN SELECT * FROM jsonb_array_elements(p_records)
    LOOP
        v_source_channel := left(COALESCE(NULLIF(trim(v_rec->>'source_channel'), ''), 'unknown'), 128);
        v_epoch := COALESCE((v_rec->>'epoch')::bigint, 0);
        v_source_event_id := left(COALESCE(NULLIF(trim(v_rec->>'source_event_id'), ''), gen_random_uuid()::text), 256);
        v_observed_at := COALESCE((v_rec->>'observed_at')::timestamptz, v_received_at);
        v_raw_bytes := decode(COALESCE(v_rec->>'raw_bytes_b64', ''), 'base64');
        v_sha256 := left(COALESCE(v_rec->>'sha256_hex', repeat('0', 64)), 64);
        v_quarantine_err := NULLIF(trim(COALESCE(v_rec->>'quarantine_error', '')), '');

        v_raw_id := NULL;
        INSERT INTO public.raw_events (
            agent_id, asset_id, source_channel, epoch, source_event_id,
            observed_at, received_at, raw_bytes, sha256_hex, retention_hold
        )
        VALUES (
            p_agent_id, p_asset_id, v_source_channel, v_epoch, v_source_event_id,
            v_observed_at, v_received_at, v_raw_bytes, v_sha256, FALSE
        )
        ON CONFLICT (agent_id, source_channel, epoch, source_event_id) DO NOTHING
        RETURNING id INTO v_raw_id;

        IF v_raw_id IS NULL THEN
            v_deduplicated := v_deduplicated + 1;
            CONTINUE;
        END IF;

        IF v_quarantine_err IS NOT NULL THEN
            INSERT INTO public.ingestion_outbox (raw_event_id, state, attempts, last_error, created_at, processed_at)
            VALUES (v_raw_id, 'quarantined', 1, left(v_quarantine_err, 512), v_received_at, v_received_at);
            v_quarantined := v_quarantined + 1;
            v_rejected := v_rejected || jsonb_build_array(jsonb_build_object(
                'source_event_id', v_source_event_id,
                'raw_ref', v_raw_id,
                'reason', left(v_quarantine_err, 256)
            ));
            CONTINUE;
        END IF;

        v_event_id := COALESCE(NULLIF(v_rec->>'event_id', '')::uuid, gen_random_uuid());
        v_source_ip := NULL;
        IF NULLIF(trim(COALESCE(v_rec->>'source_ip', '')), '') IS NOT NULL THEN
            BEGIN
                v_source_ip := (trim(v_rec->>'source_ip'))::inet;
            EXCEPTION WHEN OTHERS THEN
                v_source_ip := NULL;
            END;
        END IF;

        INSERT INTO public.ingestion_outbox (raw_event_id, state, attempts, created_at, processed_at)
        VALUES (v_raw_id, 'done', 1, v_received_at, v_received_at);

        INSERT INTO public.normalized_events (
            event_id, raw_ref, schema_version, parser_version, agent_id, asset_id, hostname,
            source_event_id, observed_at, received_at, clock_skew_flagged,
            source, category, action, outcome, severity, actor_user, source_ip, envelope
        )
        VALUES (
            v_event_id,
            v_raw_id,
            COALESCE(NULLIF(v_rec->>'schema_version', ''), '0.1'),
            COALESCE(NULLIF(v_rec->>'parser_version', ''), '0.3'),
            p_agent_id,
            p_asset_id,
            left(COALESCE(v_rec->>'hostname', ''), 255),
            v_source_event_id,
            v_observed_at,
            v_received_at,
            COALESCE((v_rec->>'clock_skew_flagged')::boolean, FALSE),
            left(COALESCE(v_rec->>'source', v_source_channel), 128),
            left(COALESCE(v_rec->>'category', 'system'), 64),
            left(COALESCE(v_rec->>'action', 'event'), 64),
            CASE
                WHEN (v_rec->>'outcome') IN ('success', 'failure', 'unknown') THEN (v_rec->>'outcome')
                ELSE 'unknown'
            END,
            CASE
                WHEN (v_rec->>'severity') IN ('info', 'low', 'medium', 'high', 'critical') THEN (v_rec->>'severity')
                ELSE 'info'
            END,
            NULLIF(left(COALESCE(v_rec->>'actor_user', ''), 128), ''),
            v_source_ip,
            COALESCE(v_rec->'envelope', '{}'::jsonb) || jsonb_build_object(
                'event_id', v_event_id,
                'raw_ref', v_raw_id,
                'agent_id', p_agent_id,
                'asset_id', p_asset_id,
                'received_at', to_char(v_received_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')
            )
        );

        INSERT INTO public.agent_source_checkpoints (agent_id, source_channel, epoch, last_source_event_id, updated_at)
        VALUES (p_agent_id, v_source_channel, v_epoch, v_source_event_id, v_received_at)
        ON CONFLICT (agent_id, source_channel) DO UPDATE
            SET epoch = EXCLUDED.epoch,
                last_source_event_id = EXCLUDED.last_source_event_id,
                updated_at = NOW();

        v_accepted := v_accepted + 1;
    END LOOP;

    RETURN jsonb_build_object(
        'accepted', v_accepted,
        'deduplicated', v_deduplicated,
        'quarantined', v_quarantined,
        'rejected_records', v_rejected
    );
END;
$$;

CREATE OR REPLACE FUNCTION aegis_auth.ingest_agent_batch(
    p_secret_hash TEXT,
    p_spool_depth BIGINT,
    p_records JSONB
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_agent RECORD;
    v_res JSONB;
BEGIN
    IF p_secret_hash IS NULL OR p_secret_hash !~ '^[0-9a-f]{64}$' THEN
        RAISE EXCEPTION 'INVALID_AGENT_CREDENTIAL';
    END IF;

    SELECT a.id AS agent_id, a.asset_id, a.status AS agent_status, c.revoked_at, c.expires_at
    INTO v_agent
    FROM public.agent_credentials c
    JOIN public.agents a ON a.id = c.agent_id
    WHERE c.credential_secret_hash = p_secret_hash;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'INVALID_AGENT_CREDENTIAL';
    END IF;

    IF v_agent.revoked_at IS NOT NULL OR v_agent.agent_status = 'revoked' THEN
        RAISE EXCEPTION 'AGENT_REVOKED';
    END IF;

    IF v_agent.expires_at <= NOW() THEN
        RAISE EXCEPTION 'AGENT_CREDENTIAL_EXPIRED';
    END IF;

    v_res := aegis_auth.persist_normalized_batch(v_agent.agent_id, v_agent.asset_id, p_records);

    UPDATE public.agents
    SET status = 'active',
        last_heartbeat_at = NOW(),
        spool_depth = GREATEST(0, COALESCE(p_spool_depth, 0))
    WHERE id = v_agent.agent_id;

    UPDATE public.assets
    SET status = 'online',
        last_seen_at = NOW(),
        updated_at = NOW()
    WHERE id = v_agent.asset_id;

    RETURN v_res || jsonb_build_object(
        'agent_id', v_agent.agent_id,
        'asset_id', v_agent.asset_id
    );
END;
$$;

-- 5. Operator Lab Fixture Replay RPC (requires assets:write; ensures synthetic lab agent/asset and ingests through real pipeline)
CREATE OR REPLACE FUNCTION aegis_auth.replay_lab_fixtures(
    p_records JSONB
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor UUID := auth.uid();
    v_asset_id UUID;
    v_agent_id UUID;
    v_res JSONB;
BEGIN
    IF v_actor IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED';
    END IF;

    IF NOT aegis_auth.has_permission('assets:write') THEN
        PERFORM aegis_auth.record_audit('siem.fixture_replay', 'normalized_events', 'lab-replay', 'deny', jsonb_build_object('reason', 'missing_assets_write'));
        RAISE EXCEPTION 'FORBIDDEN';
    END IF;

    SELECT ai.asset_id INTO v_asset_id
    FROM public.asset_identifiers ai
    WHERE ai.id_type = 'machine_id' AND ai.id_value = 'aegis-lab-replay-sensor';

    IF v_asset_id IS NULL THEN
        INSERT INTO public.assets (hostname, os_family, os_version, status, first_seen_at, last_seen_at, updated_at, metadata)
        VALUES ('lab-win-01.internal', 'windows', 'Windows 11 Lab (Synthetic Replay)', 'online', NOW(), NOW(), NOW(), jsonb_build_object('demo_only', true))
        RETURNING id INTO v_asset_id;

        INSERT INTO public.asset_identifiers (asset_id, id_type, id_value)
        VALUES (v_asset_id, 'machine_id', 'aegis-lab-replay-sensor')
        ON CONFLICT (id_type, id_value) DO NOTHING;
    ELSE
        UPDATE public.assets SET status = 'online', last_seen_at = NOW(), updated_at = NOW() WHERE id = v_asset_id;
    END IF;

    SELECT id INTO v_agent_id
    FROM public.agents
    WHERE asset_id = v_asset_id AND status <> 'revoked'
    ORDER BY enrolled_at DESC
    LIMIT 1;

    IF v_agent_id IS NULL THEN
        INSERT INTO public.agents (asset_id, agent_version, status, last_heartbeat_at, spool_depth, enrolled_at)
        VALUES (v_asset_id, '0.3.0-lab-replay', 'active', NOW(), 0, NOW())
        RETURNING id INTO v_agent_id;
    ELSE
        UPDATE public.agents SET status = 'active', last_heartbeat_at = NOW(), spool_depth = 0 WHERE id = v_agent_id;
    END IF;

    v_res := aegis_auth.persist_normalized_batch(v_agent_id, v_asset_id, p_records);

    PERFORM aegis_auth.record_audit(
        'siem.fixture_replay',
        'normalized_events',
        v_agent_id::text,
        'allow',
        v_res || jsonb_build_object('demo_only', true)
    );

    RETURN v_res || jsonb_build_object('agent_id', v_agent_id, 'asset_id', v_asset_id);
END;
$$;

-- 6. Retention dry-run & execution RPC (NFR-08: excludes retention_hold = TRUE; clears raw_bytes & marks purged_at)
CREATE OR REPLACE FUNCTION aegis_auth.run_siem_retention(
    p_retention_days INTEGER DEFAULT 7,
    p_dry_run BOOLEAN DEFAULT TRUE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor UUID := auth.uid();
    v_cutoff TIMESTAMPTZ;
    v_eligible_raw INTEGER := 0;
    v_held_raw INTEGER := 0;
    v_purged_raw INTEGER := 0;
    v_purged_norm INTEGER := 0;
BEGIN
    IF v_actor IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED';
    END IF;

    IF NOT aegis_auth.has_permission('users:manage') THEN
        PERFORM aegis_auth.record_audit('siem.retention', 'raw_events', 'policy', 'deny', jsonb_build_object('reason', 'missing_users_manage'));
        RAISE EXCEPTION 'FORBIDDEN';
    END IF;

    IF p_retention_days < 1 OR p_retention_days > 3650 THEN
        RAISE EXCEPTION 'INVALID_RETENTION_DAYS';
    END IF;

    v_cutoff := NOW() - make_interval(days => p_retention_days);

    SELECT count(*) INTO v_eligible_raw
    FROM public.raw_events
    WHERE received_at < v_cutoff
      AND retention_hold = FALSE
      AND purged_at IS NULL;

    SELECT count(*) INTO v_held_raw
    FROM public.raw_events
    WHERE received_at < v_cutoff
      AND retention_hold = TRUE
      AND purged_at IS NULL;

    IF NOT p_dry_run THEN
        UPDATE public.normalized_events ne
        SET purged_at = NOW()
        FROM public.raw_events re
        WHERE ne.raw_ref = re.id
          AND re.received_at < v_cutoff
          AND re.retention_hold = FALSE
          AND re.purged_at IS NULL
          AND ne.purged_at IS NULL;
        GET DIAGNOSTICS v_purged_norm = ROW_COUNT;

        UPDATE public.raw_events
        SET raw_bytes = ''::bytea,
            purged_at = NOW()
        WHERE received_at < v_cutoff
          AND retention_hold = FALSE
          AND purged_at IS NULL;
        GET DIAGNOSTICS v_purged_raw = ROW_COUNT;
    END IF;

    PERFORM aegis_auth.record_audit(
        CASE WHEN p_dry_run THEN 'siem.retention_dry_run' ELSE 'siem.retention_purge' END,
        'raw_events',
        'policy',
        'allow',
        jsonb_build_object(
            'retention_days', p_retention_days,
            'cutoff_utc', v_cutoff,
            'dry_run', p_dry_run,
            'eligible_raw', v_eligible_raw,
            'held_excluded', v_held_raw,
            'purged_raw', v_purged_raw,
            'purged_normalized', v_purged_norm
        )
    );

    RETURN jsonb_build_object(
        'dry_run', p_dry_run,
        'retention_days', p_retention_days,
        'cutoff_utc', v_cutoff,
        'eligible_raw', v_eligible_raw,
        'held_excluded', v_held_raw,
        'purged_raw', v_purged_raw,
        'purged_normalized', v_purged_norm
    );
END;
$$;

-- Lock down aegis_auth helpers strictly
REVOKE ALL ON FUNCTION aegis_auth.persist_normalized_batch(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION aegis_auth.redeem_enrollment_token_v2(text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION aegis_auth.redeem_enrollment_token_v2(text, text, text, text, text, text, text, text) TO anon, authenticated;
REVOKE ALL ON FUNCTION aegis_auth.record_agent_heartbeat(text, bigint, text, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION aegis_auth.record_agent_heartbeat(text, bigint, text, text, text, jsonb) TO anon, authenticated;
REVOKE ALL ON FUNCTION aegis_auth.ingest_agent_batch(text, bigint, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION aegis_auth.ingest_agent_batch(text, bigint, jsonb) TO anon, authenticated;
REVOKE ALL ON FUNCTION aegis_auth.replay_lab_fixtures(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION aegis_auth.replay_lab_fixtures(jsonb) TO authenticated;
REVOKE ALL ON FUNCTION aegis_auth.run_siem_retention(integer, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION aegis_auth.run_siem_retention(integer, boolean) TO authenticated;

-- 7. Public SECURITY INVOKER RPC wrappers (0 Security Advisor warnings)
CREATE OR REPLACE FUNCTION public.aegis_redeem_enrollment_token_v2(
    p_token_hash TEXT,
    p_hostname TEXT,
    p_os_family TEXT,
    p_os_version TEXT,
    p_machine_id TEXT,
    p_agent_version TEXT,
    p_cert_fingerprint TEXT,
    p_credential_secret_hash TEXT
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT aegis_auth.redeem_enrollment_token_v2(
        p_token_hash, p_hostname, p_os_family, p_os_version, p_machine_id, p_agent_version, p_cert_fingerprint, p_credential_secret_hash
    );
$$;

CREATE OR REPLACE FUNCTION public.aegis_record_agent_heartbeat(
    p_secret_hash TEXT,
    p_spool_depth BIGINT DEFAULT 0,
    p_agent_version TEXT DEFAULT NULL,
    p_hostname TEXT DEFAULT NULL,
    p_os_version TEXT DEFAULT NULL,
    p_checkpoints JSONB DEFAULT '[]'::jsonb
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT aegis_auth.record_agent_heartbeat(
        p_secret_hash, p_spool_depth, p_agent_version, p_hostname, p_os_version, p_checkpoints
    );
$$;

CREATE OR REPLACE FUNCTION public.aegis_ingest_agent_batch(
    p_secret_hash TEXT,
    p_spool_depth BIGINT,
    p_records JSONB
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT aegis_auth.ingest_agent_batch(p_secret_hash, p_spool_depth, p_records);
$$;

CREATE OR REPLACE FUNCTION public.aegis_replay_lab_fixtures(p_records JSONB)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT aegis_auth.replay_lab_fixtures(p_records);
$$;

CREATE OR REPLACE FUNCTION public.aegis_run_siem_retention(
    p_retention_days INTEGER DEFAULT 7,
    p_dry_run BOOLEAN DEFAULT TRUE
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT aegis_auth.run_siem_retention(p_retention_days, p_dry_run);
$$;

REVOKE ALL ON FUNCTION public.aegis_redeem_enrollment_token_v2(text, text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aegis_redeem_enrollment_token_v2(text, text, text, text, text, text, text, text) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.aegis_record_agent_heartbeat(text, bigint, text, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aegis_record_agent_heartbeat(text, bigint, text, text, text, jsonb) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.aegis_ingest_agent_batch(text, bigint, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aegis_ingest_agent_batch(text, bigint, jsonb) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.aegis_replay_lab_fixtures(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aegis_replay_lab_fixtures(jsonb) TO authenticated;

REVOKE ALL ON FUNCTION public.aegis_run_siem_retention(integer, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aegis_run_siem_retention(integer, boolean) TO authenticated;
