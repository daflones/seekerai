import path from "node:path";
import { fileURLToPath } from "node:url";
import type { NextConfig } from "next";

const here = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  // Reusa os componentes de site do apps/web via alias "@/" → ../web/src.
  output: "standalone",
  outputFileTracingRoot: path.join(here, "../../"),
  eslint: { ignoreDuringBuilds: true },
  // O workspace principal (@seekerai/web) é a fonte da verdade do
  // typecheck — aqui o build não pode quebrar por detalhe de tipagem.
  typescript: { ignoreBuildErrors: true },
};

export default nextConfig;
