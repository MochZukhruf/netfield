# AEGIS — Unified Security Operations Platform
## Product requirements, system architecture & development mapping

**Status:** Proposed specification v0.1 — baseline locked for M0 Foundation implementation.  
**Audience:** Solo developer, AI coding agent, security reviewer.  
**Nama:** AEGIS (working title; verifikasi nama/merek sebelum rilis publik).  
**Product:** Open-source, self-hosted, forensic-first security operations platform.  
**Visual direction:** Arknights: Endfield / EndfieldHUD-inspired, original assets, browser-based spatial interaction.  
**Primary objective:** Portfolio untuk SOC Analyst, Blue Team, Detection Engineer, Security Engineer dan DFIR.  
**Language:** UI dan dokumentasi teknis default English; dokumen ini Bahasa Indonesia dengan terminologi teknis English.

## 1. Product vision and scope

AEGIS menghubungkan telemetry, detection, incident investigation, threat intelligence, evidence dan response dalam satu workflow. Bukan sekadar portal yang menampilkan dashboard produk lain. Platform berbagi asset identity, event schema, rules, findings, cases, authorization dan audit trail. Pengguna menginstal sendiri pada infrastruktur yang mereka kuasai atau diberi izin untuk memonitor.

- P0 = wajib untuk MVP end-to-end; P1 = setelah MVP; P2 = advanced. ID berlaku lintas requirement, issue, PR dan test. Semua metrik adalah target desain, bukan hasil benchmark.
- MVP: single deployment, single organization, 1–3 endpoint lab, Windows-first collector dengan Linux menyusul sebelum P0 dinyatakan selesai; SIEM, rules, triage, case dasar, asset inventory, spatial UI, serta security baseline.
- Non-goals MVP: kernel driver, antivirus replacement, enterprise EDR lengkap, TLS decryption, internet-wide scanning, multi-tenant SaaS, autonomous containment, LLM wajib, high availability, penggantian Windows shell. Jangan mengklaim sertifikasi, compliance atau admissibility bukti hukum.
- User roles: Administrator (config/enrollment), Analyst (search/triage/cases), Investigator (evidence/cases), Viewer (read-only yang dibatasi). Response approver merupakan permission eksplisit, bukan otomatis semua analyst. Service/agent identity bukan user session.

## 2. Unified workflow

```mermaid
flowchart LR
    A[Authorized endpoints / sensors] --> B[Authenticated ingestion]
    B --> C[Durable raw event + normalization]
    C --> D[Searchable events]
    C --> E[Detection and correlation]
    E --> F[Findings / alerts]
    D --> G[Investigation workspace]
    F --> G
    H[Asset and IOC enrichment] --> E
    G --> I[Incident case]
    I --> J[Evidence and timeline]
    I --> K[Approved response playbook]
    K --> L[Result and audit trail]
    L --> I
```

Setiap finding menyimpan referensi event asli, asset, rule/version, waktu dan alasan match. Case dapat menghubungkan banyak finding dan evidence. Response mencatat actor, approval, command ID, hasil serta status. Alert bukan otomatis bukti bahwa perangkat telah dikompromikan.

## 3. Functional requirements and traceability

