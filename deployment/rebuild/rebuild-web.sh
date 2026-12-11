#!/usr/bin/env bash
# Rebuild the web image with fresh pre-rendered pages, verify it, switch to it,
# and roll back if the switched site fails its checks.
#
# Called by deployment/rebuild/webhook-listener.mjs (or by hand on the server).
# Exit codes (read by the listener):
#   0   new version live
#   10  build failed (e.g. CMS unreachable, pre-render error) — site untouched
#   20  candidate image failed verification            — site untouched
#   30  switched, then failed checks → previous version restored
#   31  rollback failed too                             — needs a person
#   40  another rebuild is running (lock held)
#
# Settings (environment):
#   COMPOSE_FILE      default docker-compose.prod.yml
#   ENV_FILE          default .env.production (skipped when missing)
#   WEB_SERVICE       default web
#   PROXY_SERVICE     default nginx  (reloaded after a switch so it resolves
#                     the new web container; empty = skip)
#   VERIFY_PORT       default 39080  (candidate bound to 127.0.0.1 only)
#   PUBLIC_CHECK_URL  optional, e.g. https://alphabeta.com.ly/software — must
#                     return a pre-rendered page through the public proxy
#   ROLLBACK_IMAGE    default alphabeta-web-rollback:latest
#   LOCK_DIR          default ${TMPDIR:-/tmp}/alphabeta-web-rebuild.lock
set -Eeuo pipefail

cd "${REBUILD_WORKDIR:-$(dirname "$0")/../..}"
COMPOSE_FILE=${COMPOSE_FILE:-docker-compose.prod.yml}
ENV_FILE=${ENV_FILE:-.env.production}
SERVICE=${WEB_SERVICE:-web}
PROXY_SERVICE=${PROXY_SERVICE-nginx}
VERIFY_PORT=${VERIFY_PORT:-39080}
PUBLIC_CHECK_URL=${PUBLIC_CHECK_URL:-}
ROLLBACK_IMAGE=${ROLLBACK_IMAGE:-alphabeta-web-rollback:latest}
LOCK_DIR=${LOCK_DIR:-${TMPDIR:-/tmp}/alphabeta-web-rebuild.lock}
CANDIDATE="${SERVICE}-candidate-$$"

