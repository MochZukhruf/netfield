import type { NextRequest } from "next/server";
import { apiError, apiJson, requirePermission } from "@/lib/security/apiHelpers";

export const dynamic = "force-dynamic";

const ALLOWED_OUTCOMES = new Set(["allow", "deny", "error"]);

export async function GET(request: NextRequest) {
  const auth = await requirePermission("audit:read", {
    action: "audit.read",
    resourceType: "audit_entries",
    resourceId: "*"
  });
  if (!auth.ok) return auth.response;

  const q = request.nextUrl.searchParams;
  const rawLimit = q.get("limit")?.trim() ?? "";
  let limit = 50;
  if (rawLimit !== "") {
    const parsed = Number.parseInt(rawLimit, 10);
    if (!Number.isFinite(parsed) || parsed < 1 || parsed > 100) {
      return apiError(400, "INVALID_QUERY", "limit must be an integer between 1 and 100", "limit");
    }
    limit = parsed;
  }

  const outcome = q.get("outcome")?.trim().toLowerCase() ?? "";
  if (outcome !== "" && !ALLOWED_OUTCOMES.has(outcome)) {
    return apiError(400, "INVALID_QUERY", "outcome must be allow, deny, or error", "outcome");
  }

  const action = q.get("action")?.trim() ?? "";
  if (action.length > 120) {
    return apiError(400, "INVALID_QUERY", "action exceeds 120 characters", "action");
  }

  const resourceType = q.get("resource_type")?.trim() ?? "";
  if (resourceType.length > 80) {
    return apiError(400, "INVALID_QUERY", "resource_type exceeds 80 characters", "resource_type");
  }

  const rawCursor = q.get("cursor")?.trim() ?? "";
  let cursorId: number | null = null;
  if (rawCursor !== "") {
    const parsed = Number.parseInt(rawCursor, 10);
    if (!Number.isFinite(parsed) || parsed < 1) {
      return apiError(400, "INVALID_QUERY", "cursor must be a positive integer audit entry ID", "cursor");
    }
    cursorId = parsed;
  }

  let query = auth.supabase
    .from("audit_entries")
    .select("id, occurred_at, actor_type, actor_id, action, resource_type, resource_id, outcome, details")
    .order("id", { ascending: false })
    .limit(limit + 1);

  if (outcome) query = query.eq("outcome", outcome);
  if (action) query = query.eq("action", action);
  if (resourceType) query = query.eq("resource_type", resourceType);
  if (cursorId !== null) query = query.lt("id", cursorId);

  const { data, error } = await query;
  if (error) {
    return apiError(500, "AUDIT_QUERY_FAILED", "Failed to query append-only security audit log");
  }

  const rows = data ?? [];
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const nextCursor = hasMore ? String(items[items.length - 1]?.id ?? "") : null;

  return apiJson({
    count: items.length,
    next_cursor: nextCursor,
    items
  });
}
