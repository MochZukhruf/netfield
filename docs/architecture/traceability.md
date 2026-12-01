# AEGIS Requirement Traceability Matrix

Last updated: 2026-12-01 (Sprint 1 — M0 Foundation & M1 Spatial Prototype baseline)

## Sprint 1 Backlog (`AEG-001` .. `AEG-008`)

| Issue | Requirements | Implementation Artifacts | Verification Status |
|---|---|---|---|
| **AEG-001** | M0, FR-01 partial | `go.mod`, `cmd/server`, `cmd/agent`, `apps/web`, `README.md`, `Makefile`, `.github/workflows/ci.yml` | Web lint/typecheck/test/build verified locally; Go CI workflow configured (**local Go runtime not installed on host — Go test execution pending local Go install or CI run**) |
| **AEG-002** | M0, SEC-01, NFR-05 | `deploy/compose/docker-compose.yml`, `deploy/compose/.env.example`, `migrations/0001_initial_schema.up.sql`, `migrations/0001_initial_schema.down.sql` | Compose config uses `127.0.0.1:5432` loopback binding and memory caps (**Docker daemon stopped on host — live `docker compose up` verification pending Docker start**) |
| **AEG-003** | UI-01 | `apps/web/src/styles/tokens/tokens.css`, `apps/web/src/app/globals.css`, `apps/web/src/components/security/AppShell.tsx` | Verified via unit tests + production build |
| **AEG-004** | UI-02, UI-06, UI-07 | `apps/web/src/components/spatial/motionMath.ts`, `MotionController.ts`, `PointerSource.ts`, `SpatialStage.tsx`, `DepthLayer.tsx` | Verified via Vitest unit tests (pointer normalization, leave reset, exponential smoothing, CSS transform vars) |
| **AEG-005** | UI-03, UI-04, UI-05, UI-09, UI-13 | `apps/web/src/components/spatial/OrientationSource.ts`, `CalibrationStore.ts`, `InputArbiter.ts`, `MotionSettings.tsx` | Simulated orientation math, calibration, permission denial, mode switch, reduced-motion, local-only verified in Vitest; **Physical iPad Safari/PWA hardware test: PENDING HARDWARE GATE** |
| **AEG-006** | UI-08, UI-10 | `apps/web/src/components/spatial/FlatWorkspace.tsx`, `ScreenSpaceOverlay.tsx`, `apps/web/src/features/events/EventLogWorkspace.tsx` | Verified via Vitest (keyboard row navigation, screen-space overlay isolation, rAF pause on `document.hidden`, cleanup on unmount) |
| **AEG-007** | M0, SEC-04 | `fixtures/synthetic/demo_events_v0.1.json`, `fixtures/synthetic/invalid_events_v0.1.json`, `contracts/openapi/aegis-v1.yaml`, `contracts/proto/aegis_agent_v1.proto`, `internal/ingest/schema`, `internal/ingest/api`, `apps/web/src/lib/eventSchema.ts` | TS contract & negative fixture tests executed and passing; Go contract tests written in `internal/ingest/...` (pending local Go toolchain/CI) |
| **AEG-008** | SEC-01..SEC-04 | `docs/threat-model/dfd-stride-attack-trees.md` | Trust boundaries, STRIDE matrix, and 5 attack trees documented |
