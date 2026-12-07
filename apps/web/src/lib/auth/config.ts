export function supabasePublicConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return { url, key };
}

export function authReady(): boolean {
  if (!supabasePublicConfig()) return false;
  if (!(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)) return false;
  // Dev local sem provisionamento de captcha (mesmo bypass DEV_NO_CAPTCHA
  // da rota/auth-form): Supabase configurado já basta pra testar o fluxo.
  if (process.env.NODE_ENV === "development" && process.env.SEEKERAI_E2E_CAPTCHA !== "1") return true;
  return Boolean(
    process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY &&
    process.env.TURNSTILE_SECRET_KEY && process.env.AUTH_RATE_LIMIT_SECRET &&
    process.env.SUPABASE_AUTH_READY === "true",
  );
}

export const authCookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};
