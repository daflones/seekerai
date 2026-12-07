import { NextResponse, type NextRequest } from "next/server";
import { readAccessToken, readRefreshToken, verifyAccessToken } from "@/lib/auth/jwt";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

// Diagnóstico temporário (dev): mostra o que o browser mandou de cookie e
// onde a verificação de sessão falha — mesmo fluxo do middleware.
export async function GET(request: NextRequest) {
  if (process.env.NODE_ENV !== "development") return NextResponse.json({ error: "dev only" }, { status: 404 });
  const cookies = request.cookies.getAll();
  const access = readAccessToken(cookies);
  const refresh = readRefreshToken(cookies);
  let jwt: string | null = null;
  let jwtErr = "";
  if (access) {
    try { jwt = (await verifyAccessToken(access)) ? "ok" : "assinatura não confirmada"; }
    catch (e) { jwtErr = String(e); }
  }
  let user: string | null = null;
  let userErr = "";
  try {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.getUser();
    user = data.user?.email ?? null;
    if (error) userErr = `${error.code ?? ""} ${error.message}`;
  } catch (e) { userErr = String(e); }
  return NextResponse.json({
    cookieNames: cookies.map((c) => c.name),
    hasAccessToken: !!access,
    hasRefreshToken: !!refresh,
    jwksVerify: jwt,
    jwksError: jwtErr || undefined,
    getUser: user,
    getUserError: userErr || undefined,
  });
}
