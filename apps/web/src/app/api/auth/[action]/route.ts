import { NextResponse, type NextRequest } from "next/server";
import { ZodError } from "zod";
import { authReady } from "@/lib/auth/config";
import { allowedOrigin, callbackOrigin, loginSchema, onboardingSchema, passwordSchema, recoverySchema, safeNext, signupSchema } from "@/lib/auth/validation";
import { authRateLimit } from "@/lib/auth/rate-limit";
import { verifyAuthenticatedCaptcha } from "@/lib/auth/turnstile";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

// Servidor local (next dev): o Turnstile não roda em 127.0.0.1, então as
// chamadas de auth vão pelo client de serviço — o GoTrue dispensa CAPTCHA
// para a service key. Em produção (NODE_ENV=production) nunca entra aqui.
// A suíte E2E liga SEEKERAI_E2E_CAPTCHA=1 para exercitar o caminho real.
const DEV_NO_CAPTCHA = process.env.NODE_ENV === "development" && process.env.SEEKERAI_E2E_CAPTCHA !== "1";

type ServerClient = Awaited<ReturnType<typeof createSupabaseServerClient>>;
async function adoptSession(supabase: ServerClient, session: { access_token: string; refresh_token: string } | null) {
  if (session) await supabase.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token });
}

// Em dev, os tokens voltam no corpo para o client do browser adotar a
// sessão via setSession (Set-Cookie de fetch pode ser interceptado por
// AV/extensão em localhost). Em produção a resposta fica como antes —
// os cookies httpOnly do client SSR bastam.
function sessionPayload(session: { access_token: string; refresh_token: string } | null) {
  return DEV_NO_CAPTCHA && session
    ? { access_token: session.access_token, refresh_token: session.refresh_token }
    : undefined;
}

function reply(body: object, status = 200, extra: Record<string, string> = {}) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store", ...extra } });
}

function authError(code?: string) {
  if (code === "captcha_failed") return reply({ error: "A verificação de segurança expirou ou falhou. Tente novamente." }, 400);
  if (code === "over_request_rate_limit" || code === "over_email_send_rate_limit") {
    return reply({ error: "Muitas tentativas. Aguarde antes de tentar novamente." }, 429, { "Retry-After": "60" });
  }
  return reply({ error: "Não foi possível concluir. Confira os dados e tente novamente." }, 400);
}

