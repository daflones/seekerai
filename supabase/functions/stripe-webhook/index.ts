// Webhook Stripe → Supabase Edge Function (sem JWT: a assinatura é a auth).
// Deploy: supabase functions deploy stripe-webhook --no-verify-jwt
// URL:    https://<ref>.supabase.co/functions/v1/stripe-webhook

import {
  fail,
  hmacSha256Hex,
  httpError,
  isRecord,
  json,
  requirePost,
  serviceClient,
  timingSafeEqual,
} from "../_shared/common.ts";
import { requireSecret } from "../_shared/secrets.ts";
import { trackPlanSignup, trackPurchase } from "../_shared/meta.ts";

const SIGNATURE_TOLERANCE_SECONDS = 300;

function parseSignatureHeader(header: string): { ts: string; signatures: string[] } {
  const ts = header.split(",").find((p) => p.startsWith("t="))?.slice(2) ?? "";
  const signatures = header
    .split(",")
    .filter((p) => p.startsWith("v1="))
    .map((p) => p.slice(3));
  return { ts, signatures };
}

async function verifyStripeSignature(rawBody: string, header: string | null): Promise<void> {
  if (!header) throw httpError(401, "Assinatura ausente");
  const { ts, signatures } = parseSignatureHeader(header);
  if (!ts || signatures.length === 0) throw httpError(401, "Assinatura malformada");
  const age = Math.abs(Math.floor(Date.now() / 1000) - Number(ts));
  if (!Number.isFinite(age) || age > SIGNATURE_TOLERANCE_SECONDS) {
    throw httpError(401, "Assinatura expirada");
  }
  const expected = await hmacSha256Hex(
    await requireSecret("STRIPE_WEBHOOK_SECRET"),
    `${ts}.${rawBody}`,
  );
  if (!signatures.some((sig) => timingSafeEqual(sig, expected))) {
    throw httpError(401, "Assinatura inválida");
  }
}

async function stripeGet(path: string): Promise<Record<string, unknown>> {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    headers: { Authorization: `Bearer ${await requireSecret("STRIPE_SECRET_KEY")}` },
  });
  if (!res.ok) throw httpError(502, `Stripe respondeu ${res.status}`);
  return (await res.json()) as Record<string, unknown>;
}

async function stripeDelete(path: string): Promise<void> {
  const res = await fetch(`https://api.stripe.com/v1/${path}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${await requireSecret("STRIPE_SECRET_KEY")}` },
  });
  if (!res.ok) throw httpError(502, `Stripe respondeu ${res.status}`);
}

const epochToIso = (v: unknown): string | null =>
  typeof v === "number" && v > 0 ? new Date(v * 1000).toISOString() : null;

// Meses cobrados por ciclo: metadata period_months (gravada no checkout)
// ou o intervalo do price (year=12, month=interval_count).
function subscriptionMonths(sub: Record<string, unknown>): number {
  const meta = isRecord(sub.metadata) ? Number(sub.metadata.period_months) : NaN;
  if (Number.isFinite(meta) && meta >= 1) return Math.min(24, Math.round(meta));
  const items = isRecord(sub.items) && Array.isArray(sub.items.data) ? sub.items.data : [];
  const first = isRecord(items[0]) ? items[0] : {};
  const price = isRecord(first.price) ? first.price : isRecord(first.plan) ? first.plan : {};
  const recurring = isRecord(price.recurring) ? price.recurring : {};
  const interval = String(recurring.interval ?? "month");
  const count = Number(recurring.interval_count ?? 1) || 1;
  return interval === "year" ? 12 * count : Math.min(24, Math.max(1, Math.round(count)));
}

// Nas APIs recentes do Stripe, current_period_start/end saíram do objeto
// subscription para items.data[0]. Lê os dois lugares.
function subscriptionPeriod(sub: Record<string, unknown>): { start: number | null; end: string | null } {
  const items = isRecord(sub.items) && Array.isArray(sub.items.data) ? sub.items.data : [];
  const first = isRecord(items[0]) ? items[0] : {};
  const start = typeof sub.current_period_start === "number" ? sub.current_period_start
    : typeof first.current_period_start === "number" ? first.current_period_start
    : null;
  const endValue = typeof sub.current_period_end === "number" ? sub.current_period_end
    : typeof first.current_period_end === "number" ? first.current_period_end
    : null;
  return { start, end: epochToIso(endValue) };
}

