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
portal=https://localhost:8443
# The certificate is checked against Caddy's own authority, so this also proves that it is right.
call() { curl --silent --show-error --max-time 10 --cacert "$work/root.crt" --resolve api.tempo.test:8443:127.0.0.1 "$@"; }
status() { call --output /dev/null --write-out '%{http_code}' "$@"; }
post() { call --header 'Content-Type: application/json' --data "$2" "$base/api/v1/$1"; }

check 'health over HTTPS' 200 "$(status "$base/api/v1/health")"

# The portal, at the address that a browser uses.
check 'the portal opens' 200 "$(status "$portal/")"
check 'a link to one of its pages opens' 200 "$(status "$portal/users/12")"
script=$(call "$portal/" | grep -oE '/assets/[^"]+\.js' | head -1)
check 'its script loads' 'text/javascript; charset=utf-8' \
  "$(call --output /dev/null --write-out '%{content_type}' "$portal$script")"
check 'a missing file is not the page' 404 "$(status "$portal/assets/old.js")"
check 'other pages cannot frame it' 1 \
  "$(call --head "$portal/" | grep -ci "^content-security-policy:.*frame-ancestors 'none'")"
check 'it asks to sign in' 401 "$(status "$portal/api/v1/admin/session")"
# 401 and not 403: the API knows this address as the portal's. Any other one gets 403.
try_to_sign_in() {
  status --request POST --header "Origin: $1" --header 'Content-Type: application/json' \
    --data '{"email":"nobody@example.com","password":"wrong","code":"000000"}' "$portal/api/v1/admin/session"
}
check 'it may sign people in' 401 "$(try_to_sign_in "$portal")"
check 'another site may not' 403 "$(try_to_sign_in https://evil.example.com)"
check 'the web server is not root' 65534 "$("${compose[@]}" exec -T portal id -u)"

check 'it can keep pictures' picture \
  "$("${compose[@]}" exec -T "$api" sh -c 'echo picture > /pictures/check && cat /pictures/check')"
check 'runs as the user node' 1000 "$("${compose[@]}" exec -T "$api" id -u)"

# Only with `compose.strapi.yaml`: writes an announcement the way Strapi's admin does, and reads it like the app.
if [ -f compose.override.yaml ]; then
  strapi=https://localhost:8444
  check 'Strapi runs as the user node' 1000 "$("${compose[@]}" exec -T strapi id -u)"
  check 'its admin opens' 200 "$(status "$strapi/admin")"
  admin=$(call --header 'Content-Type: application/json' "$strapi/admin/register-admin" \
    --data '{"firstname":"Smoke","lastname":"Test","email":"smoke@team.example.com","password":"Correct-horse-1"}' | jq -r .data.token)
  as_admin() { call --header "Authorization: Bearer $admin" "$@"; }
  save() { as_admin --header 'Content-Type: application/json' --request "$1" "$strapi/content-manager/collection-types/api::announcement.announcement$2" --data "$3"; }

  # The smallest PNG there is.
  base64 -d >"$work/dot.png" <<<'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
  picture=$(as_admin --form "files=@$work/dot.png;type=image/png" "$strapi/upload" | jq '.[0].id')
  entry=$(save POST '?locale=en' "{\"slug\":\"smoke\",\"title\":\"Hello\",\"body\":\"Text\",\"image\":$picture}" | jq -r .data.documentId)
  save PUT "/$entry?locale=ar" '{"slug":"smoke","title":"مرحبا"}' >/dev/null
  announcements="$base/api/v1/content/announcement"
  check 'a draft in Strapi stays there' 0 "$(call "$announcements" | jq '.items | length')"
  # The API keeps an answer for 30 seconds. Another page size is another question.
  for locale in en ar; do save POST "/$entry/actions/publish?locale=$locale" '{}' >/dev/null; done
  call "$announcements?locale=ar&limit=5" >"$work/arabic.json"
  check 'its Arabic title arrives' 'مرحبا' "$(jq -r '.items[0].fields.title' "$work/arabic.json")"
  check 'the rest is in English' '["body","image"]' "$(jq -c '.items[0].fallbackFields' "$work/arabic.json")"
  # Not the same bytes: Strapi makes pictures smaller.
  picture=$(jq -r '.items[0].fields.image.url' "$work/arabic.json")
  check 'its picture arrives' image/png "$(call --output /dev/null --write-out '%{content_type}' "$picture")"
fi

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
