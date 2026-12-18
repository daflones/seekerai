// Cria cobrança de assinatura (cartão ou PIX via Stripe Checkout).
// PIX padrão = Stripe: planos usam Pix Automático (mandato autorizado no
// app do banco → renovação automática); packs/domínios são PIX avulso.
// Créditos e planos por PIX usam exclusivamente Stripe Checkout.
// Domínios preservam o provedor configurável (pix_provider).
// Requer JWT do usuário. O plano precisa estar ativo (admin ativa o billing).
// Secrets do provedor ficam no Supabase — nunca no servidor web.

import {
  fail,
  httpError,
  isRecord,
  json,
  optionalEnv,
  readJson,
  requirePost,
  requireUser,
  serviceClient,
} from "../_shared/common.ts";
import { getSetting, requireSecret } from "../_shared/secrets.ts";

const APP_URL = optionalEnv("APP_URL") ?? "https://seekerai.digital";
// API pública MercosulPay (mesmo contrato do projeto iastetic).
const MERCOSUL_API_URL = "https://mercosulpay.com/api/public/v1";
// Mercado Pago — Checkout Pro para pagamento em cartão.
const MP_API_URL = "https://api.mercadopago.com";
const MP_WEBHOOK_URL = `${optionalEnv("SUPABASE_URL") ?? ""}/functions/v1/mercadopago-webhook`;

interface CheckoutBody {
  planSlug?: string;
  method?: string;
  creditPack?: boolean;
  packId?: string;
  currency?: string;
  period?: string;
  domainSiteSlug?: string;
  domainHost?: string;
  /** PIX de plano: true = Pix Automático (mandato recorrente), false = cobrança avulsa. */
  recurring?: boolean;
  fbp?: string;
  fbc?: string;
}

type BillingCurrency = "brl" | "usd" | "eur" | "gbp";

// Período de cobrança — mesmos fatores do front (lib/plans/periods.ts).
const PERIODS: Record<string, { months: number; discount: number; label: string }> = {
  mensal: { months: 1, discount: 0, label: "mensal" },
  trimestral: { months: 3, discount: 0.10, label: "trimestral" },
  anual: { months: 12, discount: 0.20, label: "anual" },
};

// Preços para fora do Brasil: Essential $5/€5 · Pro $15/€15 · King $25/€25.
// O número é o mesmo em USD e EUR (conforme regra de negócio).
const INTL_PRICES: Record<string, number> = {
  essencial: 500,
  pro: 1500,
  king: 2500,
};

// Pacotes avulsos de créditos — somam no saldo (não é assinatura).
// Configuráveis pelo admin em app_settings.credit_packs; fallback = 80% off.
interface PackPrice { credits: number; amountCents: number; intlCents: number }
const DEFAULT_PACKS: Record<string, PackPrice> = {
  pack50: { credits: 50, amountCents: 997, intlCents: 199 },
  pack150: { credits: 150, amountCents: 1797, intlCents: 399 },
  pack250: { credits: 250, amountCents: 2797, intlCents: 599 },
};

async function creditPacks(): Promise<Record<string, PackPrice>> {
  const raw = await getSetting<unknown>("credit_packs", null);
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_PACKS;
  const out: Record<string, PackPrice> = {};
  for (const p of raw) {
    if (!p || typeof p !== "object") continue;
    const id = String((p as Record<string, unknown>).id ?? "");
    const credits = Number((p as Record<string, unknown>).credits);
    const brl = Number((p as Record<string, unknown>).brlCents);
    const intl = Number((p as Record<string, unknown>).intlCents);
    if (id && credits >= 1 && brl >= 100 && intl >= 50) {
      out[id] = { credits: Math.trunc(credits), amountCents: Math.trunc(brl), intlCents: Math.trunc(intl) };
    }
  }
  return Object.keys(out).length ? out : DEFAULT_PACKS;
}

// Sinais antifraude recomendados pelo Stripe Radar: Customer estável por
// usuário (histórico de pagamento) e endereço de faturamento obrigatório
// no Checkout — vai pro PaymentMethod e alimenta o modelo de risco.
function stripeRiskParams(params: URLSearchParams, customerId: string) {
  params.set("customer", customerId);
  params.set("billing_address_collection", "required");
}

async function createStripePackSession(
  userId: string,
  customerId: string,
  currency: BillingCurrency,
  pack: { credits: number; amountCents: number; intlCents: number },
  pix = false,
): Promise<{ id: string; url: string }> {
  const amountCents = currency === "brl" ? pack.amountCents : pack.intlCents;
  const params = new URLSearchParams({
    mode: "payment",
    "line_items[0][price_data][currency]": currency,
    "line_items[0][price_data][unit_amount]": String(amountCents),
    "line_items[0][price_data][product_data][name]": `SeekerAi — +${pack.credits} créditos`,
    "line_items[0][quantity]": "1",
    client_reference_id: userId,
    "metadata[user_id]": userId,
    "metadata[kind]": "credit_pack",
    "metadata[credits]": String(pack.credits),
    "metadata[currency]": currency,
    "payment_intent_data[metadata][user_id]": userId,
    "payment_intent_data[metadata][kind]": "credit_pack",
    success_url: `${APP_URL}/app?checkout=creditos&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${APP_URL}/app/planos?checkout=cancelado`,
  });
  if (pix) params.set("allowed_payment_method_types[0]", "pix");
  stripeRiskParams(params, customerId);
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await requireSecret("STRIPE_SECRET_KEY")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    console.error("[stripe] pack checkout falhou:", res.status, JSON.stringify(data).slice(0, 500));
    throw httpError(502, `Stripe: ${String(isRecord(data.error) ? data.error.message : "").slice(0, 200)}`);
  }
  const url = typeof data.url === "string" ? data.url : null;
  const id = typeof data.id === "string" ? data.id : null;
  if (!url || !id) throw httpError(502, "Resposta inesperada do Stripe");
  return { id, url };
}

