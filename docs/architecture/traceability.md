# AEGIS Requirement Traceability Matrix

Last updated: 2026-12-03 (M0 Foundation, M1 Spatial Prototype, M2 Core Platform, and M3 SIEM Pipeline)

## Sprint 1 Backlog (`AEG-001` .. `AEG-008` — M0 & M1)

| Issue | Requirements | Implementation Artifacts | Verification Status |
|---|---|---|---|
| **AEG-001** | M0, FR-01 partial | `go.mod`, `cmd/server`, `cmd/agent`, `apps/web`, `README.md`, `Makefile`, `.github/workflows/ci.yml` | Web lint/typecheck/test/build verified locally; Go CI workflow configured (**local Go runtime not installed on host — Go test execution pending local Go install or CI run**) |
| **AEG-002** | M0, SEC-01, NFR-05 | `deploy/compose/docker-compose.yml`, `deploy/compose/.env.example`, `migrations/0001_initial_schema.up.sql`, `migrations/0001_initial_schema.down.sql` | Compose config uses `127.0.0.1:5432` loopback binding and memory caps; migration `0001` applied to Supabase Postgres 17 (**Docker daemon stopped on host — local `docker compose up` pending**) |
| **AEG-003** | UI-01 | `apps/web/src/styles/tokens/tokens.css`, `apps/web/src/app/globals.css`, `apps/web/src/components/security/AppShell.tsx` | Verified via unit tests + production build |
| **AEG-004** | UI-02, UI-06, UI-07 | `apps/web/src/components/spatial/motionMath.ts`, `MotionController.ts`, `PointerSource.ts`, `SpatialStage.tsx`, `DepthLayer.tsx` | Verified via Vitest unit tests (pointer normalization, leave reset, exponential smoothing, CSS transform vars) |
| **AEG-005** | UI-03, UI-04, UI-05, UI-09, UI-13 | `apps/web/src/components/spatial/OrientationSource.ts`, `CalibrationStore.ts`, `InputArbiter.ts`, `MotionSettings.tsx` | Simulated orientation math, calibration, permission denial, mode switch, reduced-motion, local-only verified in Vitest; **Physical iPad Safari/PWA hardware test: PENDING HARDWARE GATE** |
| **AEG-006** | UI-08, UI-10 | `apps/web/src/components/spatial/FlatWorkspace.tsx`, `ScreenSpaceOverlay.tsx`, `apps/web/src/features/events/EventLogWorkspace.tsx` | Verified via Vitest (keyboard row navigation, screen-space overlay isolation, rAF pause on `document.hidden`, cleanup on unmount) |
| **AEG-007** | M0, SEC-04 | `fixtures/synthetic/demo_events_v0.1.json`, `fixtures/synthetic/invalid_events_v0.1.json`, `contracts/openapi/aegis-v1.yaml`, `contracts/proto/aegis_agent_v1.proto`, `internal/ingest/schema`, `internal/ingest/api`, `apps/web/src/lib/eventSchema.ts` | TS contract & negative fixture tests executed and passing; Go contract tests written in `internal/ingest/...` (pending local Go toolchain/CI) |
| **AEG-008** | SEC-01..SEC-04 | `docs/threat-model/dfd-stride-attack-trees.md` | Trust boundaries, STRIDE matrix, and 5 attack trees documented |

## M2 Core Platform (`FR-01`, `FR-08`, `SEC-01..06`, `US-01`, `ADR-0003`)

