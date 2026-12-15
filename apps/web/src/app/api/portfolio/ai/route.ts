import { NextResponse, type NextRequest } from "next/server";
import { verifiedSession } from "@/lib/auth/session";
import { allowedOrigin } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { supabasePublicConfig } from "@/lib/auth/config";

// Proxy da edge portfolio-assist: valida sessão + origem e repassa
// com x-internal-key. A edge tem a cadeia Groq → OpenRouter → NVIDIA.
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
  if (!limit.allowed) return NextResponse.json({ error: "Aguarde um instante." }, { status: 429 });

  const config = supabasePublicConfig();
  if (!config || !session.accessToken) {
    return NextResponse.json({ error: "IA indisponível no momento." }, { status: 503 });
  }
  const body = await request.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Dados inválidos." }, { status: 400 });

  try {
    const res = await fetch(`${config.url}/functions/v1/portfolio-assist`, {
      method: "POST",
      headers: {
        // A edge aceita x-internal-key ou o JWT do próprio usuário.
        ...(process.env.INTERNAL_CRON_SECRET ? { "x-internal-key": process.env.INTERNAL_CRON_SECRET } : {}),
        Authorization: `Bearer ${session.accessToken}`,
        apikey: config.key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45_000),
    });
    const out = await res.json().catch(() => null);
    if (!res.ok) {
      return NextResponse.json({ error: out?.erro ?? out?.error ?? "A IA não respondeu." }, { status: res.status === 401 ? 503 : 502 });
    }
    return NextResponse.json(out, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "A IA não respondeu — tente de novo." }, { status: 502 });
  }
}
