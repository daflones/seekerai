import { NextResponse } from "next/server";
import { publicPlanCards } from "@/lib/plans/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getLocale, planIntlCents } from "@/lib/i18n";
import { CREDIT_PACKS, parseCreditPacks } from "@/lib/i18n/shared";
import { contentFor } from "@/lib/plans/model";
import { planText } from "@/lib/catalog-i18n";
import { periodMonthlyCents, periodDef } from "@/lib/plans/periods";

// Oferta de planos pra upsells dentro do app (modal de upgrade, card de
// créditos). Mesmo cálculo do checkout: mensal com desconto de 1ª compra
// quando configurado — os valores exibidos aqui são os que a edge cobra.
export const dynamic = "force-dynamic";

export async function GET() {
  const loc = await getLocale();
  const admin = createSupabaseAdminClient();
  const [{ plans, source }, { data: discRow }, { data: hiddenRow }, { data: packsRow }, { data: planRows }] = await Promise.all([
    publicPlanCards(),
    admin.from("app_settings").select("value").eq("key", "first_purchase_discount_pct").maybeSingle(),
    admin.from("app_settings").select("value").eq("key", "checkout_hidden").maybeSingle(),
    admin.from("app_settings").select("value").eq("key", "credit_packs").maybeSingle(),
    admin.from("plans").select("slug,creditos_mensais").eq("ativo", true),
  ]);
  // Authenticated purchase surfaces must never sell preview/seed cards.
  if (source !== "database") return NextResponse.json({ error: "Plan catalog unavailable" }, { status: 503 });
  const planCredits = new Map((planRows ?? []).map(p => [p.slug, p.creditos_mensais]));
  const discountPct = Math.min(90, Math.max(0, Math.trunc(Number(discRow?.value ?? 0)) || 0));
  const hiddenRaw = hiddenRow?.value as { plans?: unknown; packs?: unknown } | null;
  const hiddenPlans = Array.isArray(hiddenRaw?.plans) ? hiddenRaw.plans : [];
  const hiddenPacks = Array.isArray(hiddenRaw?.packs) ? hiddenRaw.packs : [];
  const allPacks = parseCreditPacks(packsRow?.value).length
    ? parseCreditPacks(packsRow?.value)
    : CREDIT_PACKS;
  // Pacotes avulsos — checkout direto no modal da busca, sem sair da página.
  const packs = allPacks.filter((p) => !hiddenPacks.includes(p.id)).map((p) => ({
    id: p.id,
    credits: p.credits,
    priceCents: loc.isBrazil ? p.brlCents : p.intlCents,
  }));

  const offers = plans
    .filter((p) => p.priceCents > 0 && !hiddenPlans.includes(p.slug))
    .sort((a, b) => a.order - b.order)
    .map((p) => {
      const base = loc.isBrazil ? p.priceCents : planIntlCents(p, loc.currency) ?? p.priceCents;
      const monthly = periodMonthlyCents(base, periodDef("mensal"));
      const priceCents = discountPct > 0
        ? Math.max(100, Math.round(monthly * (100 - discountPct) / 100))
        : monthly;
      const name = planText(p.name, loc.lang);
      const content = contentFor(p, loc.lang);
      return {
        slug: p.slug,
        name,
        featured: p.featured,
        cta: planText(content.cta, loc.lang),
        content: { ...content, features: content.features.filter(feature => feature.visible) },
        creditsPerCycle: planCredits.get(p.slug) ?? null,
        priceCents,
        wasCents: discountPct > 0 && priceCents < monthly ? monthly : null,
      };
    });

  return NextResponse.json(
    { plans: offers, packs, discountPct, currency: loc.currency, isBrazil: loc.isBrazil },
    { headers: { "Cache-Control": "no-store" } },
  );
}
