#!/bin/sh
# Builds DATABASE_URL from DB_* (credentials URL-encoded) before starting,
# because server/realtime-auth.mjs opens Prisma without loading src/lib/env.ts.
set -eu

DATABASE_URL="$(node --input-type=module -e '
  const { assembleDatabaseUrl } = await import("/app/scripts/prepare-db.mjs");
  process.stdout.write(assembleDatabaseUrl());
')"
export DATABASE_URL

exec "$@"