async function createStripeDomainSession(
  userId: string,
  customerId: string,
  amountCents: number,
  host: string,
  pix = false,
): Promise<{ id: string; url: string }> {
  const params = new URLSearchParams({
    mode: "payment",
    "line_items[0][price_data][currency]": "brl",
    "line_items[0][price_data][unit_amount]": String(amountCents),
    "line_items[0][price_data][product_data][name]": `SeekerAi — Domínio ${host} (1 ano)`.slice(0, 200),
    "line_items[0][quantity]": "1",
    client_reference_id: userId,
    "metadata[user_id]": userId,
    "metadata[kind]": "domain",
    "metadata[domain_host]": host,
    "payment_intent_data[metadata][user_id]": userId,
    "payment_intent_data[metadata][kind]": "domain",
    success_url: `${APP_URL}/app/dominios?checkout=dominio`,
    cancel_url: `${APP_URL}/app/dominios?checkout=cancelado`,
  });
  if (pix) params.set("allowed_payment_method_types[0]", "pix");
  stripeRiskParams(params, customerId);
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await requireSecret("STRIPE_SECRET_KEY")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    console.error("[stripe] domain checkout falhou:", res.status, JSON.stringify(data).slice(0, 500));
    throw httpError(502, `Stripe: ${String(isRecord(data.error) ? data.error.message : "").slice(0, 200)}`);
  }
  const url = typeof data.url === "string" ? data.url : null;
  const id = typeof data.id === "string" ? data.id : null;
  if (!url || !id) throw httpError(502, "Resposta inesperada do Stripe");
  return { id, url };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// A API devolve 422 genérico tanto pra payload inválido quanto pra
// janelas de instabilidade do gateway PIX deles — e ainda quebra com
// timeouts/5xx esporádicos. Qualquer falha transitória (fetch, 408,
// 422, 429, 5xx) retenta com backoff crescente (~28s no máx.);
// só um 4xx permanente (401/403/400) desiste na hora.
async function postMercosulPix(payload: Record<string, unknown>, tag: string) {
  const backoff = [4000, 8000, 16000];
  let res: Response | null = null;
  let data: Record<string, unknown> = {};
  let lastErr = "";
  for (let attempt = 0; attempt <= backoff.length; attempt++) {
    res = null;
    try {
      res = await fetch(`${MERCOSUL_API_URL}/pix/charges`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${await requireSecret("MERCOSULPAY_API_KEY")}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(20_000),
      });
      data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (res.ok) return isRecord(data.data) ? data.data : data;
      lastErr = `${res.status} ${JSON.stringify(data).slice(0, 200)}`;
      // 4xx permanente (exceto o 422 instável deles) não adianta retentar.
      if (res.status >= 400 && res.status < 500 && res.status !== 422 && res.status !== 429) break;
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
    }
    if (attempt < backoff.length) await sleep(backoff[attempt]);
  }
  console.error(`[mercosulpay] ${tag} falhou:`, lastErr.slice(0, 300));
  throw httpError(502, "MercosulPay recusou a criação do PIX");
}

// MercosulPay passou a exigir o objeto `customer` na cobrança.
// Combinações aceitas: {email} | {} | {name,email,document} —
// name/document parciais isolados são recusados (422). Sem dado
// do pagador, identifica com os dados do admin.
function mercosulCustomer(payer: {
  email?: string | null;
  name?: string | null;
  document?: string | null;
}): Record<string, unknown> {
  const email = payer.email?.trim() || null;
  const name = payer.name?.trim() || null;
  const doc = payer.document?.replace(/\D/g, "") || null;
  if (name && doc) return { name, email: email ?? "contatodaflonedu@gmail.com", document: doc };
  if (email) return { email };
  return { name: "Eduardo Daflon", email: "contatodaflonedu@gmail.com", document: "17239089754" };
}

async function createMercosulDomainPix(
  internalRef: string,
  amountCents: number,
  host: string,
  payerEmail: string | null,
): Promise<Record<string, unknown>> {
  return postMercosulPix({
    amount: amountCents / 100,
    currency: "BRL",
    description: `SeekerAi — Domínio ${host} (1 ano)`.slice(0, 200),
    reference_id: internalRef,
    customer: mercosulCustomer({ email: payerEmail }),
  }, "domain PIX");
}

async function createMercosulPackPix(
  internalRef: string,
  pack: { credits: number; amountCents: number; intlCents: number },
  payerEmail: string | null,
): Promise<Record<string, unknown>> {
  return postMercosulPix({
    amount: pack.amountCents / 100,
    currency: "BRL",
    description: `SeekerAi — +${pack.credits} créditos`,
    reference_id: internalRef,
    customer: mercosulCustomer({ email: payerEmail }),
  }, "pack PIX");
}

// Cupom de desconto único — "once" desconta só a primeira fatura; a
// renovação sai pelo preço cheio. Serve pra primeira compra e upgrade.
// Cupons já conferidos nesta instância — evita uma ida ao Stripe por checkout.
const verifiedCoupons = new Map<string, number>();
const COUPON_CACHE_MS = 10 * 60_000;

