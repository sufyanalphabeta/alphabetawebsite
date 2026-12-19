#!/usr/bin/env bash
# Linux integration tests. Uses only named test resources and a private fixture.
set -Eeuo pipefail
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
TEST=$(mktemp -d "${AB_TEST_ROOT:-${TMPDIR:-/tmp}}/ab-recovery.XXXXXX")
export AB_DOCKER AB_CONTROL
AB_DOCKER=$(command -v docker)
AB_CONTROL="$TEST/control"
mkdir "$AB_CONTROL" "$TEST/bin"
export COMPOSE_PROJECT_NAME="ab-recovery-${TEST##*.}"
COMPOSE_PROJECT_NAME=${COMPOSE_PROJECT_NAME,,}
export COMPOSE_PROJECT_NAME COMPOSE_FILE="$TEST/compose.yml" ENV_FILE="$TEST/missing.env"
export STATE_DIR="$TEST/state" REBUILD_CONFIG="$TEST/unconfigured" REBUILD_WORKDIR="$ROOT"
export AB_CURL
AB_CURL=$(command -v curl)
PORT=${AB_TEST_PORT:-18985}
BASE="http://127.0.0.1:$PORT"
export PUBLIC_CHECK_URL="$BASE/software" DRAIN_SECONDS=0
export WEB_SERVICE=web PROXY_SERVICE=nginx
export ROLLBACK_IMAGE="$COMPOSE_PROJECT_NAME:rollback"
IMAGE="$COMPOSE_PROJECT_NAME:web"
ORIGINAL="$COMPOSE_PROJECT_NAME:original"
FOREIGN="$COMPOSE_PROJECT_NAME-foreign"
REAL="$AB_DOCKER"
dc() { "$REAL" compose -p "$COMPOSE_PROJECT_NAME" -f "$COMPOSE_FILE" "$@"; }
cleanup() {
  local id
  while IFS= read -r id; do
    [ -z "$id" ] || "$REAL" rm -f "$id" >/dev/null
  done < <("$REAL" ps -aq --filter "label=ly.alphabeta.rebuild.project=$COMPOSE_PROJECT_NAME")
  "$REAL" rm -f "$FOREIGN" >/dev/null 2>&1 || true
  dc down >/dev/null 2>&1 || true
  "$REAL" image rm "$IMAGE" "$ORIGINAL" "$ROLLBACK_IMAGE" >/dev/null 2>&1 || true
  printf 'Reports: %s\n' "$TEST"
}
trap cleanup EXIT

cp "$ROOT/apps/web/nginx.conf" "$TEST/web.conf"
cat > "$TEST/Dockerfile" <<'EOF'
ARG PREVIOUS=nginx:alpine
FROM ${PREVIOUS} AS previous
FROM nginx:alpine
ARG VARIANT
COPY web.conf /etc/nginx/conf.d/default.conf
RUN --mount=type=bind,from=previous,source=/usr/share/nginx,target=/prev \
    [ "$VARIANT" != unavailable ] && cd /usr/share/nginx/html && \
    mkdir -p assets software && \
    if [ -f /prev/asset-manifest.txt ]; then for f in $(cat /prev/asset-manifest.txt); do cp "/prev/html/assets/$f" assets/; done; fi && \
    printf '%s\n' "site-$VARIANT.js" "site-$VARIANT.css" "lazy-$VARIANT.js" > /usr/share/nginx/asset-manifest.txt && \
    printf '%s\n' "import('./lazy-$VARIANT.js')" > "assets/site-$VARIANT.js" && \
    printf '%s\n' 'body {color: black}' > "assets/site-$VARIANT.css" && \
    printf '%s\n' 'export const chunk = true' > "assets/lazy-$VARIANT.js" && \
    printf '<!doctype html><link rel="stylesheet" href="/assets/site-%s.css"><script type="module" src="/assets/site-%s.js"></script><h1>Fixture</h1>' "$VARIANT" "$VARIANT" > index.html && \
    if [ "$VARIANT" != invalid ]; then printf '<div data-prerendered><h1>Fixture</h1></div>' > software.html && cp software.html software/fixture.html; fi && \
    { printf '<urlset><url><loc>https://example.invalid/software</loc></url>'; \
      if [ "$VARIANT" != empty ]; then printf '<url><loc>https://example.invalid/software/fixture</loc></url>'; fi; \
      if [ "$VARIANT" != invalid-sitemap ]; then printf '</urlset>'; fi; } > sitemap.xml && \
    case "$VARIANT" in \
      empty) rm software/fixture.html && rmdir software ;; \
      missing-page) rm software/fixture.html ;; \
      missing-js) rm assets/site-missing-js.js ;; \
      missing-css) rm assets/site-missing-css.css ;; \
    esac && \
    if [ "$VARIANT" = broken ]; then touch broken-start; fi
