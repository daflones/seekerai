import { NextResponse, type NextRequest } from "next/server";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";

// Token de uso único (15 min) pra transcrição em TEMPO REAL do onboarding:
// o navegador abre o WebSocket do ElevenLabs Scribe direto com ele, e a
// chave da API nunca sai do servidor. Sem chave/erro → 204 e o cliente
// cai na gravação + transcrição em lote (/api/onboarding/escuta).
export async function POST(request: NextRequest) {
  if (!allowedOrigin(request.headers.get("origin"))) {
    return NextResponse.json({ error: "Origem não permitida." }, { status: 403 });
  }
  const session = await verifiedSession();
  if (!session) return NextResponse.json({ error: "Entre novamente." }, { status: 401 });
  const limit = await authRateLimit("app-action", session.user.id, request.headers);
  if (!limit.allowed) return NextResponse.json({ error: "Aguarde um instante." }, { status: 429 });

  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) return new NextResponse(null, { status: 204 });

  const res = await fetch("https://api.elevenlabs.io/v1/single-use-token/realtime_scribe", {
    method: "POST",
    headers: { "xi-api-key": apiKey },
    signal: AbortSignal.timeout(8_000),
  }).catch(() => null);
  const data = res?.ok ? await res.json().catch(() => null) as { token?: string } | null : null;
  if (!data?.token) return new NextResponse(null, { status: 204 });
  return NextResponse.json({ token: data.token }, { headers: { "Cache-Control": "no-store" } });
}
