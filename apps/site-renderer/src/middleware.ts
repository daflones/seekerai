import { NextResponse, type NextRequest } from "next/server";

// Renderer público dos sites dos usuários:
//   <slug>.seekerai.com.br / <slug>.seekerai.digital  → /site/<slug>
//   dominio-customizado.com (em active_domains)      → /site/<slug>
// O app principal (apps/web) continua servindo /site/<slug> como fallback.

const PLATFORM_HOSTS = new Set([
  "seekerai.com.br", "www.seekerai.com.br",
  "seekerai.digital", "www.seekerai.digital",
  "localhost", "127.0.0.1",
]);
const SLUG_BASES = ["seekerai.com.br", "seekerai.digital"];

const domainCache = new Map<string, { slug: string | null; at: number }>();
const DOMAIN_CACHE_TTL = 60_000;

async function resolveCustomDomain(host: string): Promise<string | null> {
  const cached = domainCache.get(host);
  if (cached && Date.now() - cached.at < DOMAIN_CACHE_TTL) return cached.slug;
  let slug: string | null = null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key) {
    try {
      const res = await fetch(
        `${url}/rest/v1/active_domains?host=eq.${encodeURIComponent(host)}&select=slug&limit=1`,
        { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(4_000) },
      );
      if (res.ok) {
        const rows = (await res.json()) as { slug: string }[];
        slug = rows[0]?.slug ?? null;
      }
    } catch { /* tenta de novo no próximo request */ }
  }
  domainCache.set(host, { slug, at: Date.now() });
  return slug;
}

export async function middleware(request: NextRequest) {
  const host = (request.headers.get("host") ?? "").split(":")[0].toLowerCase();
  const path = request.nextUrl.pathname;

  if (path.startsWith("/site/") || path === "/health" || path === "/testes") return NextResponse.next();

  // <slug>.seekerai.com.br / <slug>.seekerai.digital — wildcard DNS cai aqui.
  for (const base of SLUG_BASES) {
    if (host.endsWith(`.${base}`)) {
      const slug = host.slice(0, host.length - base.length - 1);
      if (/^[a-z0-9-]{2,80}$/.test(slug) && slug !== "www") {
        const url = request.nextUrl.clone();
        url.pathname = `/site/${slug}`;
        return NextResponse.rewrite(url);
      }
      break;
    }
  }

  // Domínio customizado: active_domains → slug (www redireciona pro apex).
  if (host && !PLATFORM_HOSTS.has(host)) {
    const apex = host.startsWith("www.") ? host.slice(4) : host;
    const slug = await resolveCustomDomain(apex);
    if (slug) {
      if (apex !== host) {
        return NextResponse.redirect(`https://${apex}${path}${request.nextUrl.search}`, 301);
      }
      const url = request.nextUrl.clone();
      url.pathname = `/site/${slug}`;
      return NextResponse.rewrite(url);
    }
  }

  // Qualquer outro host (apex da plataforma, desconhecidos) → app principal.
  return NextResponse.redirect(`https://seekerai.com.br${path}${request.nextUrl.search}`, 302);
}

export const config = {
  // Qualquer página pode ser um domínio de site — assets/API ficam de fora.
  matcher: ["/((?!_next|api|favicon.ico|robots.txt|.*\\.[a-zA-Z0-9]{2,5}$).*)"],
};
