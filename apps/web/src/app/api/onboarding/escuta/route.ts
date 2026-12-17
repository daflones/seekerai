import { NextResponse, type NextRequest } from "next/server";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { SCRIBE_LANG, onbLang } from "@/lib/onboarding-i18n";

// Escuta do onboarding — a pergunta "por onde você conheceu" aceita
// resposta falada. O áudio (webm/ogg do MediaRecorder) vai pro ElevenLabs
// Scribe (speech-to-text) e volta como texto; a chave nunca sai do
// servidor. Falha de STT → cliente cai nas opções clicáveis.

// Palavras-chave → origem (funciona em qualquer idioma: nomes de
// plataforma são universais; "indicação" cobre amigo/friend/etc).
const ORIGEM_HINTS: [RegExp, string][] = [
  [/insta|instag/, "instagram"],
  [/tiktok|tik tok|tik-tok/, "tiktok"],
  [/youtube|you tube|yt\b/, "youtube"],
  [/google|pesquis|search|recherche|suche|buscad|ricerca|busquei|busca/, "google"],
  [/whats|zap/, "whatsapp"],
  [/facebook|face\b|meta\b/, "facebook"],
  [/indic|amig|friend|recomen|referr|someone|algu[eé]m|bekannt|empfehl|conocid|amico|passaparola|amie|connaiss/, "indicacao"],
];

// Recusa explícita ("não quero falar", "prefiro não", "skip", "nein"…):
// só conta quando nenhuma origem foi reconhecida — "não foi pelo
// Instagram" continua valendo como Instagram.
const SKIP_RE = /n[aã]o\s+(quero|vou|sei|consigo)|prefiro\s+n[aã]o|don'?t\s+(want|wanna)|rather\s+not|no\s+quiero|prefiero\s+no|veux\s+pas|pr[ée]f[èe]re\s+ne\s+pas|nicht\s+(sagen|antworten)|will\s+nicht|non\s+voglio|preferisco\s+no|^(n[aã]o|no|nope|nah|skip|pula|deixa|nein|non|nada)[\s!.]*$/i;

function classificaOrigem(texto: string): string | null {
  const t = texto.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  for (const [re, o] of ORIGEM_HINTS) if (re.test(t)) return o;
  return null;
}

export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) return NextResponse.json({ error: "Aguarde um instante." }, { status: 429 });

  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return NextResponse.json({ texto: null }, { status: 204 });

  let blob: Blob;
  try {
    const form = await request.formData();
    const file = form.get("audio");
    if (!(file instanceof Blob) || file.size === 0 || file.size > 8 * 1024 * 1024) {
      return NextResponse.json({ error: "Áudio inválido." }, { status: 400 });
    }
    blob = file;
  } catch {
    return NextResponse.json({ error: "Áudio inválido." }, { status: 400 });
  }

  const lang = onbLang(request.nextUrl.searchParams.get("lang") ?? undefined);
  const body = new FormData();
  body.append("model_id", "scribe_v1");
  body.append("language_code", SCRIBE_LANG[lang]);
  body.append("file", blob, "resposta.webm");

  const res = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
    method: "POST",
    headers: { "xi-api-key": apiKey },
    body,
    signal: AbortSignal.timeout(30_000),
  }).catch(() => null);

  if (!res?.ok) return NextResponse.json({ texto: null }, { status: 502 });
  const data = await res.json().catch(() => null) as { text?: string } | null;
  const texto = String(data?.text ?? "").trim().slice(0, 160);
  if (!texto) return NextResponse.json({ texto: null }, { status: 204 });
  const origem = classificaOrigem(texto);
  return NextResponse.json(
    { texto, origem: origem ?? (SKIP_RE.test(texto) ? "skip" : null) },
    { headers: { "Cache-Control": "no-store" } },
  );
}
