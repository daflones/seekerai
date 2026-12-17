import { NextResponse, type NextRequest } from "next/server";
import { createHash } from "node:crypto";
import { verifiedSession } from "@/lib/auth/session";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// Voz do onboarding — ElevenLabs server-side (a chave nunca vai pro
// client). O nome sai do perfil autenticado, nunca do query param.
// Cache: ${uid}/${hash(nome+voz+modelo)}.mp3 no bucket privado
// onboarding-audio — regen só quando nome ou voz muda.

const ELEVEN_MODEL = "eleven_multilingual_v2";

function slugify(s: string) {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);
}

export async function GET(request: NextRequest) {
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) return NextResponse.json({ error: "Aguarde um instante." }, { status: 429 });

  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId = process.env.ELEVENLABS_VOICE_ID;
  if (!apiKey || !voiceId) {
    return NextResponse.json({ audio: null, motivo: "voz não configurada" }, { status: 204 });
  }

  // Qual texto falar: "nome" → frase completa personalizada (melhor
  // entonação que nome isolado); "frase" → fallback fixo.
  const qual = new URL(request.url).searchParams.get("t") === "nome" ? "nome" : "frase";
  const primeiro = session.profile?.nome?.trim().split(/\s+/)[0] ?? "";
  const texto = qual === "nome" && primeiro
    ? `Seja bem-vindo ao Seeker AI, ${primeiro}!`
    : "Seja bem-vindo ao Seeker AI!";

  const hash = createHash("sha1").update(`${texto}|${voiceId}|${ELEVEN_MODEL}`).digest("hex").slice(0, 12);
  const path = `${session.user.id}/${slugify(texto) || "voz"}-${hash}.mp3`;
  const admin = createSupabaseAdminClient();

  // Cache hit → URL assinada (1h). Miss → gera, sobe, assina.
  const { data: exists } = await admin.storage.from("onboarding-audio").list(session.user.id, { search: path.split("/")[1] });
  if (!exists?.length) {
    const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: "POST",
      headers: { "xi-api-key": apiKey, "Content-Type": "application/json", Accept: "audio/mpeg" },
      body: JSON.stringify({
        text: texto, model_id: ELEVEN_MODEL,
        voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0.4, use_speaker_boost: true },
      }),
      signal: AbortSignal.timeout(20_000),
    }).catch(() => null);
    if (!res?.ok) return NextResponse.json({ audio: null }, { status: 502 });
    const bytes = Buffer.from(await res.arrayBuffer());
    await admin.storage.from("onboarding-audio").upload(path, bytes, {
      contentType: "audio/mpeg", upsert: true,
    }).then(() => {}, () => {});
  }
  const { data: signed } = await admin.storage
    .from("onboarding-audio").createSignedUrl(path, 3600);
  if (!signed?.signedUrl) return NextResponse.json({ audio: null }, { status: 502 });
  return NextResponse.json({ audio: signed.signedUrl }, { headers: { "Cache-Control": "no-store" } });
}