| ID | Module | Priority | Requirement | Acceptance / evidence |
|---|---|---|---|---|
| FR-01 | Platform core | P0 | Auth, session, RBAC, config, immutable-by-policy audit | Anonymous ditolak, viewer tidak dapat mengubah rule/case; perubahan sensitif terekam |
| FR-02 | Agent | P0 | Enrollment, heartbeat, Windows Event Log/Sysmon, Linux journald/auth logs, local spool | Reconnect setelah putus koneksi; replay tidak menduplikasi logical event; source checkpoint persisten |
| FR-03 | SIEM | P0 | Ingest, schema validation, raw event, normalization, time/filter search, pagination, retention | Fixture Windows/Linux dapat dicari; bad record dikarantina; raw link dapat dibuka pengguna berwenang |
| FR-04 | Detection | P0 | Rule lifecycle, match, threshold/time-window, dedup, ATT&CK tagging | 5+ rule tervalidasi dengan positive/negative fixtures; rule version dan event IDs muncul pada finding |
| FR-05 | Dashboard | P0 | Metrics, live alert feed, endpoint status, time filters, empty/error/loading states | Angka cocok dengan query backend; reconnect live feed dapat resync |
| FR-06 | Spatial UI | P0 | Cursor tilt, hardware orientation, calibration, layered depth, static mode | Pointer + sensor nyata pada perangkat yang mendukung; permission deny fallback; input normal tetap berfungsi |
| FR-07 | Incident response | P0 | Alert triage, assign, notes, case status, event links, timeline, basic export | Analyst dapat membuka, investigasi dan menutup case dengan alasan; audit terhubung |
| FR-08 | Asset management | P0 | Stable agent/asset IDs, OS, hostname, last seen, software snapshot dasar | Hostname berubah tanpa membuat asset baru; stale/online/offline jelas |
| FR-09 | Endpoint security | P1 | Process lineage, file integrity monitoring, inventory, controlled response | File test di direktori lab menghasilkan finding dan metadata; isolation hanya opt-in lab dengan recovery |
| FR-10 | NDR | P1 | Suricata EVE JSON, Zeek logs, flows, DNS, sensor health | Replay PCAP/fixtures berizin menghasilkan event dan alert dengan sensor provenance |
| FR-11 | XDR | P1 | Join endpoint/network/identity signals dan incident grouping | Correlation test menghubungkan dua sumber tanpa menyatukan host berbeda secara keliru |
| FR-12 | Threat intelligence | P1 | IOC import, expiry, confidence, provenance, hash/IP/domain matching | IOC kedaluwarsa tidak memicu alert aktif; source & version terlihat |
| FR-13 | Threat hunting | P1 | Saved queries, pivots, entity graph, export berbatas akses | Pivot process -> endpoint -> connection -> related event berjalan |
| FR-14 | DFIR | P1 | Evidence intake, SHA-256, manifest, custody, timeline, report | Perubahan satu byte terdeteksi; export berisi hash dan custody log; akses evidence tercatat |
| FR-15 | SOAR | P1 | Versioned playbook, dry-run, approval, allowlisted actions, timeout, idempotency | Approval ditolak tidak mengeksekusi aksi; retry tidak menggandakan tindakan |
| FR-16 | Vulnerability | P2 | Trivy/authorized scanner results, CVE/CVSS, asset association, remediation | Finding mempunyai sumber, waktu scan, affected version dan status |
| FR-17 | Attack surface | P2 | Authorized asset discovery dan exposure inventory | Scope allowlist enforced; unauthorized target ditolak |
| FR-18 | Cloud security | P2 | Read-only cloud connectors, cloud audit events, misconfiguration findings | Least-privileged connector, credential rotation, normalized events |
| FR-19 | Identity security | P2 | Identity activity, privilege changes, suspicious authentication | Identity disambiguation dan test correlation |
| FR-20 | Compliance/reporting | P2 | Control mapping, evidence export, findings summary | Mapping berlabel coverage/unknown, bukan klaim certified |
| FR-21 | AI assistant | P2 | Optional summarization, query suggestion, evidence citations, human approval | Prompt injection melalui log tidak mengubah policy; tidak menjalankan response; redaction dan opt-in |

### MVP user stories

- US-01 Admin enroll agent lab menggunakan one-time token; token expires dan dapat dicabut.
- US-02 Analyst melihat heartbeat serta mencari failed authentication berdasarkan host, user dan waktu.
- US-03 Analyst memeriksa rule match, raw log, asset dan ATT&CK reference; menandai false positive dengan alasan.
- US-04 Analyst membuat case, mengaitkan findings, menulis notes, menutup case dan ekspor laporan dasar.
- US-05 Pengguna desktop melihat cursor-driven depth; pengguna iPad mengaktifkan hardware motion dan recalibrate; keduanya bisa memilih flat mode.

## 4. Architecture decision mapping

Mulai dengan **modular monolith**, bukan microservice untuk semua engine. Boundary domain dibuat jelas agar worker, ingestion dan storage bisa dipisah ketika benchmark membutuhkannya.

