#!/usr/bin/env bash
# Cria a stack de um novo restaurante.
#   deploy/new-client.sh <slug> [dominio-extra ...]
# Ex.: deploy/new-client.sh bistro pedidos.bistro.com.br
#   -> https://bistro.<BASE_DOMAIN>  e  https://pedidos.bistro.com.br
# Domínio próprio do cliente: ele cria um CNAME  pedidos.bistro.com.br -> bistro.<BASE_DOMAIN>
# ANTES de rodar este script (o certificado só sai com o DNS apontando para cá).
source "$(dirname "$0")/lib.sh"

slug="${1:-}"; shift || true
valid_slug "$slug" || die "slug inválido: use a-z, 0-9 e '-' (2 a 30 caracteres)"
[[ -n "${APP_VERSION:-}" ]] || die "APP_VERSION vazio em deploy/.env: rode deploy/build.sh e deploy/update.sh antes"
env_file="$(client_env "$slug")"
[[ ! -e "$env_file" ]] || die "o cliente '$slug' já existe ($env_file)"

domains=("$slug.$BASE_DOMAIN" "$@")
for d in "${domains[@]}"; do
  [[ "$d" =~ ^[a-z0-9.-]+\.[a-z]{2,}$ ]] || die "domínio inválido: $d"
done
origins="$(printf 'https://%s,' "${domains[@]}")"; origins="${origins%,}"
# O endereço principal (links de pagamento, webhooks) é o domínio do cliente, se houver.
primary="${domains[-1]}"

rand() { openssl rand -hex "$1"; }
setup_token="$(rand 16)"

mkdir -p "$(dirname "$env_file")"
umask 077
cat >"$env_file" <<EOF
# Cliente $slug — gerado por new-client.sh em $(date -Iseconds). Segredos: não commitar.
CLIENT_SLUG=$slug
IMAGE_PREFIX=$IMAGE_PREFIX
APP_VERSION=$APP_VERSION
DOMAINS=${domains[*]}
PUBLIC_ORIGINS=$origins
PUBLIC_BASE_URL=https://$primary
POSTGRES_PASSWORD=$(rand 24)
JWT_SECRET=$(rand 48)
INTEGRATION_SECRET_KEY=$(rand 32)
SETUP_TOKEN=$setup_token
EOF

mkdir -p "$SITES_DIR"
cat >"$SITES_DIR/$slug.caddy" <<EOF
# Cliente $slug
$(IFS=,; echo "${domains[*]}" | sed 's/,/, /g') {
	import client
	reverse_proxy ors-$slug-web:3000
}
EOF

echo "==> subindo a stack ors-$slug ($APP_VERSION)"
client_compose "$slug" up -d
reload_caddy

cat <<EOF

Pronto. Restaurante '$slug' em:
$(printf '  https://%s\n' "${domains[@]}")

Primeiro acesso (válido por 24 h, uma única vez):
  1. Abra https://$primary/signup
  2. Token de configuração: $setup_token
  3. Cadastre o restaurante e o dono. Depois o cadastro fecha sozinho.

Depois, em Configurações: moeda BRL, fuso America/Sao_Paulo, regime Brasil,
CNPJ, taxa de serviço e chave Pix. Veja deploy/README.md (checklist).
EOF
