# Tools

Helpers for maintaining the game. None of them is needed to play or to build it.

| Tool | Needs | What it does |
|---|---|---|
| `atlas.py` | Python 3, Pillow | rebuilds the gallery sprite sheets `photos/atlas-*.jpg` from `photos/` |
| `credits.py` | Python 3 | checks `photo-sources.json` against the catalogue and writes `CREDITS.md` |
| `catalogue.py` | Python 3 | shared by the two above: reads the picture rows from `src/js/02e-photos.js` |
| `photo-sources.json` | | where every picture came from: repository, commit, file, licence, author |
| `contact-sheets.mjs` | Node, Playwright | draws every illustration on contact sheets for review by eye |
| `contact-sheets-portrait.mjs` | Node, Playwright | the same at portrait and square shapes |
| `screens.mjs` | Node, Playwright, local server | screenshots of the New puzzle dialog |
| `readme-screens.mjs` | Node, Playwright, local server | the screenshots in the main README, written to `docs/images/` |
| `music-render.mjs` | Node, Playwright, local server | renders every music style offline to WAV with loudness statistics |
| `spectrograms.py` | Python 3, numpy, matplotlib | spectrogram pictures of those WAV files |

Each file starts with a comment that explains its usage. Output goes to `test/out/` unless stated.

**Adding a picture** (the full steps are in the banner of `src/js/02e-photos.js`): save it as
`photos/<id>.jpg`, add its row to the catalogue, add its record to `photo-sources.json`, then run

```
python3 tools/atlas.py
python3 tools/credits.py
node build.mjs
```