| Layer | MVP decision | Later extension |
|---|---|---|
| Web console | Next.js + TypeScript, semantic HTML, CSS custom tokens | PWA, additional spatial views |
| API/core | Go, REST + OpenAPI, modular packages | Separate services jika terukur |
| Agent | Go, OS-specific adapters, gRPC streaming/batches + mTLS | Signed updates, additional collectors |
| Ingestion | Bounded batch, durable DB queue/outbox, workers | NATS JetStream bila throughput menuntut |
| Storage | PostgreSQL: partitions, indexed normalized JSONB, relational case/rules/assets | OpenSearch untuk event search scale-out; PostgreSQL tetap metadata source of truth |
| Evidence | Private local volume + metadata (P1) | S3-compatible object storage, retention locks bila didukung |
| Live updates | SSE for server-to-client status/alerts | WebSocket jika bidirectional benar-benar dibutuhkan |
| Charts and graph | ECharts + Cytoscape.js | React Three Fiber/Three.js topology opsional |
| Motion | CSS 3D + requestAnimationFrame + spring/interpolation | WebGL shaders jika perlu |
| Infra | Docker Compose on WSL2/Linux; Windows agent native | Dedicated server, HA later |
| Testing | Go tests, TypeScript unit tests, Playwright, real device tests | Load/fuzz/chaos tests |

Alasan memilih PostgreSQL-first: laptop development 16 GB RAM; OpenSearch memerlukan heap dan overhead tambahan. Jangan jalankan semua tool sekaligus. Tambahkan search backend adapter lebih awal, tetapi jangan memelihara dua index secara premature. Bila OpenSearch aktif, gunakan outbox, checkpoint, reconciliation dan rebuild untuk eventual consistency. Pin dependency versions setelah compatibility check; jangan mengunci angka versi berdasarkan asumsi.

```mermaid
flowchart TB
  W[Windows agent / Sysmon] --> I[Go ingestion API mTLS]
  L[Linux agent / journald] --> I
  S[Suricata / Zeek connector P1] --> I
  I --> R[(PostgreSQL raw event + outbox)]
  R --> N[Normalization worker]
  N --> E[(Normalized event store)]
  N --> D[Detection worker]
  D --> F[(Finding / cases / audit)]
  E --> API[Go REST API + SSE]
  F --> API
  API --> UI[Next.js web console]
  UI --> SP[Local spatial motion engine]
  F --> EV[Evidence / response service P1]
```

## 5. Data model and API contracts

Data entities: users, roles, permissions, agents, agent_credentials, assets, asset_identifiers, raw_events, normalized_events, ingestion_outbox, detection_rules, rule_versions, findings, finding_events, cases, case_findings, case_notes, evidence_objects, custody_entries, indicators, playbooks, executions, approvals, audit_entries, user_preferences. Evidence/IOC/playbook tables dapat ditambahkan pada fase terkait.

Event envelope (internal schema, OCSF-inspired; tidak mengklaim OCSF compliant sebelum validasi mapping per event class):

```json
{
  "schema_version": "0.1",
  "event_id": "uuid",
  "source_event_id": "stable-source-identifier",
  "agent_id": "uuid",
  "asset_id": "uuid",
  "observed_at": "2026-12-01T06:00:00Z",
  "received_at": "2026-12-01T06:00:01Z",
  "source": "windows.security",
  "category": "authentication",
  "action": "logon",
  "outcome": "failure",
  "actor": {"user": "lab-user"},
  "network": {"source_ip": "192.0.2.10"},
  "raw_ref": "uuid",
  "parser_version": "0.1"
}
```

Event IDs unik per authenticated source/stream; dedup gunakan stable source ID + agent/channel identity, dengan handling log reset/epoch; bukan hash isi saja karena event identik bisa sah terjadi berulang. Simpan event time dan ingestion time UTC; late arrival dan clock skew ditandai. Simpan bytes asli yang diterima sebelum parsing, hash SHA-256 jika dibutuhkan provenance, dan parser version. Hash tidak membuktikan sumber tepercaya atau waktu kejadian benar. Jangan menyimpan secret tanpa kebutuhan; akses raw log lebih ketat dari normalized data.

REST endpoints (proposed):