async function ensureStripeCoupon(pct: number, prefix = "first-purchase"): Promise<string> {
  const id = `${prefix}-${pct}`;
  const seen = verifiedCoupons.get(id);
  if (seen && Date.now() - seen < COUPON_CACHE_MS) return id;
  const key = await requireSecret("STRIPE_SECRET_KEY");
  const headers = { Authorization: `Bearer ${key}` };
  const res = await fetch(`https://api.stripe.com/v1/coupons/${encodeURIComponent(id)}`, { headers });
  if (res.ok) {
    const c = (await res.json()) as Record<string, unknown>;
    if (c.percent_off === pct && c.duration === "once") { verifiedCoupons.set(id, Date.now()); return id; }
    // Config divergente — recria com os parâmetros certos.
    await fetch(`https://api.stripe.com/v1/coupons/${encodeURIComponent(id)}`, {
      method: "DELETE", headers,
    }).catch(() => {});
  }
  const create = await fetch("https://api.stripe.com/v1/coupons", {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      id,
      name: `${prefix === "upgrade" ? "Upgrade" : "Primeira compra"} -${pct}%`,
      percent_off: String(pct),
      duration: "once",
    }).toString(),
  });
  if (!create.ok) {
    console.error("[stripe] coupon falhou:", create.status);
    throw httpError(502, "Stripe recusou a criação do cupom");
  }
  verifiedCoupons.set(id, Date.now());
  return id;
}

// Cliente Stripe estável por usuário — o Radar aprende o padrão de
// pagamento da pessoa ao longo do tempo em vez de ver um "novo cliente"
// a cada sessão. Sem isso, todo mundo parece suspeito pro modelo.
async function ensureStripeCustomer(
  db: ReturnType<typeof serviceClient>,
  userId: string,
  email: string | null,
): Promise<string> {
  const key = await requireSecret("STRIPE_SECRET_KEY");
  const headers = { Authorization: `Bearer ${key}` };
  const { data: profile } = await db.from("profiles")
    .select("nome,stripe_customer_id").eq("id", userId).maybeSingle();
  const saved = typeof profile?.stripe_customer_id === "string"
    ? profile.stripe_customer_id : null;
  if (saved) {
    const res = await fetch(
      `https://api.stripe.com/v1/customers/${encodeURIComponent(saved)}`,
      { headers },
    );
    if (res.ok) return saved;
  }
  const params = new URLSearchParams({ "metadata[user_id]": userId });
  if (email) params.set("email", email);
  const nome = typeof profile?.nome === "string" ? profile.nome.trim() : "";
  if (nome) params.set("name", nome.slice(0, 200));
  const res = await fetch("https://api.stripe.com/v1/customers", {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/x-www-form-urlencoded" },
    body: params.toString(),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok || typeof data.id !== "string") {
    console.error("[stripe] customer falhou:", res.status);
    throw httpError(502, "Stripe recusou a criação do cliente");
  }
  await db.from("profiles").update({ stripe_customer_id: data.id }).eq("id", userId);
  return data.id;
}

async function createStripeSession(
  plan: { id: string; slug: string; nome: string; preco_centavos: number },
  userId: string,
  customerId: string,
  currency: BillingCurrency,
  amountCents: number,
  months: number,
  periodLabel: string,
  couponId?: string,
  pix = false,
): Promise<{ id: string; url: string }> {
  const params = new URLSearchParams({
    mode: "subscription",
    "line_items[0][price_data][currency]": currency,
    "line_items[0][price_data][unit_amount]": String(amountCents),
    "line_items[0][price_data][recurring][interval]": "month",
    "line_items[0][price_data][recurring][interval_count]": String(months),
    "line_items[0][price_data][product_data][name]": `SeekerAi — ${plan.nome} · ${periodLabel}`,
    "line_items[0][quantity]": "1",
    client_reference_id: userId,
    "metadata[user_id]": userId,
    "metadata[plan_id]": plan.id,
    "metadata[plan_slug]": plan.slug,
    "metadata[currency]": currency,
    "metadata[period_months]": String(months),
    "subscription_data[metadata][user_id]": userId,
    "subscription_data[metadata][plan_id]": plan.id,
    "subscription_data[metadata][period_months]": String(months),
    success_url: `${APP_URL}/app?checkout=sucesso&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${APP_URL}/app?checkout=cancelado`,
  });
  if (couponId) params.set("discounts[0][coupon]", couponId);
  if (pix) {
    // Pix Automático: o cliente autoriza o mandato no app do banco na
    // primeira cobrança e as renovações passam a cair automaticamente
    // (o banco avisa 3 dias antes de cada débito). amount = preço cheio
    // do ciclo — a renovação cobra sem o cupom "once" da primeira compra.
    params.set("allowed_payment_method_types[0]", "pix");
    params.set("payment_method_options[pix][mandate_options][amount]", String(amountCents));
    params.set(
      "payment_method_options[pix][mandate_options][payment_schedule]",
      months === 1 ? "monthly" : months === 3 ? "quarterly" : months === 6 ? "halfyearly" : "yearly",
    );
  }
  stripeRiskParams(params, customerId);

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await requireSecret("STRIPE_SECRET_KEY")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    console.error("[stripe] checkout falhou:", res.status, JSON.stringify(data).slice(0, 500));
    throw httpError(502, `Stripe: ${String(isRecord(data.error) ? data.error.message : "").slice(0, 200)}`);
  }
  const url = typeof data.url === "string" ? data.url : null;
  const id = typeof data.id === "string" ? data.id : null;
  if (!url || !id) throw httpError(502, "Resposta inesperada do Stripe");
  return { id, url };
}

