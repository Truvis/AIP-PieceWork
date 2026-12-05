# Pictures

The photographs and paintings of the Pictures gallery, loaded by the game only when needed.

- `<id>.jpg`: one picture per row of the catalogue in `src/js/02e-photos.js`. sRGB JPEG, at most
  2560 pixels on the long side.
- `atlas-<n>.jpg`: the gallery thumbnails, 24 per sheet in catalogue order. Made from the pictures by
  `python3 tools/atlas.py`; rebuild them whenever catalogue rows are added, removed or reordered.

Who made each picture, its licence and the exact original it came from are listed in
[CREDITS.md](../CREDITS.md) (generated from `tools/photo-sources.json`). The game also works
without this folder: the gallery then says the pictures are missing and offers the illustrations.
