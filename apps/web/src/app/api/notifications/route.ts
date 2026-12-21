import { NextResponse, type NextRequest } from "next/server";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";

// Feed do sino: GET lista as últimas do usuário; PATCH marca lidas
// (todas, ou uma por id).
export async function GET() {
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const { data } = await session.supabase
    .from("notifications")
    .select("id,tipo,titulo,corpo,link_url,lida,created_at")
    .order("created_at", { ascending: false })
    .limit(20);
  return NextResponse.json({ notificacoes: data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  let body: unknown;
  try { body = await request.json().catch(() => ({})); } catch { body = {}; }
  const id = (body as { id?: unknown })?.id;
  const q = session.supabase.from("notifications").update({ lida: true });
  const { error } = typeof id === "string" && id
    ? await q.eq("id", id)
    : await q.eq("lida", false);
  if (error) return NextResponse.json({ error: "Falha ao atualizar." }, { status: 500 });
  return NextResponse.json({ ok: true });
}

// DELETE apaga o aviso de vez — some do sino e dos avisos da dashboard.
// Body: { id } apaga um; { ids: [...] } apaga os selecionados;
// { all: true } limpa tudo. Sempre restrito ao dono (RLS + user_id).
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function DELETE(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  let body: unknown;
  try { body = await request.json().catch(() => ({})); } catch { body = {}; }
  const { id, ids, all } = (body ?? {}) as { id?: unknown; ids?: unknown; all?: unknown };
  const list = Array.isArray(ids)
    ? ids.filter((x): x is string => typeof x === "string" && UUID.test(x)).slice(0, 200)
    : typeof id === "string" && id ? [id] : [];
  const q = session.supabase.from("notifications").delete().eq("user_id", session.user.id);
  const { error } = all === true
    ? await q
    : list.length
      ? await q.in("id", list)
      : { error: { message: "id ausente" } };
  if (error) return NextResponse.json({ error: "Falha ao apagar." }, { status: 500 });
  return NextResponse.json({ ok: true });
}
