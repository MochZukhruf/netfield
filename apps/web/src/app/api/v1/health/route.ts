import { createSupabaseServerClient, isSupabaseServerConfigured } from "@/lib/supabase/server";
import { apiJson } from "@/lib/security/apiHelpers";

export const dynamic = "force-dynamic";

export async function GET() {
  const configured = isSupabaseServerConfigured();
  let dbConnected = false;
  let initialized = false;

  if (configured) {
    try {
      const supabase = await createSupabaseServerClient();
      const { data, error } = await supabase.rpc("aegis_bootstrap_status");
      if (!error) {
        dbConnected = true;
        initialized = Boolean(data);
      }
    } catch {
      dbConnected = false;
    }
  }

  return apiJson({
    status: dbConnected ? "ok" : configured ? "degraded" : "unconfigured",
    service: "aegis-web-api",
    version: "0.2.0-m2",
    runtime: "hybrid-vercel-supabase",
    db_connected: dbConnected,
    bootstrap_required: dbConnected && !initialized,
    timestamp_utc: new Date().toISOString()
  });
}