| Path | Method | Purpose |
|---|---|---|
| /api/v1/auth/login, /logout | POST | User session |
| /api/v1/auth/me | GET | Identity and permissions |
| /api/v1/agents/enroll | POST | One-time token enrollment over TLS |
| /api/v1/agents, /assets | GET | Inventory and health |
| /api/v1/events | GET | Search with time bounds, filter, cursor, limit |
| /api/v1/events/{id}/raw | GET | Restricted raw event |
| /api/v1/rules | GET, POST | Rule listing and draft creation |
| /api/v1/rules/{id}/test | POST | Bounded fixture-based rule test |
| /api/v1/findings | GET | Finding search |
| /api/v1/findings/{id}/triage | POST | Status, analyst and reason |
| /api/v1/cases | GET, POST | Incident case management |
| /api/v1/cases/{id}/events | GET | Linked timeline |
| /api/v1/cases/{id}/evidence | GET, POST | P1 evidence references/intake |
| /api/v1/stream | GET | Authenticated SSE with resync |
| /api/v1/audit | GET | Restricted audit view |

Agent gRPC service: Enroll via separate TLS endpoint; SendBatch, Heartbeat, GetConfig over mTLS after enrollment. Acknowledge only durable commits, use bounded queues, backoff/jitter, per-batch limits, explicit rejected-record result. Sequence/epoch and checkpoint persistent. Credential revocation enforced server-side. Define proto and OpenAPI as contract; use generated clients or contract tests. No arbitrary remote shell. API errors stable and no secrets in errors. API query cost limits, cursor-based pagination, time filters and authz on every resource.

## 6. Detection engineering and security integrations

MVP detection rules: internal versioned YAML/JSON DSL with schema, selectors, operators, threshold, grouping key, window, severity and references. Sigma-inspired format first; import a documented subset later, reject unsupported modifiers/correlation constructs rather than silently misinterpret. No arbitrary executable code in rules. ATT&CK mapping must be supported by observed activity and validated against current technique definitions, not treated as proof of compromise. Use bounded state, watermarks/late-event policy, false-positive suppression and reproducible match explanations.

| Test case | Telemetry | Expected behavior |
|---|---|---|
| DET-01 Failed-login burst | Windows 4625 / Linux auth fixture | Threshold finding grouped by scoped host/account/source |
| DET-02 Process execution matching suspicious test pattern | Sysmon event 1 fixture | Rule match with parent/process context; benign negative control |
| DET-03 Account creation | Windows 4720 fixture | Account-change finding where policy applies |
| DET-04 Repeated failures then successful login | 4625/4624 fixture | Time-ordered correlation; negative for unrelated user |
| DET-05 Agent heartbeat overdue | Agent heartbeat | Operational alert distinct from attack detection |
| DET-06 Unexpected test file modification | P1 FIM fixture | Hash/path change finding, duplicate suppression |
| DET-07 Network IOC match | P1 EVE/Zeek JSON fixture | IOC provenance and endpoint linkage if supported |

Tools: Sysmon (Windows), journald (Linux), Suricata/Zeek (network, P1), osquery (optional endpoint queries P1), YARA (authorized file scan P1), Volatility 3 (offline memory analysis P1/P2), Trivy (P2), MISP/STIX/TAXII connectors (P2). Keep external tools replaceable via adapters; document license and supported versions. Avoid collecting packet payloads by default. Test using synthetic events or authorized isolated lab, not public targets. Do not introduce live malware for MVP.

## 7. Spatial UI / UX specification

### 7.1 Design language

Original Endfield-inspired assets: industrial white, graphite, concrete gray, signal yellow, asymmetric clipped corners, thin technical dividers, restrained micro-motion, strong information hierarchy. Suggested tokens: #F5F5F0, #DDE0DC, #282E2A, #151819, #E5E83B. Yellow accent/navigation; severity has distinct label + icon + color. No game logo, artwork, extracted shader, or fonts redistributed without their own permission/license. Light/Dark theme; compact density; keyboard focus and readable contrast. Not a game menu clone.

