# Piecework Jigsaw

Jigsaw puzzles that run entirely in the browser, from a single HTML file. Choose from 282 openly
licensed photographs and public-domain paintings, 44 illustrations drawn by the code itself, or a
picture of your own. There are seven cut styles, pieces that stay upright, turn in quarter turns or turn
to any angle, trays to sort pieces into, a picker that keeps every puzzle different from the last, a mode
for small children, hints, auto-finish, any number of saved puzzles, and 13 styles of background music
synthesised in the browser.

![A 150-piece puzzle of a resting tiger on the green table: the border and most of the picture are assembled, and the remaining loose pieces are scattered around it. The puzzle's name and progress (110 of 150, 73%) are at the top left and the toolbar is at the bottom.](docs/images/hero.jpg)

There is no account and no program on a server. Everything the game needs (scripts, styles, fonts,
illustrations, music) is inside `index.html`; the only files it ever requests are the photos in
`photos/`, from the same place as the page. It never contacts another server (`test/offline.mjs`
checks this). Saved puzzles and settings stay in your browser's own storage; only the Docker edition also keeps
puzzles on the computer it runs on.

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

### Something new every time

**Next puzzle** and **Surprise me** never bring a picture back until you have played all the others. Each
one comes from another family and in another main colour than the last ones, with another cut.
**Mystery puzzle** keeps the picture secret until the last piece is in: no name, no thumbnail, no box top. If you
get stuck, the picture button has two clues, and can show the picture after all.
**Today's puzzle** is the same for everybody on the same day. The gallery marks what you have started or
finished and can show only what you have not played.

### Seven cut styles

Classic, organic, wavy, square, hexagon, triangle and mixed (hearts, arrows, keys, dovetails and knobs in
one puzzle), each available at any piece count. Every cut is seeded, so **Cut it again** gives a fresh
puzzle from the same picture.

![Eight half-assembled puzzles in a four-by-two grid, one per cut style: Classic on Neuschwanstein Castle, Organic on The Ninth Wave, Wavy on the Koi Garden illustration, Square on Machu Picchu, Hexagon on Girl with a Pearl Earring, Triangle on the Peacock Wheel illustration, Mixed on Toucan, and a close-up of the mixed connectors on Leaf Garland.](docs/images/cut-styles.jpg)

### Trays

Trays (<kbd>Y</kbd>) hold pieces you want to put aside, like the bowls and box lids beside a cardboard
puzzle. Drag pieces in and out, or point at a piece and press <kbd>1</kbd> to <kbd>6</kbd>. A tray's menu
collects the border, clears the table, sorts by colour with a tray for each, or empties the tray again. You
can name trays, they are saved with the puzzle, and they work with the panel closed.

![A peacock puzzle with its border and part of the picture assembled and a few pieces beside it. The tray panel at the right shows coloured tabs with the number of pieces in each tray, and the pieces of the first tray.](docs/images/trays.jpg)

### Kids mode

For children who cannot read yet: pick a picture, tap it, play. Pieces are big, never turn, and click in
from further away; a child can drag them, or tap a piece and then its place. The view never moves, help
comes by itself after a quiet while, and the finished picture stays. Holding the padlock for a moment leads
back to your own puzzle and settings. Open it from the menu, or add `#kids` to the address for a shortcut
on a tablet.

![Two tablet screens. Left: Pick a picture, with four size buttons (6, 12, 24, 48) and large picture cards. Right: a kitten puzzle in play, the picture faint in the frame, large loose pieces beside it, a dashed arrow showing where one goes, and big round buttons.](docs/images/kids.jpg)

### Every puzzle is its own session

Each puzzle you start is saved as you play, with its own pieces, trays, time and view, as many as you like,
several from the same picture if you want. **Saved puzzles** (<kbd>O</kbd>) lists them, in progress or
finished. Different puzzles can be open in different tabs; opening one that is open elsewhere moves it over,
so two tabs never overwrite each other. **Back up all** puts everything into one file, and **Import** reads
it back on another device.

Where they are saved depends on how the game runs:

| Playing from | Puzzles are saved |
|---|---|
| the single file, `index.html`, GitHub Pages or any web host | in the browser, on that device |
| Docker | in the browser **and** on the Docker host, shared by every device that opens it |

### Help when you want it

Each press of **Hint** goes one step further: circle a piece that fits, show where it goes, turn it,
then move it into place. **Sort** lays the loose pieces out on the table by edge,
colour or shape; **Finish** places the border, a number of pieces or everything. The finish card
records how much help you had.

![The completed Wanderer above the Sea of Fog painting with faint piece outlines, and a "Finished, with help" card showing time, moves, hints and pieces placed for you, with Next puzzle, Pick one, Cut it again and Admire buttons.](docs/images/finished.jpg)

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

**In Docker.** With Docker and its Compose plugin, in this folder:

```bash
docker compose up -d --build
```

Then open http://localhost:8080/, or `http://<this computer>:8080/` from a tablet on the same network (add
`#kids` for Kids mode). `PIECEWORK_PORT=9000` in front of the command picks another port.