EOF
cat > "$TEST/proxy.conf" <<'EOF'
upstream web_backend { server web:3000; }
server { listen 80; location / { proxy_pass http://web_backend; } }
EOF
compose_fixture() {
  local restart=${2:-unless-stopped}
  cat > "$COMPOSE_FILE" <<EOF
services:
  web:
    image: $IMAGE
    build:
      context: .
      args:
        VARIANT: $1
        PREVIOUS: \${WEB_PREVIOUS_IMAGE:-nginx:alpine}
    restart: "$restart"
    command: ["sh", "-c", "test ! -f /usr/share/nginx/html/broken-start && exec nginx -g 'daemon off;'"]
    healthcheck:
      test: ["CMD", "wget", "-q", "-O", "/dev/null", "http://127.0.0.1:3000/"]
      interval: 1s
      timeout: 1s
      retries: 2
  nginx:
    image: nginx:alpine
    ports: ["127.0.0.1:$PORT:80"]
    volumes: ["./proxy.conf:/etc/nginx/conf.d/default.conf:ro"]
    depends_on: [web]
networks:
  default:
    driver: bridge
EOF
}

cat > "$TEST/bin/docker" <<'EOF'
#!/usr/bin/env bash
set -eu
count() {
  local n=0
  [ ! -f "$AB_CONTROL/$1" ] || read -r n < "$AB_CONTROL/$1"
  printf '%s\n' "$((n+1))" > "$AB_CONTROL/$1"
  printf '%s\n' "$((n+1))"
}
interrupt() { kill -s "${AB_SIGNAL:-KILL}" "$AB_CONTROLLER_PID"; }
case "${AB_SCENARIO:-normal}" in
  hold-create)
    if [[ "$*" == create*ly.alphabeta.rebuild.role=hold* ]]; then exit 72; fi ;;
  reload-entry|reload-exit)
    if [[ "$*" == compose*" nginx -s reload" ]]; then
      n=$(count reload)
      if [[ "$AB_SCENARIO:$n" == reload-entry:1 || "$AB_SCENARIO:$n" == reload-exit:3 ]]; then exit 72; fi
    fi ;;
  rollback-failure|before-replace|during-replace|after-replace|during-rollback)
    if [[ "$*" == compose*" up -d --no-deps --no-build --force-recreate web" ]]; then
      n=$(count replace)
      case "$AB_SCENARIO:$n" in
        rollback-failure:2) exit 72 ;;
        before-replace:1|during-rollback:2) interrupt; exit 72 ;;
        during-replace:1)
          cid=$("$AB_DOCKER" compose -f "$COMPOSE_FILE" ps -q web)
          "$AB_DOCKER" stop "$cid" >/dev/null
          interrupt; exit 72 ;;
        after-replace:1) "$AB_DOCKER" "$@"; interrupt; exit 72 ;;
      esac
    fi ;;
  finalization)
    if [[ "$*" == 'network disconnect '* ]] && [[ "$(count detach)" == 2 ]]; then
      "$AB_DOCKER" "$@"; interrupt; exit 72
    fi ;;
  remove-hold)
    if [[ "$*" == 'rm -f '* ]] &&
       [ "$("$AB_DOCKER" inspect -f '{{index .Config.Labels "ly.alphabeta.rebuild.role"}}' "$3")" = hold ]; then
      exit 72
    fi ;;
esac
exec "$AB_DOCKER" "$@"
EOF
chmod +x "$TEST/bin/docker"

controller() {
  PATH="$TEST/bin:$PATH" AB_SCENARIO=$1 AB_SIGNAL=${2:-KILL} \
    bash -c 'export AB_CONTROLLER_PID=$$; exec bash "$1"' _ "$ROOT/deployment/rebuild/rebuild-web.sh"
}
image_id() { "$REAL" inspect -f '{{.Image}}' "$(dc ps -aq web)"; }
wait_site() {
  for _ in $(seq 1 20); do
    if "$AB_CURL" -fsS "$BASE/software" | grep -q data-prerendered; then return 0; fi
    sleep 1
  done
  return 1
}
assert_site() {
  wait_site
  "$AB_CURL" -fsS "$BASE/assets/lazy-a.js" >/dev/null
  local sitemap
  sitemap=$("$AB_CURL" -fsS "$BASE/sitemap.xml") || return 1
  if [ "${1:-populated}" = empty ]; then
    [[ "$sitemap" != *'/software/fixture'* ]] || return 1
    [ "$("$AB_CURL" -sS -o /dev/null -w '%{http_code}' "$BASE/software/fixture")" = 404 ] || return 1
  else
    [[ "$sitemap" == *'/software/fixture'* ]] || return 1
  fi
  "$REAL" inspect "$FOREIGN" >/dev/null
}
compose_fixture a
dc up -d --build > "$TEST/baseline.log" 2>&1
wait_site
GOOD=$(image_id)
"$REAL" tag "$GOOD" "$ORIGINAL"
"$REAL" create --name "$FOREIGN" --network none --label ly.alphabeta.rebuild.project=unrelated nginx:alpine >/dev/null

