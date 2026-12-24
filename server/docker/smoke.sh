#!/usr/bin/env bash
# Starts the containers of one profile and uses the API the way a client does.
#   docker/smoke.sh dev | docker/smoke.sh prod-like
# It removes the containers afterwards, and the database with them.
set -euo pipefail
cd "$(dirname "$0")/.."

profile=${1:?dev or prod-like}
case $profile in
  dev) api=api ;;
  prod-like) api="api-prod-like" ;;
  *) echo "Unknown profile $profile" >&2 && exit 2 ;;
esac
compose=(docker compose --profile "$profile")
work=$(mktemp -d)

finish() {
  status=$?
  [ "$status" = 0 ] || "${compose[@]}" logs --tail 80 || true
  "${compose[@]}" down --volumes --timeout 15 >/dev/null 2>&1 || true
  rm -rf "$work"
  exit "$status"
}

# `down --volumes` deletes the database. Never do that to one that was here before.
if [ -n "$(docker volume ls --quiet --filter name='^tempo-server_database$')" ]; then
  echo 'There is a database from an earlier run. Remove it first: docker compose down --volumes' >&2
  exit 2
fi
trap finish EXIT

check() { # name, expected, actual
  if [ "$2" != "$3" ]; then
    echo "FAIL  $1: expected $2, got $3" >&2
    exit 1
  fi
  echo "ok    $1"
}

"${compose[@]}" up --detach --build --wait --wait-timeout 180

"${compose[@]}" cp caddy:/data/caddy/pki/authorities/local/root.crt "$work/root.crt"
base=https://api.tempo.test:8443
# The certificate is checked against Caddy's own authority, so this also proves that it is right.
call() { curl --silent --show-error --max-time 10 --cacert "$work/root.crt" --resolve api.tempo.test:8443:127.0.0.1 "$@"; }
status() { call --output /dev/null --write-out '%{http_code}' "$@"; }
post() { call --header 'Content-Type: application/json' --data "$2" "$base/api/v1/$1"; }

check 'health over HTTPS' 200 "$(status "$base/api/v1/health")"
check 'the portal asks to sign in' 401 "$(status "$base/api/v1/admin/session")"
check 'the portal refuses another site' 403 \
  "$(status --request POST --header 'Origin: https://evil.example.com' "$base/api/v1/admin/session")"
check 'runs as the user node' 1000 "$("${compose[@]}" exec -T "$api" id -u)"

if [ "$profile" = prod-like ]; then
  check 'documentation is hidden' 404 "$(status "$base/docs/")"
  check 'port 4000 is closed' 000 "$(curl --silent --output /dev/null --write-out '%{http_code}' http://localhost:4000/api/v1/health || true)"
else
  check 'documentation is shown' 200 "$(status "$base/docs/")"
  "${compose[@]}" run --rm migrate node scripts/seed.ts
  check 'the demo user signs in' Emily "$(post auth/login '{"username":"emilys","password":"emilyspass"}' | jq -r .firstName)"
fi

email=smoke@example.com
post users/add "{\"firstName\":\"Nour\",\"lastName\":\"Adel\",\"username\":\"smoke\",\"email\":\"$email\",\"password\":\"correct-horse-1\"}" >/dev/null
code=
for _ in $(seq 10); do
  code=$(curl --silent http://localhost:8025/api/v1/message/latest | jq -r '.Text // ""' | grep -oE '[0-9]{6}' | head -1 || true)
  [ -n "$code" ] && break
  sleep 1
done
check 'the code arrives by mail and works' true \
  "$(post auth/otp/verify "{\"target\":\"$email\",\"code\":\"$code\",\"purpose\":\"register\"}" | jq -r .success)"

check 'the log holds no address' 0 "$("${compose[@]}" logs "$api" | grep -c "$email" || true)"
"${compose[@]}" stop "$api" >/dev/null 2>&1
check 'stops cleanly' 0 "$(docker inspect --format '{{.State.ExitCode}}' "$("${compose[@]}" ps --all --quiet "$api")")"
