import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { callbackOrigin, safeNext } from "@/lib/auth/validation";
import { authReady } from "@/lib/auth/config";

export async function GET(request: NextRequest) {
  const origin = callbackOrigin(`${request.nextUrl.protocol}//${request.headers.get("host") || request.nextUrl.host}`);
  const code = request.nextUrl.searchParams.get("code");
  if (authReady() && code && code.length <= 4096) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      let next = request.nextUrl.searchParams.get("recovery") === "1"
        ? "/redefinir-senha" : safeNext(request.nextUrl.searchParams.get("next"));
      // Login novo (OAuth/cadastro): se ainda não viu o onboarding, cai
      // direto nele — sem carregar o shell pesado do app no caminho.
      if (!next.startsWith("/onboarding") && !next.startsWith("/redefinir")) {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          const { data: prof } = await supabase.from("profiles")
            .select("consentimento_em,onboarding_concluido,onboarding_visto_em").eq("id", user.id).single();
          if (prof && (!prof.consentimento_em || !prof.onboarding_concluido)) {
            next = `/completar-cadastro?next=${encodeURIComponent(next)}`;
          } else if (prof && !prof.onboarding_visto_em && next.startsWith("/app")) {
            next = next.startsWith("/app?plano=") ? `/onboarding${next.slice(4)}` : "/onboarding";
          }
        }
      }
      return NextResponse.redirect(new URL(next, origin), { status: 303, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" } });
    }
  }
  return NextResponse.redirect(new URL("/login?estado=link-expirado", origin), 303);
}
