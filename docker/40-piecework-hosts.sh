#!/bin/sh
# docker/40-piecework-hosts.sh: runs when the container starts. Turns PIECEWORK_HOSTS, a list of host names
# separated by spaces or commas, into lines for the map in the nginx configuration. Needed only when the game
# is reached under a real domain, for example behind a reverse proxy: PIECEWORK_HOSTS=puzzles.example.com
set -eu
out=/tmp/piecework-hosts.map
: > "$out"
set -f
for name in $(printf '%s' "${PIECEWORK_HOSTS:-}" | tr ',A-Z' ' a-z'); do
  # Plain host names only: anything else could change the configuration.
  case "$name" in
    *[!a-z0-9.-]* | .* | -*) echo "piecework: ignoring '$name' in PIECEWORK_HOSTS (not a host name)" >&2 ;;
    *) printf '%s 1;\n' "$name" >> "$out" ;;
  esac
done
