# syntax=docker/dockerfile:1
# Targets:
#   api  - Bun + Elysia API (:14000). Keeps dev deps so drizzle-kit migrate/seed/import run inside it.
#   web  - Caddy serving the admin/counter/tracker SPA builds + reverse proxy (see Caddyfile).
# Build:  docker build --target api -t baiki-api .
#         docker build --target web -t baiki-web --build-arg VITE_API_URL=... .   (see docker-compose.prod.yml)

# ---------- api ----------
FROM oven/bun:1 AS pruner
WORKDIR /app
COPY . .
RUN bunx turbo prune @baiki/api --docker

FROM oven/bun:1 AS api-deps
WORKDIR /app
COPY --from=pruner /app/out/json/ .
RUN bun install --frozen-lockfile

FROM oven/bun:1 AS api
ENV NODE_ENV=production PORT=14000
WORKDIR /app
COPY --from=api-deps --chown=bun:bun /app/ .
COPY --from=pruner --chown=bun:bun /app/out/full/ .
# cwd must be apps/api: the OpenAPI plugin resolves "src/app.ts" relative to it.
WORKDIR /app/apps/api
USER bun
EXPOSE 14000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["bun", "-e", "fetch('http://127.0.0.1:14000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["bun", "src/index.ts"]

# ---------- web ----------
FROM oven/bun:1 AS web-build
WORKDIR /app
COPY . .
RUN bun install --frozen-lockfile
# Vite inlines VITE_* at build time, so the web image is per-environment.
ARG VITE_API_URL
ARG VITE_TRACKER_URL
ARG VITE_STORAGE_PUBLIC_URL
ENV VITE_API_URL=$VITE_API_URL VITE_TRACKER_URL=$VITE_TRACKER_URL VITE_STORAGE_PUBLIC_URL=$VITE_STORAGE_PUBLIC_URL
# Run each app's build directly: turbo would scan the whole workspace and fail on the .env files
# that .dockerignore keeps out of the image. The shared packages have no build step.
RUN for app in admin counter tracker; do (cd apps/$app && bun run build) || exit 1; done

FROM caddy:2-alpine AS web
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=web-build /app/apps/admin/dist /srv/admin
COPY --from=web-build /app/apps/counter/dist /srv/counter
COPY --from=web-build /app/apps/tracker/dist /srv/tracker
