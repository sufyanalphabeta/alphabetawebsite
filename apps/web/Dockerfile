# ── Stage 1: build ──────────────────────────────────────────────────────────
FROM node:22-alpine AS builder

RUN corepack enable && corepack prepare pnpm@11.9.0 --activate

WORKDIR /app

COPY pnpm-workspace.yaml pnpm-lock.yaml package.json .npmrc ./
COPY apps/web/package.json ./apps/web/

RUN --mount=type=cache,id=pnpm-store,target=/tmp/pnpm-store \
    pnpm install --frozen-lockfile --trust-lockfile \
      --store-dir=/tmp/pnpm-store \
      --filter @alphabeta/web...

COPY apps/web ./apps/web/

WORKDIR /app/apps/web

ARG VITE_STRAPI_URL=http://localhost:1337
ARG VITE_CDN_URL=http://localhost:1337
ARG VITE_PUBLIC_URL=http://localhost:3000
# AlfaBeta Commerce (external platform). Leave empty until the URL is live and verified.
ARG VITE_COMMERCE_PUBLIC_URL=
ARG VITE_COMMERCE_SIGNUP_URL=
ENV VITE_STRAPI_URL=$VITE_STRAPI_URL
ENV VITE_CDN_URL=$VITE_CDN_URL
ENV VITE_PUBLIC_URL=$VITE_PUBLIC_URL
ENV VITE_COMMERCE_PUBLIC_URL=$VITE_COMMERCE_PUBLIC_URL
ENV VITE_COMMERCE_SIGNUP_URL=$VITE_COMMERCE_SIGNUP_URL

RUN pnpm build

# Pre-rendered /software and product pages (scripts/prerender.mjs).
# PRERENDER_CMS_URL: CMS address reachable from this build; defaults to the
# public VITE_STRAPI_URL. Build-only: it is not written to the served files
# (the script fails the build if it is). If the CMS cannot be read, the build
# FAILS and the running site keeps its current image.
# PRERENDER_STAMP: any new value (deployment/rebuild/rebuild-web.sh passes the
# time) re-runs this step even when the code is unchanged, so Docker's layer
# cache never serves pages rendered from older CMS content.
# PRERENDER=false builds the plain client-rendered site (emergency fallback).
ARG PRERENDER=true
ARG PRERENDER_CMS_URL=
ARG PRERENDER_STAMP=
RUN if [ "$PRERENDER" = "true" ]; then \
      echo "[prerender] stamp: ${PRERENDER_STAMP:-none}"; \
      PRERENDER_CMS_URL="$PRERENDER_CMS_URL" pnpm build:ssr && \
      PRERENDER_CMS_URL="$PRERENDER_CMS_URL" pnpm prerender; \
    else \
      echo "[prerender] PRERENDER=$PRERENDER: serving the client-rendered site only"; \
    fi

# ── Stage 2: runtime (nginx) ─────────────────────────────────────────────────
FROM nginx:alpine AS runtime

# Only dist/ is served; the build-time renderer (dist-ssr/) stays in the builder.
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 3000

CMD ["nginx", "-g", "daemon off;"]
