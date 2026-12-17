import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import {
  copilotChat,
  copilotSystem,
  copilotVision,
  loadCopilotContext,
  resolveCopilotActions,
  transcribeAudio,
} from "@/lib/copilot";
import type { Lang } from "@/lib/i18n/shared";

// Copiloto: assistente agêntico do workspace. Histórico em
// copilot_messages (nunca support_tickets — chamado de suporte só
// nasce pela ação explícita "abrir_chamado"). Aceita texto, imagem
// (data-URI) e áudio (data-URI → Whisper Groq, grátis).

const LANGS = new Set(["pt", "en", "es", "fr", "de", "it"]);

const bodySchema = z.object({
  mensagem: z.string().trim().max(4000).default(""),
  imagem: z.string().startsWith("data:image/").max(2_500_000).optional(),
  audio: z.string().startsWith("data:audio/").max(25_000_000).optional(),
  contexto: z.object({
    pagina: z.string().max(200).optional(),
    leadId: z.string().uuid().optional(),
    lang: z.string().optional(),
  }).optional(),
});

export async function GET() {
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const { data } = await session.supabase
    .from("copilot_messages")
    .select("id,role,content,attachments,created_at")
    .order("created_at", { ascending: false })
    .limit(80);
  const mensagens = (data ?? []).reverse().map((m) => ({
    id: String(m.id),
    sender_role: m.role === "assistant" ? "ia" : "user",
    mensagem: m.content,
    anexos: m.attachments,
    created_at: m.created_at,
  }));
  return NextResponse.json({ mensagens }, { headers: { "Cache-Control": "no-store" } });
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
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Revise a mensagem." }, { status: 400 });
  }
  const { contexto } = parsed.data;
  const lang = (LANGS.has(contexto?.lang ?? "") ? contexto!.lang : "pt") as Lang;
  let mensagem = parsed.data.mensagem;

  // Áudio → transcrição Groq Whisper (grátis). A transcrição volta
  // pro cliente aparecer como texto do usuário.
  let transcript: string | null = null;
  if (parsed.data.audio) {
    transcript = await transcribeAudio(parsed.data.audio);
    if (!transcript) {
      return NextResponse.json({ error: "Não consegui transcrever o áudio. Tente de novo." }, { status: 502 });
    }
    mensagem = mensagem ? `${mensagem}\n${transcript}` : transcript;
  }
  if (!mensagem && !parsed.data.imagem) {
    return NextResponse.json({ error: "Escreva uma mensagem." }, { status: 400 });
  }

  // Contexto vivo + histórico.
  const ctx = await loadCopilotContext(session.supabase, session.user.id);
  const leadAtual = contexto?.leadId ? ctx.leads.find((l) => l.id === contexto.leadId) ?? null : null;
  const { data: hist } = await session.supabase
    .from("copilot_messages")
    .select("role,content")
    .order("created_at", { ascending: false })
    .limit(24);
  const convo = (hist ?? []).reverse().map((m) => ({
    role: m.role === "assistant" ? "assistant" : "user",
    content: m.content,
  }));
  convo.push({ role: "user", content: mensagem || "[imagem anexada]" });

  const system = copilotSystem(lang, {
    leads: ctx.leads, sites: ctx.sites, saldo: ctx.saldo, plano: ctx.plano,
    pagina: contexto?.pagina, leadAtual,
  });

  const raw = parsed.data.imagem
    ? await copilotVision(system, convo, [parsed.data.imagem])
        .then((r) => r ?? copilotChat(system, convo))
    : await copilotChat(system, convo);
  if (!raw) {
    return NextResponse.json({ error: "Não consegui responder agora. Tente de novo." }, { status: 502 });
  }

  // Modelo responde JSON {reply, actions[]} — parse tolerante.
  let reply = raw;
  let actionsRaw: unknown = [];
  const jsonMatch = raw.match(/\{[\s\S]*\}/);
  if (jsonMatch) {
    try {
      const j = JSON.parse(jsonMatch[0]) as { reply?: unknown; actions?: unknown };
      if (typeof j.reply === "string" && j.reply.trim()) { reply = j.reply; actionsRaw = j.actions ?? []; }
    } catch { /* reply = texto cru */ }
  }
  reply = reply.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/[#*_`]/g, "").trim().slice(0, 2000)
    || "Feito.";

  const actions = await resolveCopilotActions(
    session.supabase, session.user.id, actionsRaw, ctx.leads, lang,
  );

  // Persiste o turno (attachments: só metadados — a imagem em si não
  // é guardada, ela já alimentou a análise desta resposta).
  const attachments = parsed.data.imagem ? [{ tipo: "imagem" }] : parsed.data.audio ? [{ tipo: "audio" }] : [];
  await session.supabase.from("copilot_messages").insert([
    { user_id: session.user.id, role: "user", content: mensagem || "[imagem anexada]", attachments },
    { user_id: session.user.id, role: "assistant", content: reply, attachments: actions.length ? actions : [] },
  ]);

  return NextResponse.json({ reply, actions, transcript }, { headers: { "Cache-Control": "no-store" } });
}
