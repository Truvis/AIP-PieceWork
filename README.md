# Piecework Jigsaw

Jigsaw puzzles that run entirely in the browser, from a single HTML file. Choose from 282 openly
licensed photographs and public-domain paintings, 44 illustrations drawn by the code itself, or a
picture of your own. There are six cut styles (classic, organic, wavy, square, hexagon and triangle),
pieces that stay upright, turn in quarter turns or turn to any angle, hints, auto-finish, sorting into
trays, saved puzzles, and 13 styles of background music synthesised in the browser.

![A 150-piece puzzle of a resting tiger on the green table: the border and most of the picture are assembled, and the remaining loose pieces are scattered around it. The puzzle's name and progress (110 of 150, 73%) are at the top left and the toolbar is at the bottom.](docs/images/hero.jpg)

There is no server-side code and no account. Everything the game needs (scripts, styles, fonts,
illustrations, music) is inside `index.html`; the only files it ever requests are the photos in
`photos/`, from the same place as the page. It never contacts another server (`test/offline.mjs`
checks this). Saved puzzles and settings stay in your browser's own storage.

## A look around

### Pick a picture

The **New puzzle** dialog (press <kbd>N</kbd>) has three sources: **Pictures** (282 photographs and
paintings in 12 families, filterable by level and searchable), **Illustrations** (44 scenes and
patterns the code paints itself, so they work with no `photos/` folder at all) and **Your picture**
(any image from your device, with a crop box and aspect presets). Pick a piece count from 24 to 2,000
and a cut style, then **Cut and scatter**.

| Pictures | Illustrations |
|---|---|
| ![The New puzzle dialog on the Pictures tab: a searchable grid of photo thumbnails with difficulty badges, family filters, and on the right a preview of the tiger photo with the cut lines drawn over it, a piece-count slider set to 150 and the piece-shape choices.](docs/images/gallery.jpg) | ![The New puzzle dialog on the Illustrations tab: a grid of painted scenes such as Alpine Dawn, Mesa Country, Aurora Night, Tulip Rows, Lavender Rows and Sunflower Patch, with the selected illustration previewed on the right.](docs/images/illustrations.jpg) |

### Six cut styles

Classic, organic, wavy, square, hexagon and triangle, each available at any piece count. Every cut is
seeded, so **Cut it again** gives a fresh puzzle from the same picture.

![Six half-assembled puzzles in a three-by-two grid, one per cut style: Classic on Neuschwanstein Castle, Organic on The Ninth Wave, Wavy on the Koi Garden illustration, Square on Machu Picchu, Hexagon on Girl with a Pearl Earring, and Triangle on the Peacock Wheel illustration.](docs/images/cut-styles.jpg)

### Help when you want it

Each press of **Hint** goes one step further: circle a piece that fits, show where it goes, turn it,
then move it into place. **Sort** lays the loose pieces into labelled trays by edge,
colour or shape; **Finish** places the border, a number of pieces or everything. The finish card
records how much help you had.

| Sorted into colour trays | Finished |
|---|---|
| ![A peacock puzzle with its border assembled and the loose pieces sorted below it into labelled trays: Oranges, Yellows, Greens, Teals, Blues, Greys and Darks, each with a count.](docs/images/trays.jpg) | ![The completed Wanderer above the Sea of Fog painting with faint piece outlines, and a "Finished, with help" card showing time, moves, hints and pieces placed for you, with New puzzle, Cut it again and Admire buttons.](docs/images/finished.jpg) |

### On a phone

The same page adapts to touch screens: drag to move, tap or twist to turn, pinch to zoom.

<img src="docs/images/mobile.jpg" width="300" alt="The game on a phone-sized screen: a portrait photo of a resting buck, three-quarters assembled, with loose pieces on either side, the title and progress at the top and the toolbar at the bottom.">

## Play it

**On GitHub Pages.** In this repository's **Settings → Pages**, set **Build and deployment → Source**
to **Deploy from a branch**, choose the branch `main` and the folder `/ (root)`, and press **Save**.
After a minute or two the game is live at `https://truvis.github.io/AIP-PieceWork/`. On a free GitHub
plan, Pages needs the repository to be public.

**On your own computer.** With Node.js 18 or newer, run `npm run serve` (or `node test/serve.mjs`) in
this folder and open http://127.0.0.1:8765/. Any other static web server works too: serve the folder
and open `index.html`.

**As a single file.** `index.html` on its own is a complete game with the 44 illustrations and your own
pictures; it even works opened straight from disk with no network. The 282 photos need the `photos/`
folder beside it. Opened from disk they still load and play, but the browser will not let the page
read their pixels, so sorting pieces by colour does not work for them; serve the folder over http(s)
(locally or on GitHub Pages) and everything works.

`.nojekyll` tells GitHub Pages to publish the files exactly as they are instead of running them
through its Jekyll site generator, which is slower and not needed for a page that is already built.

## Change it

The page is built from the sources in `src/` (see `src/README.md` for a map). After editing them, run

```bash
node build.mjs
```

which needs no npm packages. It rewrites `index.html` (commit it: that is the file GitHub Pages serves)
and also writes `dist/piecework.html`, the same page without the `<html>`/`<head>` wrapper, for hosts
that supply their own (such as a claude.ai artifact; not committed).

To add a picture, follow the steps at the top of `src/js/02e-photos.js`: the photo goes in `photos/`,
its row in the catalogue, its origin in `tools/photo-sources.json`, and then `python3 tools/atlas.py`
(gallery thumbnails, needs Pillow) and `python3 tools/credits.py` (CREDITS.md) bring everything up to
date. `tools/README.md` lists the other helpers.

The screenshots in this README come from `tools/readme-screens.mjs`. Every puzzle in it uses a fixed
seed, so after a change to the look of the game you can refresh them all: start the local server
(`npm run serve`) and, in another terminal, run

```bash
node tools/readme-screens.mjs
```

## Test it

```bash
npm install
```

```bash
npx playwright install chromium
```

```bash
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
| `tools/` | sprite sheets, credits, picture sources, screenshots, review and music tools |
| `docs/images/` | the screenshots in this README, written by `tools/readme-screens.mjs` |
| `CREDITS.md`, `LICENSES/` | who made the pictures and fonts, under which licence; the licence texts |
| `package.json` | npm scripts (`build`, `serve`, `test`); Playwright, for the tests only |

## Licences

The project's own code (everything in `src/`, `build.mjs`, `test/` and `tools/`) is released under
the MIT License; see [`LICENSE`](LICENSE).

The pictures and fonts are third-party works under their own licences: CC0, public domain, LGPL-3.0
or CC BY-SA 4.0 for the pictures, the SIL Open Font License for the fonts. **[CREDITS.md](CREDITS.md)**
lists every one with its author, licence and original, and explains what each licence asks of you.
Keep CREDITS.md, `LICENSES/` and the `OFL.txt` files with the pictures and fonts if you share them.
The MIT License does not apply to them. Every picture visible in the screenshots in `docs/images/` is
CC0 or public domain (the rest of each screenshot is the game's own interface and illustrations).
