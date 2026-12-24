#!/usr/bin/env bash
# Coloca uma versão nova em produção, cliente por cliente.
#   git pull && deploy/update.sh              -> constrói br-<commit> e atualiza todos
#   deploy/update.sh br-1.2.0 bistro          -> versão já construída, só o cliente 'bistro'
# Antes de trocar a versão de cada cliente faz um backup dele (deploy/backup.sh).
# As migrations do banco rodam sozinhas quando o backend novo sobe.
source "$(dirname "$0")/lib.sh"

version="${1:-}"
shift || true
if [[ -z "$version" ]]; then
  version="$("$DEPLOY_DIR/build.sh" | tail -n1)"
fi
docker image inspect "$IMAGE_PREFIX-backend:$version" "$IMAGE_PREFIX-web:$version" >/dev/null \
  || die "imagens da versão $version não encontradas: rode deploy/build.sh $version"

clients=("$@")
[[ ${#clients[@]} -gt 0 ]] || mapfile -t clients < <(list_clients)

proxy_compose up -d
for slug in "${clients[@]}"; do
  [[ -f "$(client_env "$slug")" ]] || die "cliente desconhecido: $slug"
  echo "==> $slug: backup"
  "$DEPLOY_DIR/backup.sh" "$slug"
  echo "==> $slug: $version"
  set_env_var "$(client_env "$slug")" APP_VERSION "$version"
  client_compose "$slug" up -d
done

# Clientes novos passam a nascer nesta versão.
set_env_var "$DEPLOY_DIR/.env" APP_VERSION "$version"
echo "Versão em produção: $version"
