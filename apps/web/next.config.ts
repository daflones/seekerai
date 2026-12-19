import type { NextConfig } from "next";
import path from "node:path";
import { loadEnvConfig } from "@next/env";

loadEnvConfig(path.join(process.cwd(), "../.."), process.env.NODE_ENV === "development", console, true);

const config: NextConfig = {
  distDir: process.env.NODE_ENV === "development"
    ? process.env.SEEKERAI_DEV_DIST_DIR === ".next-auth-test" ? ".next-auth-test" : ".next-dev"
    : ".next",
  output: "standalone",
  outputFileTracingRoot: path.join(process.cwd(), "../.."),
  poweredByHeader: false,
  // Otimizador de imagens (next/image): serve AVIF/WebP no tamanho do
  // device. Libera os hosts do Storage do Supabase (assets de sites e
  // uploads de usuários) — domínio específico, nunca curinga aberto.
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 2592000,
    remotePatterns: [
      ...[process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_URL]
        .filter((u): u is string => Boolean(u))
        .map((u) => ({ protocol: "https" as const, hostname: new URL(u).hostname, pathname: "/storage/v1/object/public/**" })),
      { protocol: "https", hostname: "*.supabase.co", pathname: "/storage/v1/object/public/**" },
    ],
  },
  // Cache de navegação no client (RSC): voltar/avançar e reabrir a mesma
  // aba em até 30s não refaz o fetch — e o prefetch de <Link> passa a
  // funcionar nas rotas dinâmicas. Mutações usam router.refresh() que
  // ignora esse cache.
  experimental: { staleTimes: { dynamic: 30 } },
  logging: { incomingRequests: { ignore: [/\/auth\/(?:confirm|callback)/] } },
  async headers() {
    return [{
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "SAMEORIGIN" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        // microphone=(self): o onboarding pergunta "por onde conheceu" por voz
        // (transcrição ElevenLabs). Com microphone=() o navegador recusava
        // o pedido de permissão sem nem mostrar o aviso.
        { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=()" },
        ...(process.env.NODE_ENV === "production"
          ? [{ key: "Strict-Transport-Security", value: "max-age=15552000" }]
          : []),
      ],
    }, {
      // Mídia versionada do app (reels, demos): revalida 1x/dia e pode
      // servir stale por uma semana — troca de vídeo usa URL nova mesmo.
      source: "/media/:path*",
      headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
    }, {
      // Ícones do PWA: imutáveis (mudança de arte = arquivo novo).
      source: "/icons/:path*",
      headers: [{ key: "Cache-Control", value: "public, max-age=604800, immutable" }],
    }, {
      // SW e manifest precisam revalidar sempre — um sw.js velho
      // impediria a atualização de tudo que ele cacheia.
      source: "/(sw.js|manifest.webmanifest)",
      headers: [{ key: "Cache-Control", value: "no-cache" }],
    }, {
      source: "/auth/:path*",
      headers: [
        { key: "Cache-Control", value: "no-store" },
        { key: "Referrer-Policy", value: "no-referrer" },
      ],
    }, {
      source: "/api/auth/:path*",
      headers: [{ key: "Cache-Control", value: "no-store" }],
    }];
  },
};

export default config;
