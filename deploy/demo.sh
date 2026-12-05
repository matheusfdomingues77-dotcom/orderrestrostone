#!/usr/bin/env bash
# Sobe (ou converte) uma stack como DEMONSTRAÇÃO PÚBLICA, com dados de exemplo
# brasileiros que voltam ao estado original a cada DEMO_RESET_HOURS horas.
#   deploy/demo.sh <slug> [dominio-extra ...]
# Ex.: deploy/demo.sh demo demo.largestonegroup.com
#   -> https://demo.<BASE_DOMAIN> e https://demo.largestonegroup.com
# O visitante entra sem senha, como dono do restaurante de exemplo. Funções que
# poderiam afetar o servidor ou terceiros (usuários, chaves de API, webhooks,
# uploads, backups, e-mail) ficam bloqueadas pelo modo demo do backend.
# NUNCA use em um restaurante real: o demo-reset.sh apaga o banco inteiro.
source "$(dirname "$0")/lib.sh"

slug="${1:-}"; shift || true
valid_slug "$slug" || die "slug inválido: use a-z, 0-9 e '-' (2 a 30 caracteres)"
env_file="$(client_env "$slug")"

if [[ ! -e "$env_file" ]]; then
  "$DEPLOY_DIR/new-client.sh" "$slug" "$@" >/dev/null
  echo "==> stack ors-$slug criada"
fi

set_env_var "$env_file" DEMO_MODE true
set_env_var "$env_file" DEMO_USER_EMAIL "visitante@demo.invalid"
grep -q '^DEMO_RESET_HOURS=' "$env_file" || set_env_var "$env_file" DEMO_RESET_HOURS 3
client_compose "$slug" up -d
"$DEPLOY_DIR/demo-reset.sh" "$slug"

hours="$(sed -n 's/^DEMO_RESET_HOURS=//p' "$env_file")"
primary="$(sed -n 's|^PUBLIC_BASE_URL=||p' "$env_file")"
cat <<MSG

Demonstração no ar: $primary  (entrada direta: /demo)
Agende a limpeza (crontab -e), no horário UTC que a tela da demo anuncia:
  CRON_TZ=UTC
  0 */$hours * * * $DEPLOY_DIR/demo-reset.sh $slug >>/var/log/ors-demo-reset.log 2>&1
MSG
