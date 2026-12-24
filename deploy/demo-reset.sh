#!/usr/bin/env bash
# Volta a demonstração pública ao estado original: apaga o banco, deixa o
# backend recriar as tabelas (migrations) e grava os dados de exemplo
# (deploy/demo/seed-br.mjs).
#   deploy/demo-reset.sh <slug>
# Só roda em stacks com DEMO_MODE=true (criadas pelo deploy/demo.sh).
source "$(dirname "$0")/lib.sh"

slug="${1:-}"
env_file="$(client_env "$slug")"
[[ -f "$env_file" ]] || die "cliente desconhecido: $slug"
grep -q '^DEMO_MODE=true$' "$env_file" || die "'$slug' não é uma demonstração (DEMO_MODE=true): nada foi apagado"

client_compose "$slug" stop web backend >/dev/null
client_compose "$slug" exec -T postgres psql -U nodedr -d nodedr_restaurant -q -v ON_ERROR_STOP=1 \
  -c "SET client_min_messages TO WARNING; DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
client_compose "$slug" start backend >/dev/null

ready=""
for _ in $(seq 1 90); do
  if client_compose "$slug" exec -T backend node -e \
      "fetch('http://localhost:'+(process.env.PORT||4000)+'/api/v1/public/demo-info').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" \
      >/dev/null 2>&1; then ready=1; break; fi
  sleep 2
done
[[ -n "$ready" ]] || die "o backend de '$slug' não respondeu em 3 minutos (veja: docker logs ors-$slug-backend-1)"

# Fotos dos pratos: limpa os uploads do reset anterior e copia as fotos para o container.
client_compose "$slug" exec -T backend sh -c 'rm -rf /data/uploads/* /tmp/fotos' >/dev/null
if [[ -d "$DEPLOY_DIR/demo/fotos" ]]; then
  client_compose "$slug" cp "$DEPLOY_DIR/demo/fotos" backend:/tmp/fotos >/dev/null
fi
client_compose "$slug" exec -T backend node --input-type=module - <"$DEPLOY_DIR/demo/seed-br.mjs"
client_compose "$slug" start web >/dev/null
echo "$(date -Iseconds) demo $slug restaurada"
