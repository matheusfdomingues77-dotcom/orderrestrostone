#!/usr/bin/env bash
# Shared helpers for the deploy scripts. Sourced, not run.
set -euo pipefail

DEPLOY_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$DEPLOY_DIR/.." && pwd)"
CLIENTS_DIR="$DEPLOY_DIR/clients"
SITES_DIR="$DEPLOY_DIR/proxy/sites"

if [[ ! -f "$DEPLOY_DIR/.env" ]]; then
  echo "Falta deploy/.env (copie deploy/.env.example e preencha)." >&2
  exit 1
fi
# Read, but do NOT export: an exported APP_VERSION would override the one in
# each client's --env-file (docker compose prefers the shell environment).
# shellcheck disable=SC1091
source "$DEPLOY_DIR/.env"
: "${BASE_DOMAIN:?defina BASE_DOMAIN em deploy/.env}"
: "${ACME_EMAIL:?defina ACME_EMAIL em deploy/.env}"
IMAGE_PREFIX="${IMAGE_PREFIX:-orderrestrostone}"

die() { echo "ERRO: $*" >&2; exit 1; }

valid_slug() { [[ "$1" =~ ^[a-z0-9]([a-z0-9-]{0,28}[a-z0-9])?$ ]]; }

client_env() { echo "$CLIENTS_DIR/$1/.env"; }

# docker compose for one client stack: client_compose <slug> <compose args...>
client_compose() {
  local slug="$1"; shift
  docker compose -p "ors-$slug" \
    --env-file "$(client_env "$slug")" \
    -f "$DEPLOY_DIR/client/docker-compose.yml" "$@"
}

proxy_compose() {
  docker compose -p ors-proxy --env-file "$DEPLOY_DIR/.env" \
    -f "$DEPLOY_DIR/proxy/docker-compose.yml" "$@"
}

reload_caddy() {
  proxy_compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
}

list_clients() {
  local d
  for d in "$CLIENTS_DIR"/*/; do
    [[ -f "$d.env" ]] && basename "$d"
  done
  return 0
}

# set_env_var <file> <KEY> <value>: replace or append KEY=value
set_env_var() {
  local file="$1" key="$2" value="$3"
  if grep -q "^$key=" "$file"; then
    sed -i "s|^$key=.*|$key=$value|" "$file"
  else
    echo "$key=$value" >>"$file"
  fi
}
