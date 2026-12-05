# Piecework Jigsaw

Jigsaw puzzles that run entirely in the browser, from a single HTML file. Choose from 282 openly
licensed photographs and public-domain paintings, 44 illustrations drawn by the code itself, or a
picture of your own. There are six cut styles (classic, organic, wavy, square, hexagon and triangle),
pieces that stay upright, turn in quarter turns or turn to any angle, hints, auto-finish, sorting into
trays, saved puzzles, and 13 styles of background music synthesised in the browser.

There is no server-side code and no account. Everything the game needs (scripts, styles, fonts,
illustrations, music) is inside `index.html`; the only files it ever requests are the photos in
`photos/`, from the same place as the page. It never contacts another server (`test/offline.mjs`
checks this). Saved puzzles and settings stay in your browser's own storage.

## Play it

**On GitHub Pages.** Once the repository is on GitHub (next section), open the repository's
**Settings → Pages**, set **Build and deployment → Source** to **Deploy from a branch**, choose the
branch `main` and the folder `/ (root)`, and press **Save**. After a minute or two the game is live at
`https://<your-user-name>.github.io/<repository-name>/`. On a free GitHub plan, Pages needs the
repository to be public.

**On your own computer.** With Node.js 18 or newer, run `npm run serve` (or `node test/serve.mjs`) in
this folder and open http://127.0.0.1:8765/. Any other static web server works too: serve the folder
and open `index.html`.

**As a single file.** `index.html` on its own is a complete game with the 44 illustrations and your own
pictures; it even works opened straight from disk with no network. The 282 photos need the `photos/`
folder beside it. Opened from disk they still load and play, but the browser will not let the page
read their pixels, so sorting pieces by colour does not work for them; serve the folder over http(s)
(locally or on GitHub Pages) and everything works.

## Put it on GitHub

The repository has about 360 files and 170 MB; the largest file is under 3 MB, well inside GitHub's
limits (25 MiB per file through the web page, 100 MiB through git).

**With git (recommended).** Create an empty repository on github.com (no README, licence or
.gitignore, so there is nothing to merge), then in this folder run:

```
git init
git add .
git commit -m "Piecework Jigsaw"
git branch -M main
git remote add origin https://github.com/<your-user-name>/<repository-name>.git
git push -u origin main
```

These commands are the same in bash, zsh, fish and PowerShell. Pushing over https asks you to sign in
to GitHub (Git Credential Manager, `gh auth login` or a personal access token; an account password is
not accepted).

**With the web page only.** In the new repository choose **Add file → Upload files** and drag files
and folders onto the page. GitHub takes at most 100 files per upload and `photos/` alone holds 295, so
upload in several rounds (for example: everything except `photos/`, then `photos/` in three parts).
Hidden files such as `.nojekyll`, `.gitignore` and `.gitattributes` are easy to miss when dragging;
make sure `.nojekyll` arrives.

`.nojekyll` tells GitHub Pages to publish the files exactly as they are instead of running them
through its Jekyll site generator, which is slower and not needed for a page that is already built.

## Change it

The page is built from the sources in `src/` (see `src/README.md` for a map). After editing them, run

```
node build.mjs
```

which needs no npm packages. It rewrites `index.html` (commit it: that is the file GitHub Pages serves)
and also writes `dist/piecework.html`, the same page without the `<html>`/`<head>` wrapper, for hosts
that supply their own (such as a claude.ai artifact; not committed).

To add a picture, follow the steps at the top of `src/js/02e-photos.js`: the photo goes in `photos/`,
its row in the catalogue, its origin in `tools/photo-sources.json`, and then `python3 tools/atlas.py`
(gallery thumbnails, needs Pillow) and `python3 tools/credits.py` (CREDITS.md) bring everything up to
date. `tools/README.md` lists the other helpers.

## Test it

```
npm install
npx playwright install chromium
npm test
```

`npm test` builds the page, starts a local server and runs 12 test suites (several minutes) that
drive the game in a real browser: geometry, loading, the no-outside-requests check, both galleries,
whole games by mouse, keyboard and touch, every setting, saving, music. See `test/README.md`, which
also explains how to point the tests at your published site.

## Layout

| Path | What it is |
|---|---|
| `index.html` | the game, built from `src/` by `build.mjs` |
| `photos/` | the 283 pictures (`<id>.jpg`) and the gallery's sprite sheets (`atlas-<n>.jpg`) |
| `src/` | the sources: `styles.css`, `markup.html` and `js/00-util.js` to `js/09-main.js` |
| `fonts/` | the three embedded typefaces, each with its licence |
| `build.mjs` | the build: one self-contained `index.html` |
| `test/` | the automated tests and the local server |
| `tools/` | sprite sheets, credits, picture sources, review and music tools |
| `CREDITS.md`, `LICENSES/` | who made the pictures and fonts, under which licence; the licence texts |
| `package.json` | npm scripts (`build`, `serve`, `test`); Playwright, for the tests only |

## Licences

The pictures and fonts are third-party works under their own licences: CC0, public domain, LGPL-3.0
or CC BY-SA 4.0 for the pictures, the SIL Open Font License for the fonts. **CREDITS.md** lists every
one with its author, licence and original, and explains what each licence asks of you. Keep CREDITS.md,
`LICENSES/` and the `OFL.txt` files with the pictures and fonts if you share them.

No licence has been chosen yet for the project's own code (everything in `src/`, `build.mjs`, `test/`
and `tools/`). Until one is added, default copyright applies: others may view and fork a public
repository on GitHub, but may not reproduce, distribute or adapt the code. To choose one, use **Add
file → Create new file**, type `LICENSE` as the name and pick from **Choose a license template**.
