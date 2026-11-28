import { NextResponse, type NextRequest } from "next/server";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";

// Relatórios do /admin/ferramentas: dados em JSON; o PDF é montado no
// cliente (jsPDF). Tipos: vendas (pagos), pagamentos (todos os status),
// usuarios (cadastro + saldo + uso).
const TYPES = new Set(["vendas", "pagamentos", "usuarios"]);

export async function GET(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  if (session.profile?.role !== "admin") {
    return NextResponse.json({ error: "Acesso administrativo necessário." }, { status: 403 });
  }
  const limit = await authRateLimit("admin-plan", session.user.id, request.headers);
  if (!limit.allowed) {
    return NextResponse.json({ error: "Aguarde antes de gerar outro relatório." },
      { status: 429, headers: { "Retry-After": String(limit.retryAfter) } });
  }

  const url = new URL(request.url);
  const type = url.searchParams.get("type") ?? "";
  const days = Math.min(365, Math.max(1, Math.trunc(Number(url.searchParams.get("days"))) || 30));
  if (!TYPES.has(type)) return NextResponse.json({ error: "Tipo de relatório inválido." }, { status: 400 });

  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const sb = session.supabase;

  if (type === "usuarios") {
    const { data: profiles, error } = await sb.from("profiles")
      .select("id,nome,role,onboarding_concluido,created_at").order("created_at", { ascending: false }).limit(2000);
    if (error) return NextResponse.json({ error: "Falha ao carregar usuários." }, { status: 500 });
    const ids = (profiles ?? []).map((p) => p.id);
    const [{ data: wallets }, { data: leads }, { data: sites }] = await Promise.all([
      sb.from("credit_wallets").select("user_id,saldo").in("user_id", ids.length ? ids : ["-"]),
      sb.from("leads").select("user_id").in("user_id", ids.length ? ids : ["-"]),
      sb.from("sites").select("id,lead_id,leads(user_id)").eq("publicado", true).limit(5000),
    ]);
    const saldo = new Map((wallets ?? []).map((w) => [w.user_id, w.saldo]));
    const leadCount = new Map<string, number>();
    for (const l of leads ?? []) leadCount.set(l.user_id, (leadCount.get(l.user_id) ?? 0) + 1);
    const siteCount = new Map<string, number>();
    for (const s of sites ?? []) {
      const uid = (s.leads as { user_id?: string } | null)?.user_id;
      if (uid) siteCount.set(uid, (siteCount.get(uid) ?? 0) + 1);
    }
    const rows = (profiles ?? []).map((p) => ({
      nome: p.nome || "—", papel: p.role, onboarding: p.onboarding_concluido ? "sim" : "não",
      creditos: saldo.get(p.id) ?? 0, leads: leadCount.get(p.id) ?? 0, sites: siteCount.get(p.id) ?? 0,
      cadastro: p.created_at.slice(0, 10),
    }));
    return NextResponse.json({ type, days, rows }, { headers: { "Cache-Control": "no-store" } });
  }

  const query = sb.from("payments")
    .select("user_id,method,provider,amount_cents,currency,status,created_at")
    .gte("created_at", since).order("created_at", { ascending: false }).limit(2000);
  const { data: payments, error } = type === "vendas" ? await query.eq("status", "paid") : await query;
  if (error) return NextResponse.json({ error: "Falha ao carregar pagamentos." }, { status: 500 });
  const userIds = [...new Set((payments ?? []).map((p) => p.user_id))];
  const { data: profiles } = await sb.from("profiles").select("id,nome").in("id", userIds.length ? userIds : ["-"]);
  const nome = new Map((profiles ?? []).map((p) => [p.id, p.nome || "—"]));
  const rows = (payments ?? []).map((p) => ({
    data: p.created_at.slice(0, 10), cliente: nome.get(p.user_id) ?? "—",
    valor: (p.amount_cents / 100).toFixed(2), moeda: p.currency.toUpperCase(),
    metodo: p.method, provedor: p.provider, status: p.status,
  }));
  const total = rows.filter((r) => r.status === "paid").reduce((sum, r) => sum + Number(r.valor), 0);
  return NextResponse.json({ type, days, rows, totalPago: total.toFixed(2) }, { headers: { "Cache-Control": "no-store" } });
}
