#!/usr/bin/env bash
# Load the raw archive into Postgres. Run as root (sudo) on the machine that holds the data.
# Usage: BASE=<data-folder> load.sh [endpoint ...]   (default: every folder under raw/)
# Reloads each endpoint inside one transaction, so a failed load changes nothing.
set -euo pipefail
BASE=${BASE:?set BASE to the data folder that holds ingest/ and archive/}
DOCKER=${DOCKER:-/usr/local/bin/docker}
PG=${PG:-nba-postgres}
PSQL="$DOCKER exec -i $PG psql -v ON_ERROR_STOP=1 -U nba -d nba"
work=$(mktemp -d "$BASE/archive/.load.XXXXXX")
trap 'rm -rf "$work"' EXIT

# Docker on the NAS can lose the end of what a container prints, so the loader writes to a file in $work.
loader() {
  "$DOCKER" run --rm -v "$BASE/ingest:/app:ro" -v "$BASE/archive:/data:ro" -v "$work:/out" -w /app node:22-alpine \
    sh -c 'node load.mjs "$@" >/out/stdout' load "$@" \
    && cat "$work/stdout"
}

$PSQL -c 'create schema if not exists bdl;'
endpoints=${*:-$(ls "$BASE/archive/raw")}
for e in $endpoints; do
  {
    echo 'begin;'
    loader sql /data "$e"
    echo "truncate bdl.$e;"
    echo "copy bdl.$e (job_key, page_no, row_no, fetched_at, source_url, data) from stdin csv;"
    loader csv /data "$e"
    printf '\\.\n'
    echo 'commit;'
  } | $PSQL -q
  n=$($PSQL -tAc "select count(*) from bdl.$e")
  echo "$e: $n rows"
done
