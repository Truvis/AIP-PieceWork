# Sources

`node build.mjs` (in the repository root) turns these files into the single page `index.html`. Edit
the files here, never `index.html` itself: the next build overwrites it.

| File | What it holds |
|---|---|
| `styles.css` | every style; the `__FONT_…__` placeholders are replaced with the embedded fonts from `fonts/` |
| `markup.html` | the static page body: table canvas, toolbars, dialogs and menus |
| `js/00-util.js` | small helpers: maths, a seeded random generator, Perlin noise, colour conversion, formatting, timing, DOM shortcuts |
| `js/01-geometry.js` | cutting a picture into pieces for the seven cut styles |
| `js/02-samples.js`, `02b-scenes.js`, `02c-patterns.js` | painting the illustrations with the canvas 2D API |
| `js/02d-catalog.js` | the illustration catalogue: families, variants, gallery order |
| `js/02e-embed.js` | pictures carried inside the page (the single-file edition) |
| `js/02e-photos.js` | the picture catalogue: one row per photo in `photos/` (see the banner for adding one) |
| `js/02f-photolib.js` | loading picture files and the gallery's sprite-sheet thumbnails |
| `js/02g-mix.js`, `02g-mix-data.js` | variety: what has been played, the next picture and cut, the puzzle of the day; the main colour of each picture (generated) |
| `js/02h-mystery.js` | mystery puzzles: what counts as a secret, and what is told when it is out |
| `js/03-store.js` | saving: settings in localStorage, puzzles and uploaded pictures in IndexedDB |
| `js/03b-tabs.js` | one puzzle, one tab: handing a puzzle from one browser tab to another |
| `js/03c-sync.js` | saved puzzles on the Docker host, shared between devices (does nothing without a server) |
| `js/04-engine.js` | the puzzle model: groups, joins, snapping, trays, saving and restoring the table |
| `js/05-render.js` | drawing the table, pieces, shadows and highlights |
| `js/05b-music.js` | background music synthesised with the Web Audio API, and looping a music file of your own |
| `js/06-input.js` | mouse, pen, touch, wheel and keyboard |
| `js/07-tools.js` | undo, hints, auto-finish and sorting |
| `js/07b-trays.js` | the tray panel |
| `js/08-ui.js`, `08b-new.js` | the interface around the table, and the New puzzle dialog |
| `js/08c-kids.js` | Kids mode |
| `js/09-main.js` | the game's lifecycle (create, open, save, finish, export, import), sound effects and start-up |

The build joins `js/*.js` in file-name order into **one** `<script type="module">`, so all files share
one scope: a file may use anything declared in a file before it. The number prefixes keep that order;
a new file must be named so it sorts after everything it uses.

Two things the build refuses, because they would break the page: the text `</script` (or `<!--` or
`<script`) anywhere in the JavaScript, comments included, and `</style` anywhere in the CSS.