| Scope | Requirements | Implementation Artifacts | Verification Status |
|---|---|---|---|
| **M2 Architecture & Migrations** | `FR-01`, `FR-08`, `SEC-03`, `SEC-06` | `docs/adr/ADR-0003-hybrid-vercel-supabase-api.md`, `migrations/0002_m2_core_rbac_audit_assets.up.sql`, `migrations/0003_m2_harden_rpc_security_invoker.up.sql` | Applied to Supabase Postgres 17 (`wzymqmivuefuhijozsja`); `get_advisors(security)` = **0 lints**, `anon` public table grants = **0**, `role_permissions` = **27** (`implicit_response_approvers = 0`) |
| **Auth, Sessions & RBAC** | `FR-01`, `SEC-02`, `SEC-03` | `apps/web/src/middleware.ts`, `apps/web/src/lib/security/rbac.ts`, `apiHelpers.ts`, `/api/v1/auth/{status,login,signup,logout,me}`, `/api/v1/users`, `/api/v1/users/[id]/roles`, `apps/web/src/app/login/page.tsx` | Vitest RBAC negative matrix, CSRF same-origin, rate-limit tests passing; live `/api/v1/auth/me` fail-closed `401` verified on Vercel |
| **Append-Only Audit Trail** | `FR-01`, `SEC-06` | `public.audit_entries` + `trg_audit_entries_no_update`, `aegis_auth.record_audit`, `/api/v1/audit`, `SettingsWorkspace.tsx` | Live PostgreSQL tamper test confirmed `UPDATE` and `DELETE` both rejected by `prevent_audit_mutation()`; restricted to `audit:read` |
| **Asset Roster & Enrollment Tokens** | `FR-08`, `US-01`, `SEC-04` | `/api/v1/assets`, `/api/v1/assets/[id]`, `/api/v1/agents`, `/api/v1/agents/[id]/revoke`, `/api/v1/agents/enrollment-tokens`, `/api/v1/agents/enroll`, `AssetsWorkspace.tsx`, `SettingsWorkspace.tsx` | Stable `asset_id` across hostname renames via `asset_identifiers`, deterministic `online`/`stale`/`offline`/`unknown` freshness, single-use SHA-256 hashed expiring/revocable tokens verified in Vitest |

## M3 SIEM Pipeline (`FR-02`, `FR-03`, `NFR-04`, `NFR-08`, `US-02`)

| Scope | Requirements | Implementation Artifacts | Verification Status |
|---|---|---|---|
| **M3 SIEM Schema & Privileged RPCs** | `FR-02`, `FR-03`, `NFR-04`, `NFR-08` | `migrations/0004_m3_siem_pipeline_and_retention.up.sql`, `migrations/0004_m3_siem_pipeline_and_retention.down.sql`, `agent_credentials.credential_secret_hash`, `agent_source_checkpoints`, `raw_events.purged_at`, `normalized_events.{hostname,purged_at}` | Applied to Supabase Postgres 17 (`wzymqmivuefuhijozsja`); `get_advisors(security)` = **0 lints** across all 25 tables & 13 RPCs; `anon` grants = **0** |
| **Agent Auth, Heartbeat & Durable Batch Ingest** | `FR-02`, `NFR-04`, `SEC-08` | `apps/web/src/lib/security/tokens.ts` (`generateAgentApiKey`), `/api/v1/agents/enroll` (v2), `/api/v1/agents/heartbeat`, `/api/v1/ingest/batch`, `agent/collectors/windows/aegis-windows-collector.ps1`, `agent/collectors/linux/aegis-linux-collector.mjs`, `agent/README.md` | One-time `aegis_agt_` SHA-256 hashed agent keys, bounded batch (`<=100` records, `<=512 KiB`), logical dedup `(agent_id, source_channel, epoch, source_event_id)`, revoked/expired agent `401` fail-closed verified |
| **Normalizer & Quarantine Isolation** | `FR-03`, `SEC-04` | `apps/web/src/lib/siem/normalizer.ts`, `/api/v1/events/replay`, `/api/v1/events/quarantine` | Windows Security (`4624/4625/4720/4672/4726`), Windows Sysmon (`1/3/11`), Linux `journald`/auth (`sshd`, `sudo`, `useradd`), clock-skew `>5m` flagging, and non-throwing malformed quarantine verified in `siemPipeline.test.ts` |
| **Bounded Event Search, Audited Raw Access & Retention** | `FR-03`, `NFR-08`, `US-02`, `UI-08` | `/api/v1/events`, `/api/v1/events/[id]/raw`, `/api/v1/events/retention`, `EventLogWorkspace.tsx`, `SettingsWorkspace.tsx`, `contracts/openapi/aegis-v1.yaml` | Keyset cursor pagination, live DB / `DEMO_ONLY` mode separation, audited `events:read_raw` fetch, hold-aware (`retention_hold = TRUE`) dry-run & purge policy, live production fail-closed smoke checks verified |
