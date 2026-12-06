#!/usr/bin/env bash
# Apply migrations + seed to a throwaway local Postgres (with PostGIS) and run the RLS assertions.
set -euo pipefail
cd "$(dirname "$0")/.."
PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}
D=$(mktemp -d); PORT=${PORT:-54329}
$PGBIN/initdb -D "$D" -U postgres >/dev/null
$PGBIN/pg_ctl -D "$D" -o "-p $PORT -k $D" -l "$D/log" start >/dev/null
trap '$PGBIN/pg_ctl -D "$D" stop >/dev/null; rm -rf "$D"' EXIT
P="psql -h $D -p $PORT -U postgres -v ON_ERROR_STOP=1 -q"
$P -c 'create database caravan' >/dev/null
$P -d caravan -f tests/local_auth_stub.sql
for f in migrations/*.sql; do $P -d caravan -f "$f"; done
$P -d caravan -f seed.sql
$P -d caravan -f tests/rls_test.sql
if [ "${EXPORT_MOCK:-}" = "1" ]; then
  $P -d caravan -At -f tests/export_mock.sql > ../packages/shared/src/mock-data.json
  sed -i "/^SET$/d" ../packages/shared/src/mock-data.json; echo "wrote packages/shared/src/mock-data.json"
fi
