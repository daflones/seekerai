import "server-only";
import { unstable_cache } from "next/cache";
import { createSupabaseAdminClient } from "./supabase/admin";

// Catálogos globais — mesmo conteúdo pra todo usuário — que eram
// reconsultados em cada navegação privada. Cache de 2min: edições do
// admin propagam com leve atraso e cada request poupa um roundtrip.
export const getServicesCatalog = unstable_cache(
  async () => {
    const { data } = await createSupabaseAdminClient()
      .from("services_catalog").select("slug,nome,categoria,enabled_actions,ativo").order("nome");
    return data ?? [];
  },
  ["services-catalog"],
  { revalidate: 120 },
);

export const getCreditActionRules = unstable_cache(
  async () => {
    const { data } = await createSupabaseAdminClient()
      .from("credit_action_rules").select("action,cost,enabled").order("action");
    return data ?? [];
  },
  ["credit-action-rules"],
  { revalidate: 120 },
);

// app_settings globais (descontos, pacotes, itens ocultos) — iguais pra todo
// usuário e lidos em várias telas de compra. Cache de 60s: mudança no admin
// aparece em até 1 min; o valor cobrado é sempre recalculado na edge.
const loadAppSettings = unstable_cache(
  async (keysCsv: string) => {
    const { data } = await createSupabaseAdminClient()
      .from("app_settings").select("key,value").in("key", keysCsv.split(","));
    return Object.fromEntries((data ?? []).map((row) => [row.key, row.value])) as Record<string, unknown>;
  },
  ["app-settings-v1"],
  { revalidate: 60, tags: ["landing"] },
);

/** Lê várias chaves de app_settings de uma vez (com cache). Chave ausente = undefined. */
export async function getAppSettings(keys: string[]): Promise<Record<string, unknown>> {
  return loadAppSettings([...keys].sort().join(","));
}
