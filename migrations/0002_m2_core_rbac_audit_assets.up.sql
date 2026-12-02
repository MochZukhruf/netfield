-- AEGIS Migration 0002: M2 Core Platform — RBAC Matrix, Explicit Permissions, Enrollment Tokens,
-- Asset Software Snapshots, Dual-Layer RLS Policies, and Audited SECURITY DEFINER RPCs.
-- Requirements: FR-01, FR-08, SEC-01..SEC-06, US-01, ADR-0003.

-- 1. Harden existing trigger function search_path (prevents mutable search_path advisor warning)
CREATE OR REPLACE FUNCTION public.prevent_audit_mutation() RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    RAISE EXCEPTION 'audit_entries is append-only by policy (SEC-06)';
END;
$$;

-- 2. Extend M2 schema tables & columns (compatible with both Supabase Auth and standalone Go Argon2id)
ALTER TABLE public.users
    ALTER COLUMN password_hash SET DEFAULT '';

ALTER TABLE public.assets
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS public.user_permissions (
    user_id         UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    permission_id   UUID NOT NULL REFERENCES public.permissions(id) ON DELETE CASCADE,
    granted_by      UUID REFERENCES public.users(id) ON DELETE SET NULL,
    granted_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at      TIMESTAMPTZ,
    revoked_by      UUID REFERENCES public.users(id) ON DELETE SET NULL,
    PRIMARY KEY (user_id, permission_id)
);

CREATE TABLE IF NOT EXISTS public.agent_enrollment_tokens (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    token_prefix        TEXT NOT NULL,
    token_hash          CHAR(64) NOT NULL UNIQUE,
    label               TEXT NOT NULL,
    created_by          UUID REFERENCES public.users(id) ON DELETE SET NULL,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at          TIMESTAMPTZ NOT NULL,
    used_at             TIMESTAMPTZ,
    used_by_agent_id    UUID REFERENCES public.agents(id) ON DELETE SET NULL,
    revoked_at          TIMESTAMPTZ,
    revocation_reason   TEXT
);

CREATE INDEX IF NOT EXISTS idx_enrollment_tokens_active
    ON public.agent_enrollment_tokens (expires_at DESC)
    WHERE used_at IS NULL AND revoked_at IS NULL;

CREATE TABLE IF NOT EXISTS public.asset_software_snapshots (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_id        UUID NOT NULL REFERENCES public.assets(id) ON DELETE CASCADE,
    collected_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    package_count   INTEGER NOT NULL DEFAULT 0 CHECK (package_count >= 0),
    packages        JSONB NOT NULL DEFAULT '[]'::jsonb
);