export async function POST(request: NextRequest, context: { params: Promise<{ action: string }> }) {
  if (!allowedOrigin(request.headers.get("origin"))) return reply({ error: "Origem da solicitação não permitida." }, 403);
  if (!request.headers.get("content-type")?.includes("application/json")) return reply({ error: "Formato inválido." }, 415);
  const { action } = await context.params;
  if (!["login", "signup", "recover", "password", "onboarding", "logout"].includes(action)) return reply({ error: "Ação não encontrada." }, 404);
  if (!authReady() && action !== "logout") return reply({ error: "A autenticação aguarda configuração segura do servidor. Tente novamente mais tarde." }, 500);
  try {
    const reader = request.body?.getReader();
    const decoder = new TextDecoder();
    let bytes = 0;
    let text = "";
    if (reader) {
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        bytes += chunk.value.byteLength;
        if (bytes > 16_384) { await reader.cancel(); return reply({ error: "Solicitação muito grande." }, 413); }
        text += decoder.decode(chunk.value, { stream: true });
      }
    }
    text += decoder.decode();
    let body: unknown;
    try { body = JSON.parse(text); } catch { return reply({ error: "Solicitação inválida." }, 400); }
    const origin = request.headers.get("origin")!;
    const supabase = await createSupabaseServerClient();

    if (action === "login") {
      const input = loginSchema.parse(body);
      const limit = await authRateLimit(action, input.email, request.headers);
      if (!limit.allowed) return reply({ error: "Muitas tentativas. Aguarde antes de tentar novamente." }, 429, { "Retry-After": String(limit.retryAfter) });
      const { data, error } = DEV_NO_CAPTCHA
        ? await createSupabaseAdminClient().auth.signInWithPassword({ email: input.email, password: input.password })
        : await supabase.auth.signInWithPassword({
          email: input.email, password: input.password, options: { captchaToken: input.captchaToken },
        });
      if (DEV_NO_CAPTCHA && !error) await adoptSession(supabase, data.session);
      if (DEV_NO_CAPTCHA && error) console.warn("[auth dev] login falhou:", error.code, error.message);
      if (error || !data.user?.email_confirmed_at) return authError(error?.code);
      const { data: profile, error: profileError } = await supabase.from("profiles")
        .select("role,consentimento_em,onboarding_concluido,onboarding_visto_em").eq("id", data.user.id).single();
      if (profileError || !profile) return reply({ error: "Conta autenticada, mas o perfil aguarda provisionamento. Contate o suporte." }, 500);
      let next = safeNext(input.next);
      if (profile.role === "admin" && next === "/app") next = "/admin";
      if (profile.role !== "admin" && (next === "/admin" || next.startsWith("/admin/"))) next = "/app";
      if (!profile.consentimento_em || !profile.onboarding_concluido) next = `/completar-cadastro?next=${encodeURIComponent(next)}`;
      // Cadastro pronto mas onboarding não visto → direto nele, sem
      // carregar o shell do app antes.
      else if (!profile.onboarding_visto_em && next.startsWith("/app"))
        next = next.startsWith("/app?plano=") ? `/onboarding${next.slice(4)}` : "/onboarding";
      return reply({ redirect: next, session: sessionPayload(data.session) });
    }

    if (action === "signup") {
      const input = signupSchema.parse(body);
      const limit = await authRateLimit(action, input.email, request.headers);
      if (!limit.allowed) return reply({ error: "Muitas tentativas. Aguarde antes de tentar novamente." }, 429, { "Retry-After": String(limit.retryAfter) });
      const next = input.plan ? `/app?plano=${input.plan}` : "/app";
      const { data, error } = await (DEV_NO_CAPTCHA ? createSupabaseAdminClient() : supabase).auth.signUp({
        email: input.email, password: input.password,
        options: {
          ...(DEV_NO_CAPTCHA ? {} : { captchaToken: input.captchaToken }),
          emailRedirectTo: `${callbackOrigin(origin)}/auth/callback?next=${encodeURIComponent(next)}`,
          data: { full_name: input.name },
        },
      });
      if (error && !["user_already_exists", "email_exists"].includes(error.code || "")) return authError(error.code);
      // Signup sem sessão: (a) dev sem captcha — admin signUp não
      // devolve sessão e o GoTrue exige captcha no signIn; (b) produção
      // com "Confirm email" ligado — conta nova volta sem sessão.
      // Magiclink admin + verifyOtp confirma o e-mail e adota a sessão
      // (grava os cookies no client SSR). Em produção só para usuário
      // recém-criado — e-mail já cadastrado volta ofuscado com
      // identities=[] e segue pro signin_required (sem login forçado).
      const isNewUser = Boolean(data.user?.id) && (data.user?.identities?.length ?? 0) > 0;
      if (!data.session && (DEV_NO_CAPTCHA || isNewUser)) {
        const { data: link } = await createSupabaseAdminClient().auth.admin.generateLink({ type: "magiclink", email: input.email });
        const tokenHash = (link?.properties as { hashed_token?: string } | undefined)?.hashed_token;
        if (tokenHash) {
          const { data: s } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: "magiclink" });
          if (s.session) data.session = s.session;
        }
      }
      if (DEV_NO_CAPTCHA && !error) await adoptSession(supabase, data.session);
      const userId = data.user?.id ?? data.session?.user?.id;
      if (data.user?.identities?.length) {
        const admin = createSupabaseAdminClient();
        const { error: consentError } = await admin.rpc("record_registration_consent", {
          p_user: data.user.id, p_name: input.name, p_phone: input.phone, p_marketing: input.marketing,
        });
        if (consentError) {
          return data.session
            ? reply({ redirect: `/completar-cadastro?next=${encodeURIComponent(next)}`, signupStatus: "profile_required" })
            : reply({ signupStatus: "signin_required" });
        }
      }
      // Quiz pré-cadastro: grava junto ao profile (jsonb — o quiz não
      // bloqueia o cadastro se a escrita falhar). Em dev, a sessão
      // adotada cobre também e-mail que já tinha conta.
      if (userId && input.quiz && Object.keys(input.quiz).length) {
        await createSupabaseAdminClient().from("profiles")
          .update({ signup_quiz: input.quiz, signup_quiz_em: new Date().toISOString() })
          .eq("id", userId)
          .then(() => {}, () => {});
      }
      // Sessão presente — do signUp direto (confirmação de e-mail
      // desligada) ou do verifyOtp acima (cookies gravados pelo client
      // SSR) — entra direto no app; /app direciona pro onboarding.
      // Em dev os tokens também voltam no corpo pro browser adotar via
      // setSession, sem depender do Set-Cookie do fetch.
      // Conta nova (onboarding ainda não visto) vai direto pro /onboarding,
      // sem passar pelo /app só para ser redirecionada.
      if (data.session) {
        const { data: prof } = userId
          ? await createSupabaseAdminClient().from("profiles").select("onboarding_visto_em").eq("id", userId).single()
          : { data: null };
        const dest = prof?.onboarding_visto_em ? next : input.plan ? `/onboarding?plano=${input.plan}` : "/onboarding";
        return reply({ redirect: dest, signupStatus: "ready", session: sessionPayload(data.session) });
      }
      return reply({ signupStatus: "signin_required" });
    }

    if (action === "recover") {
      const input = recoverySchema.parse(body);
      const limit = await authRateLimit(action, input.email, request.headers);
      if (!limit.allowed) return reply({ error: "Aguarde antes de solicitar outro link." }, 429, { "Retry-After": String(limit.retryAfter) });
      const { error } = await (DEV_NO_CAPTCHA ? createSupabaseAdminClient() : supabase).auth.resetPasswordForEmail(input.email, {
        ...(DEV_NO_CAPTCHA ? {} : { captchaToken: input.captchaToken }),
        redirectTo: `${callbackOrigin(origin)}/auth/callback?recovery=1`,
      });
      if (error?.code === "captcha_failed") return authError(error.code);
      // Do not expose whether the address has an account.
      return reply({ message: "Se houver uma conta para esse e-mail, você receberá as instruções de recuperação." });
    }

    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user?.email_confirmed_at) return reply({ error: "Sua sessão expirou. Entre novamente." }, 401);
    if (action === "logout") {
      const { error: logoutError } = await supabase.auth.signOut({ scope: "local" });
      return logoutError ? reply({ error: "Não foi possível encerrar a sessão. Tente novamente." }, 500) : reply({ redirect: "/login" });
    }

    const input = action === "password" ? passwordSchema.parse(body) : onboardingSchema.parse(body);
    const limit = await authRateLimit(action, user.id, request.headers);
    if (!limit.allowed) return reply({ error: "Aguarde antes de tentar novamente." }, 429, { "Retry-After": String(limit.retryAfter) });
    if (!DEV_NO_CAPTCHA && !await verifyAuthenticatedCaptcha(input.captchaToken, action, origin)) return authError("captcha_failed");
    if ("password" in input) {
      const { error: passwordError } = await supabase.auth.updateUser({ password: input.password });
      if (passwordError) return authError(passwordError.code);
      return reply({ redirect: "/app", message: "Senha atualizada." });
    }
    const { error: profileError } = await supabase.rpc("complete_own_profile", {
      p_name: input.name, p_phone: input.phone, p_accept_terms: input.terms, p_marketing: input.marketing,
    });
    if (profileError) return reply({ error: "Não foi possível concluir o perfil. Tente novamente." }, 500);
    // Cadastro concluído → cai direto no onboarding dedicado (leve),
    // sem passar pelo shell do app; quem já viu segue pro `next`.
    const { data: prof } = await supabase.from("profiles").select("onboarding_visto_em").eq("id", user.id).single();
    return reply({ redirect: prof?.onboarding_visto_em ? safeNext(input.next) : "/onboarding" });
  } catch (error) {
    if (error instanceof ZodError) return reply({ error: error.issues[0]?.message || "Confira os dados informados." }, 400);
    return reply({ error: "Serviço temporariamente indisponível. Nenhuma informação sensível foi registrada." }, 500);
  }
}
