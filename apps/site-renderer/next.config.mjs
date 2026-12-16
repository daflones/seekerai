import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

/** @type {import("next").NextConfig} */
const nextConfig = {
  // Reusa os componentes de apps/web/src via alias "@/" → ../web/src.
  output: "standalone",
  outputFileTracingRoot: path.join(here, "../../"),
  eslint: { ignoreDuringBuilds: true },
  // O workspace principal (@seekerai/web) é a fonte da verdade do
  // typecheck — aqui o build não pode quebrar por detalhe de tipagem.
  typescript: { ignoreBuildErrors: true },
  webpack: (config) => {
    // Arquivos importados de ../web/src resolvem deps subindo a árvore —
    // no Docker não existe node_modules na raiz, então aponta o do renderer.
    config.resolve.modules = [
      ...(config.resolve.modules ?? ["node_modules"]),
      path.join(here, "node_modules"),
    ];
    // Alias "@/" → código compartilhado do app principal (components/site, lib).
    config.resolve.alias = {
      ...config.resolve.alias,
      "@": path.join(here, "../web/src"),
    };
    return config;
  },
};

export default nextConfig;
