#!/usr/bin/env bash
# Rebuild an existing Compose web service. The journal survives the process.
# 10 build, 20 preparation, 30 rolled back, 31 recovery needed, 40 locked.
set -Eeuo pipefail
umask 027
if [ "$#" -ne 0 ]; then echo "rebuild-web.sh takes no arguments" >&2; exit 2; fi

REBUILD_CONFIG=${REBUILD_CONFIG:-/etc/alphabeta/rebuild-web.conf}
if [ -f "$REBUILD_CONFIG" ]; then
  while IFS='=' read -r key value; do
    case "$key" in
      COMPOSE_FILE|ENV_FILE|WEB_SERVICE|PROXY_SERVICE|PUBLIC_CHECK_URL|ROLLBACK_IMAGE|STATE_DIR|DRAIN_SECONDS|REBUILD_WORKDIR|BUILD_CMS_FROM_COMPOSE)
        printf -v "$key" '%s' "${value%$'\r'}" ;;
    esac
  done < "$REBUILD_CONFIG"
fi
cd "${REBUILD_WORKDIR:-$(dirname "$0")/../..}"
COMPOSE_FILE=${COMPOSE_FILE:-docker-compose.prod.yml}
ENV_FILE=${ENV_FILE:-.env.production}
SERVICE=${WEB_SERVICE:-web}
PROXY_SERVICE=${PROXY_SERVICE-nginx}
PUBLIC_CHECK_URL=${PUBLIC_CHECK_URL:-}
STATE_DIR=${STATE_DIR:-/var/lib/alphabeta-rebuild}
DRAIN_SECONDS=${DRAIN_SECONDS:-5}
MARKER=/alphabeta-release.txt
WEB_ROOT=/usr/share/nginx/html
[[ "$DRAIN_SECONDS" =~ ^[0-9]+$ ]] || exit 2

say() { printf '[%s] %s\n' "$(date -u +%FT%TZ)" "$*"; }
dc() {
  local args=(-f "$COMPOSE_FILE")
  if [ -f "$ENV_FILE" ]; then args+=(--env-file "$ENV_FILE"); fi
  docker compose "${args[@]}" "$@"
}

# Read the resolved project and service image together. Compose configuration
# may contain credentials: only these two fields are emitted by the parser.
identity=$(dc config --format json | node -e '
  const c = JSON.parse(require("node:fs").readFileSync(0, "utf8"));
  const service = process.argv[1];
  if (!c.services[service]?.build) process.exit(1);
  console.log(c.name, c.services[service].image || c.name + "-" + service);
' "$SERVICE") || exit 10
read -r PROJECT IMAGE <<< "$identity"
[[ "$PROJECT" =~ ^[a-z0-9][a-z0-9_-]*$ && "$SERVICE" =~ ^[a-zA-Z0-9][a-zA-Z0-9_.-]*$ && -n "$IMAGE" ]] || exit 2
ROLLBACK_IMAGE=${ROLLBACK_IMAGE:-"${PROJECT}-${SERVICE}-rollback:latest"}
if [ -n "$PROXY_SERVICE" ]; then
  if [[ ! "$PUBLIC_CHECK_URL" =~ ^(https?://[^/]+)(/.*)?$ ]]; then
    say "PUBLIC_CHECK_URL must point to the web site through its proxy"; exit 2
  fi
  PUBLIC_ORIGIN=${BASH_REMATCH[1]}
fi
key=$(printf '%s\n%s\n' "$PROJECT" "$SERVICE" | sha256sum)
key=${key%% *}
mkdir -p "$STATE_DIR"
exec 9>"$STATE_DIR/$key.lock"
if ! flock -n -E 40 9; then say "rebuild lock unavailable for $PROJECT/$SERVICE"; exit 40; fi
JOURNAL="$STATE_DIR/$key.state"
scratch=$(mktemp -d)
trap 'rm -f -- "$scratch/body" "$scratch/headers"; rmdir -- "$scratch"' EXIT
trap 'exit 143' TERM
trap 'exit 130' INT

save() {
  PHASE=$1
  local tmp
  tmp=$(mktemp "$STATE_DIR/$key.XXXXXX") || return 1
  printf '%s\n' "$PROJECT" "$SERVICE" "$IMAGE" "$PHASE" "$TX" "$GOOD" "$NEXT" "$NETWORK" "$HOLD_IP" "$FINAL" > "$tmp" &&
    mv -f -- "$tmp" "$JOURNAL"
}

is_image() { [[ "$1" =~ ^sha256:[a-f0-9]{64}$ ]]; }
load() {
  local fields
  mapfile -t fields < "$JOURNAL" || return 1
  [ "${#fields[@]}" -eq 10 ] || return 1
  [ "${fields[0]}" = "$PROJECT" ] && [ "${fields[1]}" = "$SERVICE" ] && [ "${fields[2]}" = "$IMAGE" ] || return 1
  PHASE=${fields[3]} TX=${fields[4]} GOOD=${fields[5]} NEXT=${fields[6]}
  NETWORK=${fields[7]} HOLD_IP=${fields[8]} FINAL=${fields[9]}
  [[ "$TX" =~ ^[a-f0-9-]{36}$ && "$NETWORK" =~ ^([a-f0-9]{64})?$ && "$HOLD_IP" =~ ^([0-9]+\.[0-9]+\.[0-9]+\.[0-9]+)?$ ]] || return 1
  is_image "$GOOD" && { [ -z "$NEXT" ] || is_image "$NEXT"; } || return 1
  case "$PHASE" in
    building) [ -z "$FINAL" ] ;;
    preparing|switching) is_image "$NEXT" && [ -z "$FINAL" ] ;;
    committed) is_image "$NEXT" && { [ "$FINAL" = "$GOOD" ] || [ "$FINAL" = "$NEXT" ]; } ;;
    *) return 1 ;;
  esac
}

