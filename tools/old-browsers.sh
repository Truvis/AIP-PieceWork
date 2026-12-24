#!/usr/bin/env bash
# tools/old-browsers.sh: runs test/browsers.mjs in browsers of years past.
#
# Every release of Playwright comes with the Chromium, Firefox and WebKit of its day, and Microsoft keeps the
# container images of all of them. For each release named, this fetches the image, plays the game in its three
# browsers, and prints one line per browser. docs/BROWSERS.md has the results.
#
# SHOTS=/some/folder keeps a screenshot of each part of the test.
#
# Usage (needs Docker, Node and npm; the images are 1 to 4 GB each and are removed again unless KEEP=1):
#   node test/serve.mjs &                         the game, on port 8765
#   tools/old-browsers.sh 1.22.2 1.20.2           these releases, all three browsers
#   ENGINES="firefox" tools/old-browsers.sh 1.21.1
#   tools/old-browsers.sh chrome:88.0 edge:latest   the real Google Chrome and Microsoft Edge
#   EXPECT=refused ENGINES=webkit tools/old-browsers.sh 1.14.1     must be told that they are too old
set -uo pipefail
cd "$(dirname "$0")/.."
work="${PIECEWORK_PW_DIR:-$(mktemp -d)}"
failed=0 # becomes the exit code: 0 only if every browser asked for was found and passed
# The Node in the oldest images is too old for the test itself, and this computer's may be too new for the
# system in them. npm has the official builds: Node 16 runs in all of them, newer Playwrights want Node 20.
node_for() { # Playwright release -> path of a fitting Node
  local n=16.20.2; [ "$(echo "$1" | cut -d. -f2)" -ge 45 ] && n=20.19.0
  local d="$work/node-$n"
  [ -x "$d/node_modules/node-linux-x64/bin/node" ] || { mkdir -p "$d" && (cd "$d" && npm init -y >/dev/null && npm i --silent --no-audit --no-fund "node-linux-x64@$n" >/dev/null); }
  echo "$d/node_modules/node-linux-x64/bin/node"
}
fetch() { # the Playwright of a release, from npm, without its own downloads
  [ -d "$work/$1/node_modules/playwright" ] && return
  mkdir -p "$work/$1" && (cd "$work/$1" && npm init -y >/dev/null && npm i --silent --ignore-scripts --no-audit --no-fund "playwright@$1" >/dev/null)
}
play() { # image, Playwright release, label, engines, further docker options
  local image=$1 pw=$2 label=$3 engines=$4; shift 4
  local had node; had=$(docker images -q "$image"); node=$(node_for "$pw")
  docker pull -q "$image" >/dev/null || { echo "$label: no image $image"; failed=1; return; }
  docker run --rm --network host --ipc=host --entrypoint /node -v "$node:/node:ro" -v "$PWD/test:/repo/test:ro" -v "$work/$pw:/pw:ro" \
    ${SHOTS:+-v "$SHOTS:/shots" -e SHOTS=/shots} -e PLAYWRIGHT=/pw/node_modules/playwright -e EXPECT="${EXPECT:-}" \
    -e PIECEWORK_URL="${PIECEWORK_URL:-http://127.0.0.1:8765/index.html}" "$@" "$image" /repo/test/browsers.mjs $engines 2>&1 | sed "s/^/[$label] /" || failed=1
  [ -n "${KEEP:-}" ] || [ -n "$had" ] || docker rmi "$image" >/dev/null 2>&1
}
for v in "$@"; do
  # chrome:88.0 or edge:90.0: the real browser of that version, from the images of the Selenium project,
  # driven by a Playwright of about the same age.
  if [[ "$v" == chrome:* || "$v" == edge:* ]]; then
    kind=${v%%:*} version=${v##*:} major=${v##*:}; major=${major%%.*}
    [[ "$major" =~ ^[0-9]+$ ]] || major=999 # (latest)
    if [ "$major" -lt 90 ]; then pw=1.6.2; elif [ "$major" -lt 94 ]; then pw=1.10.0; elif [ "$major" -lt 105 ]; then pw=1.18.1; elif [ "$major" -lt 125 ]; then pw=1.35.1; else pw=1.55.1; fi
    fetch "$pw" || { echo "$v: npm could not fetch playwright"; failed=1; continue; }
    bin=/usr/bin/google-chrome; [ "$kind" = edge ] && bin=/usr/bin/microsoft-edge
    play "selenium/standalone-$kind:$version" "$pw" "$v" chromium -e CHROME_PATH=$bin
    continue
  fi
  minor=$(echo "$v" | cut -d. -f2)
  if [ "$minor" -ge 48 ]; then os=noble; elif [ "$minor" -ge 40 ]; then os=jammy; else os=focal; fi
  image="mcr.microsoft.com/playwright:v$v-$os"
  fetch "$v" || { echo "$v: npm could not fetch playwright"; failed=1; continue; }
  play "$image" "$v" "$v" "${ENGINES:-chromium firefox webkit}"
done
exit $failed
