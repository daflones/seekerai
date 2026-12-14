// Campanha winback — e-mail de reativação com desconto via Brevo para
// assinantes vencidos (past_due/canceled) que já pagaram e aceitaram
// marketing. Só chamada interna (x-internal-key). O desconto em si é o
// app_settings.winback_discount_pct, aplicado no billing-checkout.
//
// POST { dryRun?: boolean, limit?: number, testTo?: string }
// - dryRun: calcula a audiência e devolve contagem sem enviar nada.
// - testTo: envia UM e-mail de teste pra esse endereço e encerra
//   (não marca dedupe nem toca na audiência).
// - dedupe: notifications.tipo = 'winback_50' marca quem já recebeu
//   (e vira aviso in-app no workspace do usuário).
import {
  httpError,
  isRecord,
  json,
  optionalEnv,
  readJson,
  requirePost,
  serviceClient,
} from "../_shared/common.ts";
import { getSecret } from "../_shared/secrets.ts";

const BREVO_API = "https://api.brevo.com/v3/smtp/email";
const CAMPAIGN = "winback_50";
const APP_URL = (optionalEnv("NEXT_PUBLIC_APP_URL") ?? "https://seekerai.com.br").replace(/\/$/, "");
const SENDER = {
  name: optionalEnv("BREVO_SENDER_NAME") ?? "SeekerAI",
  email: optionalEnv("BREVO_SENDER_EMAIL") ?? "suporte@seekerai.digital",
};
const LAPSED = ["past_due", "canceled"];

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);
}

function chunks<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

function feature(icon: string, accent: string, title: string, body: string): string {
  return `<tr><td style="padding:0 0 12px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#190f30;border:1px solid #32205c;border-radius:16px;">
      <tr>
        <td width="58" style="padding:18px 0 18px 18px;vertical-align:top;">
          <div style="width:40px;height:40px;border-radius:12px;background:${accent}22;border:1px solid ${accent}55;text-align:center;line-height:40px;font-size:18px;color:${accent};">${icon}</div>
        </td>
        <td style="padding:17px 18px 16px 12px;">
          <div style="font-size:15px;font-weight:700;color:#f4f1fb;">${title}</div>
          <p style="margin:5px 0 0;font-size:13px;line-height:1.6;color:#a99ec7;">${body}</p>
        </td>
      </tr>
    </table>
  </td></tr>`;
}