primary() {
  local id
  id=$(dc ps -a -q "$SERVICE") || return 1
  [[ "$id" =~ ^[a-f0-9]+$ ]] || return 1
  printf '%s\n' "$id"
}
image_of() { docker inspect -f '{{.Image}}' "$1"; }
owned() {
  local ids
  ids=$(docker ps -a -q --no-trunc --filter "label=ly.alphabeta.rebuild.project=$PROJECT" \
    --filter "label=ly.alphabeta.rebuild.service=$SERVICE" --filter "label=ly.alphabeta.rebuild.transaction=$TX" \
    --filter "label=ly.alphabeta.rebuild.role=$1") || return 1
  [[ "$ids" =~ ^([a-f0-9]{64})?$ ]] || return 1
  printf '%s' "$ids"
}
create_temporary() {
  local role=$1
  shift
  docker create --label "ly.alphabeta.rebuild.project=$PROJECT" --label "ly.alphabeta.rebuild.service=$SERVICE" \
    --label "ly.alphabeta.rebuild.transaction=$TX" --label "ly.alphabeta.rebuild.role=$role" \
    --security-opt no-new-privileges "$@"
}
remove_owned() {
  local id
  id=$(owned "$1") || return 1
  [ -z "$id" ] || docker rm -f "$id" >/dev/null
}