| Route / workspace | Visual adaptation | Functional purpose |
|---|---|---|
| /overview | Watch HUD / command center | Health, alert feed, metrics, topology |
| /events | Technical event log | SIEM search, filter, table, raw detail |
| /detections | Mission/alert panel | Rules, findings, triage |
| /assets | Operator roster | Asset inventory and detail |
| /network | Tactical map | P1 network telemetry/topology |
| /incidents | Mission tracker | Case, timeline, notes |
| /investigations | Entity relationship workspace | P1 interactive graph, pivots |
| /evidence | Inventory/archive | P1 artifact and chain of custody |
| /intelligence | Database terminal | P1 IOC and sources |
| /automation | Industrial workflow | P1 playbook graph, approvals |
| /vulnerabilities | Technical assessment | P2 remediation |
| /settings | Configuration | Users, roles, agents, motion, health |

### 7.2 Spatial functional requirements

| ID | Requirement | Acceptance |
|---|---|---|
| UI-01 | Design tokens, responsive shell, semantic components | Desktop and iPad portrait/landscape layouts, no horizontal page overflow |
| UI-02 | Cursor-driven rotation via Pointer Events | Moving pointer changes perspective continuously; pointer leave returns neutral; not triggered by touch scroll |
| UI-03 | Hardware orientation via DeviceOrientationEvent | User enables permission where needed; actual physical tilt drives UI on supported iPad/browser over HTTPS |
| UI-04 | Orientation calibration | Capture neutral orientation, correct for screen rotation, recalibrate; clamp input; handle null/invalid values |
| UI-05 | Mode selection | Auto / Cursor / Gyro / Off; last intentional input in Auto; no competing transforms |
| UI-06 | Depth rendering | CSS perspective, preserve-3d, translateZ per layer, consistent coordinate system |
| UI-07 | Motion processing | Frame-rate-independent smoothing, sensitivity/dead zone, damping, no sudden jumps |
| UI-08 | Analyst mode | Flat tables/forms, menus/dialogs stay screen-space; keyboard focus and click targets stable |
| UI-09 | Accessibility | Respect prefers-reduced-motion; opt-in immersive effects; user disable/calibrate; no forced motion |
| UI-10 | Performance and lifecycle | One shared rAF loop while active, pause on hidden/settled, cleanup listeners, no React rerender per sensor sample |
| UI-11 | PWA | Installable where supported; shell-only caching, no security telemetry/session caching; no offline response execution |
| UI-12 | Optional WebGL | P1/P2 decorative scene or 3D topology; 2D alternative; context-loss fallback |
| UI-13 | Privacy | Motion data processed on device; no gyro/cursor history transmitted or logged by default |

### 7.3 Motion algorithm (proposed defaults, tunable)

Input -> normalize -> calibration -> orientation correction -> clamp -> smoother -> CSS variables / optional WebGL camera. Pointer normalized relative to stable viewport/stage (not the transformed element itself): x=clamp(2*(clientX-left)/width-1,-1,1), y=clamp(2*(clientY-top)/height-1,-1,1). target rotateX=-y*A, rotateY=x*A. A=4 degrees default, max=8 degrees for immersive mode. Gyro mode derive relative orientation from beta/gamma and neutral pose; use rotation matrices/quaternion when landscape or near orientation singularity requires; do not subtract raw angles across wrap boundaries blindly. Capture screen orientation changes and recalibrate or transform axes. `DeviceOrientationEvent` represents estimated device orientation (may combine accelerometer/gyro); raw gyro rates not required. For supported permission method call `requestPermission()` directly from click; listen only after permission and feature detection. If no valid events after a bounded interval, report unsupported/unavailable and fall back to cursor/flat. No auto prompt at page load.

Smoothing: current += (target-current)*(1-exp(-dt/tau)), dt in seconds, tau initial 0.12 s; cap dt after background restore. Example depth layers (CSS px): background -50, grid -20, workspace 0, HUD 15–35; modal/table editing in flat screen-space. Perspective 900–1400px as initial tuning. Use CSS variables for transforms; avoid grouping properties that flatten preserve-3d on scene ancestors; isolate backdrop-filter/clipping in appropriate child surfaces. Avoid animated expensive filters; no continuous effects when hidden or reduced-motion enabled. Use actual input tests on desktop and iPad Safari/PWA, plus simulated events for CI. Target 60 FPS on reference devices; not guaranteed until measurement.

