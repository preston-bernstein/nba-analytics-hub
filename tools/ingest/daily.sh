#!/usr/bin/env bash
# Refresh the archive, then load only the changed files into Postgres. Run as root from cron, once a day.
# Usage: BASE=<data-folder> daily.sh
# When the API refuses the key, this writes <data-folder>/archive/SUBSCRIPTION_ENDED and later runs do nothing.
# Delete that file after you subscribe again.
set -euo pipefail
BASE=${BASE:?set BASE to the data folder that holds ingest/ and archive/}
DOCKER=${DOCKER:-/usr/local/bin/docker}
PG=${PG:-nba-postgres}
DATA=$BASE/archive
LIST=$DATA/changed.list
log() { echo "$(date -u +%FT%TZ) daily $*" >>"$DATA/run.log"; }

[ ! -e "$DATA/SUBSCRIPTION_ENDED" ] || exit 0
exec 9>"$DATA/.daily.lock"
flock -n 9 || {
  log "skipped: another run is active"
  exit 0
}

rc=0
"$DOCKER" run --rm --env-file "$BASE/ingest/.env" -v "$BASE/ingest:/app:ro" -v "$DATA:/data" -w /app \
  node:22-alpine node refresh.mjs /data "$(TZ=America/New_York date +%F)" || rc=$?
if [ "$rc" = 4 ]; then
  touch "$DATA/SUBSCRIPTION_ENDED"
  log "the API refused the key, so daily runs stop. Delete SUBSCRIPTION_ENDED to start again"
  exit 0
fi
[ "$rc" = 0 ] || log "refresh failed with exit code $rc"

psql_run() { "$DOCKER" exec -i "$PG" psql -v ON_ERROR_STOP=1 -U nba -d nba -q; }
# Docker on the NAS can lose the end of what a container prints, so the loader writes to a file in $work.
loader() {
  "$DOCKER" run --rm -v "$BASE/ingest:/app:ro" -v "$DATA:/data:ro" -v "$work:/out" -w /app node:22-alpine \
    sh -c 'node load.mjs "$@" >/out/stdout' load "$@" \
    && cat "$work/stdout"
}

# Writes the SQL that replaces the changed files' rows for one endpoint. Every step is chained with &&,
# so a failed step gives a failed build and nothing reaches Postgres.
build_sql() {
  keys=$(awk -v e="$1" '$1 == e { print $2 }' "$LIST" | sort -u) \
    && key_args=() \
    && while IFS= read -r key; do if [ -n "$key" ]; then key_args+=("$key"); fi; done <<<"$keys" \
    && quoted=$(printf '%s\n' "$keys" | sed "s/.*/'&'/" | paste -sd, -) \
    && echo 'begin;' \
    && loader sql /data "$1" \
    && echo "delete from bdl.$1 where job_key in ($quoted);" \
    && echo "copy bdl.$1 (job_key, page_no, row_no, fetched_at, source_url, data) from stdin csv;" \
    && loader csv /data "$1" "${key_args[@]}" \
    && printf '\\.\n' \
    && echo 'commit;'
}

# One transaction per endpoint. Lines stay in the list until their load works, so a failure is tried again.
load_endpoint() {
  build_sql "$1" >"$sql" && psql_run <"$sql"
}

[ -s "$LIST" ] || exit "$rc"
work=$(mktemp -d "$DATA/.load.XXXXXX")
trap 'rm -rf "$work"' EXIT
sql=$work/load.sql
endpoints=$(cut -d' ' -f1 "$LIST" | sort -u)
for e in $endpoints; do
  if load_endpoint "$e"; then
    awk -v e="$e" '$1 != e' "$LIST" >"$LIST.new" && mv "$LIST.new" "$LIST"
  else
    log "load failed for $e"
    rc=1
  fi
done
log "finished with exit code $rc"
exit "$rc"