*Saved puzzles* are kept in a Docker volume on that computer and shared by every device: start on the laptop,
go on with the tablet. Each browser keeps its own copy too, so the game goes on when the server is off and
catches up later. If two devices play the same puzzle at the same time, nothing is overwritten: both versions
stay, one of them as "Name (2)". `docker compose down` keeps the puzzles. To copy them out:

```bash
docker compose cp piecework:/data ./piecework-backup
```

*Who can see them:* there are no accounts. Whoever can reach the port can play, and can see, change and delete
the saved puzzles, **including pictures uploaded from a device**. That suits a home network. For this computer
only, change the port line in `compose.yaml` as noted there. Do not put it on the internet without a reverse
proxy that asks for a password.

*Under a real domain* (behind such a proxy) name it, or saved puzzles stay in each browser:

```bash
PIECEWORK_HOSTS=puzzles.example.com docker compose up -d --build
```

Addresses like `192.168.1.20`, `localhost`, `nas` or `nas.local` always work. Other names are refused because a
website elsewhere could point a name of its own at your server (DNS rebinding).

*Inside* it is only nginx, handing out files and storing puzzles as files, with no program of its own. It runs
as an ordinary user, can write to the volume and nothing else, and lets the page run only its own script. There
is no limit on how much can be stored, except the size of a single file.

**As one single file, pictures included.** With Python 3 and [Pillow](https://pypi.org/project/pillow/):

```bash
npm run standalone
```

This writes `dist/piecework-standalone.html` (about 18 MB): the whole game with 60 photographs chosen evenly
from all families, the 44 illustrations and Kids mode. Send it, put it on a USB stick, open it with a
double-click; it needs no network and no server. `python3 tools/standalone.py --all` puts in every freely
licensed picture instead (about 80 MB).

**`index.html` alone** is a complete game with the 44 illustrations and your own
pictures; it even works opened straight from disk with no network. The 282 photos need the `photos/`
folder beside it. Opened from disk they still load and play, but the browser will not let the page
read their pixels, so sorting pieces by colour does not work for them; serve the folder over http(s)
(locally or on GitHub Pages) and everything works.

`.nojekyll` tells GitHub Pages to publish the files exactly as they are instead of running them
through its Jekyll site generator, which is slower and not needed for a page that is already built.

## Which browsers

| Browser | Oldest version that works | From |
|---|---|---|
| Chrome, on computers and Android | 88 | January 2021 |
| Edge | 88 | January 2021 |
| Firefox, on computers and Android | 98 | March 2022 |
| Safari on a Mac | 15.4 | March 2022 |
| Any browser on an iPhone or iPad | iOS or iPadOS 15.4 | March 2022 |
| Opera / Samsung Internet | 74 / 15 | February / August 2021 |

An older browser gets a message that says so. JavaScript has to be on. The three ways to run the game (web host,
single file, Docker) need the same. [docs/BROWSERS.md](docs/BROWSERS.md) tells what was tested, how, and what
sets each limit.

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
(gallery thumbnails, needs Pillow), `python3 tools/mix.py` (main colours; it also reports a picture that is
already there) and `python3 tools/credits.py` (CREDITS.md) bring everything up to date. `tools/README.md` lists the other helpers.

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

`npm test` builds the page, starts a local server and runs 19 test suites (several minutes) that
drive the game in a real browser: geometry, loading, the no-outside-requests check, both galleries,
whole games by mouse, keyboard and touch, variety, trays, sessions, syncing between devices, Kids mode, the
single-file edition,
every setting, saving, music. `npm run test:docker` builds the container and checks it, and
`npm run test:browsers` plays the game in Firefox and WebKit as well. GitHub runs all of it for every pull
request. See `test/README.md`, which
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
| `Dockerfile`, `compose.yaml`, `docker/` | the container: nginx serving the game and keeping saved puzzles |
| `docs/BROWSERS.md` | the oldest browsers that work, what was tested, and what sets the limits |
| `docs/RESEARCH.md` | what players and studies say about jigsaws, and what this game does about it |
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