expected_failure=0
run_case() {
  local name=$1 variant=$2 mode=$3 expected=$4 signal=${5:-KILL} code=0
  local internal_cms=0
  [ "$name" != cms-unavailable-internal ] || internal_cms=1
  "$REAL" tag "$ORIGINAL" "$IMAGE"
  dc up -d --no-deps --no-build --force-recreate web > "$TEST/$name-reset.log" 2>&1
  dc exec -T nginx nginx -s reload >> "$TEST/$name-reset.log" 2>&1
  wait_site
  if [ "$name" = startup-exited ]; then compose_fixture "$variant" no
  else compose_fixture "$variant"; fi
  rm -f -- "$AB_CONTROL/reload" "$AB_CONTROL/replace" "$AB_CONTROL/detach"
  BUILD_CMS_FROM_COMPOSE="$internal_cms" PUBLIC_CHECK_URL="$BASE/$mode" controller "$name" "$signal" > "$TEST/$name.log" 2>&1 || code=$?
  if [ "$code" -ne "$expected" ]; then
    printf 'FAIL %s exit=%s expected=%s\n' "$name" "$code" "$expected"
    tail -20 "$TEST/$name.log"
    expected_failure=1
  fi
  if ! assert_site "$variant"; then printf 'FAIL %s serving checks\n' "$name"; expected_failure=1; fi
  case "$expected" in
    31|137|143)
      local journal hold
      journal=$(find "$STATE_DIR" -maxdepth 1 -name '*.state')
      hold=$("$REAL" ps -q --filter "label=ly.alphabeta.rebuild.project=$COMPOSE_PROJECT_NAME" --filter label=ly.alphabeta.rebuild.role=hold)
      if [ -z "$journal" ] || [ -z "$hold" ]; then printf 'FAIL %s recovery evidence\n' "$name"; expected_failure=1; fi
      if ! REBUILD_RECOVER_ONLY=1 PUBLIC_CHECK_URL="$BASE/software" controller normal >> "$TEST/$name.log" 2>&1; then
        printf 'FAIL %s recovery invocation\n' "$name"
        exit 1
      fi ;;
  esac
  if [ "$expected" -eq 0 ] || [ "$name" = remove-hold ]; then
    [ "$(image_id)" != "$GOOD" ] && "$AB_CURL" -fsS "$BASE/assets/lazy-$variant.js" >/dev/null || expected_failure=1
    if [ "$name" = asset-cleanup ]; then
      compose_fixture c
      controller normal >> "$TEST/$name.log" 2>&1
      "$AB_CURL" -fsS "$BASE/assets/lazy-b.js" >/dev/null
      "$AB_CURL" -fsS "$BASE/assets/lazy-c.js" >/dev/null
      [ "$("$AB_CURL" -sSI -w '%{http_code}\n' "$BASE/assets/lazy-a.js" | tail -1)" = 404 ]
      printf 'only current and immediate previous assets retained\n'
    fi
  elif [ "$(image_id)" != "$GOOD" ]; then
    printf 'FAIL %s previous image not restored\n' "$name"; expected_failure=1
  fi
  if find "$STATE_DIR" -maxdepth 1 -name '*.state' | grep -q .; then printf 'FAIL %s uncleared journal\n' "$name"; exit 1; fi
  printf '%s exit=%s\n' "$name" "$code"
}

if [ "$#" -eq 0 ] || [[ " $* " == *" locking "* ]]; then
  mkdir -p "$STATE_DIR"
  lock=$(printf '%s\nweb\n' "$COMPOSE_PROJECT_NAME" | sha256sum); lock=${lock%% *}
  exec 8>"$STATE_DIR/$lock.lock"
  flock -n 8
  rc=0
  controller normal > "$TEST/lock.log" 2>&1 || rc=$?
  [ "$rc" = 40 ]
  exec 8>&-
  REBUILD_RECOVER_ONLY=1 controller normal >> "$TEST/lock.log" 2>&1
  printf 'locking exit=40, stale pathname reacquired\n'
fi
while read -r -u 7 name variant endpoint expected signal; do
  if [ "$#" -eq 0 ] || [[ " $* " == *" $name "* ]]; then run_case "$name" "$variant" "$endpoint" "$expected" "$signal"; fi
done 7<<'EOF'
normal b software 0
empty-catalog empty software 0
missing-product missing-page software 20
invalid-sitemap invalid-sitemap software 20
missing-js missing-js software 20
missing-css missing-css software 20
asset-cleanup b software 0
cms-unavailable unavailable software 10
cms-unavailable-internal b software 10
candidate-invalid invalid software 20
hold-create b software 20
reload-entry b software 20
startup-exited broken software 30
startup-loop broken software 30
post-switch b design-lab 30
rollback-failure b design-lab 31
reload-exit b software 31
before-replace b software 137
during-replace b software 137
after-replace b software 143 TERM
during-rollback b design-lab 137
finalization b software 137
remove-hold b software 31
EOF
exit "$expected_failure"
