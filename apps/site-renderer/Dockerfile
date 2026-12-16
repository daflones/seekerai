# Build context = raiz do repositório (o renderer importa ../web/src).
# Cache mounts (BuildKit): npm e .next/cache sobrevivem entre builds —
# deploys seguintes só recompilam o que mudou na library/templates.
# syntax=docker/dockerfile:1
FROM node:22-alpine AS deps
WORKDIR /repo
COPY apps/site-renderer/package.json apps/site-renderer/package-lock.json* ./apps/site-renderer/
RUN --mount=type=cache,target=/root/.npm \
    cd apps/site-renderer && npm install --omit=dev || npm install

FROM node:22-alpine AS build
WORKDIR /repo
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /repo/apps/site-renderer/node_modules ./apps/site-renderer/node_modules
# Symlink na raiz: arquivos em apps/web/src resolvem deps subindo a árvore.
RUN ln -sfn /repo/apps/site-renderer/node_modules /repo/node_modules
COPY apps/site-renderer ./apps/site-renderer
COPY apps/web/src ./apps/web/src
RUN --mount=type=cache,target=/root/.npm \
    --mount=type=cache,target=/repo/apps/site-renderer/.next/cache \
    cd apps/site-renderer && npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3000
COPY --from=build /repo/apps/site-renderer/.next/standalone ./
COPY --from=build /repo/apps/site-renderer/.next/static ./apps/site-renderer/.next/static
EXPOSE 3000
CMD ["node", "apps/site-renderer/server.js"]
