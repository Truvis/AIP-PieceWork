# Tests

Automated browser tests for the built page, using [Playwright](https://playwright.dev) with Chromium.

```
npm install                    # once: installs Playwright
npx playwright install chromium  # once: downloads the browser it drives
npm test                       # builds index.html, starts a local server, runs every suite
node test/run-all.mjs photos e2e   # only some suites
```

Each suite is a standalone script that prints `PASS`/`FAIL` lines and exits with 1 if anything
failed. `run-all.mjs` prints one line per suite and keeps each suite's full output in
`test/out/<suite>.log`, next to the screenshots the suites take. To run one suite by hand, start the
server first (`node test/serve.mjs`) and then, in another terminal, `node test/<suite>.mjs`.

| Suite | What it checks |
|---|---|
| `geom.test.cjs` | cut geometry for every style, size and seed (no browser) |
| `smoke.mjs` | the page loads with a puzzle and logs no errors; a browser that is too old is told so |
| `offline.mjs` | nothing is ever loaded from another server; `index.html` alone works offline |
| `settings-migrate.mjs` | old saved settings are upgraded safely |
| `gallery.mjs` | the Illustrations tab |
| `photos.mjs` | the Pictures tab, crops, credits, sprite sheets, a copy without `photos/` |
| `e2e.mjs` | a whole game with real mouse and keyboard input |
| `mix.mjs` | variety: no picture twice before all were played, the puzzle of the day, the gallery's marks |
| `mystery.mjs` | mystery puzzles: nothing on the page, in a file name or in the gallery gives the picture away; clues, showing it, the finish |
| `trays.mjs` | trays by mouse, keys and touch; undo, saving, and that nothing leaks out of them |
| `sessions.mjs` | many puzzles side by side, the same one in two tabs, backup, restore, hostile files |
| `sync-model.cjs` | the sync rules under random conditions, no browser: devices play, sync, go offline, delete, close and come back at random, and saves get lost or arrive late; no move may be lost, all must end up the same, and copies are made only for real clashes |
| `sync.mjs` | devices sharing puzzles through a server: taking turns, playing at once, closing the page and going on elsewhere, deleting, offline, uploads, hostile data |
| `kids.mjs` | the first-visit question and Kids mode on tablet, phone and laptop |
| `standalone.mjs` | the single-file edition from disk, offline (skipped without Python 3 and Pillow) |
| `free.mjs` | any-angle rotation and frameless puzzles |
| `cloud.mjs` | saving through a host's storage API (as on claude.ai) |
| `mobile.mjs` | phone layout and touch |
| `music-live.mjs` | every music style is audible; volume, pause, your own file |
| `matrix.mjs` | every setting and control, driven through the real interface |

`browsers.mjs` is not part of the run because it needs more browsers: it plays through everything that matters in
Chromium, Firefox and WebKit (`npx playwright install firefox webkit`, then `npm run test:browsers`), and
`tools/old-browsers.sh` runs it in versions from years ago. `BROWSER=firefox` or `BROWSER=webkit` in front of
`node test/sync.mjs`, `sessions.mjs`, `mix.mjs`, `mystery.mjs` or `standalone.mjs` runs those suites there too.

On GitHub all of this runs by itself for every pull request and after every merge into `main`
(`.github/workflows/test.yml`): every suite in Chromium, the playthrough and the suites named above in Firefox and
WebKit, the oldest browsers promised in `docs/BROWSERS.md`, and the container. Each step is a command from this
page, so a failure can be repeated at home. It also fails when `index.html` or `CREDITS.md` was not rebuilt.

`container.mjs` is not part of the run because it needs Docker: `npm run test:docker` builds the image,
starts it as `compose.yaml` does and checks the container, its headers, the game in it, who may reach the saved
puzzles, and `sync.mjs` against the real server. It uses a volume of its own and removes only that.
`helpers.mjs` holds what the newer suites share.

`hash-samples.mjs` is not part of the run: it fingerprints the illustrations before and after a
change to the drawing code (see its header).

Environment variables: `CHROME_PATH` uses another Chromium-based browser binary;
`PIECEWORK_URL` tests a copy that is already online (for example your GitHub Pages site) instead of
the local server. `serve.mjs` also honours `PORT` and `BASE_PATH` (for example
`BASE_PATH=/piecework-jigsaw/` to imitate a GitHub Pages project site).

`fixtures/upload.png` is the picture the upload tests use.