CREATE INDEX IF NOT EXISTS idx_asset_sw_snapshots_asset_time
    ON public.asset_software_snapshots (asset_id, collected_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_entries_action_time
    ON public.audit_entries (action, occurred_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_entries_outcome_time
    ON public.audit_entries (outcome, occurred_at DESC);

-- 3. Seed M2 permissions and baseline Role-Permission Matrix (SEC-03)
-- Note: response:approve is NEVER implicitly assigned to any role; it requires explicit user_permissions grant.
INSERT INTO public.permissions (code, description) VALUES
    ('assets:read', 'View asset inventory, identifiers, software snapshots, and agent health'),
    ('assets:write', 'Register or update managed asset records and software snapshots'),
    ('users:read', 'View platform operator roster and effective role assignments'),
    ('users:manage', 'Assign operator roles, active status, and explicit permissions')
ON CONFLICT (code) DO NOTHING;

WITH matrix(role_name, perm_code) AS (
    VALUES
        -- Administrator: full core platform control (response:approve remains explicit opt-in)
        ('administrator', 'events:read'),
        ('administrator', 'events:read_raw'),
        ('administrator', 'rules:read'),
        ('administrator', 'rules:write'),
        ('administrator', 'findings:triage'),
        ('administrator', 'cases:write'),
        ('administrator', 'assets:read'),
        ('administrator', 'assets:write'),
        ('administrator', 'agents:enroll'),
        ('administrator', 'users:read'),
        ('administrator', 'users:manage'),
        ('administrator', 'audit:read'),
        -- Analyst: search, triage, cases, asset read (no raw logs, no rule writes, no enrollment, no audit, no response:approve)
        ('analyst', 'events:read'),
        ('analyst', 'rules:read'),
        ('analyst', 'findings:triage'),
        ('analyst', 'cases:write'),
        ('analyst', 'assets:read'),
        -- Investigator: deep investigation, raw logs, cases, audit read (no rule writes, no enrollment, no user admin)
        ('investigator', 'events:read'),
        ('investigator', 'events:read_raw'),
        ('investigator', 'rules:read'),
        ('investigator', 'findings:triage'),
        ('investigator', 'cases:write'),
        ('investigator', 'assets:read'),
        ('investigator', 'audit:read'),
        -- Viewer: strictly restricted read-only (no raw logs, no audit, no mutations)
        ('viewer', 'events:read'),
        ('viewer', 'rules:read'),
        ('viewer', 'assets:read')
)
INSERT INTO public.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM matrix m
JOIN public.roles r ON r.name = m.role_name
JOIN public.permissions p ON p.code = m.perm_code
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- 4. Private non-exposed schema for RLS permission helpers (Supabase Security Checklist compliant)
CREATE SCHEMA IF NOT EXISTS aegis_auth;
REVOKE ALL ON SCHEMA aegis_auth FROM PUBLIC;
REVOKE ALL ON SCHEMA aegis_auth FROM anon;
GRANT USAGE ON SCHEMA aegis_auth TO authenticated;

CREATE OR REPLACE FUNCTION aegis_auth.current_user_is_active()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.users u
        WHERE u.id = (SELECT auth.uid())
          AND u.is_active = TRUE
    );
$$;

CREATE OR REPLACE FUNCTION aegis_auth.has_permission(p_code text)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT (SELECT auth.uid()) IS NOT NULL
       AND EXISTS (
            SELECT 1
            FROM public.users u
            WHERE u.id = (SELECT auth.uid())
              AND u.is_active = TRUE
        )
       AND (
            EXISTS (
                SELECT 1
                FROM public.user_roles ur
                JOIN public.role_permissions rp ON rp.role_id = ur.role_id
                JOIN public.permissions p ON p.id = rp.permission_id
                WHERE ur.user_id = (SELECT auth.uid())
                  AND p.code = p_code
            )
            OR EXISTS (
                SELECT 1
                FROM public.user_permissions up
                JOIN public.permissions p ON p.id = up.permission_id
                WHERE up.user_id = (SELECT auth.uid())
                  AND p.code = p_code
            )
       );
$$;

REVOKE ALL ON FUNCTION aegis_auth.current_user_is_active() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION aegis_auth.current_user_is_active() TO authenticated;
REVOKE ALL ON FUNCTION aegis_auth.has_permission(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION aegis_auth.has_permission(text) TO authenticated;

-- 5. Audited RPC functions for Auth Bootstrap, Profile, Audit Writing, RBAC Admin, Asset Upsert, and Agent Enrollment
CREATE OR REPLACE FUNCTION public.aegis_bootstrap_status()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.user_roles ur
        JOIN public.roles r ON r.id = ur.role_id
        JOIN public.users u ON u.id = ur.user_id
        WHERE r.name = 'administrator'
          AND u.is_active = TRUE
    );
$$;

REVOKE ALL ON FUNCTION public.aegis_bootstrap_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aegis_bootstrap_status() TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.aegis_get_my_profile()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_user RECORD;
    v_roles TEXT[];
    v_perms TEXT[];
    v_explicit TEXT[];
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED';
    END IF;

    SELECT id, username, email, is_active, created_at, updated_at
    INTO v_user
    FROM public.users
    WHERE id = v_uid;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    SELECT COALESCE(array_agg(DISTINCT r.name ORDER BY r.name), '{}')
    INTO v_roles
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = v_uid;

    SELECT COALESCE(array_agg(DISTINCT code ORDER BY code), '{}')
    INTO v_perms
    FROM (
        SELECT p.code
        FROM public.user_roles ur
        JOIN public.role_permissions rp ON rp.role_id = ur.role_id
        JOIN public.permissions p ON p.id = rp.permission_id
        WHERE ur.user_id = v_uid
        UNION
        SELECT p.code
        FROM public.user_permissions up
        JOIN public.permissions p ON p.id = up.permission_id
        WHERE up.user_id = v_uid
    ) combined;

    SELECT COALESCE(array_agg(DISTINCT p.code ORDER BY p.code), '{}')
    INTO v_explicit
    FROM public.user_permissions up
    JOIN public.permissions p ON p.id = up.permission_id
    WHERE up.user_id = v_uid;

    RETURN jsonb_build_object(
        'id', v_user.id,
        'username', v_user.username,
        'email', v_user.email,
        'is_active', v_user.is_active,
        'roles', to_jsonb(v_roles),
        'permissions', to_jsonb(v_perms),
        'explicit_permissions', to_jsonb(v_explicit),
        'created_at', v_user.created_at,
        'updated_at', v_user.updated_at
    );
END;
$$;

REVOKE ALL ON FUNCTION public.aegis_get_my_profile() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aegis_get_my_profile() TO authenticated;

CREATE OR REPLACE FUNCTION public.aegis_sync_and_bootstrap_user(
    p_username TEXT DEFAULT NULL,
    p_request_admin BOOLEAN DEFAULT FALSE
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_email TEXT;
    v_clean_username TEXT;
    v_is_active BOOLEAN;
    v_admin_role_id UUID;
    v_viewer_role_id UUID;
    v_admin_count INTEGER;
    v_user_role_count INTEGER;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED';
    END IF;

    SELECT lower(email) INTO v_email FROM auth.users WHERE id = v_uid;
    IF v_email IS NULL OR v_email = '' THEN
        RAISE EXCEPTION 'AUTH_USER_NOT_FOUND';
    END IF;

    v_clean_username := NULLIF(regexp_replace(lower(COALESCE(p_username, '')), '[^a-z0-9._-]', '', 'g'), '');
    IF v_clean_username IS NULL THEN
        v_clean_username := regexp_replace(split_part(v_email, '@', 1), '[^a-z0-9._-]', '', 'g');
    END IF;
    IF length(v_clean_username) < 2 THEN
        v_clean_username := 'operator-' || left(replace(v_uid::text, '-', ''), 8);
    END IF;

    -- Ensure username uniqueness if another account already took the preferred handle
    IF EXISTS (SELECT 1 FROM public.users WHERE username = v_clean_username AND id <> v_uid) THEN
        v_clean_username := left(v_clean_username, 24) || '-' || left(replace(v_uid::text, '-', ''), 6);
    END IF;

    INSERT INTO public.users (id, username, email, password_hash, is_active)
    VALUES (v_uid, v_clean_username, v_email, '', TRUE)
    ON CONFLICT (id) DO UPDATE
        SET email = EXCLUDED.email,
            updated_at = NOW();

    SELECT is_active INTO v_is_active FROM public.users WHERE id = v_uid;
    IF NOT v_is_active THEN
        INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
        VALUES ('user', v_uid::text, 'auth.login', 'session', v_uid::text, 'deny', jsonb_build_object('reason', 'account_disabled'));
        RAISE EXCEPTION 'ACCOUNT_DISABLED';
    END IF;

    -- Lock administrator role row to eliminate race conditions during first-run bootstrap
    SELECT id INTO v_admin_role_id FROM public.roles WHERE name = 'administrator' FOR UPDATE;
    SELECT id INTO v_viewer_role_id FROM public.roles WHERE name = 'viewer';

    SELECT count(*) INTO v_admin_count
    FROM public.user_roles ur
    JOIN public.users u ON u.id = ur.user_id
    WHERE ur.role_id = v_admin_role_id
      AND u.is_active = TRUE;

    SELECT count(*) INTO v_user_role_count
    FROM public.user_roles
    WHERE user_id = v_uid;

    IF p_request_admin THEN
        IF v_admin_count = 0 THEN
            INSERT INTO public.user_roles (user_id, role_id)
            VALUES (v_uid, v_admin_role_id)
            ON CONFLICT DO NOTHING;

            INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
            VALUES ('user', v_uid::text, 'auth.bootstrap_admin', 'user', v_uid::text, 'allow', jsonb_build_object('username', v_clean_username));
        ELSE
            INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
            VALUES ('user', v_uid::text, 'auth.bootstrap_admin', 'user', v_uid::text, 'deny', jsonb_build_object('reason', 'bootstrap_already_completed'));
            RAISE EXCEPTION 'BOOTSTRAP_LOCKED';
        END IF;
    ELSIF v_user_role_count = 0 THEN
        -- Default least-privilege role for non-bootstrap signups
        INSERT INTO public.user_roles (user_id, role_id)
        VALUES (v_uid, v_viewer_role_id)
        ON CONFLICT DO NOTHING;

        INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
        VALUES ('user', v_uid::text, 'auth.user_provisioned', 'user', v_uid::text, 'allow', jsonb_build_object('assigned_role', 'viewer'));
    END IF;

    RETURN public.aegis_get_my_profile();
END;
$$;

REVOKE ALL ON FUNCTION public.aegis_sync_and_bootstrap_user(text, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aegis_sync_and_bootstrap_user(text, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.aegis_record_audit(
    p_action TEXT,
    p_resource_type TEXT,
    p_resource_id TEXT,
    p_outcome TEXT,
    p_details JSONB DEFAULT '{}'::jsonb
)
RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_audit_id BIGINT;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED';
    END IF;

    IF p_outcome NOT IN ('allow', 'deny', 'error') THEN
        RAISE EXCEPTION 'INVALID_OUTCOME';
    END IF;

    INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
    VALUES ('user', v_uid::text, left(p_action, 120), left(p_resource_type, 80), left(p_resource_id, 128), p_outcome, COALESCE(p_details, '{}'::jsonb))
    RETURNING id INTO v_audit_id;

    RETURN v_audit_id;
END;
$$;

REVOKE ALL ON FUNCTION public.aegis_record_audit(text, text, text, text, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aegis_record_audit(text, text, text, text, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.aegis_update_user_access(
    p_target_user_id UUID,
    p_role_name TEXT,
    p_is_active BOOLEAN,
    p_response_approver BOOLEAN
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor UUID := auth.uid();
    v_admin_role_id UUID;
    v_new_role_id UUID;
    v_resp_perm_id UUID;
    v_remaining_admins INTEGER;
    v_prev_roles TEXT[];
    v_prev_active BOOLEAN;
BEGIN
    IF v_actor IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED';
    END IF;

    IF NOT aegis_auth.has_permission('users:manage') THEN
        INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
        VALUES ('user', v_actor::text, 'rbac.access_updated', 'user', p_target_user_id::text, 'deny', jsonb_build_object('reason', 'missing_users_manage'));
        RAISE EXCEPTION 'FORBIDDEN';
    END IF;

    SELECT id INTO v_admin_role_id FROM public.roles WHERE name = 'administrator' FOR UPDATE;
    SELECT id INTO v_new_role_id FROM public.roles WHERE name = p_role_name;
    IF v_new_role_id IS NULL THEN
        RAISE EXCEPTION 'INVALID_ROLE';
    END IF;

    SELECT is_active INTO v_prev_active FROM public.users WHERE id = p_target_user_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'USER_NOT_FOUND';
    END IF;

    SELECT COALESCE(array_agg(r.name ORDER BY r.name), '{}')
    INTO v_prev_roles
    FROM public.user_roles ur
    JOIN public.roles r ON r.id = ur.role_id
    WHERE ur.user_id = p_target_user_id;

    -- Prevent removing or disabling the last active administrator
    IF (p_role_name <> 'administrator' OR NOT p_is_active) AND ('administrator' = ANY(v_prev_roles)) THEN
        SELECT count(*) INTO v_remaining_admins
        FROM public.user_roles ur
        JOIN public.users u ON u.id = ur.user_id
        WHERE ur.role_id = v_admin_role_id
          AND u.is_active = TRUE
          AND ur.user_id <> p_target_user_id;

        IF v_remaining_admins = 0 THEN
            INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
            VALUES ('user', v_actor::text, 'rbac.access_updated', 'user', p_target_user_id::text, 'deny', jsonb_build_object('reason', 'last_admin_protected'));
            RAISE EXCEPTION 'LAST_ADMIN_PROTECTED';
        END IF;
    END IF;

    UPDATE public.users
    SET is_active = p_is_active,
        updated_at = NOW()
    WHERE id = p_target_user_id;

    DELETE FROM public.user_roles WHERE user_id = p_target_user_id;
    INSERT INTO public.user_roles (user_id, role_id) VALUES (p_target_user_id, v_new_role_id);

    SELECT id INTO v_resp_perm_id FROM public.permissions WHERE code = 'response:approve';
    IF v_resp_perm_id IS NOT NULL THEN
        IF p_response_approver THEN
            INSERT INTO public.user_permissions (user_id, permission_id, granted_by)
            VALUES (p_target_user_id, v_resp_perm_id, v_actor)
            ON CONFLICT DO NOTHING;
        ELSE
            DELETE FROM public.user_permissions
            WHERE user_id = p_target_user_id AND permission_id = v_resp_perm_id;
        END IF;
    END IF;

    INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
    VALUES (
        'user',
        v_actor::text,
        'rbac.access_updated',
        'user',
        p_target_user_id::text,
        'allow',
        jsonb_build_object(
            'previous_roles', to_jsonb(v_prev_roles),
            'new_role', p_role_name,
            'previous_active', v_prev_active,
            'new_active', p_is_active,
            'response_approver', p_response_approver
        )
    );

    RETURN jsonb_build_object(
        'user_id', p_target_user_id,
        'role', p_role_name,
        'is_active', p_is_active,
        'response_approver', p_response_approver
    );
END;
$$;

REVOKE ALL ON FUNCTION public.aegis_update_user_access(uuid, text, boolean, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aegis_update_user_access(uuid, text, boolean, boolean) TO authenticated;

CREATE OR REPLACE FUNCTION public.aegis_upsert_asset(
    p_hostname TEXT,
    p_os_family TEXT,
    p_os_version TEXT DEFAULT '',
    p_identifier_type TEXT DEFAULT 'machine_id',
    p_identifier_value TEXT DEFAULT NULL,
    p_metadata JSONB DEFAULT '{}'::jsonb,
    p_packages JSONB DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor UUID := auth.uid();
    v_asset_id UUID;
    v_prev_hostname TEXT;
    v_created BOOLEAN := FALSE;
    v_hostname_changed BOOLEAN := FALSE;
    v_pkg_count INTEGER := 0;
BEGIN
    IF v_actor IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED';
    END IF;

    IF NOT aegis_auth.has_permission('assets:write') THEN
        INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
        VALUES ('user', v_actor::text, 'asset.upsert', 'asset', COALESCE(p_identifier_value, p_hostname), 'deny', jsonb_build_object('reason', 'missing_assets_write'));
        RAISE EXCEPTION 'FORBIDDEN';
    END IF;

    IF p_identifier_value IS NOT NULL AND length(trim(p_identifier_value)) > 0 THEN
        SELECT ai.asset_id, a.hostname
        INTO v_asset_id, v_prev_hostname
        FROM public.asset_identifiers ai
        JOIN public.assets a ON a.id = ai.asset_id
        WHERE ai.id_type = p_identifier_type
          AND ai.id_value = trim(p_identifier_value)
        FOR UPDATE OF a;
    END IF;

    IF v_asset_id IS NOT NULL THEN
        v_hostname_changed := (v_prev_hostname IS DISTINCT FROM trim(p_hostname));
        UPDATE public.assets
        SET hostname = trim(p_hostname),
            os_family = trim(p_os_family),
            os_version = COALESCE(trim(p_os_version), ''),
            status = 'online',
            last_seen_at = NOW(),
            updated_at = NOW(),
            metadata = COALESCE(metadata, '{}'::jsonb) || COALESCE(p_metadata, '{}'::jsonb)
                || CASE
                    WHEN v_hostname_changed THEN jsonb_build_object('previous_hostname', v_prev_hostname)
                    ELSE '{}'::jsonb
                   END
        WHERE id = v_asset_id;
    ELSE
        v_created := TRUE;
        INSERT INTO public.assets (hostname, os_family, os_version, status, first_seen_at, last_seen_at, updated_at, metadata)
        VALUES (trim(p_hostname), trim(p_os_family), COALESCE(trim(p_os_version), ''), 'online', NOW(), NOW(), NOW(), COALESCE(p_metadata, '{}'::jsonb))
        RETURNING id INTO v_asset_id;

        IF p_identifier_value IS NOT NULL AND length(trim(p_identifier_value)) > 0 THEN
            INSERT INTO public.asset_identifiers (asset_id, id_type, id_value)
            VALUES (v_asset_id, p_identifier_type, trim(p_identifier_value))
            ON CONFLICT (id_type, id_value) DO NOTHING;
        END IF;
    END IF;

    IF p_packages IS NOT NULL AND jsonb_typeof(p_packages) = 'array' THEN
        v_pkg_count := jsonb_array_length(p_packages);
        INSERT INTO public.asset_software_snapshots (asset_id, collected_at, package_count, packages)
        VALUES (v_asset_id, NOW(), v_pkg_count, p_packages);
    END IF;

    INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
    VALUES (
        'user',
        v_actor::text,
        CASE WHEN v_created THEN 'asset.registered' ELSE 'asset.updated' END,
        'asset',
        v_asset_id::text,
        'allow',
        jsonb_build_object(
            'hostname', trim(p_hostname),
            'previous_hostname', v_prev_hostname,
            'hostname_changed', v_hostname_changed,
            'identifier_type', p_identifier_type,
            'os_family', trim(p_os_family),
            'software_packages', v_pkg_count
        )
    );

    RETURN jsonb_build_object(
        'asset_id', v_asset_id,
        'hostname', trim(p_hostname),
        'created', v_created,
        'hostname_changed', v_hostname_changed,
        'previous_hostname', v_prev_hostname
    );
END;
$$;

REVOKE ALL ON FUNCTION public.aegis_upsert_asset(text, text, text, text, text, jsonb, jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aegis_upsert_asset(text, text, text, text, text, jsonb, jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.aegis_redeem_enrollment_token(
    p_token_hash TEXT,
    p_hostname TEXT,
    p_os_family TEXT,
    p_os_version TEXT,
    p_machine_id TEXT,
    p_agent_version TEXT,
    p_cert_fingerprint TEXT
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_token RECORD;
    v_asset_id UUID;
    v_prev_hostname TEXT;
    v_agent_id UUID;
    v_cred_expires TIMESTAMPTZ := NOW() + INTERVAL '90 days';
BEGIN
    IF p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' THEN
        RAISE EXCEPTION 'INVALID_TOKEN';
    END IF;

    SELECT * INTO v_token
    FROM public.agent_enrollment_tokens
    WHERE token_hash = p_token_hash
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'INVALID_TOKEN';
    END IF;

    IF v_token.revoked_at IS NOT NULL THEN
        INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
        VALUES ('agent', p_machine_id, 'agent.enroll', 'enrollment_token', v_token.id::text, 'deny', jsonb_build_object('reason', 'token_revoked', 'token_prefix', v_token.token_prefix));
        RAISE EXCEPTION 'TOKEN_REVOKED';
    END IF;

    IF v_token.used_at IS NOT NULL THEN
        INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
        VALUES ('agent', p_machine_id, 'agent.enroll', 'enrollment_token', v_token.id::text, 'deny', jsonb_build_object('reason', 'token_already_used', 'token_prefix', v_token.token_prefix));
        RAISE EXCEPTION 'TOKEN_ALREADY_USED';
    END IF;

    IF v_token.expires_at <= NOW() THEN
        INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
        VALUES ('agent', p_machine_id, 'agent.enroll', 'enrollment_token', v_token.id::text, 'deny', jsonb_build_object('reason', 'token_expired', 'token_prefix', v_token.token_prefix));
        RAISE EXCEPTION 'TOKEN_EXPIRED';
    END IF;

    -- Resolve or create stable asset identity via machine_id (FR-08)
    SELECT ai.asset_id, a.hostname
    INTO v_asset_id, v_prev_hostname
    FROM public.asset_identifiers ai
    JOIN public.assets a ON a.id = ai.asset_id
    WHERE ai.id_type = 'machine_id'
      AND ai.id_value = trim(p_machine_id)
    FOR UPDATE OF a;

    IF v_asset_id IS NULL THEN
        INSERT INTO public.assets (hostname, os_family, os_version, status, first_seen_at, last_seen_at, updated_at, metadata)
        VALUES (trim(p_hostname), trim(p_os_family), COALESCE(trim(p_os_version), ''), 'online', NOW(), NOW(), NOW(), jsonb_build_object('enrollment_label', v_token.label))
        RETURNING id INTO v_asset_id;

        INSERT INTO public.asset_identifiers (asset_id, id_type, id_value)
        VALUES (v_asset_id, 'machine_id', trim(p_machine_id))
        ON CONFLICT (id_type, id_value) DO NOTHING;
    ELSE
        UPDATE public.assets
        SET hostname = trim(p_hostname),
            os_family = trim(p_os_family),
            os_version = COALESCE(trim(p_os_version), ''),
            status = 'online',
            last_seen_at = NOW(),
            updated_at = NOW()
        WHERE id = v_asset_id;
    END IF;

    INSERT INTO public.agents (asset_id, agent_version, status, last_heartbeat_at, spool_depth, enrolled_at)
    VALUES (v_asset_id, trim(p_agent_version), 'active', NOW(), 0, NOW())
    RETURNING id INTO v_agent_id;

    INSERT INTO public.agent_credentials (agent_id, cert_fingerprint, issued_at, expires_at)
    VALUES (v_agent_id, p_cert_fingerprint, NOW(), v_cred_expires);

    UPDATE public.agent_enrollment_tokens
    SET used_at = NOW(),
        used_by_agent_id = v_agent_id
    WHERE id = v_token.id;

    INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
    VALUES (
        'agent',
        v_agent_id::text,
        'agent.enrolled',
        'agent',
        v_agent_id::text,
        'allow',
        jsonb_build_object(
            'asset_id', v_asset_id,
            'hostname', trim(p_hostname),
            'token_prefix', v_token.token_prefix,
            'agent_version', trim(p_agent_version)
        )
    );

    RETURN jsonb_build_object(
        'agent_id', v_agent_id,
        'asset_id', v_asset_id,
        'hostname', trim(p_hostname),
        'status', 'active',
        'credential_fingerprint', p_cert_fingerprint,
        'credential_expires_at', v_cred_expires
    );
END;
$$;

REVOKE ALL ON FUNCTION public.aegis_redeem_enrollment_token(text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aegis_redeem_enrollment_token(text, text, text, text, text, text, text) TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.aegis_revoke_agent(
    p_agent_id UUID,
    p_reason TEXT
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_actor UUID := auth.uid();
    v_asset_id UUID;
BEGIN
    IF v_actor IS NULL THEN
        RAISE EXCEPTION 'UNAUTHENTICATED';
    END IF;

    IF NOT aegis_auth.has_permission('agents:enroll') THEN
        INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
        VALUES ('user', v_actor::text, 'agent.revoked', 'agent', p_agent_id::text, 'deny', jsonb_build_object('reason', 'missing_agents_enroll'));
        RAISE EXCEPTION 'FORBIDDEN';
    END IF;

    SELECT asset_id INTO v_asset_id FROM public.agents WHERE id = p_agent_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'AGENT_NOT_FOUND';
    END IF;

    UPDATE public.agents
    SET status = 'revoked'
    WHERE id = p_agent_id;

    UPDATE public.agent_credentials
    SET revoked_at = NOW(),
        revocation_reason = left(trim(p_reason), 256)
    WHERE agent_id = p_agent_id
      AND revoked_at IS NULL;

    INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
    VALUES ('user', v_actor::text, 'agent.revoked', 'agent', p_agent_id::text, 'allow', jsonb_build_object('asset_id', v_asset_id, 'reason', left(trim(p_reason), 256)));

    RETURN jsonb_build_object(
        'agent_id', p_agent_id,
        'status', 'revoked',
        'revoked_at', NOW()
    );
END;
$$;

REVOKE ALL ON FUNCTION public.aegis_revoke_agent(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aegis_revoke_agent(uuid, text) TO authenticated;

-- 6. Strict Table Grants & Row-Level Security Policies on ALL 24 Public Tables
-- Zero grants for anon (fail-closed at Postgres privilege layer before RLS even executes)
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon;

GRANT USAGE ON SCHEMA public TO authenticated;

-- Least-privilege table grants for authenticated role (guarded by RLS policies below)
GRANT SELECT, UPDATE ON public.users TO authenticated;
GRANT SELECT ON public.roles, public.permissions, public.role_permissions TO authenticated;
GRANT SELECT, INSERT, DELETE ON public.user_roles, public.user_permissions TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.user_preferences TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.assets, public.asset_identifiers, public.asset_software_snapshots, public.agents TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.agent_credentials, public.agent_enrollment_tokens TO authenticated;
GRANT SELECT ON public.raw_events, public.ingestion_outbox, public.normalized_events TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.detection_rules, public.rule_versions TO authenticated;
GRANT SELECT, UPDATE ON public.findings TO authenticated;
GRANT SELECT ON public.finding_events TO authenticated;
GRANT SELECT, INSERT, UPDATE ON public.cases, public.case_findings, public.case_notes TO authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.cases_case_number_seq TO authenticated;
GRANT SELECT ON public.audit_entries TO authenticated;

-- Ensure RLS is enabled on all 24 tables (including the 3 new M2 tables)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_identifiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.asset_software_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_enrollment_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.raw_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ingestion_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.normalized_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.detection_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rule_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.findings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finding_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_findings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_entries ENABLE ROW LEVEL SECURITY;

-- Identity & RBAC Policies
DROP POLICY IF EXISTS "users_select_self_or_admin" ON public.users;
CREATE POLICY "users_select_self_or_admin" ON public.users
    FOR SELECT TO authenticated
    USING ((SELECT auth.uid()) = id OR aegis_auth.has_permission('users:read'));

DROP POLICY IF EXISTS "users_update_manage" ON public.users;
CREATE POLICY "users_update_manage" ON public.users
    FOR UPDATE TO authenticated
    USING (aegis_auth.has_permission('users:manage'))
    WITH CHECK (aegis_auth.has_permission('users:manage'));

DROP POLICY IF EXISTS "roles_select_active" ON public.roles;
CREATE POLICY "roles_select_active" ON public.roles
    FOR SELECT TO authenticated
    USING (aegis_auth.current_user_is_active());

DROP POLICY IF EXISTS "permissions_select_active" ON public.permissions;
CREATE POLICY "permissions_select_active" ON public.permissions
    FOR SELECT TO authenticated
    USING (aegis_auth.current_user_is_active());

DROP POLICY IF EXISTS "role_permissions_select_active" ON public.role_permissions;
CREATE POLICY "role_permissions_select_active" ON public.role_permissions
    FOR SELECT TO authenticated
    USING (aegis_auth.current_user_is_active());

DROP POLICY IF EXISTS "user_roles_select_self_or_admin" ON public.user_roles;
CREATE POLICY "user_roles_select_self_or_admin" ON public.user_roles
    FOR SELECT TO authenticated
    USING ((SELECT auth.uid()) = user_id OR aegis_auth.has_permission('users:read'));

DROP POLICY IF EXISTS "user_roles_write_manage" ON public.user_roles;
DROP POLICY IF EXISTS "user_roles_insert_manage" ON public.user_roles;
CREATE POLICY "user_roles_insert_manage" ON public.user_roles
    FOR INSERT TO authenticated
    WITH CHECK (aegis_auth.has_permission('users:manage'));

DROP POLICY IF EXISTS "user_roles_delete_manage" ON public.user_roles;
CREATE POLICY "user_roles_delete_manage" ON public.user_roles
    FOR DELETE TO authenticated
    USING (aegis_auth.has_permission('users:manage'));

DROP POLICY IF EXISTS "user_permissions_select_self_or_admin" ON public.user_permissions;
CREATE POLICY "user_permissions_select_self_or_admin" ON public.user_permissions
    FOR SELECT TO authenticated
    USING ((SELECT auth.uid()) = user_id OR aegis_auth.has_permission('users:read'));

DROP POLICY IF EXISTS "user_permissions_write_manage" ON public.user_permissions;
DROP POLICY IF EXISTS "user_permissions_insert_manage" ON public.user_permissions;
CREATE POLICY "user_permissions_insert_manage" ON public.user_permissions
    FOR INSERT TO authenticated
    WITH CHECK (aegis_auth.has_permission('users:manage'));

DROP POLICY IF EXISTS "user_permissions_delete_manage" ON public.user_permissions;
CREATE POLICY "user_permissions_delete_manage" ON public.user_permissions
    FOR DELETE TO authenticated
    USING (aegis_auth.has_permission('users:manage'));

DROP POLICY IF EXISTS "user_preferences_self_select" ON public.user_preferences;
CREATE POLICY "user_preferences_self_select" ON public.user_preferences
    FOR SELECT TO authenticated
    USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_preferences_self_insert" ON public.user_preferences;
CREATE POLICY "user_preferences_self_insert" ON public.user_preferences
    FOR INSERT TO authenticated
    WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "user_preferences_self_update" ON public.user_preferences;
CREATE POLICY "user_preferences_self_update" ON public.user_preferences
    FOR UPDATE TO authenticated
    USING ((SELECT auth.uid()) = user_id)
    WITH CHECK ((SELECT auth.uid()) = user_id);

-- Assets, Identifiers, Snapshots & Agents Policies
DROP POLICY IF EXISTS "assets_select_perm" ON public.assets;
CREATE POLICY "assets_select_perm" ON public.assets
    FOR SELECT TO authenticated
    USING (aegis_auth.has_permission('assets:read'));

DROP POLICY IF EXISTS "assets_insert_perm" ON public.assets;
CREATE POLICY "assets_insert_perm" ON public.assets
    FOR INSERT TO authenticated
    WITH CHECK (aegis_auth.has_permission('assets:write'));

DROP POLICY IF EXISTS "assets_update_perm" ON public.assets;
CREATE POLICY "assets_update_perm" ON public.assets
    FOR UPDATE TO authenticated
    USING (aegis_auth.has_permission('assets:write'))
    WITH CHECK (aegis_auth.has_permission('assets:write'));

DROP POLICY IF EXISTS "asset_identifiers_select_perm" ON public.asset_identifiers;
CREATE POLICY "asset_identifiers_select_perm" ON public.asset_identifiers
    FOR SELECT TO authenticated
    USING (aegis_auth.has_permission('assets:read'));

DROP POLICY IF EXISTS "asset_identifiers_write_perm" ON public.asset_identifiers;
DROP POLICY IF EXISTS "asset_identifiers_insert_perm" ON public.asset_identifiers;
CREATE POLICY "asset_identifiers_insert_perm" ON public.asset_identifiers
    FOR INSERT TO authenticated
    WITH CHECK (aegis_auth.has_permission('assets:write'));

DROP POLICY IF EXISTS "asset_identifiers_update_perm" ON public.asset_identifiers;
CREATE POLICY "asset_identifiers_update_perm" ON public.asset_identifiers
    FOR UPDATE TO authenticated
    USING (aegis_auth.has_permission('assets:write'))
    WITH CHECK (aegis_auth.has_permission('assets:write'));

DROP POLICY IF EXISTS "asset_sw_snapshots_select_perm" ON public.asset_software_snapshots;
CREATE POLICY "asset_sw_snapshots_select_perm" ON public.asset_software_snapshots
    FOR SELECT TO authenticated
    USING (aegis_auth.has_permission('assets:read'));

DROP POLICY IF EXISTS "asset_sw_snapshots_insert_perm" ON public.asset_software_snapshots;
CREATE POLICY "asset_sw_snapshots_insert_perm" ON public.asset_software_snapshots
    FOR INSERT TO authenticated
    WITH CHECK (aegis_auth.has_permission('assets:write'));

DROP POLICY IF EXISTS "agents_select_perm" ON public.agents;
CREATE POLICY "agents_select_perm" ON public.agents
    FOR SELECT TO authenticated
    USING (aegis_auth.has_permission('assets:read'));

DROP POLICY IF EXISTS "agents_write_enroll_perm" ON public.agents;
CREATE POLICY "agents_write_enroll_perm" ON public.agents
    FOR UPDATE TO authenticated
    USING (aegis_auth.has_permission('agents:enroll'))
    WITH CHECK (aegis_auth.has_permission('agents:enroll'));

DROP POLICY IF EXISTS "agent_credentials_enroll_perm" ON public.agent_credentials;
CREATE POLICY "agent_credentials_enroll_perm" ON public.agent_credentials
    FOR ALL TO authenticated
    USING (aegis_auth.has_permission('agents:enroll'))
    WITH CHECK (aegis_auth.has_permission('agents:enroll'));

DROP POLICY IF EXISTS "enrollment_tokens_enroll_perm" ON public.agent_enrollment_tokens;
CREATE POLICY "enrollment_tokens_enroll_perm" ON public.agent_enrollment_tokens
    FOR ALL TO authenticated
    USING (aegis_auth.has_permission('agents:enroll'))
    WITH CHECK (aegis_auth.has_permission('agents:enroll'));

-- SIEM Events Policies (Raw strictly restricted to events:read_raw)
DROP POLICY IF EXISTS "raw_events_select_restricted" ON public.raw_events;
CREATE POLICY "raw_events_select_restricted" ON public.raw_events
    FOR SELECT TO authenticated
    USING (aegis_auth.has_permission('events:read_raw'));

DROP POLICY IF EXISTS "ingestion_outbox_select_audit" ON public.ingestion_outbox;
CREATE POLICY "ingestion_outbox_select_audit" ON public.ingestion_outbox
    FOR SELECT TO authenticated
    USING (aegis_auth.has_permission('audit:read'));

DROP POLICY IF EXISTS "normalized_events_select_perm" ON public.normalized_events;
CREATE POLICY "normalized_events_select_perm" ON public.normalized_events
    FOR SELECT TO authenticated
    USING (aegis_auth.has_permission('events:read'));

-- Detection Rules & Findings Policies
DROP POLICY IF EXISTS "detection_rules_select_perm" ON public.detection_rules;
CREATE POLICY "detection_rules_select_perm" ON public.detection_rules
    FOR SELECT TO authenticated
    USING (aegis_auth.has_permission('rules:read'));

DROP POLICY IF EXISTS "detection_rules_write_perm" ON public.detection_rules;
DROP POLICY IF EXISTS "detection_rules_insert_perm" ON public.detection_rules;
CREATE POLICY "detection_rules_insert_perm" ON public.detection_rules
    FOR INSERT TO authenticated
    WITH CHECK (aegis_auth.has_permission('rules:write'));

DROP POLICY IF EXISTS "detection_rules_update_perm" ON public.detection_rules;
CREATE POLICY "detection_rules_update_perm" ON public.detection_rules
    FOR UPDATE TO authenticated
    USING (aegis_auth.has_permission('rules:write'))
    WITH CHECK (aegis_auth.has_permission('rules:write'));

DROP POLICY IF EXISTS "rule_versions_select_perm" ON public.rule_versions;
CREATE POLICY "rule_versions_select_perm" ON public.rule_versions
    FOR SELECT TO authenticated
    USING (aegis_auth.has_permission('rules:read'));

DROP POLICY IF EXISTS "rule_versions_write_perm" ON public.rule_versions;
DROP POLICY IF EXISTS "rule_versions_insert_perm" ON public.rule_versions;
CREATE POLICY "rule_versions_insert_perm" ON public.rule_versions
    FOR INSERT TO authenticated
    WITH CHECK (aegis_auth.has_permission('rules:write'));

DROP POLICY IF EXISTS "rule_versions_update_perm" ON public.rule_versions;
CREATE POLICY "rule_versions_update_perm" ON public.rule_versions
    FOR UPDATE TO authenticated
    USING (aegis_auth.has_permission('rules:write'))
    WITH CHECK (aegis_auth.has_permission('rules:write'));

DROP POLICY IF EXISTS "findings_select_perm" ON public.findings;
CREATE POLICY "findings_select_perm" ON public.findings
    FOR SELECT TO authenticated
    USING (aegis_auth.has_permission('events:read'));

DROP POLICY IF EXISTS "findings_update_triage_perm" ON public.findings;
CREATE POLICY "findings_update_triage_perm" ON public.findings
    FOR UPDATE TO authenticated
    USING (aegis_auth.has_permission('findings:triage'))
    WITH CHECK (aegis_auth.has_permission('findings:triage'));

DROP POLICY IF EXISTS "finding_events_select_perm" ON public.finding_events;
CREATE POLICY "finding_events_select_perm" ON public.finding_events
    FOR SELECT TO authenticated
    USING (aegis_auth.has_permission('events:read'));

-- Incident Cases Policies
DROP POLICY IF EXISTS "cases_select_perm" ON public.cases;
CREATE POLICY "cases_select_perm" ON public.cases
    FOR SELECT TO authenticated
    USING (aegis_auth.has_permission('events:read'));

DROP POLICY IF EXISTS "cases_write_perm" ON public.cases;
DROP POLICY IF EXISTS "cases_insert_perm" ON public.cases;
CREATE POLICY "cases_insert_perm" ON public.cases
    FOR INSERT TO authenticated
    WITH CHECK (aegis_auth.has_permission('cases:write'));

DROP POLICY IF EXISTS "cases_update_perm" ON public.cases;
CREATE POLICY "cases_update_perm" ON public.cases
    FOR UPDATE TO authenticated
    USING (aegis_auth.has_permission('cases:write'))
    WITH CHECK (aegis_auth.has_permission('cases:write'));

DROP POLICY IF EXISTS "case_findings_select_perm" ON public.case_findings;
CREATE POLICY "case_findings_select_perm" ON public.case_findings
    FOR SELECT TO authenticated
    USING (aegis_auth.has_permission('events:read'));

DROP POLICY IF EXISTS "case_findings_write_perm" ON public.case_findings;
DROP POLICY IF EXISTS "case_findings_insert_perm" ON public.case_findings;
CREATE POLICY "case_findings_insert_perm" ON public.case_findings
    FOR INSERT TO authenticated
    WITH CHECK (aegis_auth.has_permission('cases:write'));

DROP POLICY IF EXISTS "case_findings_update_perm" ON public.case_findings;
CREATE POLICY "case_findings_update_perm" ON public.case_findings
    FOR UPDATE TO authenticated
    USING (aegis_auth.has_permission('cases:write'))
    WITH CHECK (aegis_auth.has_permission('cases:write'));

DROP POLICY IF EXISTS "case_notes_select_perm" ON public.case_notes;
CREATE POLICY "case_notes_select_perm" ON public.case_notes
    FOR SELECT TO authenticated
    USING (aegis_auth.has_permission('events:read'));

DROP POLICY IF EXISTS "case_notes_write_perm" ON public.case_notes;
DROP POLICY IF EXISTS "case_notes_insert_perm" ON public.case_notes;
CREATE POLICY "case_notes_insert_perm" ON public.case_notes
    FOR INSERT TO authenticated
    WITH CHECK (aegis_auth.has_permission('cases:write'));

DROP POLICY IF EXISTS "case_notes_update_perm" ON public.case_notes;
CREATE POLICY "case_notes_update_perm" ON public.case_notes
    FOR UPDATE TO authenticated
    USING (aegis_auth.has_permission('cases:write'))
    WITH CHECK (aegis_auth.has_permission('cases:write'));

-- Audit Trail Policy (Read restricted to audit:read; writes exclusively through audited SECURITY DEFINER RPCs)
DROP POLICY IF EXISTS "audit_entries_select_perm" ON public.audit_entries;
CREATE POLICY "audit_entries_select_perm" ON public.audit_entries
    FOR SELECT TO authenticated
    USING (aegis_auth.has_permission('audit:read'));
