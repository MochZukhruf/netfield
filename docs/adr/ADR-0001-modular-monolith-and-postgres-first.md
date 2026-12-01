# ADR-0001: Modular Monolith & PostgreSQL-First Storage

- **Status:** Accepted (M0 baseline)
- **Date:** 2026-12-01
- **Requirements:** Section 4, `FR-03`, `NFR-01`..`NFR-05`

## Context

AEGIS targets a solo developer running a 16 GB RAM laptop (WSL2/Docker Compose + 1–3 lab endpoints) while designing clean boundaries for future scale-out. Running OpenSearch, Kafka/NATS, and multiple microservices from day one would exceed the `<= 4 GiB` MVP service RAM budget (`NFR-05`) and create dual-index consistency bugs before core SIEM/SOC workflows exist.

## Decision

1. Build the Go backend as a **modular monolith** with strict package boundaries (`internal/platform`, `internal/ingest`, `internal/normalize`, `internal/detection`, `internal/assets`, `internal/incidents`, `internal/storage`).
2. Use **PostgreSQL 17** as the single durable source of truth for MVP:
   - `raw_events` + `ingestion_outbox` for durable at-least-once ingestion and logical deduplication (`(agent_id, source_channel, epoch, source_event_id)`).
   - `normalized_events` with targeted B-tree + JSONB GIN indexes for bounded time/filter queries.
   - Relational integrity for users, RBAC, assets, rules, findings, cases, and append-only-by-policy `audit_entries`.
3. Introduce a search storage interface early so OpenSearch can be added later via outbox replay/reconciliation only when measured benchmarks require it.

## Consequences

- **Positive:** Low operational overhead, deterministic transactional guarantees, fits within `<= 4 GiB` local RAM target, straightforward backup/restore drills (`NFR-09`).
- **Trade-off:** Very high-volume full-text log search (>10M events) will eventually need partition pruning and/or an optional OpenSearch backend.
