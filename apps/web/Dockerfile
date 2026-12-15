# Image whose hashed assets are carried into this one (one release back), so
# pages or open tabs from the previous release keep loading their code during
# and after a switch. deployment/rebuild/rebuild-web.sh passes the live image;
# the default has no assets and carries nothing.
ARG PREVIOUS_IMAGE=nginx:alpine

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
ARG SITEMAP_EXCLUDE_SLUGS=
RUN if [ "$PRERENDER" = "true" ]; then \
      echo "[prerender] stamp: ${PRERENDER_STAMP:-none}"; \
      PRERENDER_CMS_URL="$PRERENDER_CMS_URL" pnpm build:ssr && \
      PRERENDER_CMS_URL="$PRERENDER_CMS_URL" pnpm prerender; \
    else \
      cp dist/index.html dist/software-spa.html; \
      echo "[prerender] PRERENDER=$PRERENDER: serving the client-rendered site only"; \
    fi

# ── Previous release (asset carry-over only) ─────────────────────────────────
FROM ${PREVIOUS_IMAGE} AS previous

# ── Stage 2: runtime (nginx) ─────────────────────────────────────────────────
FROM nginx:alpine AS runtime

# Only dist/ is served; the build-time renderer (dist-ssr/) stays in the builder.
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html

# asset-manifest.txt (outside the web root) lists this release's own assets, so
# the next release carries exactly one generation back instead of accumulating.
RUN --mount=type=bind,from=previous,source=/usr/share/nginx,target=/prev \
    cd /usr/share/nginx/html/assets && ls > /usr/share/nginx/asset-manifest.txt && \
    if [ -f /prev/asset-manifest.txt ]; then src=$(cat /prev/asset-manifest.txt); \
    elif [ -d /prev/html/assets ]; then src=$(ls /prev/html/assets); else src=""; fi; \
    n=0; for f in $src; do \
      if [ ! -e "$f" ] && [ -f "/prev/html/assets/$f" ]; then cp "/prev/html/assets/$f" . && n=$((n+1)); fi; \
    done; echo "carried $n assets from the previous release"
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 3000

CMD ["nginx", "-g", "daemon off;"]
