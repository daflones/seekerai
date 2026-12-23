import Link from "next/link";
import { Check, ShieldCheck, Sparkles } from "lucide-react";
import { InnerHeader } from "./inner-header";
import { publicPlanCards } from "@/lib/plans/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { authReady } from "@/lib/auth/config";
import { getLocale, formatMoney, planIntlCents } from "@/lib/i18n";
import { getMessages } from "@/lib/i18n/messages";
import { AuthForm, type AuthMode } from "./auth-form";

export async function AccessPage({ login = false, mode, plan, next, state, email }: {
  login?: boolean; mode?: AuthMode; plan?: string; next?: string; state?: string; email?: string;
}) {
  const loc = await getLocale();
  const t = getMessages(loc.lang);
  const a = t.access;
  // Card clicado na landing: o selo precisa mostrar o MESMO preço que o
  // card exibia — com o desconto de 1ª compra aplicado (era o valor cheio).
  const [{ plans: cardPlans }, { data: discRow }] = await Promise.all([
    plan ? publicPlanCards({ includeFree: true }) : Promise.resolve({ plans: [] }),
    plan ? createSupabaseAdminClient().from("app_settings").select("value")
      .eq("key", "first_purchase_discount_pct").maybeSingle()
      : Promise.resolve({ data: null }),
  ]);
  const selected = plan ? cardPlans.find((item) => item.slug === plan) : undefined;
  const discountPct = Math.min(90, Math.max(0, Math.trunc(Number(discRow?.value ?? 0)) || 0));
  const disc = (cents: number) =>
    discountPct > 0 && cents > 0 ? Math.max(100, Math.round(cents * (100 - discountPct) / 100)) : cents;
  const activeMode = mode || (login ? "login" : "signup");
  const copy = {
    login: a.login,
    signup: a.signup,
    recover: a.recover,
    password: a.password,
    onboarding: a.onboarding,
  }[activeMode];
  const baseCents = selected
    ? (loc.isBrazil ? selected.priceCents : planIntlCents(selected, loc.currency) ?? selected.priceCents)
    : 0;
  const showDisc = discountPct > 0 && baseCents > 0 && selected?.slug !== "gratis";
  const money = (cents: number) => loc.isBrazil
    ? `R$ ${(cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: cents % 100 === 0 ? 0 : 2, maximumFractionDigits: 2 })}`
    : formatMoney(cents, loc.currency, loc.lang);
  return <div className="inner-page"><InnerHeader label={t.misc.backHome} /><main id="conteudo" className="container auth-layout">
    <div className="auth-story"><span className="eyebrow">{a.eyebrow}</span><h1>{a.storyT.split(". ").map((part, i, arr) => <span key={i}>{part}{i < arr.length - 1 ? ". " : ""}{i === arr.length - 2 ? <br /> : i === arr.length - 1 ? null : <br />}</span>)}</h1><p>{a.storyP}</p><ul className="check-list"><li><Check />{a.li1}</li><li><Check />{a.li2}</li><li><Check />{a.li3}</li></ul><div className="auth-story-note"><ShieldCheck size={21} /><span>{a.note}</span></div></div>
    <section className="auth-panel" aria-label={a.panelAria}><span className="eyebrow">{copy[0]}</span><h2>{copy[1]}</h2><p>{copy[2]}</p>
      {selected && <div className="selected-plan"><Sparkles size={14} style={{ display: "inline", verticalAlign: "middle", marginRight: 7 }} />{a.planInterest}: <strong>{selected.name}</strong> · {showDisc && <s>{money(baseCents)} </s>}{money(disc(baseCents))}{selected.slug !== "gratis" ? a.perMonth : ""}</div>}
      {state === "link-expirado" && <p className="auth-error" role="alert">{a.expired}</p>}
      {state === "perfil-pendente" && <p className="auth-error" role="alert">{a.pendingProfile}</p>}
      {(state === "oauth-falhou" || state === "oauth-indisponivel") && <p className="auth-error" role="alert">{t.auth.oauthErr}</p>}
      <AuthForm mode={activeMode} available={authReady()} siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""} next={next} plan={selected?.slug} email={email} t={t.auth} region={loc.region} />
      <Link className="auth-demo-link" href="/explorar">{a.demoLink}</Link>
    </section></main></div>;
}
