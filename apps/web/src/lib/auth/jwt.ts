import { createRemoteJWKSet, jwtVerify, type JWTPayload } from "jose";
import { supabasePublicConfig } from "./config";

// Verifica o access token localmente via JWKS (cacheado ~10min pelo jose).
// Evita uma chamada à Auth API por request — e com ela a janela onde
// requests paralelas disparam refreshs concorrentes no mesmo refresh token.
// Retorna null quando não é possível confirmar a assinatura — o caller
// deve cair no fallback (getUser) em vez de negar acesso.
let jwks: ReturnType<typeof createRemoteJWKSet> | null = null;

export async function verifyAccessToken(token: string): Promise<JWTPayload | null> {
  const config = supabasePublicConfig();
  if (!config) return null;
  try {
    jwks ??= createRemoteJWKSet(new URL(`${config.url}/auth/v1/.well-known/jwks.json`));
    const { payload } = await jwtVerify(token, jwks, { issuer: `${config.url}/auth/v1` });
    return payload;
  } catch {
    return null;
  }
}

// Lê o access token direto dos cookies da sessão Supabase sem chamar
// getSession() — evita o warning "user object could be insecure" por
// request e, principalmente, evita refreshs de token acidentais fora do
// middleware. Os cookies podem vir quebrados em chunks (.0, .1, ...).
// O nome é travado no ref DESTE projeto — cookies de outros projetos
// Supabase no mesmo host (localhost dev) não podem se misturar na
// concatenação e corromper o parse.
function sessionCookieBase(): string | null {
  const config = supabasePublicConfig();
  if (!config) return null;
  try { return `sb-${new URL(config.url).hostname.split(".")[0]}-auth-token`; } catch { return null; }
}

function readSessionCookie(cookies: { name: string; value: string }[]) {
  const base = sessionCookieBase();
  if (!base) return null;
  const chunkRe = new RegExp(`^${base}\\.(\\d+)$`);
  const chunks = cookies
    .filter((c) => chunkRe.test(c.name))
    .sort((a, b) => Number(chunkRe.exec(a.name)?.[1]) - Number(chunkRe.exec(b.name)?.[1]));
  // Chunks .N têm prioridade sobre o cookie base — o @supabase/ssr grava
  // o base vazio quando fragmenta, e um base velho ao lado de chunks
  // novos corromperia o join.
  const values = chunks.length
    ? chunks.map((c) => c.value)
    : cookies.filter((c) => c.name === base).map((c) => c.value);
  if (!values.length) return null;
  let raw = values.join("");
  try { raw = decodeURIComponent(raw); } catch { /* já decodificado */ }
  if (raw.startsWith("base64-")) {
    try { raw = Buffer.from(raw.slice(7), "base64url").toString("utf8"); } catch { return null; }
  }
  try {
    return JSON.parse(raw) as { access_token?: unknown; refresh_token?: unknown };
  } catch {
    return null;
  }
}

export function readAccessToken(cookies: { name: string; value: string }[]): string | null {
  const token = readSessionCookie(cookies)?.access_token;
  return typeof token === "string" && token ? token : null;
}

export function readRefreshToken(cookies: { name: string; value: string }[]): string | null {
  const token = readSessionCookie(cookies)?.refresh_token;
  return typeof token === "string" && token ? token : null;
}
