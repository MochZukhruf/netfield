-- Rollback Migration 0004: M3 SIEM Pipeline
DROP FUNCTION IF EXISTS public.aegis_run_siem_retention(integer, boolean);
DROP FUNCTION IF EXISTS public.aegis_replay_lab_fixtures(jsonb);
DROP FUNCTION IF EXISTS public.aegis_ingest_agent_batch(text, bigint, jsonb);
DROP FUNCTION IF EXISTS public.aegis_record_agent_heartbeat(text, bigint, text, text, text, jsonb);
DROP FUNCTION IF EXISTS public.aegis_redeem_enrollment_token_v2(text, text, text, text, text, text, text, text);

DROP FUNCTION IF EXISTS aegis_auth.run_siem_retention(integer, boolean);
DROP FUNCTION IF EXISTS aegis_auth.replay_lab_fixtures(jsonb);
DROP FUNCTION IF EXISTS aegis_auth.ingest_agent_batch(text, bigint, jsonb);
DROP FUNCTION IF EXISTS aegis_auth.persist_normalized_batch(uuid, uuid, jsonb);
DROP FUNCTION IF EXISTS aegis_auth.record_agent_heartbeat(text, bigint, text, text, text, jsonb);
DROP FUNCTION IF EXISTS aegis_auth.redeem_enrollment_token_v2(text, text, text, text, text, text, text, text);

DROP TABLE IF EXISTS public.agent_source_checkpoints CASCADE;
