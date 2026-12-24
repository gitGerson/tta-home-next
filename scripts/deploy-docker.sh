#!/usr/bin/env bash
# Production Docker deploy (main), run on the server by GitLab CI.
#   APP_IMAGE, IMAGE_TAG   image to pull from the registry
#   REGISTRY_AUTH_USER     optional; the password is then read from stdin
# Without IMAGE_TAG it redeploys the image already on the server.
# The running containers are only replaced after the download, the database backup
# and the migrations have all succeeded.
set -Eeuo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

ENV_FILE="${APP_ENV_FILE:-.env}"
IMAGE="${LOCAL_IMAGE:-tta-crm-core}"
APP_IMAGE="${APP_IMAGE:-registry.tongtji.id/tongtji-rnd/tta-crm-core}"
IMAGE_TAG="${IMAGE_TAG:-}"
BACKUP_DIR="${BACKUP_DIR:-backups}"
BACKUPS_TO_KEEP=14
compose() { docker compose --env-file "$ENV_FILE" -f docker-compose.prod.yml "$@"; }
step() { printf '\n==> %s\n' "$*"; }
trap 'echo "DEPLOY FAILED at line $LINENO" >&2' ERR

if [ ! -f "$ENV_FILE" ]; then
  echo "Missing $ENV_FILE. Copy .env.production.example and fill it in." >&2
  exit 1
fi

# Two pipelines must not deploy at the same time
if command -v flock >/dev/null; then
  exec 9>"${TMPDIR:-/tmp}/tta-crm-core-deploy.lock"
  flock -n 9 || { echo "Another deploy is already running." >&2; exit 1; }
fi

step "Downloading image"
# Tag the healthy running version first: Docker can drop the old image as soon
# as the new one takes over the :latest tag.
rollback_id=""
app_container="$(compose ps -q app)"
if [ -n "$app_container" ] \
  && [ "$(docker inspect -f '{{.State.Health.Status}}' "$app_container")" = "healthy" ]; then
  rollback_id="$(docker inspect -f '{{.Image}}' "$app_container")"
  docker tag "$rollback_id" "$IMAGE:rollback-candidate"
fi
if [ -n "$IMAGE_TAG" ]; then
  # Temporary login, so the registry logins of other projects are not changed
  docker_config="$(mktemp -d)"
  trap 'rm -rf -- "${docker_config:?}"' EXIT
  if [ -n "${REGISTRY_AUTH_USER:-}" ]; then
    docker --config "$docker_config" login "${APP_IMAGE%%/*}" -u "$REGISTRY_AUTH_USER" --password-stdin
  fi
  docker --config "$docker_config" pull -q "$APP_IMAGE:$IMAGE_TAG"
  docker tag "$APP_IMAGE:$IMAGE_TAG" "$IMAGE:latest"
  docker image rm "$APP_IMAGE:$IMAGE_TAG" >/dev/null
fi

step "Starting MySQL and Redis"
compose up -d --wait mysql redis

step "Backing up MySQL"
umask 077
mkdir -p "$BACKUP_DIR"
backup="$BACKUP_DIR/mysql-$(date +%Y%m%d-%H%M%S).sql.gz"
compose exec -T mysql sh -c \
  'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" exec mysqldump -uroot --single-transaction --routines --triggers "$MYSQL_DATABASE"' \
  | gzip > "$backup.tmp"
mv "$backup.tmp" "$backup"
echo "Saved $backup"
# Keep only the newest automatic backups
ls -1t "$BACKUP_DIR"/mysql-*.sql.gz | tail -n +$((BACKUPS_TO_KEEP + 1)) | xargs -r rm -f --

step "Running migrations"
compose run --rm -T migrate </dev/null

# Keep the last different version, also when the same code is deployed twice
if [ -n "$rollback_id" ]; then
  if [ "$rollback_id" != "$(docker image inspect -f '{{.Id}}' "$IMAGE:latest")" ]; then
    docker tag "$IMAGE:rollback-candidate" "$IMAGE:previous"
  fi
  docker image rm "$IMAGE:rollback-candidate" >/dev/null
fi

step "Starting app and worker"
compose up -d --wait --wait-timeout 180 app worker

# Only this project's untagged images; other stacks on the server are untouched
docker image prune -f --filter label=id.tongtji.project=tta-crm-core >/dev/null

step "Deployed"
compose ps
