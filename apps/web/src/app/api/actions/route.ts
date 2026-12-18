import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { supabasePublicConfig } from "@/lib/auth/config";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { refundCreditAction } from "@/lib/billing/refund";
import { liveSubscriptionFilter, planAllowsPaidFeatures, userPlanSlug } from "@/lib/plans/capabilities";

// Proxy autenticado para as edge functions que exigem o JWT do usuário.
// O token nunca chega ao cliente: o servidor repassa a sessão validada.
const bodySchema = z.object({
  funcao: z.enum(["places-search", "ai-generate", "whatsapp-check", "billing-checkout"]),
  payload: z.record(z.string(), z.unknown()),
});

// Região do projeto Supabase (Oregon). Vazio desliga o forçamento —
// útil se o banco mudar de lugar (ex.: Supabase próprio).
const functionsRegion = (process.env.SUPABASE_FUNCTIONS_REGION ?? "us-west-2").trim();

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ error: "Formato inválido." }, { status: 415 });
  }
  const session = await verifiedSession();
  if (!session) {
    return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  }
  const profile = session.profile;
  if (!profile?.consentimento_em || !profile.onboarding_concluido) {
    return NextResponse.json({ error: "Conclua seu cadastro antes." }, { status: 403 });
  }

  const raw = await request.text().catch(() => "");
  if (raw.length > 65_536) {
    return NextResponse.json({ error: "Solicitação muito grande." }, { status: 413 });
  }
  let value: unknown;
  try { value = JSON.parse(raw); } catch {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(value);
  if (!parsed.success) {
    return NextResponse.json({ error: "Revise os campos." }, { status: 400 });
  }

  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Aguarde antes de tentar novamente." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } },
    );
  }

  // Busca real: assinatura ativa ou saldo (créditos de boas-vindas
  // liberam o trial — a edge cobra 4 créditos por busca).
  // Admin (donos) burla para replay/testes.
  if (parsed.data.funcao === "places-search" && profile.role !== "admin") {
    const { data: sub } = await session.supabase
      .from("subscriptions")
      .select("status")
      .eq("user_id", session.user.id)
      .in("status", ["active"])
      .or(liveSubscriptionFilter())
      .maybeSingle();
    if (!sub) {
      const { data: wallet } = await session.supabase
        .from("credit_wallets")
        .select("saldo")
        .eq("user_id", session.user.id)
        .maybeSingle();
      if (!wallet || wallet.saldo <= 0) {
        return NextResponse.json(
          { error: "Créditos insuficientes — assine um plano para usar o radar." },
          { status: 403 },
        );
      }
    }
  }

  // Aprimoramento de resposta é ferramenta interna do atendimento.
  if (parsed.data.funcao === "ai-generate"
    && parsed.data.payload.action === "enhance_reply"
    && profile.role !== "admin") {
    return NextResponse.json({ error: "Ação restrita ao suporte." }, { status: 403 });
  }

  // Recursos Pro/King: checkout de domínio personalizado e geração de
  // app do estúdio não podem ser chamados por planos menores.
  if (profile.role !== "admin") {
    const payload = parsed.data.payload as Record<string, unknown>;
    const domainCheckout = parsed.data.funcao === "billing-checkout"
      && typeof payload.domainHost === "string" && payload.domainHost;
    const appGen = parsed.data.funcao === "ai-generate"
      && (payload.action === "generate_app" || payload.action === "editor_assist");
    if (domainCheckout || appGen) {
      const planSlug = await userPlanSlug(session.supabase, session.user.id);
      if (!planAllowsPaidFeatures(planSlug)) {
        return NextResponse.json(
          { error: domainCheckout
              ? "Domínio personalizado está nos planos Pro e King."
              : "A criação de sites e apps está nos planos Pro e King." },
          { status: 403 },
        );
      }
    }
  }

  const token = session.accessToken;
  const config = supabasePublicConfig();
  if (!token || !config) {
    return NextResponse.json({ error: "Sessão expirada. Entre novamente." }, { status: 401 });
  }

  // O checkout precisa do IP/User-Agent REAIS do cliente para o CAPI
  // (client_ip_address/client_user_agent melhoram o match do Pixel) —
  // a edge function veria o IP deste proxy, então repassamos nos campos
  // privados _client_ip/_client_ua, que só o billing-checkout consome.
  const upstreamPayload = parsed.data.funcao === "billing-checkout"
    ? {
        ...parsed.data.payload,
        _client_ip: request.headers.get("cf-connecting-ip")
          ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? undefined,
        _client_ua: request.headers.get("user-agent")?.slice(0, 400) ?? undefined,
      }
    : parsed.data.payload;

  const upstream = await fetch(`${config.url}/functions/v1/${parsed.data.funcao}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: config.key,
      "Content-Type": "application/json",
      // Roda a edge function na mesma região do banco: sem isso ela sobe
      // na região mais perto deste servidor e cada consulta ao banco
      // (o checkout faz várias) cruza continentes.
      ...(functionsRegion && parsed.data.funcao === "billing-checkout" ? { "x-region": functionsRegion } : {}),
    },
    body: JSON.stringify(upstreamPayload),
    signal: AbortSignal.timeout(150_000),
  }).catch(() => null);
  // Edge sem resposta ou falhou: se ela morreu antes de liquidar a reserva,
  // devolve os créditos aqui (a RPC só age em operações 'reserved').
  const requestRef = typeof parsed.data.payload.requestRef === "string"
    ? parsed.data.payload.requestRef : null;
  const chargeable = parsed.data.funcao === "ai-generate" || parsed.data.funcao === "places-search";
  if (!upstream) {
    if (chargeable) {
      await refundCreditAction(createSupabaseAdminClient(), session.user.id, requestRef);
    }
    return NextResponse.json({ error: "Serviço indisponível no momento." }, { status: 500 });
  }

  const text = await upstream.text();
  let data: unknown = null;
  try { data = JSON.parse(text); } catch { /* repassa como erro genérico abaixo */ }
  if (!upstream.ok) {
    if (chargeable) {
      await refundCreditAction(createSupabaseAdminClient(), session.user.id, requestRef);
    }
    const obj = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
    // 'message' cobre erros de gateway do Supabase (Invalid JWT, 429) —
    // sem ele o cliente via "não pôde ser concluída" sem saber por quê.
    const raw = obj?.error ?? obj?.erro ?? obj?.message;
    const message = typeof raw === "string" && raw ? raw : "A ação não pôde ser concluída.";
    // Cloudflare mascara respostas 502/504 do origin com a página HTML dele —
    // respostas >=500 saem como 500 para o JSON de erro sempre chegar ao cliente.
    return NextResponse.json({ error: message }, { status: upstream.status >= 500 ? 500 : upstream.status });
  }
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
