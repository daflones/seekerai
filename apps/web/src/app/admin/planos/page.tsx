import { requireSession } from "@/lib/auth/session";
import { cardContentSchema, parseCardI18n, parseIntlPrices, planSlug, type PlanCard } from "@/lib/plans/model";
import { defaultCardContent } from "@/lib/plans/preview";
import { CREDIT_PACKS, parseCreditPacks } from "@/lib/i18n/shared";
import { PlanEditor } from "@/components/plan-editor";
import { AdminPacks } from "@/components/admin-packs";
import { AdminCheckoutVisibility } from "@/components/admin-checkout-visibility";
import { AdminUpgradeDiscount } from "@/components/admin-upgrade-discount";
import { AdminLandingPrices } from "@/components/admin-landing-prices";
import { AdminDiscount } from "@/components/admin-discount";
import { AdminCreditos } from "@/components/admin-creditos";
import { Coins, PanelsTopLeft } from "lucide-react";

export default async function PlanAdminPage() {
  const { supabase } = await requireSession("/admin/planos", { admin: true });
  const { data, error } = await supabase.from("plans")
    .select("id,slug,nome,preco_centavos,intl_prices,ordem,destaque,landing_visible,card_content,card_i18n,card_revision,creditos_mensais").order("ordem");
  const { data: packsRow } = await supabase.from("app_settings")
    .select("value").eq("key", "credit_packs").maybeSingle();
  const { data: hiddenRow } = await supabase.from("app_settings")
    .select("value").eq("key", "checkout_hidden").maybeSingle();
  const { data: upgRow } = await supabase.from("app_settings")
    .select("value").eq("key", "upgrade_discounts").maybeSingle();
  const { data: landingRow } = await supabase.from("app_settings")
    .select("value").eq("key", "landing_show_prices").maybeSingle();
  const { data: discRow } = await supabase.from("app_settings")
    .select("value").eq("key", "first_purchase_discount_pct").maybeSingle();
  const discountPct = Math.min(90, Math.max(0, Math.trunc(Number(discRow?.value ?? 0)) || 0));
  const { data: creditRules } = await supabase.from("credit_action_rules")
    .select("action,cost,enabled").order("action");
  const { data: creditSettings } = await supabase.from("credit_settings")
    .select("welcome_credits").eq("singleton", true).maybeSingle();
  const upgradeDisc = (upgRow?.value ?? {}) as Record<string, number>;
  const packs = parseCreditPacks(packsRow?.value).length
    ? parseCreditPacks(packsRow?.value)
    : CREDIT_PACKS;
  const hiddenRaw = hiddenRow?.value as { plans?: unknown; packs?: unknown } | null;
  const hiddenPlans = (Array.isArray(hiddenRaw?.plans) ? hiddenRaw.plans : []) as string[];
  const hiddenPacks = (Array.isArray(hiddenRaw?.packs) ? hiddenRaw.packs : []) as string[];
  const plans: PlanCard[] = [];
  for (const row of data || []) {
    const slug = planSlug.safeParse(row.slug);
    if (!slug.success) continue;
    const content = cardContentSchema.safeParse(row.card_content);
    if (!content.success && row.landing_visible) return <p role="alert">Um card publicado tem dados incompatíveis. Revise a configuração no banco antes de editar.</p>;
    plans.push({
      id: row.id, slug: slug.data, name: row.nome, priceCents: row.preco_centavos, order: row.ordem,
      featured: row.destaque, visible: row.landing_visible, revision: row.card_revision,
      content: content.success ? content.data : defaultCardContent(slug.data),
      i18n: parseCardI18n(row.card_i18n),
      intlPrices: parseIntlPrices(row.intl_prices),
    });
  }
  return <>
    <header className="adm-pagehead">
      <div className="adm-pagehead-main">
        <span className="eyebrow">A OFERTA, DO SEU JEITO</span>
        <h1>Planos e apresentação<span className="gradient-text">.</span></h1>
        <p className="private-intro">Configure o preço real do plano e a apresentação do card. A prévia usa o mesmo componente da landing.</p>
      </div>
      <div className="adm-pagehead-side">
        <span className="adm-pill"><PanelsTopLeft size={12} /> {plans.length} planos · {plans.filter((p) => p.visible).length} visíveis</span>
      </div>
    </header>
    {error ? <p role="alert" className="auth-error">Não foi possível carregar os planos.</p> : plans.length ? <PlanEditor initialPlans={plans} /> : <p className="auth-notice">Nenhum plano inicial foi provisionado. Execute o seed antes de editar.</p>}
    <AdminDiscount initialPct={discountPct} />
    <section className="dash-panel">
      <h2><Coins size={16} /> Créditos e custos</h2>
      <AdminCreditos
        plans={(data ?? []).map((p) => ({ id: p.id, slug: p.slug, nome: p.nome, creditos_mensais: p.creditos_mensais }))}
        rules={creditRules ?? []}
        welcome={creditSettings?.welcome_credits ?? 0}
      />
    </section>
    <AdminPacks initial={packs} />
    <AdminUpgradeDiscount
      plans={plans.map((p) => ({ slug: p.slug, name: p.name, order: p.order }))}
      initial={upgradeDisc} />
    <AdminLandingPrices initial={landingRow?.value !== false} />
    <AdminCheckoutVisibility
      plans={plans.filter((p) => p.slug !== "gratis").map((p) => ({ slug: p.slug, name: p.name }))}
      packs={packs} hiddenPlans={hiddenPlans} hiddenPacks={hiddenPacks} />
  </>;
}