Component map: `SpatialProvider`, `useSpatialInput`, `PointerSource`, `OrientationSource`, `InputArbiter`, `CalibrationStore`, `MotionController`, `SpatialStage`, `DepthLayer`, `MotionSettings`, `FlatWorkspace`, `ScreenSpaceOverlay`. Keep motion controller independent of security event state; high-volume telemetry updates must not drive full scene rerenders.

## 8. Security & privacy requirements

| ID | Requirement | Verification |
|---|---|---|
| SEC-01 | TLS for web/API; mTLS for enrolled agents; no exposed DB/admin ports | TLS and agent identity tests; invalid/revoked cert rejected |
| SEC-02 | Argon2id password hashing (tuned), secure HttpOnly/SameSite cookies, CSRF protection, session rotation/expiry; optional OIDC later | Auth tests, session invalidation, brute-force rate limit |
| SEC-03 | Server-side RBAC deny by default; per-resource authz | IDOR and role matrix negative tests |
| SEC-04 | Validate schema, size, types, rate and query bounds; parameterized SQL; escape log text | Fuzz parsers, malformed events, SQLi/XSS fixtures |
| SEC-05 | Secrets via env/secret files, excluded from git; rotate keys; restrictive file perms | Secret scan, rotation test, no credentials in logs |
| SEC-06 | Audit auth, rule/config, enrollment, case/evidence, response; append-only policy and separate restricted role; external anchoring later | Audit linkage and tamper-detection test; no absolute immutability claim |
| SEC-07 | Evidence original bytes preserved, hash, provenance, UTC timestamps, export manifest; integrity checks | Known modified artifact fails verification; document chain-of-custody limitations |
| SEC-08 | Least privilege agent, documented consent, sensitive field redaction, bounded retention | Install/uninstall and retention tests; no covert collection |
| SEC-09 | Response disabled by default; allowlisted typed actions, approval, TTL, idempotency, rollback, audit | Dry run and negative approval tests; no arbitrary shell |
| SEC-10 | Supply-chain checks, SBOM, dependency scanning, reproducible build guidance | CI security checks; release integrity/signing plan |
| SEC-11 | Backups/restore, health monitoring, fail closed for auth, explicit degraded mode | Restore drill and ingestion crash/restart test |
| SEC-12 | AI optional; no automatic external sensitive uploads; untrusted log strings separated from instructions | Prompt-injection fixtures; human approval always required for response |

Threat model: DFD + STRIDE per boundary (agent/server, API/user, collector/raw event, evidence storage, optional external connector). Include attack trees for agent impersonation, log tampering, privilege escalation, response abuse and unauthorized evidence access. Document mitigations and residual risks, not only happy-path screenshots. Use OWASP ASVS as verification reference; do not claim conformance unless audited. Scope lab to owned/authorized systems; isolate VM network where feasible.

## 9. Non-functional requirements (initial engineering targets)

| ID | Target | Measurement |
|---|---|---|
| NFR-01 | 100 events/s sustained for 15 min; burst 500/s for 30 s with bounded backlog | Replay fixture through real ingest, report hardware, bytes/event, error/retry and drain time |
| NFR-02 | p95 event-to-finding latency <= 5 s on single-event rule at sustained target | Compare receive timestamp to durable finding; window rules measured relative to rule maturity |
| NFR-03 | p95 event query <= 2 s on 1M events for bounded typical filters | Cold/warm cache reported separately; pagination; specify query |
| NFR-04 | No loss of acknowledged events under restart; logical dedup | Disconnect/restart test; reconcile counts and IDs; at-least-once not exactly-once |
| NFR-05 | MVP services <= 4 GiB combined RAM target excluding host OS and monitored VMs | Measure idle and loaded; adjust per deployment; OpenSearch optional |
| NFR-06 | Spatial target 60 FPS when visible on reference desktop and iPad; pause when hidden | Frame time distribution, long tasks, dropped frames, actual device test |
| NFR-07 | Keyboard navigation and reduced-motion support; WCAG 2.2 AA design target | Contrast/keyboard/axe plus manual tests; no blanket compliance claim |
| NFR-08 | Configurable raw/normalized retention; initial 7 days or quota, whichever first; case-held evidence excluded from ordinary purge | Retention dry-run, deletion audit, storage full alert, explicit policies |
| NFR-09 | Backup daily in lab target, RPO 24 h/RTO 2 h target | Actual restore drill; no guaranteed SLA |
| NFR-10 | Detection quality evaluated using labeled fixtures and negative controls | Precision, recall, false positive rate with denominators; avoid generalization to unseen attacks |

