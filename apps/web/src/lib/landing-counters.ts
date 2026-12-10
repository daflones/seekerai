import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function readLandingCounters() {
  const { data, error } = await createSupabaseAdminClient().rpc("read_landing_counters");
  if (error || !Array.isArray(data)) return null;
  const leads = data.find(row => row.metric === "leads");
  const sites = data.find(row => row.metric === "sites");
  if (!leads || !sites) return null;
  return {
    leads: { actual: Number(leads.actual), displayed: Number(leads.displayed) },
    sites: { actual: Number(sites.actual), displayed: Number(sites.displayed) },
  };
}
