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
