import Link from "next/link";
import { ArrowUpRight, Bot, Check, Crown, Globe, Sparkles, Zap } from "lucide-react";
import { contentFor, formatPlanPrice, type PlanCard } from "@/lib/plans/model";
import { periodDef, periodMonthlyCents, type BillingPeriod } from "@/lib/plans/periods";
import { CUR_SYMBOL, formatMoney, formatMoneyNumber, planIntlCents, type Locale } from "@/lib/i18n/shared";
import { planText } from "@/lib/catalog-i18n";

const featureIcons = { check: Check, bot: Bot, sparkles: Sparkles, globe: Globe };

export function PlanCardView({
  plan,
  method = "pix",
  period = "mensal",
  billedCaption = "",
  preview = false,
  locale,
  freeSuffix = "/ para conhecer",
  perMonth = "/ mês",
  freeNote = "Conheça antes de decidir.",
  paidNote = "Sua próxima fase, no seu ritmo.",
  discountPct = 0,
  firstBuy = "na 1ª compra",
}: {
  plan: PlanCard;
  method?: string;
  period?: BillingPeriod;
  /** "R$ 53,97 a cada trimestre" — linha pequena sob o preço. */
  billedCaption?: string;
  preview?: boolean;
  locale?: Locale;
  freeSuffix?: string;
  perMonth?: string;
  freeNote?: string;
  paidNote?: string;
  discountPct?: number;
  firstBuy?: string;
}) {
  const lang = locale?.lang ?? "pt";
  const content = contentFor(plan, lang);
  const L = (s: string) => planText(s, lang);
  const BadgeIcon = plan.slug === "king" ? Crown : plan.featured ? Sparkles : Zap;
  const isIntl = locale && !locale.isBrazil;
  const intlCents = isIntl && locale!.currency !== "brl" ? planIntlCents(plan, locale!.currency) : undefined;
  const baseCents = isIntl ? intlCents : plan.priceCents;
  const showDisc = discountPct > 0 && (baseCents ?? 0) > 0;
  const monthly = periodMonthlyCents(baseCents ?? 0, periodDef(period));
  const disc = (cents: number) =>
    showDisc ? Math.max(100, Math.round(cents * (100 - discountPct) / 100)) : cents;
  return <article className={`plan-card plan-theme-${content.theme}${plan.featured ? " plan-featured" : ""}`}>
    <div className="plan-card-intro">
    {content.badge && <span className="plan-tag"><BadgeIcon size={11} />{L(content.badge)}</span>}
    <div className="plan-title-row"><h3>{L(plan.name)}</h3>{plan.featured && <span className="plan-orbit-dot" aria-hidden="true" />}</div>
    {isIntl
      ? <div className="plan-price">{intlCents !== undefined
          ? <><span>{CUR_SYMBOL[locale.currency]}</span>{showDisc && <s className="plan-price-was">{formatMoney(monthly, locale.currency, locale.lang)}</s>}{formatMoneyNumber(disc(monthly), locale.lang)}<small>{perMonth}</small></>
          : plan.priceCents === 0
            ? <><span>{CUR_SYMBOL[locale.currency]}</span>{formatMoneyNumber(0, locale.lang)}<small>{freeSuffix}</small></>
            : <span className="plan-price-na">—</span>}</div>
      : <div className="plan-price"><span>R$</span>{showDisc && <s className="plan-price-was">{formatPlanPrice(monthly)}</s>}{formatPlanPrice(disc(monthly))}<small>{plan.slug === "gratis" ? freeSuffix : perMonth}</small></div>}
    {showDisc && <span className="plan-off-tag">{discountPct}% {firstBuy}</span>}
    {billedCaption && <span className="plan-billed-note">{billedCaption}</span>}
    <p className="plan-description">{L(content.description)}</p>
    <span className="plan-divider" />
    </div>
    <ul>{content.features.filter((feature) => feature.visible).map((feature) => {
      const Icon = featureIcons[feature.icon];
      return <li key={feature.id} className={feature.highlight ? "plan-benefit-highlight" : ""}><span className="plan-benefit-icon"><Icon size={13} /></span><span>{L(feature.text)}</span></li>;
    })}</ul>
    <div className="plan-card-bottom">
      {preview
        ? <button type="button" disabled className={`button plan-cta cta-${content.buttonStyle}`}>{L(content.cta)}<ArrowUpRight size={15} /></button>
        : <Link href={plan.slug === "gratis" ? "/comecar?plano=gratis" : `/comecar?plano=${plan.slug}&metodo=${method}&periodo=${period}`} className={`button plan-cta cta-${content.buttonStyle}`}>{L(content.cta)}<ArrowUpRight size={15} /></Link>}
      <span className="plan-card-microcopy">{plan.slug === "gratis" ? freeNote : paidNote}</span>
    </div>
  </article>;
}