inside() { docker exec "$1" wget -q -T 4 -O - "http://127.0.0.1:3000$2"; }
wait_ready() {
  local status
  for _ in $(seq 1 20); do
    status=$(docker inspect -f '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{end}}' "$1") || return 1
    case "$status" in
      exited*|dead*) return 1 ;;
      'running '| 'running healthy') inside "$1" / >/dev/null 2>&1 && return 0 ;;
    esac
    sleep 1
  done
  return 1
}
mark() {
  docker exec "$1" sh -c 'printf "%s\n" "$1" > "$2.tmp" && mv "$2.tmp" "$2"' sh "$2" "$WEB_ROOT$MARKER"
}
check_assets() {
  local html assets asset
  html=$(inside "$1" /) || return 1
  assets=$(printf '%s' "$html" | grep -oE '/assets/[A-Za-z0-9_.-]+\.(js|css)' | sort -u) || return 1
  printf '%s\n' "$assets" | grep -q '\.js$' || return 1
  printf '%s\n' "$assets" | grep -q '\.css$' || return 1
  for asset in $assets; do inside "$1" "$asset" >/dev/null || return 1; done
}
candidate_status() {
  docker exec "$1" wget -S -T 4 -O /dev/null "http://127.0.0.1:3000$2" > "$scratch/headers" 2>&1 || true
  awk '$1 ~ /^HTTP\/[0-9.]+$/ && $2 ~ /^[0-9][0-9][0-9]$/ {status=$2} END {print status}' "$scratch/headers"
}
check_candidate() {
  local slug pages listed body
  check_assets "$1" || return 1
  body=$(inside "$1" /software) || return 1
  [[ "$body" == *data-prerendered* && "$body" == *'<h1'* ]] || return 1
  body=$(inside "$1" /sitemap.xml) || return 1
  # Validate the format emitted by prerender.mjs, including non-product entries.
  listed=$(node -e '
    const xml = require("node:fs").readFileSync(0, "utf8").trim();
    const root = xml.match(/^(?:<\?xml version="1\.0" encoding="UTF-8"\?>\s*)?<urlset(?: xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9")?>\s*([\s\S]*?)\s*<\/urlset>$/);
    const entry = /<url><loc>([^<>\s]+)<\/loc>(?:<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>)?<\/url>/g;
    if (!root || root[1].replace(entry, "").trim()) process.exit(1);
    const paths = new Set();
    const products = [];
    for (const [, location] of root[1].matchAll(entry)) {
      const url = new URL(location);
      if (!["http:", "https:"].includes(url.protocol) || url.search || url.hash || paths.has(url.pathname)) process.exit(1);
      paths.add(url.pathname);
      if (!url.pathname.startsWith("/software/")) continue;
      const slug = url.pathname.slice("/software/".length);
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(slug)) process.exit(1);
      products.push(slug);
    }
    if (!paths.has("/software")) process.exit(1);
    process.stdout.write(products.join("\n"));
  ' <<< "$body") || return 1
  pages=$(docker exec "$1" sh -ec '
    if [ ! -e "$1" ] && [ ! -L "$1" ]; then exit 0; fi
    test -d "$1"
    ls -1 "$1"
  ' sh "$WEB_ROOT/software" | sed -n 's/\.html$//p') || return 1
  for slug in $listed; do
    grep -Fxq -- "$slug" <<< "$pages" || return 1
  done
  # Generated noindex pages are intentionally absent from the sitemap.
  for slug in $pages; do
    body=$(inside "$1" "/software/$slug") || return 1
    [[ "$body" == *data-prerendered* && "$body" == *'<h1'* ]] || return 1
  done
  [ "$(candidate_status "$1" /software/__p6_missing_product__)" = 404 ] &&
    [ "$(candidate_status "$1" /design-lab)" = 404 ]
}
verify_primary() {
  local cid=$1 expected=$2
  [ "$(image_of "$cid")" = "$expected" ] && wait_ready "$cid" &&
    mark "$cid" "$expected" && [ "$(inside "$cid" "$MARKER")" = "$expected" ] && check_assets "$cid"
}

workers() {
  dc exec -T "$PROXY_SERVICE" ps -o pid,args | awk '$NF == "process" && $(NF-1) == "worker" && $(NF-2) == "nginx:" {print $1}'
}
reload_proxy() {
  [ -n "$PROXY_SERVICE" ] || return 0
  local before after pid
  before=$(workers) && [ -n "$before" ] || return 1
  dc exec -T "$PROXY_SERVICE" nginx -s reload || return 1
  for _ in $(seq 1 15); do
    after=$(workers) || return 1
    if [ -n "$after" ]; then
      for pid in $before; do
        if grep -Fxq "$pid" <<< "$after"; then continue 2; fi
      done
      return 0
    fi
    sleep 1
  done
  return 1
}
proxy_sees() {
  [ -n "$PROXY_SERVICE" ] || return 0
  local probe
  for probe in $(seq 1 12); do
    if [ "$(curl -fsS --max-time 5 -H 'Cache-Control: no-cache' \
        "$PUBLIC_ORIGIN$MARKER?check=${TX:-initial}-$probe-$(date +%s%N)" 2>/dev/null)" = "$1" ]; then return 0; fi
    sleep 0.25
  done
  return 1
}
network_ip() {
  docker inspect -f '{{range .NetworkSettings.Networks}}{{.NetworkID}} {{.IPAddress}}{{println}}{{end}}' "$1" |
    awk -v network="$NETWORK" '$1 == network {print $2}'
}
select_network() {
  [ -n "$PROXY_SERVICE" ] || return 0
  local proxy web_nets proxy_nets
  proxy=$(dc ps -q "$PROXY_SERVICE") && [ -n "$proxy" ] || return 1
  web_nets=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.NetworkID}}{{println}}{{end}}' "$1") || return 1
  proxy_nets=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.NetworkID}}{{println}}{{end}}' "$proxy") || return 1
  NETWORK=$(comm -12 <(sort <<< "$web_nets") <(sort <<< "$proxy_nets") | sed '/^$/d')
  [[ "$NETWORK" =~ ^[a-f0-9]{64}$ ]]
}
copy_assets() {
  local source
  source=$(owned assets) || return 1
  if [ -z "$source" ]; then source=$(create_temporary assets --network none "$NEXT") || return 1; fi
  [ "$(image_of "$source")" = "$NEXT" ] || return 1
  docker cp "$source:$WEB_ROOT/assets" - | docker cp - "$1:$WEB_ROOT/"
}
attach_hold() {
  local ip aliases
  ip=$(network_ip "$1") || return 1
  if [ -n "$ip" ]; then
    aliases=$(docker inspect -f '{{range .NetworkSettings.Networks}}{{.NetworkID}} {{join .Aliases " "}}{{println}}{{end}}' "$1" |
      awk -v network="$NETWORK" -v alias="$SERVICE" '$1 == network {for (i = 2; i <= NF; i++) if ($i == alias) print $i}') || return 1
    if [ "$aliases" = "$SERVICE" ]; then return 0; fi
    docker network disconnect "$NETWORK" "$1" || return 1
  fi
  if [ -n "$HOLD_IP" ] && docker network connect --alias "$SERVICE" --ip "$HOLD_IP" "$NETWORK" "$1"; then
    return 0
  fi
  docker network connect --alias "$SERVICE" "$NETWORK" "$1"
}
prepare_hold() {
  [ -n "$PROXY_SERVICE" ] || return 0
  HOLD=$(owned hold) || return 1
  if [ -z "$HOLD" ]; then
    # Prepare without an upstream alias. Only add the alias after assets and
    # the hold-specific identity are ready.
    HOLD=$(create_temporary hold --network "$NETWORK" --restart unless-stopped "$GOOD") || return 1
  fi
  [ "$(image_of "$HOLD")" = "$GOOD" ] || return 1
  if [ "$(docker inspect -f '{{.State.Running}}' "$HOLD")" != true ]; then docker start "$HOLD" >/dev/null || return 1; fi
  wait_ready "$HOLD" && mark "$HOLD" "hold-$TX" && copy_assets "$HOLD" && check_assets "$HOLD" || return 1
  attach_hold "$HOLD" || return 1
  HOLD_IP=$(network_ip "$HOLD") && [ -n "$HOLD_IP" ] || return 1
  save "$PHASE" && reload_proxy && proxy_sees "hold-$TX"
}
activate() {
  local current
  current=$(primary) || current=
  docker tag "$1" "$IMAGE" || return 1
  if [ -z "$current" ] || [ "$(image_of "$current")" != "$1" ] || ! wait_ready "$current"; then
    dc up -d --no-deps --no-build --force-recreate "$SERVICE" || return 1
  fi
  current=$(primary) || return 1
  # Once a candidate has been exposed, the incumbent also needs its chunks.
  if [ "$1" = "$GOOD" ] && [ -n "$NEXT" ]; then copy_assets "$current" || return 1; fi
  verify_primary "$current" "$1"
}
finalize() {
  local target=$1 proxy_verified=${2:-0} hold
  hold=$(owned hold) || return 1
  if [ "$proxy_verified" != 1 ]; then
    reload_proxy && proxy_sees "$target" || return 1
  fi
  if [ -n "$hold" ] && [ -n "$(network_ip "$hold")" ]; then
    # Detach only after the primary was observed through the proxy. Leave the
    # hold running so it can regain its original address if reload is rejected.
    sleep "$DRAIN_SECONDS"
    docker network disconnect "$NETWORK" "$hold" || return 1
    if ! reload_proxy || ! proxy_sees "$target"; then
      attach_hold "$hold" && reload_proxy || true
      return 1
    fi
  fi
  FINAL=$target
  save committed && remove_owned hold && remove_owned candidate && remove_owned assets && rm -- "$JOURNAL"
}
recover() {
  local current
  say "recovering $PROJECT/$SERVICE from $PHASE"
  docker image inspect "$GOOD" >/dev/null || return 1
  current=$(primary) || current=
  case "$PHASE" in
    committed)
      [ -n "$current" ] && verify_primary "$current" "$FINAL" && finalize "$FINAL" ;;
    building)
      [ -n "$current" ] && verify_primary "$current" "$GOOD" && proxy_sees "$GOOD" &&
        docker tag "$GOOD" "$IMAGE" && rm -- "$JOURNAL" ;;
    preparing)
      [ -n "$current" ] && verify_primary "$current" "$GOOD" && docker tag "$GOOD" "$IMAGE" && finalize "$GOOD" ;;
    switching)
      prepare_hold && activate "$GOOD" && finalize "$GOOD" ;;
  esac
}
degraded() { say "RECOVERY REQUIRED for $PROJECT/$SERVICE. Journal retained at $JOURNAL; serving containers preserved."; exit 31; }