// PIX avulso de plano (toggle de recorrência OFF): mode=payment com o
// valor do ciclo já com desconto embutido — sem cupom, assinatura ou
// mandato. A "renovação" vira um novo checkout, como no PIX MercosulPay.
async function createStripePlanPayment(
  plan: { id: string; slug: string; nome: string },
  userId: string,
  customerId: string,
  amountCents: number,
  months: number,
  periodLabel: string,
): Promise<{ id: string; url: string }> {
  const params = new URLSearchParams({
    mode: "payment",
    "line_items[0][price_data][currency]": "brl",
    "line_items[0][price_data][unit_amount]": String(amountCents),
    "line_items[0][price_data][product_data][name]": `SeekerAi — ${plan.nome} · ${periodLabel}`,
    "line_items[0][quantity]": "1",
    client_reference_id: userId,
    "metadata[user_id]": userId,
    "metadata[plan_id]": plan.id,
    "metadata[plan_slug]": plan.slug,
    "metadata[currency]": "brl",
    "metadata[period_months]": String(months),
    "payment_intent_data[metadata][user_id]": userId,
    "payment_intent_data[metadata][plan_id]": plan.id,
    "payment_intent_data[metadata][period_months]": String(months),
    "allowed_payment_method_types[0]": "pix",
    success_url: `${APP_URL}/app?checkout=sucesso&session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${APP_URL}/app?checkout=cancelado`,
  });
  stripeRiskParams(params, customerId);
  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await requireSecret("STRIPE_SECRET_KEY")}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.toString(),
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    console.error("[stripe] plan pix avulso falhou:", res.status, JSON.stringify(data).slice(0, 500));
    throw httpError(502, `Stripe: ${String(isRecord(data.error) ? data.error.message : "").slice(0, 200)}`);
  }
  const url = typeof data.url === "string" ? data.url : null;
  const id = typeof data.id === "string" ? data.id : null;
  if (!url || !id) throw httpError(502, "Resposta inesperada do Stripe");
  return { id, url };
}

async function createMercosulPix(
  plan: { id: string; slug: string; nome: string; preco_centavos: number },
  internalRef: string,
  amountCents: number,
  periodLabel: string,
  payerEmail: string | null,
): Promise<Record<string, unknown>> {
  return postMercosulPix({
    amount: amountCents / 100,
    currency: "BRL",
    description: `SeekerAi — ${plan.nome} · ${periodLabel}`.slice(0, 200),
    reference_id: internalRef,
    customer: mercosulCustomer({ email: payerEmail }),
  }, "cobrança PIX");
}

