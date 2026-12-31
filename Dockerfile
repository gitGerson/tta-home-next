# syntax=docker/dockerfile:1
# Production image. Runs the Next.js web server and one-time migration/seed jobs.

FROM node:24-bookworm-slim AS base
RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS build
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY prisma ./prisma
RUN --mount=type=cache,id=tta-starter-pnpm,target=/pnpm-store \
  pnpm install --frozen-lockfile --store-dir /pnpm-store
COPY . .

# NEXT_PUBLIC_* values are baked into browser code. Never add secrets here.
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=""

# SESSION_SECRET and DATABASE_URL below are throwaway values that only satisfy
# env validation during the build. They are not stored in the final image.
RUN --mount=type=cache,id=tta-starter-next,target=/app/.next/cache \
  NODE_ENV=production \
  SESSION_SECRET=build-only-not-used-at-runtime-0000000000 \
  DATABASE_URL=mysql://build:build@127.0.0.1:1/build \
  node_modules/.bin/next build

FROM base AS runtime
ENV NODE_ENV=production
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=""
ENV NEXT_PUBLIC_TURNSTILE_SITE_KEY=$NEXT_PUBLIC_TURNSTILE_SITE_KEY
COPY --from=build --chown=node:node /app /app
USER node
EXPOSE 3000
ENTRYPOINT ["sh", "/app/docker/entrypoint.sh"]
CMD ["node_modules/.bin/next", "start", "-H", "0.0.0.0", "-p", "3000"]
