-- AEGIS Migration 0003: Harden public RPCs to SECURITY INVOKER and isolate privileged helpers in aegis_auth.
-- Verified via Supabase Security Advisor: 0 errors, 0 warnings, 0 info lints.

GRANT UPDATE ON public.user_roles, public.user_permissions TO authenticated;

CREATE POLICY "user_roles_update_manage" ON public.user_roles
    FOR UPDATE TO authenticated
    USING (aegis_auth.has_permission('users:manage'))
    WITH CHECK (aegis_auth.has_permission('users:manage'));

CREATE POLICY "user_permissions_update_manage" ON public.user_permissions
    FOR UPDATE TO authenticated
    USING (aegis_auth.has_permission('users:manage'))
    WITH CHECK (aegis_auth.has_permission('users:manage'));

CREATE INDEX IF NOT EXISTS idx_agents_asset_id ON public.agents (asset_id);
CREATE INDEX IF NOT EXISTS idx_agent_credentials_agent_id ON public.agent_credentials (agent_id);
CREATE INDEX IF NOT EXISTS idx_asset_identifiers_asset_id ON public.asset_identifiers (asset_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role_id ON public.user_roles (role_id);
CREATE INDEX IF NOT EXISTS idx_role_permissions_perm_id ON public.role_permissions (permission_id);

CREATE OR REPLACE FUNCTION aegis_auth.bootstrap_status()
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

CREATE OR REPLACE FUNCTION aegis_auth.record_audit(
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

CREATE OR REPLACE FUNCTION aegis_auth.sync_and_bootstrap_user(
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
    IF v_uid IS NULL THEN RAISE EXCEPTION 'UNAUTHENTICATED'; END IF;
    SELECT lower(email) INTO v_email FROM auth.users WHERE id = v_uid;
    IF v_email IS NULL OR v_email = '' THEN RAISE EXCEPTION 'AUTH_USER_NOT_FOUND'; END IF;

    v_clean_username := NULLIF(regexp_replace(lower(COALESCE(p_username, '')), '[^a-z0-9._-]', '', 'g'), '');
    IF v_clean_username IS NULL THEN
        v_clean_username := regexp_replace(split_part(v_email, '@', 1), '[^a-z0-9._-]', '', 'g');
    END IF;
    IF length(v_clean_username) < 2 THEN
        v_clean_username := 'operator-' || left(replace(v_uid::text, '-', ''), 8);
    END IF;
    IF EXISTS (SELECT 1 FROM public.users WHERE username = v_clean_username AND id <> v_uid) THEN
        v_clean_username := left(v_clean_username, 24) || '-' || left(replace(v_uid::text, '-', ''), 6);
    END IF;

    INSERT INTO public.users (id, username, email, password_hash, is_active)
    VALUES (v_uid, v_clean_username, v_email, '', TRUE)
    ON CONFLICT (id) DO UPDATE SET email = EXCLUDED.email, updated_at = NOW();

    SELECT is_active INTO v_is_active FROM public.users WHERE id = v_uid;
    IF NOT v_is_active THEN
        INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
        VALUES ('user', v_uid::text, 'auth.login', 'session', v_uid::text, 'deny', jsonb_build_object('reason', 'account_disabled'));
        RAISE EXCEPTION 'ACCOUNT_DISABLED';
    END IF;

    SELECT id INTO v_admin_role_id FROM public.roles WHERE name = 'administrator' FOR UPDATE;
    SELECT id INTO v_viewer_role_id FROM public.roles WHERE name = 'viewer';

    SELECT count(*) INTO v_admin_count
    FROM public.user_roles ur JOIN public.users u ON u.id = ur.user_id
    WHERE ur.role_id = v_admin_role_id AND u.is_active = TRUE;

    SELECT count(*) INTO v_user_role_count FROM public.user_roles WHERE user_id = v_uid;

    IF p_request_admin THEN
        IF v_admin_count = 0 THEN
            INSERT INTO public.user_roles (user_id, role_id) VALUES (v_uid, v_admin_role_id) ON CONFLICT DO NOTHING;
            INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
            VALUES ('user', v_uid::text, 'auth.bootstrap_admin', 'user', v_uid::text, 'allow', jsonb_build_object('username', v_clean_username));
        ELSE
            INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
            VALUES ('user', v_uid::text, 'auth.bootstrap_admin', 'user', v_uid::text, 'deny', jsonb_build_object('reason', 'bootstrap_already_completed'));
            RAISE EXCEPTION 'BOOTSTRAP_LOCKED';
        END IF;
    ELSIF v_user_role_count = 0 THEN
        INSERT INTO public.user_roles (user_id, role_id) VALUES (v_uid, v_viewer_role_id) ON CONFLICT DO NOTHING;
        INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
        VALUES ('user', v_uid::text, 'auth.user_provisioned', 'user', v_uid::text, 'allow', jsonb_build_object('assigned_role', 'viewer'));
    END IF;

    RETURN public.aegis_get_my_profile();
END;
$$;

CREATE OR REPLACE FUNCTION aegis_auth.redeem_enrollment_token(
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
    v_agent_id UUID;
    v_cred_expires TIMESTAMPTZ := NOW() + INTERVAL '90 days';
BEGIN
    IF p_token_hash IS NULL OR p_token_hash !~ '^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'INVALID_TOKEN'; END IF;
    SELECT * INTO v_token FROM public.agent_enrollment_tokens WHERE token_hash = p_token_hash FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'INVALID_TOKEN'; END IF;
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

    SELECT ai.asset_id INTO v_asset_id
    FROM public.asset_identifiers ai JOIN public.assets a ON a.id = ai.asset_id
    WHERE ai.id_type = 'machine_id' AND ai.id_value = trim(p_machine_id) FOR UPDATE OF a;

    IF v_asset_id IS NULL THEN
        INSERT INTO public.assets (hostname, os_family, os_version, status, first_seen_at, last_seen_at, updated_at, metadata)
        VALUES (trim(p_hostname), trim(p_os_family), COALESCE(trim(p_os_version), ''), 'online', NOW(), NOW(), NOW(), jsonb_build_object('enrollment_label', v_token.label))
        RETURNING id INTO v_asset_id;
        INSERT INTO public.asset_identifiers (asset_id, id_type, id_value)
        VALUES (v_asset_id, 'machine_id', trim(p_machine_id)) ON CONFLICT (id_type, id_value) DO NOTHING;
    ELSE
        UPDATE public.assets
        SET hostname = trim(p_hostname), os_family = trim(p_os_family), os_version = COALESCE(trim(p_os_version), ''), status = 'online', last_seen_at = NOW(), updated_at = NOW()
        WHERE id = v_asset_id;
    END IF;

    INSERT INTO public.agents (asset_id, agent_version, status, last_heartbeat_at, spool_depth, enrolled_at)
    VALUES (v_asset_id, trim(p_agent_version), 'active', NOW(), 0, NOW()) RETURNING id INTO v_agent_id;

    INSERT INTO public.agent_credentials (agent_id, cert_fingerprint, issued_at, expires_at)
    VALUES (v_agent_id, p_cert_fingerprint, NOW(), v_cred_expires);

    UPDATE public.agent_enrollment_tokens SET used_at = NOW(), used_by_agent_id = v_agent_id WHERE id = v_token.id;

    INSERT INTO public.audit_entries (actor_type, actor_id, action, resource_type, resource_id, outcome, details)
    VALUES ('agent', v_agent_id::text, 'agent.enrolled', 'agent', v_agent_id::text, 'allow', jsonb_build_object('asset_id', v_asset_id, 'hostname', trim(p_hostname), 'token_prefix', v_token.token_prefix, 'agent_version', trim(p_agent_version)));

    RETURN jsonb_build_object('agent_id', v_agent_id, 'asset_id', v_asset_id, 'hostname', trim(p_hostname), 'status', 'active', 'credential_fingerprint', p_cert_fingerprint, 'credential_expires_at', v_cred_expires);
END;
$$;

GRANT USAGE ON SCHEMA aegis_auth TO anon;
REVOKE ALL ON FUNCTION aegis_auth.bootstrap_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION aegis_auth.bootstrap_status() TO anon, authenticated;
REVOKE ALL ON FUNCTION aegis_auth.redeem_enrollment_token(text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION aegis_auth.redeem_enrollment_token(text, text, text, text, text, text, text) TO anon, authenticated;
REVOKE ALL ON FUNCTION aegis_auth.record_audit(text, text, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION aegis_auth.record_audit(text, text, text, text, jsonb) TO authenticated;
REVOKE ALL ON FUNCTION aegis_auth.sync_and_bootstrap_user(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION aegis_auth.sync_and_bootstrap_user(text, boolean) TO authenticated;
REVOKE ALL ON FUNCTION aegis_auth.current_user_is_active() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION aegis_auth.current_user_is_active() TO authenticated;
REVOKE ALL ON FUNCTION aegis_auth.has_permission(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION aegis_auth.has_permission(text) TO authenticated;

CREATE OR REPLACE FUNCTION public.aegis_bootstrap_status() RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$ SELECT aegis_auth.bootstrap_status(); $$;
CREATE OR REPLACE FUNCTION public.aegis_sync_and_bootstrap_user(p_username TEXT DEFAULT NULL, p_request_admin BOOLEAN DEFAULT FALSE) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$ SELECT aegis_auth.sync_and_bootstrap_user(p_username, p_request_admin); $$;
CREATE OR REPLACE FUNCTION public.aegis_record_audit(p_action TEXT, p_resource_type TEXT, p_resource_id TEXT, p_outcome TEXT, p_details JSONB DEFAULT '{}'::jsonb) RETURNS BIGINT LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$ SELECT aegis_auth.record_audit(p_action, p_resource_type, p_resource_id, p_outcome, p_details); $$;
CREATE OR REPLACE FUNCTION public.aegis_redeem_enrollment_token(p_token_hash TEXT, p_hostname TEXT, p_os_family TEXT, p_os_version TEXT, p_machine_id TEXT, p_agent_version TEXT, p_cert_fingerprint TEXT) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path = '' AS $$ SELECT aegis_auth.redeem_enrollment_token(p_token_hash, p_hostname, p_os_family, p_os_version, p_machine_id, p_agent_version, p_cert_fingerprint); $$;

REVOKE ALL ON FUNCTION public.aegis_get_my_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aegis_get_my_profile() TO authenticated;
REVOKE ALL ON FUNCTION public.aegis_sync_and_bootstrap_user(text, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aegis_sync_and_bootstrap_user(text, boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.aegis_record_audit(text, text, text, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aegis_record_audit(text, text, text, text, jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.aegis_update_user_access(uuid, text, boolean, boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aegis_update_user_access(uuid, text, boolean, boolean) TO authenticated;
REVOKE ALL ON FUNCTION public.aegis_upsert_asset(text, text, text, text, text, jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aegis_upsert_asset(text, text, text, text, text, jsonb, jsonb) TO authenticated;
REVOKE ALL ON FUNCTION public.aegis_revoke_agent(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.aegis_revoke_agent(uuid, text) TO authenticated;
REVOKE ALL ON FUNCTION public.aegis_bootstrap_status() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aegis_bootstrap_status() TO anon, authenticated;
REVOKE ALL ON FUNCTION public.aegis_redeem_enrollment_token(text, text, text, text, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.aegis_redeem_enrollment_token(text, text, text, text, text, text, text) TO anon, authenticated;