## 10. Repository layout (proposed)

```text
aegis/
  apps/web/                     # Next.js UI and spatial engine
    src/components/spatial/
    src/components/security/
    src/features/
    src/styles/tokens/
  cmd/server/                   # Go API entrypoint
  cmd/agent/                    # Go endpoint agent entrypoint
  internal/platform/            # Auth, RBAC, audit, config
  internal/ingest/
  internal/normalize/
  internal/detection/
  internal/assets/
  internal/incidents/
  internal/evidence/            # Add P1
  internal/automation/          # Add P1
  internal/storage/
  agent/collectors/windows/
  agent/collectors/linux/
  agent/spool/
  contracts/openapi/
  contracts/proto/
  rules/
  migrations/
  integrations/
  deploy/compose/
  fixtures/synthetic/
  tests/integration/
  tests/e2e/
  tests/benchmarks/
  docs/architecture/
  docs/adr/
  docs/threat-model/
  docs/detection-lab/
  docs/forensics/
  .github/workflows/
  README.md
  LICENSE
  SECURITY.md
  CONTRIBUTING.md
```

## 11. Development roadmap and dependency mapping

Estimates are illustrative solo-developer planning units (1 sprint = 1–2 weeks of part-time focused work, variable). No schedule commitment. Parallel UI and core may be practical with separate tasks, not separate production teams. Use feature branches, review diffs, small PRs and milestone exit criteria.

| Milestone | Requirements | Work / outputs | Exit gate | Est. sprints |
|---|---|---|---|---|
| M0 Foundation | FR-01 partial, UI-01 | Monorepo, ADRs, compose, migrations, OpenAPI, CI, DFD, test fixtures, tokens | Build/test clean clone; no secrets | 1 |
| M1 Spatial prototype | FR-06, UI-01–10,13 | Overview shell, CSS layers, pointer, real gyro, motion preferences, fallback | Desktop + real iPad test; static tables usable; permission denial safe | 1–2 |
| M2 Core platform | FR-01,08 | Auth/RBAC/audit, agent registry, health, API | Role negative tests + migrations + audit | 1–2 |
| M3 SIEM pipeline | FR-02,03 | Windows collector then Linux, enroll, spool, ingest, normalize, search | Durable ingest, reconnect, duplicates, raw reference, live host demo | 2–3 |
| M4 Detection | FR-04,05 | Rule DSL, rule test, threshold, finding store, overview real data/SSE | DET-01–05 fixtures positive/negative, dashboard resync, metrics | 2 |
| M5 SOC workflow | FR-07,08, UI-11 | Triage, case, notes, timeline, report, PWA, baseline tests | End-to-end scenario recorded, README reproducible | 1–2 |
| M6 Endpoint/network | FR-09,10,11,13 | FIM, Suricata/Zeek, cross-source correlation, hunt graph | Multi-source incident + negative correlation controls | 2–3 |
| M7 Forensics/intel | FR-12,14 | IOC, evidence, hash/custody, timeline export | Tamper test, provenance, restricted export | 2–3 |
| M8 SOAR | FR-15 | Playbook, dry run, approval, safe action | Approval/rollback test in isolated lab | 2 |
| M9 Advanced | FR-16–21, UI-12 | Vulnerability, cloud, identity, optional AI/WebGL, selected features | Per-module threat model, test and docs | Scope-driven |
| M10 Release | SEC/NFR all applicable | Benchmark, backup/restore, dependency review, release docs, demo | Versioned artifact + measured results + known limitations | 1–2 |

### First sprint backlog (start here)

