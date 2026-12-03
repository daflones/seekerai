import { NextRequest, NextResponse } from "next/server";
import { META_PIXEL_ID } from "@/lib/meta";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// Meta Conversions API — espelho server-side dos eventos de pixel de
// meio de funil (Search, AddToCart, ViewContent, InitiateCheckout,
// AddPaymentInfo, CompleteRegistration, StartTrial). O client manda
// o mesmo event_id que usou no fbq → Meta deduplica pixel+CAPI.
// Purchase/Subscribe continuam chegando pelos webhooks de pagamento
// (fonte única, com valor real confirmado).
// Falha silenciosa: tracking nunca afeta a experiência do usuário.

const ALLOWED = new Set([
  "Search", "AddToCart", "ViewContent", "InitiateCheckout",
  "AddPaymentInfo", "CompleteRegistration", "StartTrial", "Lead", "Contact",
]);

// Campos de custom_data que seguem ao Meta (evita vazar lixo do client).
const CUSTOM_KEYS = new Set([
  "value", "currency", "content_name", "content_ids", "content_type",
  "content_category", "num_items", "predicted_ltv", "search_string",
  "status", "subscription_id", "order_id",
]);

function clientIp(req: NextRequest): string | null {
  const cf = req.headers.get("cf-connecting-ip");
  if (cf) return cf.trim();
  const fwd = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return fwd || null;
}

export async function POST(req: NextRequest) {
  try {
    const token = process.env.META_CAPI_TOKEN;
    if (!token) return NextResponse.json({ ok: false }, { status: 204 });

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const event = typeof body?.event === "string" ? body.event : "";
    const eventId = typeof body?.event_id === "string" ? body.event_id.slice(0, 80) : "";
    if (!body || !ALLOWED.has(event) || !eventId) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    // Controle do admin: app_settings.meta_capi = on/off master;
    // meta_capi_events = CSV de eventos habilitados (vazio = todos).
    const admin = createSupabaseAdminClient();
    const { data: cfg } = await admin.from("app_settings")
      .select("key,value").in("key", ["meta_capi", "meta_capi_events"]);
    const master = cfg?.find((c) => c.key === "meta_capi")?.value;
    const allow = String(cfg?.find((c) => c.key === "meta_capi_events")?.value ?? "")
      .split(",").map((x) => x.trim()).filter(Boolean);
    if (master === "off" || (allow.length > 0 && !allow.includes(event))) {
      return NextResponse.json({ ok: false }, { status: 204 });
    }

    const user_data: Record<string, unknown> = {};
    const ip = clientIp(req);
    const ua = req.headers.get("user-agent");
    if (ip) user_data.client_ip_address = ip;       // Meta pede SEM hash
    if (ua) user_data.client_user_agent = ua.slice(0, 400);
    if (typeof body.fbp === "string" && body.fbp) user_data.fbp = body.fbp.slice(0, 200);
    if (typeof body.fbc === "string" && body.fbc) user_data.fbc = body.fbc.slice(0, 200);

    const custom_data: Record<string, unknown> = {};
    const params = body.params && typeof body.params === "object"
      ? body.params as Record<string, unknown> : {};
    for (const [k, v] of Object.entries(params)) {
      if (CUSTOM_KEYS.has(k) && (typeof v === "string" || typeof v === "number" || typeof v === "boolean")) {
        custom_data[k] = v;
      }
    }

    const payload: Record<string, unknown> = {
      data: [{
        event_name: event,
        event_time: Math.floor(Date.now() / 1000),
        event_id: eventId,
        action_source: "website",
        event_source_url: typeof body.url === "string" ? body.url.slice(0, 400) : undefined,
        user_data,
        ...(Object.keys(custom_data).length ? { custom_data } : {}),
      }],
    };
    if (process.env.META_TEST_EVENT_CODE) {
      payload.test_event_code = process.env.META_TEST_EVENT_CODE;
    }

    const res = await fetch(
      `https://graph.facebook.com/v21.0/${encodeURIComponent(META_PIXEL_ID)}/events?access_token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(8_000),
      },
    ).catch(() => null);
    await Promise.resolve(admin.from("meta_capi_log").insert({
      event_name: event, event_id: eventId, source: "pixel-mirror",
      ok: res?.ok === true, http_status: res?.status ?? null,
      user_keys: Object.keys(user_data),
    })).catch(() => null);
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 204 });
  }
}
