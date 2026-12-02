import { apiError, apiJson, requirePermission } from "@/lib/security/apiHelpers";

export const dynamic = "force-dynamic";

interface UserRow {
  id: string;
  username: string;
  email: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface UserRoleRow {
  user_id: string;
  roles: { name: string } | { name: string }[] | null;
}

interface UserPermRow {
  user_id: string;
  revoked_at: string | null;
  permissions: { code: string } | { code: string }[] | null;
}

export async function GET() {
  const auth = await requirePermission("users:read", {
    action: "users.list",
    resourceType: "user",
    resourceId: "*"
  });
  if (!auth.ok) return auth.response;

  const [usersRes, userRolesRes, userPermsRes] = await Promise.all([
    auth.supabase
      .from("users")
      .select("id, username, email, is_active, created_at, updated_at")
      .order("created_at", { ascending: true })
      .limit(200),
    auth.supabase
      .from("user_roles")
      .select("user_id, roles(name)")
      .limit(500),
    auth.supabase
      .from("user_permissions")
      .select("user_id, revoked_at, permissions(code)")
      .is("revoked_at", null)
      .limit(500)
  ]);

  if (usersRes.error || userRolesRes.error || userPermsRes.error) {
    return apiError(500, "USERS_QUERY_FAILED", "Failed to load operator directory");
  }

  const roleMap = new Map<string, string[]>();
  for (const row of (userRolesRes.data ?? []) as UserRoleRow[]) {
    const names = Array.isArray(row.roles)
      ? row.roles.map((r) => r.name)
      : row.roles
        ? [row.roles.name]
        : [];
    const existing = roleMap.get(row.user_id) ?? [];
    roleMap.set(row.user_id, Array.from(new Set([...existing, ...names])).sort());
  }

  const permMap = new Map<string, string[]>();
  for (const row of (userPermsRes.data ?? []) as UserPermRow[]) {
    const codes = Array.isArray(row.permissions)
      ? row.permissions.map((p) => p.code)
      : row.permissions
        ? [row.permissions.code]
        : [];
    const existing = permMap.get(row.user_id) ?? [];
    permMap.set(row.user_id, Array.from(new Set([...existing, ...codes])).sort());
  }

  const items = ((usersRes.data ?? []) as UserRow[]).map((u) => {
    const roles = roleMap.get(u.id) ?? [];
    const explicitPermissions = permMap.get(u.id) ?? [];
    return {
      ...u,
      roles,
      explicit_permissions: explicitPermissions,
      response_approver: explicitPermissions.includes("response:approve")
    };
  });

  return apiJson({
    count: items.length,
    items
  });
}