| Issue | Requirement | Task | Done when |
|---|---|---|---|
| AEG-001 | M0 | Initialize Go/Next monorepo, README, CI | Fresh checkout builds; lint/test commands documented |
| AEG-002 | M0 | Compose PostgreSQL and migrations | Local start/stop, healthy DB, no public DB exposure |
| AEG-003 | UI-01 | Original Endfield-inspired design tokens and responsive shell | Light/dark, navigation, focus, loading/empty states |
| AEG-004 | UI-02,06,07 | Spatial stage, cursor and motion controller | Pointer changes CSS transforms, neutral on leave, smooth motion |
| AEG-005 | UI-03–05,09,13 | Gyro consent, calibration, orientation correction, mode switch | Real iPad test or explicitly pending hardware gate, local-only data |
| AEG-006 | UI-08,10 | Flat log table, screen-space overlays, pause and cleanup | Keyboard test, no continuous render while hidden |
| AEG-007 | M0 | Event fixture, schema and API skeleton | Schema/contract test, fixture labeled demo-only |
| AEG-008 | SEC-01–04 | DFD and initial STRIDE/attack tree | Trust boundaries and mitigations documented |

## 12. Testing and lab environment

Reference development machine: 16 GB RAM laptop. Proposed local setup: WSL2 Docker Compose for Go API, Postgres, web; Windows agent native; Linux lab VM or WSL collector with documented WSL-vs-server telemetry differences. Keep additional network VM off until needed. Use local DNS/HTTPS cert trusted by iPad for gyro testing; do not expose development API directly to internet. Browser test on desktop Chromium/Firefox and actual iPad Safari + Home Screen PWA where supported. A dedicated isolated test VM is preferred for response/forensics actions. Backend agents can run headless independently of dashboard.

## 13. Portfolio deliverables

- Public repository README: problem, architecture, quick start, screenshot/GIF, features actually delivered, limitations, license, security disclosure.
- Architecture: DFD, ADRs, data flow, schema, API contract, deployment topology, resource budget.
- Detection lab: positive/negative fixture, expected output, ATT&CK mapping rationale, false-positive discussion, investigation walkthrough.
- Security engineering: threat model + attack tree, access control tests, audit trail, secure agent enrollment, CI scans.
- DFIR (P1): evidence intake, verification, timeline, custody manifest and a report on a simulated incident.
- Benchmarks: ingestion throughput, latency, memory, detection precision/recall, spatial performance. Report actual values and context, never invent metrics.
- Demo video (suggested 5–8 min): spatial UI -> endpoint event -> detection -> case -> evidence verification (if implemented) -> security architecture. Explain contribution, integrations, trade-offs.

## 14. AI coding agent execution contract

This document is the proposed source of truth. Work one issue/milestone at a time. Read existing code and ADRs first. Do not replace the agreed stack, weaken auth, disable verification, modify unrelated files, add broad permissions or introduce new services without documenting the decision. No fabricated implementation claims. Write tests for each requirement. Every PR includes requirement IDs, changed files, test commands and actual results, known limitations, follow-up issues. Keep mock data confined to labeled demo mode. Never claim physical gyro verification from a simulated browser event; mark hardware gate pending until actual device tested. Never enable real containment actions until approval and safe recovery are implemented and validated. Prefer small working vertical slices over scaffolding every module. Update requirement traceability as implementation progresses.

Definition of Done: code reviewed, tests pass (or blockers explicitly listed), docs and API updated, security and accessibility checks applicable, no secrets committed, rollback/recovery noted, acceptance evidence attached.

## 15. External references

- EndfieldHUD source and credits: https://github.com/DDDuoDuo/EndfieldHUD ; https://github.com/DDDuoDuo/EndfieldHUD/blob/main/CREDITS.md
- MDN DeviceOrientationEvent permission: https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent/requestPermission_static
- MDN device orientation: https://developer.mozilla.org/en-US/docs/Web/API/Device_orientation_events
- MDN CSS 3D: https://developer.mozilla.org/en-US/docs/Web/CSS/transform-style
- OCSF schema: https://github.com/ocsf/ocsf-schema
- Sigma: https://sigmahq.io/ ; MITRE ATT&CK: https://attack.mitre.org/
- Sysmon: https://learn.microsoft.com/en-US/sysinternals/downloads/sysmon
- OpenSearch deployment: https://docs.opensearch.org/latest/install-and-configure/install-opensearch/docker/
- NIST SP 800-61 Rev. 3: https://csrc.nist.gov/pubs/sp/800/61/r3/final
- OWASP ASVS: https://owasp.org/www-project-application-security-verification-standard/
