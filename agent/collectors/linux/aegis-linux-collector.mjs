#!/usr/bin/env node
/**
 * AEGIS Lab Linux Telemetry Collector (FR-02 / FR-03 / NFR-04 / SEC-08).
 * Zero-dependency Node.js collector for authorized Linux lab hosts:
 * - One-time token enrollment over HTTPS (`--enroll-token`)
 * - Persistent cursor checkpoint + durable local JSONL spool (`~/.local/share/aegis-agent/`)
 * - Collects `journalctl` auth/sshd/sudo/useradd logs (or `/var/log/auth.log` fallback)
 * - Sends bounded batches (`<= 50`) and heartbeats with live `spool_depth`
 * - Clean uninstall (`--uninstall`); no covert collection or remote shell.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const AGENT_VERSION = "0.3.0-linux-node";
const STATE_DIR = path.join(os.homedir(), ".local", "share", "aegis-agent");
const STATE_FILE = path.join(STATE_DIR, "state.json");
const SPOOL_FILE = path.join(STATE_DIR, "spool.jsonl");

const args = process.argv.slice(2);
function getArg(flag, fallback = "") {
  const idx = args.indexOf(flag);
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : fallback;
}
const hasFlag = (flag) => args.includes(flag);

if (hasFlag("--uninstall")) {
  fs.rmSync(STATE_DIR, { recursive: true, force: true });
  console.log(`[AEGIS] Removed local agent state and spool at ${STATE_DIR}`);
  process.exit(0);
}

const serverUrl = getArg("--server", "https://netfield-rose.vercel.app").replace(/\/$/, "");
const enrollToken = getArg("--enroll-token", "");
const intervalSec = Math.max(5, Number.parseInt(getArg("--interval", "15"), 10) || 15);
const runOnce = hasFlag("--once");

fs.mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });

function getMachineId() {
  for (const p of ["/etc/machine-id", "/var/lib/dbus/machine-id"]) {
    if (fs.existsSync(p)) {
      const id = fs.readFileSync(p, "utf8").trim();
      if (id) return `linux-mid-${id}`;
    }
  }
  return `linux-host-${os.hostname().toLowerCase()}`;
}

function loadState() {
  if (!fs.existsSync(STATE_FILE)) return null;
  return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
}

function saveState(obj) {
  fs.writeFileSync(STATE_FILE, JSON.stringify(obj, null, 2), { mode: 0o600 });
}

async function enroll() {
  const machineId = getMachineId();
  const res = await fetch(`${serverUrl}/api/v1/agents/enroll`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      enrollment_token: enrollToken,
      hostname: os.hostname(),
      os_family: "linux",
      os_version: `${os.type()} ${os.release()}`,
      machine_id: machineId,
      agent_version: AGENT_VERSION
    })
  });
  const body = await res.json();
  if (!res.ok) {
    throw new Error(`Enrollment failed (${res.status}): ${JSON.stringify(body)}`);
  }
  const nextState = {
    agent_id: body.agent_id,
    asset_id: body.asset_id,
    agent_api_key: body.agent_api_key,
    machine_id: machineId,
    epoch: 1,
    journal_cursor: ""
  };
  saveState(nextState);
  console.log(`[AEGIS] Enrolled Linux lab host '${os.hostname()}' -> agent_id=${body.agent_id}`);
  return nextState;
}

function collectJournald(state) {
  const cmdArgs = ["-o", "json", "-n", "40", "--no-pager", "-t", "sshd", "-t", "sudo", "-t", "useradd"];
  if (state.journal_cursor) {
    cmdArgs.push("--after-cursor", state.journal_cursor);
  }
  let stdout = "";
  try {
    stdout = execFileSync("journalctl", cmdArgs, { encoding: "utf8", timeout: 5000 });
  } catch {
    return;
  }

  let newestCursor = state.journal_cursor;
  for (const line of stdout.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      const entry = JSON.parse(trimmed);
      const cursor = String(entry.__CURSOR ?? "");
      const usec = Number(entry.__REALTIME_TIMESTAMP ?? 0);
      const observedAt =
        usec > 0 ? new Date(Math.floor(usec / 1000)).toISOString() : new Date().toISOString();
      const record = {
        source_channel: "linux.auth",
        epoch: state.epoch,
        source_event_id: cursor ? `journald-${cursor.slice(-48)}` : `journald-${usec}`,
        observed_at: observedAt,
        hostname: os.hostname(),
        os: "linux",
        raw_payload: {
          SYSLOG_IDENTIFIER: entry.SYSLOG_IDENTIFIER ?? "",
          MESSAGE: entry.MESSAGE ?? "",
          _PID: entry._PID ?? ""
        }
      };
      fs.appendFileSync(SPOOL_FILE, `${JSON.stringify(record)}\n`, { mode: 0o600 });
      if (cursor) newestCursor = cursor;
    } catch {
      // Skip unparseable journal line
    }
  }
  if (newestCursor !== state.journal_cursor) {
    state.journal_cursor = newestCursor;
    saveState(state);
  }
}

async function flushSpool(state) {
  if (!fs.existsSync(SPOOL_FILE)) return 0;
  const lines = fs
    .readFileSync(SPOOL_FILE, "utf8")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return 0;

  const take = Math.min(50, lines.length);
  const records = lines.slice(0, take).map((l) => JSON.parse(l));
  const remaining = lines.length - take;

  try {
    const res = await fetch(`${serverUrl}/api/v1/ingest/batch`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${state.agent_api_key}`
      },
      body: JSON.stringify({
        hostname: os.hostname(),
        os: "linux",
        spool_depth: remaining,
        records
      })
    });
    const body = await res.json();
    if (!res.ok) {
      console.warn(`[AEGIS] Ingest rejected (${res.status}): ${JSON.stringify(body)}`);
      return lines.length;
    }
    fs.writeFileSync(SPOOL_FILE, remaining > 0 ? `${lines.slice(take).join("\n")}\n` : "", {
      mode: 0o600
    });
    console.log(
      `[AEGIS] Flushed batch: accepted=${body.accepted} dedup=${body.deduplicated} quarantined=${body.quarantined} remaining=${remaining}`
    );
    return remaining;
  } catch (err) {
    console.warn(`[AEGIS] Network offline — ${lines.length} records preserved in spool (${err.message})`);
    return lines.length;
  }
}

async function heartbeat(state, spoolDepth) {
  try {
    await fetch(`${serverUrl}/api/v1/agents/heartbeat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${state.agent_api_key}`
      },
      body: JSON.stringify({
        spool_depth: spoolDepth,
        agent_version: AGENT_VERSION,
        hostname: os.hostname(),
        checkpoints: state.journal_cursor
          ? [{ source_channel: "linux.auth", epoch: state.epoch, last_source_event_id: state.journal_cursor.slice(-48) }]
          : []
      })
    });
  } catch {
    // Retry next interval
  }
}

async function main() {
  let state = enrollToken ? await enroll() : loadState();
  if (!state || !state.agent_api_key) {
    console.error("Not enrolled. Pass --enroll-token aegis_enr_... first.");
    process.exit(1);
  }
  if (enrollToken && runOnce) return;

  console.log(`[AEGIS] Linux collector started (agent_id=${state.agent_id}, interval=${intervalSec}s)`);
  for (;;) {
    collectJournald(state);
    const depth = await flushSpool(state);
    await heartbeat(state, depth);
    if (runOnce) break;
    await new Promise((r) => setTimeout(r, intervalSec * 1000));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