function emailHtml(name: string, planName: string | null, planSlug: string | null): string {
  const hello = name ? `Oi, ${esc(name)}.` : "Oi.";
  const planLine = planName
    ? `Seu plano <strong style="color:#f4f1fb;">${esc(planName)}</strong> venceu — e a gente preparou uma volta em grande estilo.`
    : "Seu plano venceu — e a gente preparou uma volta em grande estilo.";
  const ctaCard = `${APP_URL}/app/planos?checkout=${planSlug ?? "seeker-pro"}&method=card`;
  const ctaPix = `${APP_URL}/app/planos?checkout=${planSlug ?? "seeker-pro"}&method=pix`;
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>SeekerAI — 50% OFF</title>
<!--[if mso]><style>td,div{font-family:Arial,Helvetica,sans-serif !important;}</style><![endif]-->
</head>
<body style="margin:0;padding:0;background:#0a0614;font-family:'Segoe UI',Arial,Helvetica,sans-serif;">
<div style="display:none;max-height:0;overflow:hidden;">Novo módulo Social, criação de sites reconstruída e busca mais precisa — com 50% OFF pra você voltar.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#0a0614;">
<tr><td align="center" style="padding:36px 14px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#120a24;border:1px solid #2a1b4d;border-radius:24px;overflow:hidden;">

  <!-- header -->
  <tr><td style="padding:34px 44px 0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="font-size:21px;font-weight:800;letter-spacing:-.4px;color:#ffffff;">seekerai<span style="color:#69e8cc;">.</span></td>
      <td align="right"><span style="display:inline-block;background:#1d1238;border:1px solid #4a2f8f;color:#c4a7ff;font-size:11px;font-weight:700;letter-spacing:2px;padding:8px 16px;border-radius:999px;">OFERTA DE REATIVAÇÃO</span></td>
    </tr></table>
  </td></tr>

  <!-- hero -->
  <tr><td style="padding:30px 44px 8px;">
    <div style="font-size:13px;font-weight:700;letter-spacing:3px;color:#69e8cc;">50% OFF NA VOLTA</div>
    <h1 style="margin:14px 0 0;font-size:36px;line-height:1.18;font-weight:800;color:#ffffff;letter-spacing:-1px;">Voltamos muito<br>melhores.</h1>
    <p style="margin:16px 0 0;font-size:15.5px;line-height:1.65;color:#b3a8d4;">${hello} ${planLine} Enquanto você esteve fora, reconstruímos partes importantes do SeekerAI — e agora <strong style="color:#ffffff;">você nem precisa escrever prompts</strong> pra criar.</p>
  </td></tr>

  <!-- features -->
  <tr><td style="padding:26px 44px 4px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${feature("✦", "#9667ff", "Novo módulo Social", "Posts, legendas e criativos prontos para o Instagram do seu cliente — gerados a partir do perfil do negócio, não de prompts.")}
      ${feature("◈", "#69e8cc", "Criação de sites reconstruída", "Estruturas mais rápidas, bonitas e profissionais — o site de apresentação que você mostra pro lead saiu de outro nível.")}
      ${feature("◎", "#7b3ff2", "Busca de clientes mais precisa", "Radar reformulado: sinais reais de oportunidade (sem site, site fraco, WhatsApp ativo) pra você atacar onde fecha.")}
    </table>
  </td></tr>

  <!-- discount -->
  <tr><td style="padding:22px 44px 6px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:linear-gradient(135deg,#231154 0%,#3b1a86 60%,#4c1fae 100%);border:1px solid #5b34c4;border-radius:20px;">
      <tr><td align="center" style="padding:30px 24px 28px;">
        <div style="color:#c4a7ff;font-size:11.5px;font-weight:700;letter-spacing:2.5px;">DESCONTO DE REATIVAÇÃO</div>
        <div style="color:#ffffff;font-size:48px;font-weight:800;letter-spacing:-2px;line-height:1;margin:10px 0 8px;">50% OFF</div>
        <div style="color:#dbc9ff;font-size:13.5px;line-height:1.6;">Aplicado automaticamente no seu checkout.<br>Sem cupom, sem letra miúda — por tempo limitado.</div>
      </td></tr>
    </table>
  </td></tr>

  <!-- cta -->
  <tr><td align="center" style="padding:26px 44px 12px;">
    <a href="${ctaCard}" style="display:inline-block;background:linear-gradient(135deg,#7b3ff2,#9667ff);color:#ffffff;font-size:16.5px;font-weight:700;text-decoration:none;padding:17px 46px;border-radius:999px;box-shadow:0 12px 30px rgba(123,63,242,.45);">Reativar meu plano →</a>
    <p style="margin:16px 0 0;font-size:13px;color:#8d81b3;">Vai direto pro pagamento em cartão. <a href="${ctaPix}" style="color:#b794f7;text-decoration:none;font-weight:600;">Prefere PIX?</a></p>
  </td></tr>

  <!-- footer -->
  <tr><td style="padding:20px 44px 32px;border-top:1px solid #241743;margin-top:14px;">
    <p style="margin:18px 0 0;font-size:11.5px;line-height:1.7;color:#6e628e;text-align:center;">Você recebeu este e-mail porque já foi assinante do SeekerAI.<br>
    <a href="${APP_URL}" style="color:#8d81b3;text-decoration:none;">seekerai.com.br</a> · Dúvidas? <a href="mailto:${SENDER.email}" style="color:#8d81b3;text-decoration:none;">${SENDER.email}</a></p>
  </td></tr>

</table>
</td></tr></table>
</body></html>`;
}

const SUBJECT = "Voltamos melhores — 50% OFF pra reativar seu plano";

Deno.serve(async (req) => {
  try {
    requirePost(req);
    const expected = await getSecret("INTERNAL_CRON_SECRET");
    if (!expected || req.headers.get("x-internal-key") !== expected) {
      throw httpError(401, "Não autorizado");
    }
    const body = await readJson<Record<string, unknown>>(req).catch(() => ({}));
    const dryRun = body.dryRun === true;
    const limit = Math.min(2000, Math.max(1, Math.trunc(Number(body.limit)) || 50));
    const brevoKey = await getSecret("BREVO_API_KEY");
    if (!brevoKey && !dryRun) throw httpError(500, "BREVO_API_KEY não configurada");

    // Envio de teste isolado — um único e-mail, sem dedupe.
    const testTo = typeof body.testTo === "string" && body.testTo.includes("@")
      ? body.testTo.trim() : null;
    if (testTo) {
      const res = await fetch(BREVO_API, {
        method: "POST",
        headers: { "api-key": brevoKey!, "Content-Type": "application/json" },
        body: JSON.stringify({
          sender: SENDER,
          to: [{ email: testTo, name: "Eduardo" }],
          subject: "Eduardo, voltamos melhores — 50% OFF pra você",
          htmlContent: emailHtml("Eduardo", "Seeker Pro", "seeker-pro"),
          tags: [CAMPAIGN, "test"],
        }),
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw httpError(502, `brevo ${res.status} ${(await res.text().catch(() => "")).slice(0, 160)}`);
      return json({ testSent: testTo });
    }

    const db = serviceClient();

    // Assinatura mais recente por usuário, só vencidas.
    const { data: subs } = await db.from("subscriptions")
      .select("user_id,status,current_period_end,plans:plan_id(nome,slug)")
      .in("status", LAPSED)
      .order("current_period_end", { ascending: false })
      .limit(5000);
    const byUser = new Map<string, { status: string; plan: string | null; slug: string | null }>();
    for (const s of subs ?? []) {
      if (byUser.has(s.user_id)) continue;
      const plan = isRecord(s.plans) && typeof s.plans.nome === "string" ? s.plans.nome : null;
      const slug = isRecord(s.plans) && typeof s.plans.slug === "string" ? s.plans.slug : null;
      byUser.set(s.user_id, { status: String(s.status), plan, slug });
    }
    const userIds = [...byUser.keys()];

    // Já pagaram alguma vez, consentimento, dedupe por campanha.
    const paidSet = new Set<string>();
    const consent = new Map<string, boolean>();
    const names = new Map<string, string>();
    const sentSet = new Set<string>();
    for (const chunk of chunks(userIds, 80)) {
      const [pay, prof, notif] = await Promise.all([
        db.from("payments").select("user_id").eq("status", "paid").in("user_id", chunk),
        db.from("profiles").select("id,nome,marketing_consent").in("id", chunk),
        db.from("notifications").select("user_id").eq("tipo", CAMPAIGN).in("user_id", chunk),
      ]);
      for (const r of pay.data ?? []) paidSet.add(r.user_id);
      for (const r of prof.data ?? []) {
        consent.set(r.id, r.marketing_consent === true);
        if (typeof r.nome === "string") names.set(r.id, r.nome);
      }
      for (const r of notif.data ?? []) sentSet.add(r.user_id);
    }
    const eligible = userIds.filter((id) => paidSet.has(id));
    const noConsent = eligible.filter((id) => consent.get(id) !== true);
    const audience = eligible
      .filter((id) => consent.get(id) === true && !sentSet.has(id))
      .slice(0, limit);

    // E-mail mora em auth.users (profiles não tem email) — lista paginada.
    const emails = new Map<string, string>();
    const needed = new Set(audience);
    for (let page = 1; page <= 60 && needed.size; page++) {
      const { data, error } = await db.auth.admin.listUsers({ page, perPage: 1000 });
      if (error || !data?.users?.length) break;
      for (const u of data.users) {
        if (needed.has(u.id) && typeof u.email === "string") emails.set(u.id, u.email);
      }
      if (data.users.length < 1000) break;
    }

    let sent = 0;
    const failures: string[] = [];
    for (const uid of audience) {
      const email = emails.get(uid);
      if (!email) { failures.push(`${uid}: sem-email`); continue; }
      const sub = byUser.get(uid);
      const nome = names.get(uid) ?? "";
      const firstName = nome.trim().split(/\s+/)[0] ?? "";
      if (!dryRun) {
        const res = await fetch(BREVO_API, {
          method: "POST",
          headers: { "api-key": brevoKey!, "Content-Type": "application/json" },
          body: JSON.stringify({
            sender: SENDER,
            to: [{ email, name: nome }],
            subject: firstName
              ? `${firstName}, voltamos melhores — 50% OFF pra você`
              : SUBJECT,
            htmlContent: emailHtml(firstName, sub?.plan ?? null, sub?.slug ?? null),
            tags: [CAMPAIGN],
          }),
          signal: AbortSignal.timeout(30_000),
        });
        if (!res.ok) {
          const txt = (await res.text().catch(() => "")).slice(0, 160);
          failures.push(`${uid}: brevo ${res.status} ${txt}`);
          continue;
        }
        // Notificação in-app = dedupe do envio + aviso dentro do workspace.
        await db.from("notifications").insert({
          user_id: uid, tipo: CAMPAIGN,
          titulo: "Voltamos melhores — 50% OFF",
          corpo: "Seu desconto de reativação já está aplicado em Planos e créditos.",
        }).then(({ error }) => { if (error) failures.push(`${uid}: notif ${error.message}`); });
      }
      sent++;
      await new Promise((r) => setTimeout(r, 120)); // ~8 req/s — folga no Brevo
    }

    return json({
      dryRun,
      lapsed: userIds.length,
      eligible,
      eligibleCount: eligible.length,
      noConsentCount: noConsent.length,
      alreadySent: sentSet.size,
      audience: audience.length,
      sent,
      failures: failures.slice(0, 12),
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const status = (err as { status?: number }).status ?? 500;
    return json({ error: msg }, status);
  }
});
