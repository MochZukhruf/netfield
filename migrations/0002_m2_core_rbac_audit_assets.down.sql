-- Rollback Migration 0002: M2 Core Platform RBAC, RLS, Enrollment Tokens, and RPCs.

DROP FUNCTION IF EXISTS public.aegis_revoke_agent(uuid, text);
DROP FUNCTION IF EXISTS public.aegis_redeem_enrollment_token(text, text, text, text, text, text, text);
DROP FUNCTION IF EXISTS public.aegis_upsert_asset(text, text, text, text, text, jsonb, jsonb);
DROP FUNCTION IF EXISTS public.aegis_update_user_access(uuid, text, boolean, boolean);
DROP FUNCTION IF EXISTS public.aegis_record_audit(text, text, text, text, jsonb);
DROP FUNCTION IF EXISTS public.aegis_sync_and_bootstrap_user(text, boolean);
DROP FUNCTION IF EXISTS public.aegis_get_my_profile();
DROP FUNCTION IF EXISTS public.aegis_bootstrap_status();

DROP TABLE IF EXISTS public.asset_software_snapshots CASCADE;
DROP TABLE IF EXISTS public.agent_enrollment_tokens CASCADE;
DROP TABLE IF EXISTS public.user_permissions CASCADE;

DROP SCHEMA IF EXISTS aegis_auth CASCADE;
