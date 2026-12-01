-- Rollback for Migration 0001
DROP TRIGGER IF EXISTS trg_audit_entries_no_update ON audit_entries;
DROP FUNCTION IF EXISTS prevent_audit_mutation();

DROP TABLE IF EXISTS audit_entries;
DROP TABLE IF EXISTS case_notes;
DROP TABLE IF EXISTS case_findings;
DROP TABLE IF EXISTS cases;
DROP TABLE IF EXISTS finding_events;
DROP TABLE IF EXISTS findings;
DROP TABLE IF EXISTS rule_versions;
DROP TABLE IF EXISTS detection_rules;
DROP TABLE IF EXISTS normalized_events;
DROP TABLE IF EXISTS ingestion_outbox;
DROP TABLE IF EXISTS raw_events;
DROP TABLE IF EXISTS agent_credentials;
DROP TABLE IF EXISTS agents;
DROP TABLE IF EXISTS asset_identifiers;
DROP TABLE IF EXISTS assets;
DROP TABLE IF EXISTS user_preferences;
DROP TABLE IF EXISTS user_roles;
DROP TABLE IF EXISTS role_permissions;
DROP TABLE IF EXISTS permissions;
DROP TABLE IF EXISTS roles;
DROP TABLE IF EXISTS users;
