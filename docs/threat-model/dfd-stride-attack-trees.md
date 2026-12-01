# AEGIS Threat Model — DFD, STRIDE & Attack Trees (AEG-008)

**Status:** Initial baseline for M0 Foundation (`SEC-01`..`SEC-04`, `SEC-06`..`SEC-09`).  
**Reference:** OWASP ASVS (verification reference only; no compliance claim).  
**Scope:** Authorized self-hosted lab deployment (1–3 endpoints).

## 1. Data Flow Diagram (DFD) & Trust Boundaries

```mermaid
flowchart TB
  subgraph TB1["Trust Boundary 1: Monitored Lab Endpoints"]
    A1["Windows Agent (Event Log / Sysmon)"]
    A2["Linux Agent (journald / auth)"]
    SP["Local Durable Spool (Disk)"]
    A1 --> SP
    A2 --> SP
  end

  subgraph TB2["Trust Boundary 2: Operator Browser / iPad"]
    UI["Next.js Console + Local Spatial Engine"]
    SENS["Pointer / DeviceOrientation (Local Only)"]
    SENS -.->|"Never transmitted (UI-13)"| UI
  end

  subgraph TB3["Trust Boundary 3: AEGIS Core Server (Loopback/Private Net)"]
    ING["Go Ingestion API (mTLS / TLS Enroll)"]
    API["Go REST API + SSE (TLS + Session + RBAC)"]
    NORM["Normalization & Detection Workers"]
  end

  subgraph TB4["Trust Boundary 4: Data & Evidence Store (Loopback Only)"]
    PG[("PostgreSQL: raw_events, normalized_events, outbox, cases, audit_entries")]
    EV[("Private Evidence Volume (P1)")]
  end

  SP -->|"gRPC Batch + mTLS (TB1->TB3)"| ING
  UI -->|"HTTPS + HttpOnly Cookie + CSRF (TB2->TB3)"| API
  ING -->|"Parameterized SQL + SHA-256 (TB3->TB4)"| PG
  NORM -->|"Outbox Poll & Durable Findings"| PG
  API -->|"RBAC-Checked Queries"| PG
  API -.->|"P1 Custody-Logged Access"| EV
```

## 2. STRIDE Analysis per Trust Boundary

| Boundary | Threat (STRIDE) | Failure Scenario | Planned / Implemented Mitigation | Residual Risk & Status |
|---|---|---|---|---|
| **TB1 -> TB3** (Agent -> Ingestion) | **Spoofing** | Attacker replays stolen enrollment token or impersonates enrolled agent | One-time expiring enrollment tokens (`US-01`), mTLS client certs after enrollment, server-side revocation in `agent_credentials` (`SEC-01`) | Compromised host with live valid cert can emit forged events until revoked. *M0: schema ready; M3: mTLS enforcement.* |
| **TB1 -> TB3** (Agent -> Ingestion) | **Tampering / DoS** | Malformed or oversized event floods ingestion or crashes parser | Bounded request/batch sizes (`MaxBytesReader`, `max_batch_bytes`), strict schema validation, quarantine state in `ingestion_outbox`, rate limits (`SEC-04`) | High-volume compromised endpoint can still exhaust local disk/CPU if network quotas are absent. *M0: bounds & validator implemented.* |
| **TB2 -> TB3** (Browser -> API) | **Spoofing / Elevation of Privilege** | Anonymous caller or Viewer accesses raw logs, edits rules, or performs IDOR | Deny-by-default server-side RBAC (`SEC-03`), Argon2id passwords, HttpOnly/SameSite cookies + CSRF + session rotation (`SEC-02`), fail-closed `/raw` and `/auth/me` | M0 runs without interactive login yet; `/api/v1/events/{id}/raw` and `/api/v1/auth/me` fail closed (`401`) by default. *M2: full auth/RBAC.* |
| **TB2 -> TB3** (Browser -> API) | **Information Disclosure / XSS** | Untrusted log text injects script into analyst browser or leaks secrets in errors | React auto-escaping (no `dangerouslySetInnerHTML`), `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Cache-Control: no-store`, structured errors without secret reflection (`SEC-04`, `SEC-05`) | Crafted log fields could still mislead human analysts (visual spoofing / prompt injection in P2 AI). |
| **TB3 -> TB4** (Server -> Postgres) | **Tampering / Repudiation** | Compromised app user alters or deletes audit logs or raw evidence | `audit_entries` append-only trigger (`prevent_audit_mutation`), separate restricted DB role planned in M2, SHA-256 hash stored on `raw_events` (`SEC-06`, `SEC-07`) | Host/DB superuser can still disable triggers locally; no claim of absolute immutability or legal admissibility without external WORM anchoring. |
| **TB3 -> TB4** (Server -> Postgres) | **Information Disclosure** | Publicly exposed PostgreSQL port on host | Docker Compose binds Postgres strictly to `127.0.0.1:5432` and isolates services on `aegis_internal` (`AEG-002`, `SEC-01`) | Local processes on the same developer host can still reach loopback `5432` if credentials are weak. |
| **TB2 Local** (Spatial Engine) | **Privacy Disclosure** | Motion/gyro sensor data exfiltrated or tracked across sessions | Motion inputs processed strictly in client memory (`UI-13`), zero sensor telemetry sent to API or logged, explicit click-triggered `requestPermission()` | Browser-level fingerprinting via orientation hardware remains outside app control if user grants browser permission. |

