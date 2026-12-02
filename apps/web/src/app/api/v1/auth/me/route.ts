import { apiJson, authenticateRequest } from "@/lib/security/apiHelpers";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await authenticateRequest();
  if (!auth.ok) return auth.response;

  return apiJson({
    user: auth.profile
  });
}