async function processEvent(
  db: ReturnType<typeof serviceClient>,
  event: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const type = String(event.type ?? "");
  const object = isRecord(event.data) && isRecord(event.data.object) ? event.data.object : {};

  // PIX é método assíncrono: 'completed' chega com payment_status "unpaid"
  // enquanto o pagador confirma no app do banco — a confirmação real vem em
  // 'async_payment_succeeded'. Cartão já chega "paid" no 'completed'.
  if (type === "checkout.session.completed" || type === "checkout.session.async_payment_succeeded") {
    const sessionId = String(object.id ?? "");
    const subscriptionId = typeof object.subscription === "string" ? object.subscription : null;
    if (!sessionId) return { status: "ignored", reason: "no_session_id" };
    if (type === "checkout.session.completed") {
      const paymentStatus = String(object.payment_status ?? "");
      if (paymentStatus !== "paid" && paymentStatus !== "no_payment_required") {
        return { status: "waiting", reason: `payment_status:${paymentStatus}` };
      }
    }

    // Domínio próprio (checkout mode=payment) — ativação manual pelo admin.
    const { data: pack } = await db.from("payments")
      .select("id, user_id, amount_cents, metadata, status").eq("provider", "stripe").eq("provider_ref", sessionId)
      .maybeSingle();
    // 'completed' (paid) e 'async_payment_succeeded' podem chegar juntos —
    // a segunda entrega do mesmo evento não pode creditar de novo.
    if (pack && pack.status === "paid") return { status: "already_confirmed" };
    if (pack && (pack.metadata as Record<string, unknown>)?.kind === "domain") {
      const { data, error } = await db.rpc("confirm_domain_payment", {
        p_provider: "stripe",
        p_provider_ref: sessionId,
      });
      if (error) throw httpError(500, `confirm_domain_payment: ${error.message}`);
      await trackPurchase(pack);
      return data as Record<string, unknown>;
    }

    // Pacote avulso de créditos (checkout mode=payment) — sem assinatura.
    if (pack && (pack.metadata as Record<string, unknown>)?.kind === "credit_pack") {
      const { data, error } = await db.rpc("confirm_credit_pack_payment", {
        p_provider: "stripe",
        p_provider_ref: sessionId,
      });
      if (error) throw httpError(500, `confirm_credit_pack_payment: ${error.message}`);
      await trackPurchase(pack);
      return data as Record<string, unknown>;
    }

    let periodStart: number | null = null;
    let periodEnd: string | null = null;
    let months = 1;
    if (subscriptionId) {
      const sub = await stripeGet(`subscriptions/${subscriptionId}`);
      const period = subscriptionPeriod(sub);
      periodStart = period.start;
      periodEnd = period.end;
      months = subscriptionMonths(sub);
      if (!periodEnd) {
        const fallback = new Date();
        fallback.setMonth(fallback.getMonth() + months);
        periodEnd = fallback.toISOString();
      }
    } else {
      // PIX avulso de plano (mode=payment, sem assinatura): o período
      // contratado veio no metadata do checkout — sem isso trimestral/
      // anual creditaria só 1 mês.
      const meta = isRecord(object.metadata) ? object.metadata : {};
      const packMeta = pack && isRecord(pack.metadata) ? pack.metadata as Record<string, unknown> : {};
      const raw = Number(meta.period_months ?? packMeta.months ?? packMeta.period_months);
      if (Number.isFinite(raw) && raw >= 1) months = Math.min(24, Math.round(raw));
      const fallback = new Date();
      fallback.setMonth(fallback.getMonth() + months);
      periodEnd = fallback.toISOString();
    }
    // Troca de plano: captura a assinatura Stripe anterior ANTES do
    // confirm (que grava o novo id na linha) para cancelá-la depois —
    // sem isso o cartão seguiria sendo cobrado pelo plano antigo.
    const { data: prevSub } = pack
      ? await db.from("subscriptions")
          .select("provider, provider_subscription_id")
          .eq("user_id", pack.user_id)
          .in("status", ["pending", "active", "past_due"])
          .maybeSingle()
      : { data: null };

    const cycleRef = `stripe:${subscriptionId ?? sessionId}:${periodStart ?? "checkout"}`;
    const { data, error } = await db.rpc("confirm_plan_payment", {
      p_provider: "stripe",
      p_provider_ref: sessionId,
      p_provider_subscription_id: subscriptionId,
      p_period_end: periodEnd,
      p_cycle_ref: cycleRef,
      p_months: months,
    });
    if (error) throw httpError(500, `confirm_plan_payment: ${error.message}`);

    const oldStripeSub = isRecord(data) && data.status === "activated"
      && prevSub?.provider === "stripe"
      && prevSub.provider_subscription_id
      && prevSub.provider_subscription_id !== subscriptionId
      ? String(prevSub.provider_subscription_id) : null;
    if (oldStripeSub) {
      try {
        await stripeDelete(`subscriptions/${oldStripeSub}`);
      } catch (err) {
        console.error("stripe-webhook: falha ao cancelar assinatura antiga", oldStripeSub, err);
      }
    }

    if (pack) await trackPlanSignup(pack);
    return data as Record<string, unknown>;
  }

  // Pagamento PIX não confirmou (expirou/cancelou no banco) ou a sessão
  // morreu — libera a linha de pagamento pra nova tentativa.
  if (type === "checkout.session.async_payment_failed" || type === "checkout.session.expired") {
    const sessionId = String(object.id ?? "");
    if (!sessionId) return { status: "ignored", reason: "no_session_id" };
    const status = type === "checkout.session.expired" ? "expired" : "failed";
    const { error } = await db.from("payments").update({ status })
      .eq("provider", "stripe").eq("provider_ref", sessionId).eq("status", "pending");
    if (error) throw httpError(500, `payments update: ${error.message}`);
    return { status: "marked", payment_status: status };
  }

  if (type === "invoice.paid" && object.billing_reason === "subscription_cycle") {
    const subscriptionId = typeof object.subscription === "string" ? object.subscription : null;
    const invoiceId = String(object.id ?? "");
    if (!subscriptionId || !invoiceId) return { status: "ignored", reason: "incomplete_invoice" };

    const lines = isRecord(object.lines) && Array.isArray(object.lines.data)
      ? object.lines.data
      : [];
    const period = isRecord(lines[0]) && isRecord(lines[0].period) ? lines[0].period : {};
    const periodStart = typeof period.start === "number" ? period.start : null;
    const periodEnd = epochToIso(period.end);
    // Meses do ciclo: metadata da assinatura (gravada no checkout) ou
    // intervalo do price — garante cota × meses no trimestral/anual.
    const sub = await stripeGet(`subscriptions/${subscriptionId}`).catch(() => ({}));
    const months = subscriptionMonths(sub);

    const { data, error } = await db.rpc("record_renewal_payment", {
      p_provider: "stripe",
      p_provider_subscription_id: subscriptionId,
      p_payment_ref: invoiceId,
      p_amount_cents: typeof object.amount_paid === "number" ? object.amount_paid : 0,
      p_period_end: periodEnd,
      p_cycle_ref: `stripe:${subscriptionId}:${periodStart ?? invoiceId}`,
      p_months: months,
      p_currency: typeof object.currency === "string" ? object.currency : null,
    });
    if (error) throw httpError(500, `record_renewal_payment: ${error.message}`);
    // Renovação também é receita — Purchase alimenta o ROAS da campanha.
    const { data: renewal } = await db.from("payments")
      .select("id, user_id, amount_cents, metadata")
      .eq("provider", "stripe").eq("provider_ref", invoiceId).maybeSingle();
    if (renewal) await trackPurchase(renewal);
    return data as Record<string, unknown>;
  }

  // Cobrança da renovação recusada (cartão sem saldo, expirado etc.):
  // corta o acesso pago na hora. O Stripe segue tentando; quando o retry
  // passa, invoice.paid → record_renewal_payment volta pra "active".
  if (type === "invoice.payment_failed") {
    const subscriptionId = typeof object.subscription === "string" ? object.subscription : null;
    if (!subscriptionId) return { status: "ignored", reason: "no_subscription_id" };
    const { error } = await db.from("subscriptions")
      .update({ status: "past_due" })
      .eq("provider", "stripe").eq("provider_subscription_id", subscriptionId)
      .eq("status", "active");
    if (error) throw httpError(500, `subscriptions past_due: ${error.message}`);
    return { status: "past_due", subscription_id: subscriptionId };
  }

  if (type === "customer.subscription.deleted") {
    const subscriptionId = String(object.id ?? "");
    if (!subscriptionId) return { status: "ignored", reason: "no_subscription_id" };
    const { data, error } = await db.rpc("cancel_provider_subscription", {
      p_provider: "stripe",
      p_provider_subscription_id: subscriptionId,
    });
    if (error) throw httpError(500, `cancel_provider_subscription: ${error.message}`);
    return data as Record<string, unknown>;
  }

  return { status: "ignored", reason: `unhandled:${type}` };
}

