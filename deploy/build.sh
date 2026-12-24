#!/usr/bin/env bash
# Constrói as imagens do backend e do web a partir deste checkout.
# As imagens não dependem do domínio: as mesmas servem a todos os clientes.
#   deploy/build.sh            -> versão br-<commit curto>
#   deploy/build.sh br-1.0.0   -> versão escolhida
source "$(dirname "$0")/lib.sh"

cd "$REPO_DIR"
[[ -z "$(git status --porcelain --untracked-files=no)" ]] \
  || echo "Aviso: há alterações não commitadas; elas entram na imagem." >&2
VERSION="${1:-br-$(git rev-parse --short HEAD)}"

echo "==> backend $IMAGE_PREFIX-backend:$VERSION"
docker build -f apps/backend/Dockerfile --build-arg "APP_VERSION=$VERSION" \
  -t "$IMAGE_PREFIX-backend:$VERSION" .
echo "==> web $IMAGE_PREFIX-web:$VERSION"
docker build -f apps/web/Dockerfile --build-arg "BACKEND_URL=http://backend:4000" \
  -t "$IMAGE_PREFIX-web:$VERSION" .

echo "$VERSION"