say() { printf '[%s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }
dc() {
  if [ -f "$ENV_FILE" ]; then docker compose -f "$COMPOSE_FILE" --env-file "$ENV_FILE" "$@"
  else docker compose -f "$COMPOSE_FILE" "$@"; fi
}

# ── Lock: one rebuild at a time ──────────────────────────────────────────────
if ! mkdir "$LOCK_DIR" 2>/dev/null; then
  holder=$(cat "$LOCK_DIR/pid" 2>/dev/null || true)
  if [ -n "$holder" ] && ! kill -0 "$holder" 2>/dev/null; then
    say "removing stale lock of dead process $holder"
    rm -rf "$LOCK_DIR"; mkdir "$LOCK_DIR"
  else
    say "another rebuild is running (pid ${holder:-?}); exiting"; exit 40
  fi
fi
echo $$ > "$LOCK_DIR/pid"
cleanup() { docker rm -f "$CANDIDATE" >/dev/null 2>&1 || true; rm -rf "$LOCK_DIR"; }
trap cleanup EXIT

reload_proxy() {
  [ -n "$PROXY_SERVICE" ] || return 0
  if [ -n "$(dc ps -q "$PROXY_SERVICE" 2>/dev/null)" ]; then
    dc exec -T "$PROXY_SERVICE" nginx -s reload && say "reloaded $PROXY_SERVICE"
  fi
}

# fetch <url> <outfile> → prints HTTP status
fetch() { curl -s -o "$2" -w '%{http_code}' --max-time 10 "$1" || echo 000; }

# check_site <base-url> <label>: the checks a new version must pass
check_site() {
  local base=$1 label=$2 tmp; tmp=$(mktemp)
  local fails=0 code
  code=$(fetch "$base/" "$tmp");           [ "$code" = 200 ] || { say "$label: / → $code"; fails=$((fails+1)); }
  local asset; asset=$(grep -o '/assets/index-[A-Za-z0-9_-]*\.js' "$tmp" | head -1 || true)
  if [ -n "$asset" ]; then code=$(fetch "$base$asset" /dev/null); [ "$code" = 200 ] || { say "$label: $asset → $code"; fails=$((fails+1)); }
  else say "$label: no entry script in /"; fails=$((fails+1)); fi
  code=$(fetch "$base/software" "$tmp")
  if [ "$code" != 200 ] || ! grep -q 'data-prerendered' "$tmp" || ! grep -q '<h1' "$tmp"; then say "$label: /software → $code, not a pre-rendered page"; fails=$((fails+1)); fi
  for slug in $PAGES; do
    code=$(fetch "$base/software/$slug" "$tmp")
    if [ "$code" != 200 ] || ! grep -q 'data-prerendered' "$tmp" || ! grep -q '<h1' "$tmp"; then say "$label: /software/$slug → $code, not a pre-rendered page"; fails=$((fails+1)); fi
  done
  code=$(fetch "$base/design-lab" /dev/null); [ "$code" = 404 ] || { say "$label: /design-lab → $code (must be 404)"; fails=$((fails+1)); }
  rm -f "$tmp"
  return "$fails"
}

# ── 1. Remember the version that is live now ─────────────────────────────────
IMAGE=$(dc config --images "$SERVICE" | head -1)
[ -n "$IMAGE" ] || { say "cannot resolve the image name of service $SERVICE"; exit 10; }
CURRENT_CONTAINER=$(dc ps -q "$SERVICE" || true)
CURRENT_IMAGE=""
if [ -n "$CURRENT_CONTAINER" ]; then
  CURRENT_IMAGE=$(docker inspect -f '{{.Image}}' "$CURRENT_CONTAINER")
  docker tag "$CURRENT_IMAGE" "$ROLLBACK_IMAGE"
  say "live version ${CURRENT_IMAGE:7:12} kept as $ROLLBACK_IMAGE"
else
  say "no running $SERVICE container: first deployment, no rollback target"
fi

# ── 2. Build the candidate (fresh pre-render from the CMS) ───────────────────
export PRERENDER_STAMP; PRERENDER_STAMP=$(date -u +%Y%m%dT%H%M%S)-$$
say "building $SERVICE (stamp $PRERENDER_STAMP)"
if ! dc build "$SERVICE"; then
  say "BUILD FAILED — the live site was not touched"
  [ -n "$CURRENT_IMAGE" ] && docker tag "$CURRENT_IMAGE" "$IMAGE"
  exit 10
fi
NEW_IMAGE=$(docker image inspect -f '{{.Id}}' "$IMAGE")
say "candidate ${NEW_IMAGE:7:12}"

# ── 3. Verify the candidate on a private port ────────────────────────────────
if ! docker run -d --name "$CANDIDATE" -p "127.0.0.1:$VERIFY_PORT:3000" "$NEW_IMAGE" >/dev/null; then
  say "CANDIDATE COULD NOT START (port $VERIFY_PORT busy?) — the live site was not touched"
  [ -n "$CURRENT_IMAGE" ] && docker tag "$CURRENT_IMAGE" "$IMAGE"
  exit 20
fi
for _ in $(seq 1 20); do [ "$(fetch "http://127.0.0.1:$VERIFY_PORT/" /dev/null)" = 200 ] && break; sleep 1; done
PAGES=$(docker exec "$CANDIDATE" sh -c 'ls /usr/share/nginx/html/software 2>/dev/null' | sed -n 's/\.html$//p' | tr '\n' ' ')
say "candidate pre-rendered products: ${PAGES:-none}"
if [ -z "$PAGES" ] || ! check_site "http://127.0.0.1:$VERIFY_PORT" candidate; then
  say "CANDIDATE FAILED VERIFICATION — the live site was not touched"
  [ -n "$CURRENT_IMAGE" ] && docker tag "$CURRENT_IMAGE" "$IMAGE"
  exit 20
fi
docker rm -f "$CANDIDATE" >/dev/null
say "candidate verified"

# ── 4. Switch, then check the live service ───────────────────────────────────
# switch_to new|rollback — the previous version may predate pre-rendering, so a
# rollback only has to serve the site, not pre-rendered pages.
switch_to() {
  local mode=$1
  dc up -d --no-deps --no-build "$SERVICE"
  reload_proxy
  local cid; cid=$(dc ps -q "$SERVICE")
  for _ in $(seq 1 30); do
    status=$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$cid" 2>/dev/null || echo missing)
    case "$status" in healthy|running) break ;; esac
    sleep 2
  done
  local page; page=$(dc exec -T "$SERVICE" wget -qO- http://127.0.0.1:3000/software 2>/dev/null || true)
  if [ "$mode" = new ]; then
    printf '%s' "$page" | grep -q 'data-prerendered' || { say "live /software is not pre-rendered (container $status)"; return 1; }
  else
    printf '%s' "$page" | grep -q '<div id="root"' || { say "restored /software does not respond (container $status)"; return 1; }
  fi
  if [ -n "$PUBLIC_CHECK_URL" ] && [ "$mode" = new ]; then
    local tmp; tmp=$(mktemp)
    code=$(fetch "$PUBLIC_CHECK_URL" "$tmp")
    grep -q 'data-prerendered' "$tmp" && [ "$code" = 200 ] || { say "public check $PUBLIC_CHECK_URL → $code"; rm -f "$tmp"; return 1; }
    rm -f "$tmp"
  fi
}

say "switching $SERVICE to ${NEW_IMAGE:7:12}"
if switch_to new; then
  say "NEW VERSION LIVE (${NEW_IMAGE:7:12}); previous kept as $ROLLBACK_IMAGE"
  exit 0
fi

# ── 5. Roll back ─────────────────────────────────────────────────────────────
if [ -z "$CURRENT_IMAGE" ]; then say "no previous version to roll back to"; exit 31; fi
say "ROLLING BACK to ${CURRENT_IMAGE:7:12}"
docker tag "$CURRENT_IMAGE" "$IMAGE"
if switch_to rollback; then say "previous version restored"; exit 30; fi
say "ROLLBACK FAILED — manual action required"
exit 31
