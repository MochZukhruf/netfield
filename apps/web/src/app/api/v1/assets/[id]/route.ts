import type { NextRequest } from "next/server";
import {
  apiError,
  apiJson,
  enforceCsrf,
  parseJsonBody,
  recordAudit,
  requirePermission
} from "@/lib/security/apiHelpers";
import { isValidUuid, validateHostname, validateOsFamily } from "@/lib/security/rbac";

export const dynamic = "force-dynamic";

interface PatchAssetBody {
  hostname?: string;
  os_family?: string;
  os_version?: string;
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const csrfError = enforceCsrf(request);
  if (csrfError) return csrfError;

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return apiError(400, "INVALID_ASSET_ID", "Asset ID must be a valid UUID", "id");
  }

  const auth = await requirePermission("assets:write", {
    action: "asset.updated",
    resourceType: "asset",
    resourceId: id
  });
  if (!auth.ok) return auth.response;

  const parsed = await parseJsonBody<PatchAssetBody>(request, 8 * 1024);
  if (!parsed.ok) return parsed.response;

  const { data: existing, error: fetchErr } = await auth.supabase
    .from("assets")
    .select("id, hostname, os_family, os_version, metadata")
    .eq("id", id)
    .maybeSingle();

  if (fetchErr) {
    return apiError(500, "ASSET_LOOKUP_FAILED", "Failed to look up asset record");
  }
  if (!existing) {
    return apiError(404, "ASSET_NOT_FOUND", "Asset record not found");
  }

  const updates: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
    last_seen_at: new Date().toISOString()
  };

  let hostnameChanged = false;
  if (typeof parsed.data.hostname === "string") {
    const hostErr = validateHostname(parsed.data.hostname);
    if (hostErr) return apiError(400, "INVALID_INPUT", hostErr, "hostname");
    const nextHostname = parsed.data.hostname.trim();
    if (nextHostname !== existing.hostname) {
      hostnameChanged = true;
      updates.hostname = nextHostname;
      updates.metadata = {
        ...(existing.metadata ?? {}),
        previous_hostname: existing.hostname
      };
    }
  }

  if (typeof parsed.data.os_family === "string") {
    const osErr = validateOsFamily(parsed.data.os_family);
    if (osErr) return apiError(400, "INVALID_INPUT", osErr, "os_family");
    updates.os_family = parsed.data.os_family.trim().toLowerCase();
  }

  if (typeof parsed.data.os_version === "string") {
    updates.os_version = parsed.data.os_version.trim().slice(0, 128);
  }

  const { data: updated, error: updateErr } = await auth.supabase
    .from("assets")
    .update(updates)
    .eq("id", id)
    .select("id, hostname, os_family, os_version, status, first_seen_at, last_seen_at, updated_at, metadata")
    .single();

  if (updateErr) {
    return apiError(500, "ASSET_UPDATE_FAILED", "Failed to update asset record");
  }

  await recordAudit(
    auth.supabase,
    hostnameChanged ? "asset.renamed" : "asset.updated",
    "asset",
    id,
    "allow",
    {
      previous_hostname: existing.hostname,
      hostname: updated.hostname,
      hostname_changed: hostnameChanged
    }
  );

  return apiJson({
    asset: updated,
    hostname_changed: hostnameChanged
  });
}
