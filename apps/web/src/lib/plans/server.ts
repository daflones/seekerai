import "server-only";
import { createClient } from "@supabase/supabase-js";
import { unstable_cache, unstable_noStore as noStore } from "next/cache";
import { supabasePublicConfig } from "../auth/config";
import { cardContentSchema, parseCardI18n, parseIntlPrices, planSlug, type PlanCard, type PlanSource } from "./model";
import { previewPlanCards } from "./preview";

/**
 * Cards publicados. O plano Grátis só entra quando `includeFree` é pedido
 * (landing e tela de cadastro): dentro do app e nos upsells ele nunca é
 * oferecido, porque quem está logado já tem o acesso grátis.
 * Na landing ele aparece só se "Publicar na landing" estiver marcado no admin.
 */
export async function publicPlanCards({ includeFree = false }: { includeFree?: boolean } = {}): Promise<{ plans: PlanCard[]; source: PlanSource }> {
  noStore();
  return loadPlanCards(true, includeFree);
}

/** Planos da landing pública — cache de 5min (tag "landing"); salvar planos no admin invalida. */
export const landingPlanCards = unstable_cache(
  () => loadPlanCards(false, true),
  ["landing-plan-cards-v2"],
  { revalidate: 300, tags: ["landing"] },
);

async function loadPlanCards(noCache: boolean, includeFree: boolean): Promise<{ plans: PlanCard[]; source: PlanSource }> {
  const config = supabasePublicConfig();
  if (!config) return { plans: structuredClone(previewPlanCards), source: "preview" };
  // Use an anonymous client: a logged-in admin must not leak draft cards into the landing.
  const supabase = createClient(config.url, config.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: (url, options) => fetch(url, { ...options, ...(noCache ? { cache: "no-store" as const } : {}), signal: AbortSignal.timeout(8000) }) },
  });
  try {
    const { data, error } = await supabase.from("public_plan_cards")
      .select("id,slug,nome,preco_centavos,intl_prices,ordem,destaque,card_content,card_i18n,card_revision").order("ordem");
    if (error || !data) return { plans: [], source: "unavailable" };
    const plans: PlanCard[] = [];
    for (const row of data) {
      if (row.slug === "gratis" && !includeFree) continue;
      const slug = planSlug.safeParse(row.slug);
      const content = cardContentSchema.safeParse(row.card_content);
      if (!slug.success || !content.success || !Number.isSafeInteger(row.preco_centavos) || row.preco_centavos < 0) {
        return { plans: [], source: "unavailable" };
      }
      plans.push({
        id: row.id, slug: slug.data, name: row.nome, priceCents: row.preco_centavos,
        order: row.ordem, featured: row.destaque, visible: true, revision: row.card_revision,
        content: content.data, i18n: parseCardI18n(row.card_i18n),
        intlPrices: parseIntlPrices(row.intl_prices),
      });
    }
    return { plans, source: "database" };
  } catch { return { plans: [], source: "unavailable" }; }
}
