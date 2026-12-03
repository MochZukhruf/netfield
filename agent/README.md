# AEGIS Endpoint Lab Collectors (`FR-02` / `FR-03` / `SEC-08`)

Authorized, least-privilege lab telemetry collectors with **persistent checkpoints**, **durable local JSONL disk spool** (survives disconnects/restarts without duplicating logical events), **one-time token enrollment**, and **clean uninstall**.

> **Consent & Safety (`SEC-08`):** Only deploy on endpoints you own or are explicitly authorized to monitor. Collectors have **zero** covert collection and **zero** remote shell / autonomous containment capability.

## 1. Issue a One-Time Enrollment Token (`US-01`)
Sign in as an Administrator at `/settings` → **Agent Enrollment Tokens** → issue a short-lived token (`aegis_enr_...`).

## 2. Windows Lab Collector (Security Event Log + Sysmon)
```powershell
# Enroll once (saves credentials & checkpoints in %LOCALAPPDATA%\aegis-agent\)
.\agent\collectors\windows\aegis-windows-collector.ps1 `
  -ServerUrl "https://netfield-rose.vercel.app" `
  -EnrollToken "aegis_enr_PASTE_TOKEN_HERE"

# Run continuous collection + heartbeat
.\agent\collectors\windows\aegis-windows-collector.ps1 `
  -ServerUrl "https://netfield-rose.vercel.app" `
  -IntervalSeconds 15

# Clean uninstall
.\agent\collectors\windows\aegis-windows-collector.ps1 -Uninstall
```

## 3. Linux Lab Collector (`journald` sshd / sudo / useradd)
```bash
# Enroll once (saves state with 0600 permissions in ~/.local/share/aegis-agent/)
node ./agent/collectors/linux/aegis-linux-collector.mjs \
  --server https://netfield-rose.vercel.app \
  --enroll-token aegis_enr_PASTE_TOKEN_HERE \
  --once

# Run continuous collection + heartbeat
node ./agent/collectors/linux/aegis-linux-collector.mjs \
  --server https://netfield-rose.vercel.app \
  --interval 15

# Clean uninstall
node ./agent/collectors/linux/aegis-linux-collector.mjs --uninstall
```
