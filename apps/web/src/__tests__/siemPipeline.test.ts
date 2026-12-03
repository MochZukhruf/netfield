import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import invalidFixtures from "@fixtures/synthetic/invalid_events_v0.1.json";
import { getDemoFixtureBundle } from "@/lib/eventSchema";
import { generateAgentApiKey, hashTokenSha256 } from "@/lib/security/tokens";
import {
  CLOCK_SKEW_THRESHOLD_MS,
  decodePostgresBytea,
  normalizeIngestRecord,
  PARSER_VERSION
} from "@/lib/siem/normalizer";

const BASE_NOW_MS = Date.parse("2026-12-03T12:00:00.000Z");

describe("M3 SIEM normalizer, quarantine isolation, and agent credentials (FR-02, FR-03, NFR-04)", () => {
  it("normalizes Windows Security 4625/4624/4720/4672/4726 events deterministically", () => {
    const failed = normalizeIngestRecord(
      {
        source_channel: "windows.security",
        source_event_id: "win-sec-4625-1001",
        observed_at: "2026-12-03T11:59:00.000Z",
        hostname: "WIN-LAB-01",
        raw_payload: {
          EventID: 4625,
          TargetUserName: "analyst",
          TargetDomainName: "LAB",
          IpAddress: "198.51.100.44",
          LogonType: 10
        }
      },
      { nowMs: BASE_NOW_MS }
    );

    expect(failed.quarantine_error).toBeNull();
    expect(failed.category).toBe("authentication");
    expect(failed.action).toBe("logon");
    expect(failed.outcome).toBe("failure");
    expect(failed.severity).toBe("medium");
    expect(failed.actor_user).toBe("analyst");
    expect(failed.source_ip).toBe("198.51.100.44");
    expect(failed.hostname).toBe("WIN-LAB-01");
    expect(failed.clock_skew_flagged).toBe(false);
    expect(failed.parser_version).toBe(PARSER_VERSION);
    expect(failed.envelope.tags).toEqual(["windows-4625", "DET-01", "DET-04"]);
    expect((failed.envelope.network as { dest_port?: number }).dest_port).toBe(3389);

    const created = normalizeIngestRecord(
      {
        source_channel: "windows.security",
        source_event_id: "win-sec-4720-1002",
        observed_at: "2026-12-03T11:59:30.000Z",
        hostname: "WIN-LAB-01",
        raw_payload: { EventID: 4720, TargetUserName: "backdoor_svc" }
      },
      { nowMs: BASE_NOW_MS }
    );
    expect(created.quarantine_error).toBeNull();
    expect(created.category).toBe("iam");
    expect(created.action).toBe("account_create");
    expect(created.outcome).toBe("success");
    expect(created.severity).toBe("medium");
    expect(created.envelope.tags).toContain("DET-03");

    const logonOk = normalizeIngestRecord(
      {
        source_channel: "windows.security",
        source_event_id: "win-sec-4624-1003",
        observed_at: "2026-12-03T11:59:45.000Z",
        raw_payload: { EventID: 4624, TargetUserName: "ops", IpAddress: "10.0.0.15" }
      },
      { defaultHostname: "WIN-DEFAULT", nowMs: BASE_NOW_MS }
    );
    expect(logonOk.outcome).toBe("success");
    expect(logonOk.severity).toBe("info");
    expect(logonOk.hostname).toBe("WIN-DEFAULT");

    const priv = normalizeIngestRecord(
      {
        source_channel: "windows.security",
        source_event_id: "win-sec-4672-1004",
        observed_at: "2026-12-03T11:59:50.000Z",
        raw_payload: { EventID: 4672, SubjectUserName: "admin" }
      },
      { nowMs: BASE_NOW_MS }
    );
    expect(priv.action).toBe("special_privileges_assigned");
    expect(priv.severity).toBe("low");

    const del = normalizeIngestRecord(
      {
        source_channel: "windows.security",
        source_event_id: "win-sec-4726-1005",
        observed_at: "2026-12-03T11:59:55.000Z",
        raw_payload: { EventID: 4726, TargetUserName: "temp_user" }
      },
      { nowMs: BASE_NOW_MS }
    );
    expect(del.action).toBe("account_delete");
    expect(del.severity).toBe("medium");

    const rawFallback = normalizeIngestRecord(
      {
        source_channel: "windows.security",
        source_event_id: "win-sec-raw-1006",
        observed_at: "2026-12-03T11:59:58.000Z",
        raw_payload: "EventID=4625 Account=guest"
      },
      { nowMs: BASE_NOW_MS }
    );
    expect(rawFallback.outcome).toBe("failure");
    expect(rawFallback.action).toBe("logon");
  });

  it("normalizes Windows Sysmon process, network, and file events with suspicious severity escalation", () => {
    const suspicious = normalizeIngestRecord(
      {
        source_channel: "windows.sysmon",
        source_event_id: "sysmon-1-2001",
        observed_at: "2026-12-03T11:58:00.000Z",
        hostname: "WIN-LAB-01",
        raw_payload: {
          EventID: 1,
          User: "LAB\\analyst",
          Image: "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
          ParentImage: "C:\\Windows\\System32\\cmd.exe",
          CommandLine: "powershell.exe -EncodedCommand SQBFAFgA"
        }
      },
      { nowMs: BASE_NOW_MS }
    );
    expect(suspicious.quarantine_error).toBeNull();
    expect(suspicious.category).toBe("process");
    expect(suspicious.action).toBe("process_create");
    expect(suspicious.severity).toBe("high");
    expect(suspicious.envelope.tags).toEqual(["sysmon-1", "DET-02"]);
    expect((suspicious.envelope.actor as { process?: string; parent_process?: string }).process).toBe(
      "powershell.exe"
    );
    expect(
      (suspicious.envelope.actor as { process?: string; parent_process?: string }).parent_process
    ).toBe("cmd.exe");

    const benign = normalizeIngestRecord(
      {
        source_channel: "windows.sysmon",
        source_event_id: "sysmon-1-2002",
        observed_at: "2026-12-03T11:58:10.000Z",
        raw_payload: {
          EventID: 1,
          Image: "C:\\Windows\\notepad.exe",
          CommandLine: "notepad.exe readme.txt"
        }
      },
      { nowMs: BASE_NOW_MS }
    );
    expect(benign.severity).toBe("info");
    expect(benign.envelope.tags).toEqual(["sysmon-1"]);

    const netConn = normalizeIngestRecord(
      {
        source_channel: "windows.sysmon",
        source_event_id: "sysmon-3-2003",
        observed_at: "2026-12-03T11:58:20.000Z",
        raw_payload: {
          EventID: 3,
          SourceIp: "10.0.1.5",
          DestinationIp: "203.0.113.10",
          DestinationPort: 443
        }
      },
      { nowMs: BASE_NOW_MS }
    );
    expect(netConn.category).toBe("network");
    expect(netConn.action).toBe("network_connect");
    expect(netConn.source_ip).toBe("10.0.1.5");
    expect((netConn.envelope.network as { dest_port?: number }).dest_port).toBe(443);

    const fileCreate = normalizeIngestRecord(
      {
        source_channel: "windows.sysmon",
        source_event_id: "sysmon-11-2004",
        observed_at: "2026-12-03T11:58:30.000Z",
        raw_payload: { EventID: 11, Image: "C:\\Tools\\deploy.exe" }
      },
      { nowMs: BASE_NOW_MS }
    );
    expect(fileCreate.category).toBe("file");
    expect(fileCreate.action).toBe("file_create");
  });

  it("normalizes Linux journald/auth sshd, sudo, and useradd messages", () => {
    const sshFail = normalizeIngestRecord(
      {
        source_channel: "linux.journald",
        source_event_id: "jrn-cursor-1",
        observed_at: "2026-12-03T11:57:00.000Z",
        hostname: "ubuntu-lab-01",
        raw_payload: {
          MESSAGE: "Failed password for invalid user root from 203.0.113.77 port 54122 ssh2"
        }
      },
      { nowMs: BASE_NOW_MS }
    );
    expect(sshFail.quarantine_error).toBeNull();
    expect(sshFail.category).toBe("authentication");
    expect(sshFail.action).toBe("ssh_login");
    expect(sshFail.outcome).toBe("failure");
    expect(sshFail.severity).toBe("medium");
    expect(sshFail.actor_user).toBe("root");
    expect(sshFail.source_ip).toBe("203.0.113.77");

    const sshOk = normalizeIngestRecord(
      {
        source_channel: "linux.auth",
        source_event_id: "jrn-cursor-2",
        observed_at: "2026-12-03T11:57:10.000Z",
        raw_payload: "Accepted publickey for deploy from 10.10.0.8 port 42001 ssh2"
      },
      { nowMs: BASE_NOW_MS }
    );
    expect(sshOk.outcome).toBe("success");
    expect(sshOk.actor_user).toBe("deploy");
    expect(sshOk.source_ip).toBe("10.10.0.8");

    const sudoDenied = normalizeIngestRecord(
      {
        source_channel: "linux.auth",
        source_event_id: "jrn-cursor-3",
        observed_at: "2026-12-03T11:57:20.000Z",
        raw_payload: "sudo: guest : user NOT in sudoers ; TTY=pts/0 ; COMMAND=/bin/su"
      },
      { nowMs: BASE_NOW_MS }
    );
    expect(sudoDenied.category).toBe("iam");
    expect(sudoDenied.action).toBe("sudo_exec");
    expect(sudoDenied.outcome).toBe("failure");
    expect(sudoDenied.actor_user).toBe("guest");

    const useradd = normalizeIngestRecord(
      {
        source_channel: "linux.journald",
        source_event_id: "jrn-cursor-4",
        observed_at: "2026-12-03T11:57:30.000Z",
        raw_payload: "useradd[2411]: new user: name=svc_backup, UID=1004, GID=1004"
      },
      { nowMs: BASE_NOW_MS }
    );
    expect(useradd.category).toBe("iam");
    expect(useradd.action).toBe("account_create");
    expect(useradd.actor_user).toBe("svc_backup");
    expect(useradd.envelope.tags).toContain("DET-03");
  });

  it("accepts valid demo_events_v0.1 envelopes and quarantines every invalid_events_v0.1 fixture without throwing", () => {
    const bundle = getDemoFixtureBundle();
    for (const evt of bundle.events) {
      const prepared = normalizeIngestRecord(
        {
          source_channel: "aegis.envelope",
          source_event_id: evt.source_event_id,
          observed_at: evt.observed_at,
          raw_payload: evt as unknown as Record<string, unknown>,
          demo_only: true
        },
        { nowMs: BASE_NOW_MS }
      );
      expect(prepared.quarantine_error).toBeNull();
      expect(prepared.source).toBe(evt.source);
      expect(prepared.envelope.demo_only).toBe(true);
    }

    for (const tc of invalidFixtures.cases) {
      const prepared = normalizeIngestRecord(
        {
          source_channel: "aegis.envelope",
          source_event_id: `bad-${tc.name}`,
          raw_payload: tc.payload as Record<string, unknown>
        },
        { nowMs: BASE_NOW_MS }
      );
      expect(prepared.quarantine_error, `case ${tc.name} should quarantine`).toBeTruthy();
      expect(prepared.quarantine_error).toContain(tc.expected_error);
      expect(prepared.category).toBe("quarantined");
      expect(prepared.raw_bytes_b64.length).toBeGreaterThan(0);
      expect(prepared.sha256_hex).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it("quarantines missing source_event_id, bad timestamp, and unsupported channel with preserved SHA-256 raw bytes", () => {
    const rawStr = "{\"corrupt\":true}";
    const expectedHash = createHash("sha256").update(Buffer.from(rawStr, "utf8")).digest("hex");

    const noId = normalizeIngestRecord(
      {
        source_channel: "windows.security",
        observed_at: "2026-12-03T12:00:00Z",
        raw_payload: rawStr
      },
      { nowMs: BASE_NOW_MS }
    );
    expect(noId.quarantine_error).toContain("source_event_id");
    expect(noId.sha256_hex).toBe(expectedHash);
    expect(Buffer.from(noId.raw_bytes_b64, "base64").toString("utf8")).toBe(rawStr);

    const badTs = normalizeIngestRecord(
      {
        source_channel: "windows.security",
        source_event_id: "evt-bad-ts",
        observed_at: "not-a-timestamp",
        raw_payload: rawStr
      },
      { nowMs: BASE_NOW_MS }
    );
    expect(badTs.quarantine_error).toContain("observed_at");
    expect(badTs.sha256_hex).toBe(expectedHash);

    const unsupported = normalizeIngestRecord(
      {
        source_channel: "cisco.asa.unsupported",
        source_event_id: "evt-unsupported",
        observed_at: "2026-12-03T12:00:00Z",
        raw_payload: rawStr
      },
      { nowMs: BASE_NOW_MS }
    );
    expect(unsupported.quarantine_error).toContain("unsupported channel");
  });

  it("flags clock skew strictly beyond 5 minutes", () => {
    const skewed = normalizeIngestRecord(
      {
        source_channel: "windows.security",
        source_event_id: "skew-1",
        observed_at: new Date(BASE_NOW_MS - CLOCK_SKEW_THRESHOLD_MS - 10_000).toISOString(),
        raw_payload: { EventID: 4624 }
      },
      { nowMs: BASE_NOW_MS }
    );
    expect(skewed.clock_skew_flagged).toBe(true);

    const within = normalizeIngestRecord(
      {
        source_channel: "windows.security",
        source_event_id: "skew-2",
        observed_at: new Date(BASE_NOW_MS - CLOCK_SKEW_THRESHOLD_MS + 10_000).toISOString(),
        raw_payload: { EventID: 4624 }
      },
      { nowMs: BASE_NOW_MS }
    );
    expect(within.clock_skew_flagged).toBe(false);
  });

  it("decodes PostgreSQL bytea hex strings cleanly and safely", () => {
    const sample = '{"EventID":4625,"User":"analyst"}';
    const pgHex = `\\x${Buffer.from(sample, "utf8").toString("hex")}`;
    expect(decodePostgresBytea(pgHex)).toBe(sample);
    expect(decodePostgresBytea("plain-text")).toBe("plain-text");
    expect(decodePostgresBytea(null)).toBe("");
    expect(decodePostgresBytea(undefined)).toBe("");
  });

  it("generates high-entropy agent API keys with matching SHA-256 digests", () => {
    const first = generateAgentApiKey();
    const second = generateAgentApiKey();
    expect(first.rawKey).toMatch(/^aegis_agt_[0-9a-f]{64}$/);
    expect(first.keyHash).toMatch(/^[0-9a-f]{64}$/);
    expect(first.keyHash).toBe(hashTokenSha256(first.rawKey));
    expect(first.rawKey).not.toBe(second.rawKey);
    expect(first.keyHash).not.toBe(second.keyHash);
  });
});
