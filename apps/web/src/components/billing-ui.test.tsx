import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LeadWorkspace } from "./lead-workspace";
import type { LeadRow } from "@/lib/app-client";
import { OutOfCredits, isCreditsError } from "./out-of-credits";
import { PaymentChoices, PixAutoRenewToggle, PlanCheckout } from "./plan-checkout";
import { BillingPageHeading } from "./billing-page-heading";
import { getBillingUiMessages } from "@/lib/i18n/billing-ui-messages";
import { getMessages } from "@/lib/i18n/messages";
import { parseLocaleTag, CREDIT_PACKS } from "@/lib/i18n/shared";
import { previewPlanCards } from "@/lib/plans/preview";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

vi.mock("./lead-assistant", () => ({ LeadAssistant: () => null }));

describe("billing presentation and credit access", () => {
  it("offers one-off credits after dismissing the modal regardless of subscription/trial flags", () => {
    for (const trial of [true, false]) {
      const html = renderToStaticMarkup(<OutOfCredits lang="pt" trial={trial} expired />);
      expect(html).toContain("Créditos insuficientes para esta ação");
      expect(html).toContain("não precisa assinar");
      expect(html).toMatch(/<button[^>]*>Adicionar créditos<\/button>/);
      expect(html).toContain('href="/app/planos"');
      expect(html).not.toContain("Essa ação é pra assinantes");
      expect(html).not.toContain("upsell-plans");
    }
  });
  it("provides complete labels and localized one-off credit notices in all six languages", () => {
    for (const lang of ["pt", "en", "es", "fr", "de", "it"] as const) {
      const b = getBillingUiMessages(lang);
      expect(Object.keys(b)).toEqual(Object.keys(getBillingUiMessages("pt")));
      expect(Object.values(b).every(text => text.trim())).toBe(true);
      const html = renderToStaticMarkup(<OutOfCredits lang={lang} />);
      expect(html).toContain(b.insufficientTitle);
      if (lang !== "pt") expect(b.insufficientBody).not.toBe(getBillingUiMessages("pt").insufficientBody);
    }
  });
  it("renders configured card information instead of a generic featured label or sample benefits", () => {
    const plan = structuredClone(previewPlanCards[0]);
    plan.content.badge = "Destaque configurado";
    plan.content.description = "Texto exclusivo definido no painel.";
    plan.content.cta = "Escolher configuração do admin";
    plan.featured = true;
    plan.content.features = Array.from({ length: 9 }, (_, i) => ({ id: `feature-${i}`, text: `Recurso configurado ${i}`, visible: i !== 7, highlight: false, icon: "check" as const }));
    const html = renderToStaticMarkup(<PlanCheckout plans={[plan]} hasSubscription={false} currentPlanSlug={null} locale={parseLocaleTag("pt-BR")} t={getMessages("pt").plansPage} />);
    expect(html).toContain("Destaque configurado");
    expect(html).toContain("Texto exclusivo definido no painel.");
    expect(html.match(/Escolher configuração do admin/g)).toHaveLength(1);
    expect(html).toMatch(/<button[^>]*>Escolher configuração do admin/);
    expect(html).toContain("Recurso configurado 8");
    expect(html).not.toContain("Recurso configurado 7");
    expect(html).not.toContain("MAIS ESCOLHIDO");
  });
  it("shows the PIX auto-renew switch on by default", () => {
    const html = renderToStaticMarkup(<PixAutoRenewToggle locale={parseLocaleTag("pt-BR")} />);
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain("Cobrança automática no PIX");
  });

  it("keeps payment methods, period controls and packs available to non-subscribers", () => {
    const loc = parseLocaleTag("pt-BR");
    const html = renderToStaticMarkup(<PlanCheckout plans={previewPlanCards} hasSubscription={false} currentPlanSlug={null} locale={loc} t={getMessages("pt").plansPage} planCredits={{ essencial: 100 }} />);
    expect(html).toContain('id="assinaturas"');
    expect(html).toContain('id="creditos"');
    expect(html).toContain("créditos por ciclo");
    // Each paid offer opens a shared method selector; no duplicate per-card PIX controls.
    expect(html.match(/class="button button-primary co-cta"/g)?.length)
      .toBe(previewPlanCards.filter(p => p.priceCents > 0).length + CREDIT_PACKS.length);
    const methods = renderToStaticMarkup(<PaymentChoices locale={loc} method="pix" busy={false} onSelect={vi.fn()} />);
    expect(methods).toContain("<strong>PIX</strong>");
    expect(methods).toContain("<strong>Cartão</strong>");
    expect(methods.match(/role="radio"/g)).toHaveLength(2);
    expect(methods.match(/aria-checked="true"/g)).toHaveLength(1);
    expect(html).toContain('role="switch"');
    expect(html).toContain('aria-checked="true"');
    expect(html).toContain("Trimestral");
    for (const pack of CREDIT_PACKS) expect(html).toContain(`+${pack.credits}`);
  });
  it("keeps packs accessible with no displayed plans and limits payment methods to the region", () => {
    const loc = parseLocaleTag("en-US");
    const html = renderToStaticMarkup(<PlanCheckout plans={[]} hasSubscription={false} currentPlanSlug={null} locale={loc} t={getMessages("en").plansPage} />);
    expect(html).toContain('id="creditos"');
    expect(html).toContain("+50");
    const methods = renderToStaticMarkup(<PaymentChoices locale={loc} method="card" busy={true} onSelect={vi.fn()} />);
    expect(methods).not.toContain("PIX");
    expect(methods.match(/role="radio"/g)).toHaveLength(1);
    expect(methods).toContain("disabled");
    expect(html).not.toContain('role="switch"');
  });
  it("shows the current subscription, transition options and one-off packs together", () => {
    const loc = parseLocaleTag("pt-BR");
    const html = renderToStaticMarkup(<PlanCheckout plans={previewPlanCards} hasSubscription currentPlanSlug="pro" locale={loc} t={getMessages("pt").plansPage} />);
    expect(html).toContain('class="plan-now"');
    expect(html).toContain("plan-grid-upgrades");
    expect(html).toContain('id="creditos"');
  });
  it("distinguishes zero wallet balance from unavailable wallet data", () => {
    const zero = renderToStaticMarkup(<BillingPageHeading lang="pt" balance={0} />);
    const unavailable = renderToStaticMarkup(<BillingPageHeading lang="pt" balance={null} />);
    expect(zero).toContain("0<small>");
    expect(unavailable).toContain("—<small>");
  });
  it("hides only the support-image journey step while retaining the website, outreach and Social actions", () => {
    const lead: LeadRow = { id: "lead-1", service_slug: "sites", place_id: null, nome: "Estabelecimento", endereco: null, bairro: null, cidade: null, uf: null, telefone: null, site: null, avaliacao: null, total_avaliacoes: null, categoria: null, maps_url: null, imagem: null, instagram: null, status: "novo", whatsapp: null, notas: null, valor_fechado: null, created_at: "2026-12-04T00:00:00Z" };
    const t = getMessages("pt").lead;
    const html = renderToStaticMarkup(<LeadWorkspace lead={lead} outputs={[]} serviceName="Sites" enabledActions={["generate_site", "generate_image", "sales_reply"]} t={t} />);
    expect(html).toMatch(/<li[^>]*hidden=""[^>]*data-support-image-step="true"/);
    expect(html).toContain(t.step1);
    expect(html).toContain(t.step2);
    expect(html).toContain("social");
  });
  it("recognizes credit-reservation failures without treating ordinary payment failures as low balance", () => {
    expect(isCreditsError("Créditos insuficientes")).toBe(true);
    expect(isCreditsError("insufficient credits")).toBe(true);
    expect(isCreditsError("Cartão recusado")).toBe(false);
  });
});

// The support-image step stays in source so its generation/output contracts
// remain intact, but it is absent from the visible/accessibility journey.
