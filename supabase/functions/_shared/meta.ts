// Meta Conversions API (CAPI) — eventos server-side pro Pixel.
// Ativa quando META_PIXEL_ID + META_CAPI_TOKEN existirem (supabase
// secrets ou integration_secrets no painel admin). Opcional:
// META_TEST_EVENT_CODE pra testar no Gerenciador de Eventos.
// Falha silenciosa: tracking nunca derruba a request que chamou.
import { isRecord, serviceClient } from "./common.ts";
import { getSecret, getSetting } from "./secrets.ts";

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

interface CapiEvent {
  eventName: string;
  eventId: string;
  email?: string | null;
  externalId?: string | null;
  ip?: string | null;
  ua?: string | null;
  valueReais?: number | null;
  currency?: string;
  fbp?: string | null;
  fbc?: string | null;
  url?: string | null;
}

/** Config do admin (app_settings): "meta_capi" = on/off master;
 *  "meta_capi_events" = CSV com os eventos habilitados (vazio = todos). */
async function capiEnabled(eventName: string): Promise<boolean> {
  try {
    const [master, list] = await Promise.all([
      getSetting("meta_capi", "on"),
      getSetting("meta_capi_events", ""),
    ]);
    if (String(master) !== "on") return false;
    const allow = String(list).split(",").map((x) => x.trim()).filter(Boolean);
    return allow.length === 0 || allow.includes(eventName);
  } catch { return true; } // sem leitura da config → envia (fail-open)
}

async function logCapi(source: string, ev: CapiEvent, ok: boolean, status: number | null, userKeys: string[]): Promise<void> {
  await serviceClient().from("meta_capi_log").insert({
    event_name: ev.eventName, event_id: ev.eventId, source,
    ok, http_status: status, user_keys: userKeys,
  }).then(() => null).catch(() => null);
}

export async function sendMetaCapi(ev: CapiEvent): Promise<void> {
  try {
    if (!await capiEnabled(ev.eventName)) return;
    const [pixel, token] = await Promise.all([
      getSecret("META_PIXEL_ID"),
      getSecret("META_CAPI_TOKEN"),
    ]);
    if (!pixel || !token) return;

    const user_data: Record<string, unknown> = {};
    if (ev.email) user_data.em = [await sha256Hex(ev.email.trim().toLowerCase())];
    if (ev.externalId) user_data.external_id = [await sha256Hex(ev.externalId)];
    if (ev.fbp) user_data.fbp = ev.fbp;
    if (ev.fbc) user_data.fbc = ev.fbc;
    // IP e User-Agent NÃO são hasheados — o Meta pede em claro.
    if (ev.ip) user_data.client_ip_address = ev.ip;
    if (ev.ua) user_data.client_user_agent = ev.ua;

    const event: Record<string, unknown> = {
      event_name: ev.eventName,
      event_time: Math.floor(Date.now() / 1000),
      event_id: ev.eventId,
      action_source: "website",
      event_source_url: ev.url ?? "https://seekerai.digital",
      user_data,
    };
    if (ev.valueReais != null) {
      event.custom_data = { value: ev.valueReais, currency: ev.currency ?? "BRL" };
    }

    const body: Record<string, unknown> = { data: [event] };
    const testCode = await getSecret("META_TEST_EVENT_CODE");
    if (testCode) body.test_event_code = testCode;

    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(pixel)}/events?access_token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      },
    ).catch(() => null);
    await logCapi("webhook", ev, res?.ok === true, res?.status ?? null, Object.keys(user_data));
  } catch { /* tracking nunca derruba request */ }
}

async function trackPayment(
  payment: { id: string; user_id: string; amount_cents: number; metadata: unknown },
  eventName: string,
  eventIdSuffix = "",
): Promise<void> {
  const meta = isRecord(payment.metadata) ? payment.metadata : {};
  const fb = isRecord(meta.fb) ? meta.fb : {};
  let email: string | null = null;
  try {
    const { data } = await serviceClient()
      .from("profiles").select("email").eq("id", payment.user_id).maybeSingle();
    email = typeof data?.email === "string" ? data.email : null;
  } catch { email = null; }
  await sendMetaCapi({
    eventName,
    eventId: `${payment.id}${eventIdSuffix}`,
    email,
    externalId: payment.user_id,
    ip: typeof fb.ip === "string" ? fb.ip : null,
    ua: typeof fb.ua === "string" ? fb.ua : null,
    valueReais: payment.amount_cents / 100,
    currency: typeof meta.currency === "string" ? meta.currency : "BRL",
    fbp: typeof fb.fbp === "string" ? fb.fbp : null,
    fbc: typeof fb.fbc === "string" ? fb.fbc : null,
    url: "https://seekerai.digital/app/planos",
  });
}

/** Compra confirmada (qualquer método) → evento Purchase no Pixel.
 *  Recebe a linha do payments — email, valor e cookies fb do metadata. */
export async function trackPurchase(payment: {
  id: string;
  user_id: string;
  amount_cents: number;
  metadata: unknown;
}): Promise<void> {
  await trackPayment(payment, "Purchase");
}

/** Assinatura de plano confirmada → Purchase + Subscribe (otimização
 *  de campanha pra conversão de assinatura). */
export async function trackPlanSignup(payment: {
  id: string;
  user_id: string;
  amount_cents: number;
  metadata: unknown;
}): Promise<void> {
  await trackPayment(payment, "Purchase");
  await trackPayment(payment, "Subscribe", "-sub");
}
