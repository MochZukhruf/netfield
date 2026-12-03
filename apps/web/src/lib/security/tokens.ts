import { createHash, randomBytes } from "node:crypto";

export interface GeneratedEnrollmentToken {
  rawToken: string;
  tokenPrefix: string;
  tokenHash: string;
}

/**
 * Generates a 192-bit cryptographically random one-time enrollment token (US-01).
 * Server-only helper: only `tokenPrefix` and `tokenHash` (SHA-256) are persisted.
 */
export function generateEnrollmentToken(): GeneratedEnrollmentToken {
  const secretHex = randomBytes(24).toString("hex");
  const rawToken = `aegis_enr_${secretHex}`;
  const tokenPrefix = rawToken.slice(0, 18);
  const tokenHash = hashTokenSha256(rawToken);
  return { rawToken, tokenPrefix, tokenHash };
}

export function hashTokenSha256(rawToken: string): string {
  return createHash("sha256").update(rawToken, "utf8").digest("hex");
}

export interface GeneratedAgentApiKey {
  rawKey: string;
  keyHash: string;
}

/**
 * Generates a 256-bit credential secret issued once upon agent enrollment (FR-02).
 * Only SHA-256 `keyHash` is stored in `agent_credentials.credential_secret_hash`.
 */
export function generateAgentApiKey(): GeneratedAgentApiKey {
  const secretHex = randomBytes(32).toString("hex");
  const rawKey = `aegis_agt_${secretHex}`;
  return {
    rawKey,
    keyHash: hashTokenSha256(rawKey)
  };
}
