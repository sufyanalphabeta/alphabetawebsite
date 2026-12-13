# ALPHABETA Corporate Portal

See the [release acceptance and GitHub checklist](docs/redesign/prerender-integration-ar.md#13-قبول-p3-وتحضير-github) and the [production deployment runbook](docs/deployment/PRODUCTION-RELEASE-AR.md).

## Windows Quick Start

### 1. Start PostgreSQL
```
docker compose -f docker-compose.dev.yml up -d db
```

### 2. Start CMS
```
cd apps\cms
copy .env.example .env
pnpm install
pnpm dev
```

### 3. Start Frontend
```
cd apps\web
copy .env.example .env
# Published content uses Strapi public-read permissions; no browser API token is needed.
pnpm install
pnpm dev
```

Open: http://localhost:3000 (Arabic) | http://localhost:3000/en (English)
CMS Admin: http://localhost:1337/admin
