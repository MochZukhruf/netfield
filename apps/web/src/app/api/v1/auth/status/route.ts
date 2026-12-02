import { createSupabaseServerClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { apiJson } from "@/lib/security/apiHelpers";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isSupabaseServerConfigured()) {
    return apiJson({
      configured: false,
      initialized: false
    });
  }

  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.rpc("aegis_bootstrap_status");
    if (error) {
      return apiJson({
        configured: true,
        initialized: false,
        degraded: true
      });
    }
    return apiJson({
      configured: true,
      initialized: Boolean(data)
    });
  } catch {
    return apiJson({
      configured: true,
      initialized: false,
      degraded: true
    });
  }
}
