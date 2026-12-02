# ADR-0003: Hybrid Vercel + Supabase API Runtime with Dual-Layer RBAC

- **Status:** Accepted (M2 Core Platform)
- **Date:** 2026-12-02
- **Requirements:** `FR-01`, `FR-08`, `SEC-01`..`SEC-06`, `US-01`, Section 14
- **Supersedes / Extends:** Extends [ADR-0001](./ADR-0001-modular-monolith-and-postgres-first.md)

## Context

`ADR-0001` specifies a PostgreSQL-first modular monolith (`cmd/server` in Go + local Docker Compose). In practice, the live AEGIS web console is deployed on **Vercel** (`apps/web`) and backed by a managed **Supabase PostgreSQL 17** instance, while local development on the reference Windows laptop currently operates without an active Go runtime or Docker daemon.

Waiting for a separate Go hosting deployment would stall M2–M5 end-to-end delivery (Auth, RBAC, Audit, Asset Registry, SIEM Ingestion, Detection, Incident Cases) and prevent live desktop + iPad testing over HTTPS.

## Decision

1. **Hybrid Full-Stack API on Vercel + Supabase:** Implement the `/api/v1/*` REST contract directly as Next.js App Router Route Handlers (`apps/web/src/app/api/v1/**`) backed by Supabase PostgreSQL 17 (`@supabase/ssr` + `@supabase/supabase-js`).
2. **Preserve PostgreSQL-First & OpenAPI Compatibility:** Keep all SQL migrations in `migrations/` standard PostgreSQL 17 DDL and adhere strictly to `contracts/openapi/aegis-v1.yaml` so the self-hosted Go server (`cmd/server`) remains a clean drop-in target for air-gapped or local Docker Compose deployments.
3. **Dual-Layer Security & RBAC (`SEC-02`, `SEC-03`, `SEC-06`):**
   - **Transport & Session:** Supabase Auth manages password hashing and short-lived JWT sessions stored in `HttpOnly`/`SameSite=Lax` cookies via `@supabase/ssr`. Every protected server route validates the session via `supabase.auth.getUser()` (never trusting unverified cookies or `user_metadata`), enforces same-origin CSRF checks on mutating requests, and sets `Cache-Control: no-store`.
   - **Layer 1 (Application RBAC):** Every `/api/v1/*` handler runs an explicit server-side permission gate (`requirePermission(...)`, deny-by-default).
   - **Layer 2 (Database Privilege & RLS):** `anon` receives **zero** table grants on `public.*`. `authenticated` receives minimal table privileges paired with Row-Level Security policies powered by `aegis_auth.has_permission(...)` in a non-exposed private schema.
   - **Append-Only Audit:** `audit_entries` grants no `UPDATE` or `DELETE` privileges to application roles, enforces a `BEFORE UPDATE OR DELETE` trigger (`prevent_audit_mutation()`), and stamps `actor_id` server-side from `auth.uid()`.
   - **Explicit Response Approver:** `response:approve` is stored in `user_permissions` as an explicit per-user grant, never implicitly attached to `analyst`, `investigator`, or `viewer`.
4. **HTTPS One-Time Enrollment Tokens (`US-01`):** For Vercel-hosted deployments where raw gRPC mTLS termination is unavailable at the edge, endpoint agents enroll via `POST /api/v1/agents/enroll` over HTTPS TLS using single-use, expiring, revocable tokens (stored only as SHA-256 hashes in `agent_enrollment_tokens`). Self-hosted mTLS gRPC remains specified in `contracts/proto/aegis_agent_v1.proto`.

## Consequences

- **Positive:** Full M2–M5 SOC workflows run live over HTTPS on desktop and iPad immediately with zero exposed `service_role` keys, defense-in-depth RBAC at both API and PostgreSQL layers, and zero drift from PostgreSQL relational modeling.
- **Trade-off:** Serverless Vercel functions are short-lived, so long-lived streaming collectors use bounded HTTPS batches and Supabase Realtime/SSE polling rather than persistent bidirectional gRPC streams; self-hosted Go deployments retain the gRPC option.