Deno.serve(async (req) => {
  try {
    requirePost(req);
    const rawBody = await req.text();
    await verifyStripeSignature(rawBody, req.headers.get("Stripe-Signature"));

    const event = JSON.parse(rawBody) as Record<string, unknown>;
    const eventId = String(event.id ?? "");
    const eventType = String(event.type ?? "unknown");
    if (!eventId) throw httpError(400, "Evento sem id");

    const db = serviceClient();
    const { data: state, error: ingestError } = await db.rpc("ingest_webhook_event", {
      p_provider: "stripe",
      p_event_id: eventId,
      p_event_type: eventType,
      p_payload: event,
    });
    if (ingestError) throw httpError(500, `ingest_webhook_event: ${ingestError.message}`);
    if (state === "processed") return json({ received: true, duplicate: true });

    let result: Record<string, unknown>;
    let processError: string | null = null;
    try {
      result = await processEvent(db, event);
    } catch (err) {
      processError = err instanceof Error ? err.message : String(err);
      await db.rpc("finish_webhook_event", {
        p_provider: "stripe",
        p_event_id: eventId,
        p_error: processError,
      });
      throw err;
    }
    await db.rpc("finish_webhook_event", {
      p_provider: "stripe",
      p_event_id: eventId,
      p_error: null,
    });
    return json({ received: true, result });
  } catch (err) {
    return fail(err);
  }
});