## 3. Attack Trees (Core High-Impact Goals)

### 3.1 Agent Impersonation
- **Goal:** Inject falsified telemetry as a trusted endpoint
  - **OR** Steal unexpired one-time enrollment token -> *Mitigation:* short TTL, single-use consumption, admin revocation, audit log.
  - **OR** Extract mTLS private key from endpoint disk -> *Mitigation:* restrictive file permissions (`SEC-05`), cert expiry/rotation, server-side revocation (`agent_credentials.revoked_at`), heartbeat anomaly monitoring (`DET-05`).
  - **OR** Bypass TLS certificate verification -> *Mitigation:* strict CA pinning in agent, no `InsecureSkipVerify` in production/lab builds.

### 3.2 Log / Audit Tampering
- **Goal:** Erase attacker tracks in AEGIS after unauthorized access
  - **OR** Modify `audit_entries` via API -> *Mitigation:* no UPDATE/DELETE API endpoints; DB trigger blocks UPDATE/DELETE (`SEC-06`).
  - **OR** Alter `raw_events` bytes -> *Mitigation:* restricted write-once ingestion path, SHA-256 digest stored at receipt, retention-hold flag for case-linked records (`SEC-07`, `NFR-08`).
  - **OR** Compromise PostgreSQL superuser -> *Residual risk:* documented limitation; external append-only log shipping/anchoring planned post-MVP.

### 3.3 Privilege Escalation (RBAC Bypass)
- **Goal:** Viewer or unauthenticated user modifies rules, triages findings, or reads raw telemetry
  - **OR** Call unguarded API route -> *Mitigation:* fail-closed middleware default (`401`/`403`), per-resource authz checks, role matrix negative tests (`M2`).
  - **OR** Exploit CSRF or session fixation -> *Mitigation:* `SameSite=Lax/Strict`, `HttpOnly`, `Secure` cookies, CSRF token verification, session ID rotation on login (`SEC-02`).

### 3.4 Response Abuse (P1 Guardrail)
- **Goal:** Trigger unauthorized host isolation or arbitrary command execution
  - **OR** Invoke remote shell on agent -> *Mitigation:* **architecturally excluded**; `AgentControlService` proto has no shell RPC (`SEC-09`).
  - **OR** Self-approve response playbook -> *Mitigation:* response disabled by default; `response:approve` is a distinct explicit permission; typed allowlisted actions, TTL, idempotency, dry-run, and audit trail required before enabling.

### 3.5 Unauthorized Evidence Access (P1 Guardrail)
- **Goal:** Exfiltrate or alter forensic artifacts
  - **OR** Read raw evidence volume directly -> *Mitigation:* private local volume, non-root container UID, no static web serving of evidence paths.
  - **OR** Download without audit trail -> *Mitigation:* every intake/read/export writes a `custody_entries` + `audit_entries` record and verifies SHA-256 against manifest (`FR-14`, `SEC-07`).
