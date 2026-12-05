#!/usr/bin/env bash
# Backup de cada cliente: banco (pg_dump, formato custom) + fotos/logos enviados.
#   deploy/backup.sh            -> todos os clientes
#   deploy/backup.sh bistro     -> só um
# Agende diariamente (crontab -e):
#   30 3 * * * /opt/orderrestrostone/deploy/backup.sh >>/var/log/ors-backup.log 2>&1
# Guarda BACKUP_RETAIN_DAYS dias em BACKUP_DIR. Copie BACKUP_DIR para fora da
# VPS (rclone/S3, ver deploy/README.md): backup na mesma máquina não é backup.
source "$(dirname "$0")/lib.sh"

BACKUP_DIR="${BACKUP_DIR:-/var/backups/orderrestrostone}"
RETAIN="${BACKUP_RETAIN_DAYS:-14}"
stamp="$(date +%Y%m%d-%H%M%S)"

clients=("$@")
[[ ${#clients[@]} -gt 0 ]] || mapfile -t clients < <(list_clients)

status=0
for slug in "${clients[@]}"; do
  dir="$BACKUP_DIR/$slug"
  mkdir -p "$dir"
  chmod 700 "$BACKUP_DIR" "$dir"
  if client_compose "$slug" exec -T postgres \
      pg_dump -U nodedr -d nodedr_restaurant -Fc >"$dir/$stamp.dump.tmp" \
    && docker run --rm -v "ors-${slug}_uploads_data:/uploads:ro" alpine \
      tar czf - -C /uploads . >"$dir/$stamp.uploads.tgz.tmp"; then
    mv "$dir/$stamp.dump.tmp" "$dir/$stamp.dump"
    mv "$dir/$stamp.uploads.tgz.tmp" "$dir/$stamp.uploads.tgz"
    echo "$(date -Iseconds) $slug ok ($(du -h "$dir/$stamp.dump" | cut -f1))"
  else
    rm -f "$dir/$stamp".*.tmp
    echo "$(date -Iseconds) $slug FALHOU" >&2
    status=1
  fi
  find "$dir" -type f -mtime +"$RETAIN" -delete
done
exit $status
