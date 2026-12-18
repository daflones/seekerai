import "server-only";
import { unstable_cache } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// count(*) em leads (dezenas de milhares de linhas) a cada visita da landing
// pesava no banco — o número exibido só precisa ser aproximado.
export const cachedLandingCounters = unstable_cache(
  () => readLandingCounters(),
  ["landing-counters-v1"],
  { revalidate: 600, tags: ["landing"] },
);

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