// Checkout Pro do Mercado Pago — hosted, cartão apenas (PIX/boleto ficam
// excluídos porque o PIX já é atendido pelo MercosulPay). O external_reference
// carrega o payments.provider_ref — o webhook casa por ele.
async function createMpPreference(opts: {
  title: string;
  internalRef: string;
  payerEmail: string | null;
  amountCents: number;
}): Promise<{ id: string; url: string }> {
  const res = await fetch(`${MP_API_URL}/checkout/preferences`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${await requireSecret("MERCADOPAGO_ACCESS_TOKEN")}`,
      "Content-Type": "application/json",
      "X-Idempotency-Key": opts.internalRef,
    },
    body: JSON.stringify({
      items: [{
        title: opts.title.slice(0, 250),
        quantity: 1,
        unit_price: Math.round(opts.amountCents) / 100,
        currency_id: "BRL",
      }],
      external_reference: opts.internalRef,
      ...(opts.payerEmail ? { payer: { email: opts.payerEmail } } : {}),
      back_urls: {
        success: `${APP_URL}/app?checkout=sucesso`,
        failure: `${APP_URL}/app?checkout=cancelado`,
        pending: `${APP_URL}/app?checkout=sucesso`,
      },
      auto_return: "approved",
      notification_url: MP_WEBHOOK_URL,
      payment_methods: {
        excluded_payment_types: [
          { id: "ticket" },
          { id: "bank_transfer" },
          { id: "atm" },
        ],
        installments: 12,
      },
      statement_descriptor: "SEEKERAI",
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    console.error("[mercadopago] preference falhou:", res.status, JSON.stringify(data).slice(0, 300));
    throw httpError(502, "Mercado Pago recusou a criação do checkout");
  }
  const url = typeof data.init_point === "string" ? data.init_point : null;
  const id = typeof data.id === "string" ? data.id : null;
  if (!url || !id) throw httpError(502, "Resposta inesperada do Mercado Pago");
  return { id, url };
}

function pickDeep(obj: Record<string, unknown>, keys: string[]): string | null {
  for (const key of keys) {
    const value = obj[key];
    if (typeof value === "string" && value.length > 0) return value;
    if (isRecord(value)) {
      const nested = pickDeep(value, keys);
      if (nested) return nested;
    }
  }
  return null;
}

Deno.serve(async (req) => {
  try {
    requirePost(req);
    const user = await requireUser(req);
    const body = await readJson<CheckoutBody>(req);

    const method = body.method === "pix" ? "pix" : body.method === "card" ? "card" : null;
    if (!method) throw httpError(400, "Informe method (card|pix)");
    if (body.currency !== undefined && body.currency !== "brl" &&
        body.currency !== "usd" && body.currency !== "eur" && body.currency !== "gbp") {
      throw httpError(400, "Unsupported currency");
    }
    const currency: BillingCurrency =
      body.currency === "usd" || body.currency === "eur" || body.currency === "gbp"
        ? body.currency : "brl";
    // Fora do Brasil: PIX é método brasileiro — só cartão via Stripe.
    if (currency !== "brl" && method === "pix") {
      throw httpError(400, "PIX is only available in Brazil — use card");
    }
    const db = serviceClient();

    // Provedor do botão Cartão — admin alterna em app_settings
    // (card_provider = mercadopago | stripe) para o checkout em BRL.
    // Padrão: Stripe. Se o Stripe falhar num checkout BRL, cai pro
    // Mercado Pago como fallback. Internacional é sempre Stripe.
    // As duas configurações saem juntas (cache de instância em getSetting).
    const [cardSetting, pixSetting] = await Promise.all([
      getSetting("card_provider", "stripe"),
      getSetting("pix_provider", "stripe"),
    ]);
    const cardProvider = currency !== "brl"
      ? "stripe"
      : cardSetting === "mercadopago"
        ? "mercadopago" : "stripe";
    if (method === "card" && currency !== "brl" && cardProvider === "mercadopago") {
      throw httpError(400, "Card checkout is temporarily unavailable for international orders");
    }

    // Provedor do botão PIX — padrão Stripe (Pix Automático: plano renova
    // sozinho via mandato no app do banco; extrato sai em nome da empresa).
    // app_settings.pix_provider = stripe | mercosulpay (fallback/legado).
    const pixProvider = pixSetting === "mercosulpay"
      ? "mercosulpay" : "stripe";

    // Cookies do Pixel enviados pelo cliente + IP/UA repassados pelo
    // proxy web (o IP daqui seria o do servidor Next) — o webhook usa
    // tudo no user_data do evento Purchase (CAPI) pra casar a conversão
    // com a sessão do anúncio.
    const fb = {
      fbp: typeof body.fbp === "string" ? body.fbp.slice(0, 200) : undefined,
      fbc: typeof body.fbc === "string" ? body.fbc.slice(0, 200) : undefined,
      ip: typeof body._client_ip === "string" ? body._client_ip.slice(0, 60) : undefined,
      ua: typeof body._client_ua === "string" ? body._client_ua.slice(0, 400) : undefined,
    };
    const fbMeta = (fb.fbp || fb.fbc || fb.ip || fb.ua) ? { fb } : {};

    // Pacote avulso de créditos — porta de entrada pra quem ainda não
    // assina ("sem compromisso mensal"). O webhook soma no saldo igual.
    if (body.creditPack === true) {
      const packs = await creditPacks();
      const pack = packs[typeof body.packId === "string" ? body.packId : "pack50"]
        ?? packs[Object.keys(packs)[0]] ?? DEFAULT_PACKS.pack50;
      const internalRef = crypto.randomUUID();
      const { error } = await db.from("payments").insert({
        user_id: user.id,
        plan_id: null,
        provider: method === "card" ? cardProvider : "stripe",
        provider_ref: internalRef,
        method,
        amount_cents: currency === "brl" ? pack.amountCents : pack.intlCents,
        currency,
        status: "pending",
        metadata: { kind: "credit_pack", credits: pack.credits, currency, ...fbMeta },
      });
      if (error) throw httpError(500, `Falha ao registrar pagamento: ${error.message}`);

      if (method === "card") {
        if (cardProvider === "mercadopago") {
          try {
            const pref = await createMpPreference({
              title: `SeekerAi — +${pack.credits} créditos`,
              internalRef, payerEmail: user.email ?? null,
              amountCents: currency === "brl" ? pack.amountCents : pack.intlCents,
            });
            return json({ provider: "mercadopago", method, checkoutUrl: pref.url, reference: internalRef });
          } catch (err) {
            await db.from("payments").update({ status: "failed" })
              .eq("provider", "mercadopago").eq("provider_ref", internalRef);
            throw err;
          }
        }
        // provider_ref do Stripe precisa ser o id da sessão — o webhook casa por ele.
        try {
          const customerId = await ensureStripeCustomer(db, user.id, user.email);
          const session = await createStripePackSession(user.id, customerId, currency, pack);
          await db.from("payments")
            .update({ provider_ref: session.id })
            .eq("provider", "stripe").eq("provider_ref", internalRef);
          return json({ provider: "stripe", method, checkoutUrl: session.url, reference: session.id });
        } catch (stripeErr) {
          // Fallback BRL: Stripe fora → Mercado Pago assume o checkout.
          if (currency !== "brl") throw stripeErr;
          console.error("[checkout] stripe falhou — fallback mercadopago:", stripeErr);
          await db.from("payments").update({ provider: "mercadopago" })
            .eq("provider", "stripe").eq("provider_ref", internalRef);
          try {
            const pref = await createMpPreference({
              title: `SeekerAi — +${pack.credits} créditos`,
              internalRef, payerEmail: user.email ?? null, amountCents: pack.amountCents,
            });
            return json({ provider: "mercadopago", method, checkoutUrl: pref.url, reference: internalRef });
          } catch (mpErr) {
            await db.from("payments").update({ status: "failed" })
              .eq("provider", "mercadopago").eq("provider_ref", internalRef);
            throw mpErr;
          }
        }
      }
      // One-off credit PIX is always hosted by Stripe. Do not silently
      // switch the provider or expose a legacy copy/paste QR in the app.
      try {
        const customerId = await ensureStripeCustomer(db, user.id, user.email);
        const session = await createStripePackSession(user.id, customerId, currency, pack, true);
        await db.from("payments").update({ provider_ref: session.id })
          .eq("provider", "stripe").eq("provider_ref", internalRef);
        return json({ provider: "stripe", method, checkoutUrl: session.url, reference: session.id });
      } catch (err) {
        await db.from("payments").update({ status: "failed" })
          .eq("provider", "stripe").eq("provider_ref", internalRef);
        throw err;
      }
    }

    // Domínio próprio — anuidade única, ativação manual em até 48h.
    if (typeof body.domainHost === "string" && body.domainHost.trim()) {
      const siteSlug = typeof body.domainSiteSlug === "string" ? body.domainSiteSlug.trim() : "";
      const host = body.domainHost.trim().toLowerCase().replace(/^www\./, "");
      if (!siteSlug) throw httpError(400, "Informe o site");
      if (!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host)) {
        throw httpError(400, "Domínio inválido — use o formato exemplo.com.br");
      }
      const { data: site } = await db.from("sites")
        .select("slug,nome,publicado,lead_id,config").eq("slug", siteSlug).maybeSingle();
      if (!site || !site.publicado) throw httpError(404, "Site não encontrado");
      let owns = false;
      if (site.lead_id) {
        const { data: lead } = await db.from("leads")
          .select("user_id").eq("id", site.lead_id).maybeSingle();
        owns = lead?.user_id === user.id;
      }
      const cfg = isRecord(site.config) ? site.config : {};
      if (!owns && cfg.owner === user.id) owns = true;
      if (!owns) throw httpError(403, "Este site não é seu");

      const { data: live } = await db.from("domains")
        .select("id").eq("site_slug", siteSlug)
        .in("status", ["pending_setup", "active"]).limit(1);
      if (live && live.length > 0) {
        throw httpError(409, "Este site já tem um domínio em andamento");
      }

      const { data: priceRow } = await db.from("app_settings")
        .select("value").eq("key", "domain_price_cents").maybeSingle();
      const priceCents = Math.min(1_000_000, Math.max(500, Number(priceRow?.value ?? 6999) || 6999));

      // Pedidos não pagos do mesmo site são descartados junto com a cobrança.
      const { data: stale } = await db.from("domains")
        .select("id,payment_id").eq("site_slug", siteSlug).eq("status", "pending_payment");
      for (const d of stale ?? []) {
        if (d.payment_id) {
          await db.from("payments")
            .update({ status: "expired" }).eq("id", d.payment_id).eq("status", "pending");
        }
        await db.from("domains").update({ status: "removed" }).eq("id", d.id);
      }

      const { data: domain, error: domainError } = await db.from("domains").insert({
        user_id: user.id,
        site_slug: siteSlug,
        desired_host: host,
        status: "pending_payment",
        price_cents: priceCents,
      }).select("id").single();
      if (domainError || !domain) throw httpError(500, "Falha ao registrar o pedido de domínio");

      const internalRef = crypto.randomUUID();
      const { data: payment, error: payError } = await db.from("payments").insert({
        user_id: user.id,
        plan_id: null,
        provider: method === "card" ? cardProvider : pixProvider,
        provider_ref: internalRef,
        method,
        amount_cents: priceCents,
        currency: "brl",
        status: "pending",
        metadata: { kind: "domain", domain_id: domain.id, currency: "brl", ...fbMeta },
      }).select("id").single();
      if (payError || !payment) {
        throw httpError(500, `Falha ao registrar pagamento: ${payError?.message ?? "erro"}`);
      }
      await db.from("domains").update({ payment_id: payment.id }).eq("id", domain.id);

      if (method === "card") {
        if (cardProvider === "mercadopago") {
          try {
            const pref = await createMpPreference({
              title: `SeekerAi — Domínio ${host}`,
              internalRef, payerEmail: user.email ?? null, amountCents: priceCents,
            });
            return json({ provider: "mercadopago", method, checkoutUrl: pref.url, domainId: domain.id });
          } catch (err) {
            await db.from("payments").update({ status: "failed" }).eq("id", payment.id);
            await db.from("domains").update({ status: "removed" }).eq("id", domain.id);
            throw err;
          }
        }
        try {
          const customerId = await ensureStripeCustomer(db, user.id, user.email);
          const session = await createStripeDomainSession(user.id, customerId, priceCents, host);
          await db.from("payments")
            .update({ provider_ref: session.id })
            .eq("id", payment.id);
          return json({ provider: "stripe", method, checkoutUrl: session.url, domainId: domain.id });
        } catch (stripeErr) {
          // Fallback BRL: Stripe fora → Mercado Pago assume o checkout.
          if (currency !== "brl") throw stripeErr;
          console.error("[checkout] stripe falhou — fallback mercadopago:", stripeErr);
          await db.from("payments").update({ provider: "mercadopago" }).eq("id", payment.id);
          try {
            const pref = await createMpPreference({
              title: `SeekerAi — Domínio ${host}`,
              internalRef, payerEmail: user.email ?? null, amountCents: priceCents,
            });
            return json({ provider: "mercadopago", method, checkoutUrl: pref.url, domainId: domain.id });
          } catch (mpErr) {
            await db.from("payments").update({ status: "failed" }).eq("id", payment.id);
            await db.from("domains").update({ status: "removed" }).eq("id", domain.id);
            throw mpErr;
          }
        }
      }
      if (pixProvider === "stripe") {
        try {
          const customerId = await ensureStripeCustomer(db, user.id, user.email);
          const session = await createStripeDomainSession(user.id, customerId, priceCents, host, true);
          await db.from("payments").update({ provider_ref: session.id }).eq("id", payment.id);
          return json({ provider: "stripe", method, checkoutUrl: session.url, domainId: domain.id });
        } catch (stripeErr) {
          console.error("[checkout] stripe pix falhou — fallback mercosulpay:", stripeErr);
          await db.from("payments").update({ provider: "mercosulpay" }).eq("id", payment.id);
        }
      }
      try {
        const charge = await createMercosulDomainPix(internalRef, priceCents, host, user.email ?? null);
        return json({
          provider: "mercosulpay", method, reference: internalRef, domainId: domain.id,
          qrCode: pickDeep(charge, ["qr_code", "qrCode", "emv", "pix_copy_paste"]),
          qrCodeImage: pickDeep(charge, ["qr_code_image", "qrCodeBase64"]),
          expiresAt: pickDeep(charge, ["expires_at", "expiration", "expiresAt"]),
        });
      } catch (err) {
        await db.from("payments").update({ status: "failed" }).eq("id", payment.id);
        await db.from("domains").update({ status: "removed" }).eq("id", domain.id);
        throw err;
      }
    }

    const period = PERIODS[typeof body.period === "string" ? body.period : ""]
      ? body.period!
      : "mensal";
    const periodDef = PERIODS[period];

    const planSlug = typeof body.planSlug === "string" ? body.planSlug.trim() : "";
    if (!planSlug) throw httpError(400, "Informe planSlug");
    // Todas as leituras do checkout de plano numa rodada só — antes eram até
    // 7 idas sequenciais ao banco antes de falar com o Stripe.
    const [
      { data: plan, error: planError },
      { data: active },
      { data: discRow },
      { data: prevPaid },
      { data: lapsedRows },
      { data: winRow },
      { data: upgRow },
    ] = await Promise.all([
      db.from("plans")
        .select("id, slug, nome, preco_centavos, intl_prices, ativo, ordem")
        .eq("slug", planSlug)
        .maybeSingle(),
      db.from("subscriptions")
        .select("id, status, plan_id, billing_months, plans:plan_id(slug, ordem)")
        .eq("user_id", user.id)
        .in("status", ["pending", "active", "past_due"])
        .limit(1),
      db.from("app_settings")
        .select("value").eq("key", "first_purchase_discount_pct").maybeSingle(),
      db.from("payments")
        .select("id").eq("user_id", user.id).eq("status", "paid").limit(1),
      db.from("subscriptions").select("id")
        .eq("user_id", user.id)
        .in("status", ["past_due", "canceled", "expired"]).limit(1),
      db.from("app_settings")
        .select("value").eq("key", "winback_discount_pct").maybeSingle(),
      db.from("app_settings")
        .select("value").eq("key", "upgrade_discounts").maybeSingle(),
    ]);
    if (planError || !plan) throw httpError(404, "Plano não encontrado");
    if (!plan.ativo || plan.preco_centavos <= 0) {
      throw httpError(409, "Este plano ainda não está disponível para contratação");
    }

    // Troca de plano (upgrade OU downgrade): o pagamento confirma e o
    // confirm_plan_payment reaponta a assinatura atual pro novo plano —
    // novo ciclo e nova cota passam a valer na hora. Só bloqueia a
    // recompra do mesmo plano+período (perderia o ciclo pago sem ganho);
    // mesmo plano em período maior (mensal→anual) segue como upgrade.
    const cur = active?.[0];
    // past_due = assinatura morta: recomprar o mesmo plano é reativação,
    // não duplicidade — libera (o 409 só protege quem está ativo/pendente).
    if (cur && cur.status !== "past_due" && cur.plan_id === plan.id && periodDef.months <= (cur.billing_months ?? 1)) {
      throw httpError(409, "Você já está neste plano — escolha outro plano ou um período maior");
    }
    // Marca a troca no metadata do pagamento — o financeiro distingue
    // upgrade/downgrade/extensão de período de assinatura nova.
    const curPlan = cur && isRecord(cur.plans) ? cur.plans : null;
    const planChange = !cur ? null
      : cur.plan_id !== plan.id
        ? (Number(plan.ordem) || 0) > (Number(curPlan?.ordem) || 0) ? "upgrade" : "downgrade"
        : "periodo";
    const changeMeta = planChange
      ? { plan_change: planChange, from_plan: String(curPlan?.slug ?? "") }
      : {};

    // Preço cobrado: BRL usa o preço do banco; USD/EUR/GBP usam o
    // intl_prices configurado no admin (fallback: tabela antiga p/ USD/EUR).
    // Desconto do período aplica sobre a mensalidade equivalente; o ciclo
    // cobra o total (equivalente × meses).
    const intlCfg = isRecord(plan.intl_prices) ? plan.intl_prices : {};
    const intlCents = Number(intlCfg[currency]);
    const baseCents = currency === "brl"
      ? plan.preco_centavos
      : Number.isFinite(intlCents) && intlCents > 0
        ? Math.trunc(intlCents)
        : (currency === "usd" || currency === "eur") && INTL_PRICES[plan.slug]
          ? INTL_PRICES[plan.slug]
          : undefined;
    if (!baseCents) {
      throw httpError(409, "Este plano não está disponível nesta região");
    }
    const monthlyEquiv = Math.round(baseCents * (100 - periodDef.discount * 100) / 100);
    const amountCents = monthlyEquiv * periodDef.months;

    // Desconto de primeira compra (admin > financeiro). Só vale para quem
    // nunca teve pagamento confirmado — no Stripe entra como cupom "once"
    // (a renovação cobra o valor cheio); no PIX a cobrança já nasce com
    // o preço final descontado.
    const settingPct = Math.min(90, Math.max(0, Math.trunc(Number(discRow?.value ?? 0)) || 0));
    const paidBefore = Boolean(prevPaid?.length);
    let discountPct = 0;
    if (settingPct > 0 && !paidBefore) discountPct = settingPct;
    // Reativação (winback): assinatura vencida/cancelada + histórico de
    // pagamento → desconto da campanha (admin > financeiro). Prioridade
    // fica abaixo do desconto de upgrade e acima do de primeira compra.
    let winbackPct = 0;
    if (paidBefore) {
      const lapsed = cur
        ? cur.status === "past_due"
        : Boolean(lapsedRows?.length);
      if (lapsed) {
        winbackPct = Math.min(90, Math.max(0, Math.trunc(Number(winRow?.value ?? 0)) || 0));
      }
    }
    // Desconto de upgrade (admin > planos): por transição "de:para" — só
    // vale na evolução de plano, nunca em downgrade nem extensão de
    // período. No Stripe entra como cupom "once": a renovação cobra
    // o preço cheio do plano novo.
    let upgradePct = 0;
    if (planChange === "upgrade") {
      const raw = isRecord(upgRow?.value) ? upgRow.value[`${curPlan?.slug ?? ""}:${plan.slug}`] : null;
      upgradePct = Math.min(90, Math.max(0, Math.trunc(Number(raw)) || 0));
    }
    const effPct = upgradePct > 0 ? upgradePct : Math.max(discountPct, winbackPct);
    const discKind = upgradePct > 0 ? "upgrade" : winbackPct > 0 && effPct === winbackPct ? "winback" : "first-purchase";
    const chargedCents = effPct > 0
      ? Math.max(100, Math.round(amountCents * (100 - effPct) / 100))
      : amountCents;
    const discMeta = effPct > 0
      ? { discount_pct: effPct, full_amount_cents: amountCents,
          ...(upgradePct > 0 ? { upgrade_discount: true } : discKind === "winback" ? { winback_discount: true } : {}) }
      : {};

    // Checkouts de plano abandonados: se o usuário gerar um novo, os antigos
    // são cancelados para que um PIX/cartão pago depois não ative dois ciclos.
    // Roda junto com as chamadas ao Stripe; é aguardado antes de gravar o
    // pagamento novo (o insert precisa vir depois da expiração).
    const expirePending = db.from("payments")
      .update({ status: "expired" })
      .eq("user_id", user.id)
      .eq("status", "pending")
      .not("plan_id", "is", null)
      .then(() => {}, () => {});

    if (method === "card") {
      // Stripe primeiro (padrão); se a API falhar num checkout BRL, cai
      // pro Mercado Pago como fallback — mesma cobrança, provider trocado.
      let stripeSession: { id: string; url: string } | null = null;
      if (cardProvider === "stripe") {
        try {
          // Cupom e cliente Stripe em paralelo.
          const [couponId, customerId] = await Promise.all([
            effPct > 0 ? ensureStripeCoupon(effPct, discKind) : Promise.resolve(undefined),
            ensureStripeCustomer(db, user.id, user.email),
          ]);
          stripeSession = await createStripeSession(
            plan, user.id, customerId, currency, amountCents, periodDef.months, periodDef.label, couponId,
          );
        } catch (err) {
          if (currency !== "brl") throw err;
          console.error("[checkout] stripe falhou — fallback mercadopago:", err);
        }
      }
      await expirePending;
      if (stripeSession) {
        const { error } = await db.from("payments").insert({
          user_id: user.id,
          plan_id: plan.id,
          provider: "stripe",
          provider_ref: stripeSession.id,
          method: "card",
          amount_cents: chargedCents,
          currency,
          status: "pending",
          metadata: { currency, period, months: periodDef.months, ...discMeta, ...changeMeta, ...fbMeta },
        });
        if (error) throw httpError(500, `Falha ao registrar pagamento: ${error.message}`);
        return json({ provider: "stripe", method, checkoutUrl: stripeSession.url, reference: stripeSession.id });
      }
      // Cobrança única por período — a renovação é um novo checkout,
      // mesmo ciclo de vida dos pagamentos PIX.
      const internalRef = crypto.randomUUID();
      const { error } = await db.from("payments").insert({
        user_id: user.id,
        plan_id: plan.id,
        provider: "mercadopago",
        provider_ref: internalRef,
        method: "card",
        amount_cents: chargedCents,
        currency,
        status: "pending",
        metadata: { period, months: periodDef.months, currency, ...discMeta, ...changeMeta, ...fbMeta },
      });
      if (error) throw httpError(500, `Falha ao registrar pagamento: ${error.message}`);
      try {
        const pref = await createMpPreference({
          title: `SeekerAi — ${plan.nome} · ${periodDef.label}`,
          internalRef, payerEmail: user.email ?? null, amountCents: chargedCents,
        });
        return json({ provider: "mercadopago", method, checkoutUrl: pref.url, reference: internalRef });
      } catch (err) {
        await db.from("payments").update({ status: "failed" })
          .eq("provider", "mercadopago").eq("provider_ref", internalRef);
        throw err;
      }
    }

    // PIX via Stripe — assinatura com Pix Automático: o cliente autoriza o
    // mandato no app do banco e o plano renova sozinho a cada ciclo (aviso
    // de pré-débito 3 dias antes, enviado pelo banco). checkout.session
    // chega "unpaid"; a confirmação real vem em async_payment_succeeded.
    // Plans also stay on Stripe: a recurring mandate must never silently
    // become a one-off payment with a different provider.
    try {
      const pixRecurringEarly = body.recurring !== false;
      const [customerId, pixCoupon] = await Promise.all([
        ensureStripeCustomer(db, user.id, user.email),
        pixRecurringEarly && effPct > 0 ? ensureStripeCoupon(effPct, discKind) : Promise.resolve(undefined),
      ]);
      // Toggle do checkout: recorrência ON (padrão) → assinatura com Pix
      // Automático (mandato autorizado no banco, renova sozinho a cada
      // ciclo); OFF → cobrança PIX única pelo período — renovar depois
      // é um novo checkout. O desconto já vem embutido no amount.
      const pixRecurring = body.recurring !== false;
      const session = pixRecurring
        ? await createStripeSession(
            plan, user.id, customerId, "brl", amountCents, periodDef.months,
            periodDef.label,
            pixCoupon,
            true,
          )
        : await createStripePlanPayment(
            plan, user.id, customerId, chargedCents, periodDef.months, periodDef.label,
          );
      await expirePending;
      const { error: pixErr } = await db.from("payments").insert({
        user_id: user.id,
        plan_id: plan.id,
        provider: "stripe",
        provider_ref: session.id,
        method: "pix",
        amount_cents: chargedCents,
        currency: "brl",
        status: "pending",
        metadata: { currency: "brl", period, months: periodDef.months,
          pix_automatico: pixRecurring, ...discMeta, ...changeMeta, ...fbMeta },
      });
      if (pixErr) throw httpError(500, `Falha ao registrar pagamento: ${pixErr.message}`);
      return json({ provider: "stripe", method, checkoutUrl: session.url, reference: session.id });
    } catch (stripeErr) {
      console.error("[checkout] stripe pix checkout falhou:", stripeErr);
      throw stripeErr;
    }

  } catch (err) {
    return fail(err);
  }
});
