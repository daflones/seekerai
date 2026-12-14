import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { triggerSupportAgent } from "@/lib/support/agent";

// Copiloto: conversa rápida com a mesma IA do suporte, reaproveitando
// support_tickets/ticket_messages. Um chamado "Copiloto" por sessão de
// conversa — fechado pelo sweep de inatividade como os demais.
const OPEN = ["aberto", "em_andamento", "pendente"];
const ASSUNTO = "Copiloto";

const messageSchema = z.object({
  mensagem: z.string().trim().min(1, "Escreva uma mensagem.").max(4000),
});

type CopilotTicket = { id: string; status: string; atendente: string };

async function latestCopilotTicket(supabase: SupabaseClient, userId: string): Promise<CopilotTicket | null> {
  const { data } = await supabase.from("support_tickets")
    .select("id,status,atendente")
    .eq("user_id", userId).eq("assunto", ASSUNTO)
    .order("created_at", { ascending: false }).limit(1);
  return (data?.[0] as CopilotTicket | undefined) ?? null;
}

export async function GET() {
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const ticket = await latestCopilotTicket(session.supabase, session.user.id);
  if (!ticket) return NextResponse.json({ ticket: null, mensagens: [] }, { headers: { "Cache-Control": "no-store" } });
  const { data: mensagens } = await session.supabase
    .from("ticket_messages")
    .select("id,sender_role,mensagem,created_at")
    .eq("ticket_id", ticket.id)
    .order("created_at", { ascending: true })
    .limit(200);
  return NextResponse.json({ ticket, mensagens: mensagens ?? [] }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.includes("application/json")) {
    return NextResponse.json({ error: "Formato inválido." }, { status: 415 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) return NextResponse.json({ error: "Aguarde antes de enviar outra mensagem." }, { status: 429 });
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });
  }
  const parsed = messageSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Revise a mensagem." }, { status: 400 });
  }
  const mensagem = parsed.data.mensagem;

  // Reusa o chamado de copiloto ainda aberto com a IA; se um humano
  // assumiu ou o sweep expirou, abre um novo.
  let ticket = await latestCopilotTicket(session.supabase, session.user.id);
  if (!ticket || !OPEN.includes(ticket.status) || ticket.atendente !== "ia") {
    const { data: created, error } = await session.supabase.from("support_tickets").insert({
      user_id: session.user.id,
      assunto: ASSUNTO,
      categoria: "outro",
      prioridade: "baixa",
      mensagem,
    }).select("id,status,atendente").single();
    if (error || !created) return NextResponse.json({ error: "Não foi possível conversar agora." }, { status: 500 });
    ticket = created as CopilotTicket;
  }
  const { data, error } = await session.supabase.from("ticket_messages").insert({
    ticket_id: ticket.id, sender_id: session.user.id, sender_role: "user", mensagem,
  }).select("id,sender_role,mensagem,created_at").single();
  if (error) return NextResponse.json({ error: "Não foi possível enviar." }, { status: 500 });
  triggerSupportAgent(ticket.id);
  return NextResponse.json({ ticketId: ticket.id, mensagem: data }, { headers: { "Cache-Control": "no-store" } });
}
