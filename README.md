# AEGIS — Unified Security Operations Platform

> **Status:** Early Development — **M0 Foundation & M1 Spatial Prototype** (`AEG-001`..`AEG-008`).  
> **Notice:** AEGIS is a self-hosted, open-source portfolio project under active construction. It is **not** production-ready and makes **no** claims of compliance, certification, or legal admissibility of evidence. All current telemetry shown in the UI comes strictly from explicitly labeled **synthetic demo fixtures** (`demo_only: true`).

## Overview

AEGIS unifies telemetry ingestion, detection engineering, incident investigation, threat intelligence, evidence custody, and controlled response in a single modular platform, paired with an original Endfield-inspired industrial console featuring an opt-in, local-only spatial motion HUD.

- **Specification (Source of Truth):** [docs/spec/AEGIS-SPEC-v0.1.md](docs/spec/AEGIS-SPEC-v0.1.md)
- **Threat Model (DFD, STRIDE, Attack Trees):** [docs/threat-model/dfd-stride-attack-trees.md](docs/threat-model/dfd-stride-attack-trees.md)
- **ADRs:** [ADR-0001](docs/adr/ADR-0001-modular-monolith-and-postgres-first.md) · [ADR-0002](docs/adr/ADR-0002-spatial-motion-architecture.md)
- **Traceability Matrix:** [docs/architecture/traceability.md](docs/architecture/traceability.md)

## Architecture (MVP Target)

- **Web Console (`apps/web`):** Next.js (App Router) + TypeScript, original industrial design tokens (light/dark), local CSS 3D spatial engine (`Pointer Events` + `DeviceOrientationEvent`), flat analytical tables, screen-space overlays.
- **API & Core (`cmd/server`, `internal/`):** Go modular monolith, REST + OpenAPI 3.1 (`contracts/openapi/aegis-v1.yaml`), gRPC agent contract (`contracts/proto/aegis_agent_v1.proto`).
- **Storage (`migrations/`, `deploy/compose/`):** PostgreSQL 17 bound strictly to loopback (`127.0.0.1:5432`), durable raw/outbox/normalized tables, append-only-by-policy `audit_entries`.

## Quick Start

### 1. Web Console (Node 24+)

```bash
cd apps/web
npm install
npm run dev
```

Open `http://localhost:3000` to explore `/overview` (spatial HUD with live cursor/gyro controls) and `/events` (flat keyboard-navigable log table consuming `fixtures/synthetic/demo_events_v0.1.json`).

### 2. Go API Server (Go 1.24+)

```bash
go test -race -v ./...
go run ./cmd/server
```

Default listener binds to `127.0.0.1:8080`. Key M0 endpoints:
- `GET /api/v1/health`
- `GET /api/v1/events?outcome=failure&limit=20` (demo fixtures labeled `demo_only: true`)
- `POST /api/v1/events/validate` (strict `EventEnvelope v0.1` contract check)
- `GET /api/v1/events/{id}/raw` (fails closed `401` until M2 RBAC/session auth)

### 3. Local Stack via Docker Compose

```bash
cp deploy/compose/.env.example deploy/compose/.env
# Edit POSTGRES_PASSWORD in deploy/compose/.env (never commit .env)
docker compose -f deploy/compose/docker-compose.yml --env-file deploy/compose/.env up -d
```

PostgreSQL is exposed **only** on `127.0.0.1:5432` and memory limits are capped within the `<= 4 GiB` MVP budget (`NFR-05`).

## Verification & Test Commands

| Target | Command |
|---|---|
| Web typecheck | `cd apps/web && npm run typecheck` |
| Web lint | `cd apps/web && npm run lint` |
| Web unit tests | `cd apps/web && npm test` |
| Web build | `cd apps/web && npm run build` |
| Go vet & tests | `go vet ./... && go test -race -v ./...` |
| Go build | `go build ./cmd/server ./cmd/agent` |

## Known Limitations (M0 / M1)

- Live endpoint telemetry collection (`M3`), interactive Argon2id/RBAC authentication (`M2`), detection rule execution (`M4`), and case workflows (`M5`) are not yet implemented.
- **Physical Gyro / iPad Gate:** Hardware `DeviceOrientationEvent` tilt, screen rotation correction, and `requestPermission()` flow are implemented and unit-tested with simulated events, but **real iPad Safari/PWA testing over HTTPS is pending hardware verification**.
- No real containment or remote shell capabilities exist.

## Asset & Map Data Attribution

- **Country Outlines:** Derived from [Natural Earth 1:10m Admin 0 Countries](https://www.naturalearthdata.com/about/terms-of-use/) (Public Domain), with China's administrative outline derived from [WGII](https://github.com/occultskyrong/wgii) / [AMap](https://lbs.amap.com/) (WGS84).
- **Elevation & Bathymetry Contours:** Simplified derivative of NOAA NCEI's [ETOPO 2022 Global Relief Model](https://doi.org/10.25921/fd45-gt74) (CC0-1.0).
- **Typography:** HarmonyOS Sans 1.0 (`apps/web/public/fonts/`), Copyright Huawei Device Co., Ltd., distributed unmodified with `HarmonyOS-Sans-LICENSE.txt`.
- **Watch HUD Visual Assets:** Derived from [EndfieldHUD](https://github.com/DDDuoDuo/EndfieldHUD) (MIT code/curves; extracted *Arknights: Endfield* Watch UI sprites in `apps/web/public/hud-assets/` remain the property of HYPERGRYPH and are excluded from the Apache-2.0 license).

## License

Apache License 2.0 — see [LICENSE](LICENSE). Security disclosure policy in [SECURITY.md](SECURITY.md).
