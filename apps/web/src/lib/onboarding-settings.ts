import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const flowKeys = ["signup_receptionist", "onboarding_auto_search"] as const;
export async function readFlowSettings() {
  const settings = { signup_receptionist: false, onboarding_auto_search: false };
  try {
    const { data } = await createSupabaseAdminClient().from("app_settings")
      .select("key,value").in("key", flowKeys);
    for (const key of flowKeys) settings[key] = data?.some(row => row.key === key && row.value === true) ?? false;
  } catch { /* Sem configuração, mantém cadastro direto e busca manual. */ }
  return settings;
}