if [ -e "$JOURNAL" ]; then
  load && recover || degraded
  say "interrupted deployment recovered"
fi
if [ "${REBUILD_RECOVER_ONLY:-0}" = 1 ]; then exit 0; fi
CURRENT=$(primary) || { say "no incumbent Compose web container"; exit 20; }
GOOD=$(image_of "$CURRENT") && is_image "$GOOD" && verify_primary "$CURRENT" "$GOOD" &&
  proxy_sees "$GOOD" || { say "incumbent release is not verified"; exit 20; }
NETWORK= HOLD_IP= NEXT= FINAL=
select_network "$CURRENT" || { say "cannot identify a single shared proxy network"; exit 20; }
if [ "${BUILD_CMS_FROM_COMPOSE:-0}" = 1 ]; then
  CMS=$(dc ps -q cms) || exit 10
  if [[ ! "$CMS" =~ ^[a-f0-9]+$ ]] ||
     ! CMS_IP=$(network_ip "$CMS") ||
     [[ ! "$CMS_IP" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]; then
    say "cannot locate the running CMS on the shared Compose network"
    exit 10
  fi
  export WEB_BUILD_NETWORK=host PRERENDER_CMS_URL="http://$CMS_IP:1337"
  CMS_STATUS=$(curl -sS --noproxy '*' --max-time 5 -o /dev/null -w '%{http_code}' "$PRERENDER_CMS_URL/_health") || CMS_STATUS=
  if [ "$CMS_STATUS" != 204 ]; then
    say "internal CMS health check failed before building"
    exit 10
  fi
fi
TX=$(cat /proc/sys/kernel/random/uuid)
save building
docker tag "$GOOD" "$ROLLBACK_IMAGE"
export WEB_PREVIOUS_IMAGE="$ROLLBACK_IMAGE" PRERENDER_STAMP="$TX"
if ! dc build "$SERVICE"; then
  recover || degraded
  exit 10
fi
NEXT=$(docker image inspect -f '{{.Id}}' "$IMAGE") && is_image "$NEXT" || degraded
docker tag "$GOOD" "$IMAGE"
save preparing
if ! CANDIDATE=$(create_temporary candidate --network none "$NEXT") ||
   ! docker start "$CANDIDATE" >/dev/null ||
   ! wait_ready "$CANDIDATE" || ! check_candidate "$CANDIDATE"; then
  recover || degraded
  exit 20
fi
remove_owned candidate || degraded
if ! prepare_hold; then
  # Reload may have been refused. Keep the primary and journal until the
  # operator fixes the proxy, instead of guessing what the active workers use.
  recover || degraded
  exit 20
fi
save switching
if activate "$NEXT" && reload_proxy && proxy_sees "$NEXT" &&
   { [ -z "$PUBLIC_CHECK_URL" ] || curl -fsS --max-time 10 "$PUBLIC_CHECK_URL" > "$scratch/body"; }; then
  # The current workers already served NEXT. Reloading while both aliases
  # are present can send every identity probe back to the holdover.
  finalize "$NEXT" 1 || degraded
  say "new version live"
  exit 0
fi
say "rolling back to the previous release"
recover || degraded
exit 30
