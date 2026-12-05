# tools/atlas.py — rebuilds the gallery's sprite sheets, photos/atlas-<n>.jpg, from the photos.
#
# The Pictures gallery does not load 282 full-size photos to show its thumbnails. Instead each
# thumbnail is one tile of a sprite sheet: sheet n holds catalogue rows 24n to 24n+23, left to right
# and top to bottom, 6 columns x 4 rows of 360 x 240 pixels (3:2). The game finds a tile from the row's
# position alone (src/js/02f-photolib.js, photoThumb), so the sheets must be rebuilt whenever rows are
# added, removed or reordered in src/js/02e-photos.js. Hidden rows count too: they keep their tile.
#
# Usage (from anywhere; needs Python 3 and Pillow:  pip install Pillow):
#   python3 tools/atlas.py              rewrite photos/atlas-*.jpg
#   python3 tools/atlas.py --out DIR    write the sheets to DIR instead (to compare before replacing)
#
# Each photo is cover-cropped to 3:2 the same way the gallery tests expect (test/photos.mjs): a photo
# wider than 3:2 loses equal strips on both sides; a taller one keeps its full width and is cut to 3:2
# with 40% of the spare height taken from above and 60% from below, because faces and horizons tend
# to sit above the middle. With the same Pillow version the output is byte-for-byte reproducible.
import argparse
import sys
from pathlib import Path

from PIL import Image

from catalogue import PHOTOS_DIR, atlas_grid, read_catalogue

TW, TH = 360, 240          # tile size in pixels; the game only relies on the 3:2 shape
BACKGROUND = (40, 40, 40)  # fills unused tiles on the last sheet
QUALITY = 80               # JPEG quality of the sheets


def cover_crop_box(w, h):
    """The (left, top, right, bottom) box of a w x h picture that fills a TW x TH tile."""
    if w / h > TW / TH:  # wider than the tile: crop the sides equally
        cw = round(h * TW / TH)
        return ((w - cw) // 2, 0, (w - cw) // 2 + cw, h)
    ch = round(w * TH / TW)  # taller: keep a little more of the top
    y0 = round((h - ch) * 0.4)
    return (0, y0, w, y0 + ch)


def main():
    ap = argparse.ArgumentParser(description='Rebuild photos/atlas-<n>.jpg from photos/<id>.jpg.')
    ap.add_argument('--out', type=Path, default=PHOTOS_DIR, help='folder to write the sheets to (default: photos/)')
    args = ap.parse_args()

    rows = read_catalogue()
    cols, grid_rows = atlas_grid()
    per = cols * grid_rows

    # Check every picture before writing anything: a missing file or a size that disagrees with the
    # catalogue (which the game uses for crops and the "too small" warning) stops the run.
    problems = []
    for r in rows:
        f = PHOTOS_DIR / (r['id'] + '.jpg')
        if not f.exists():
            problems.append(f'missing {f.relative_to(PHOTOS_DIR.parent)}')
            continue
        with Image.open(f) as im:
            if im.size != (r['w'], r['h']):
                problems.append(f'{r["id"]}: file is {im.size[0]}x{im.size[1]}, catalogue says {r["w"]}x{r["h"]}')
    if problems:
        sys.exit('atlas.py: nothing written:\n  ' + '\n  '.join(problems))

    args.out.mkdir(parents=True, exist_ok=True)
    sheets = (len(rows) + per - 1) // per
    total = 0
    for s in range(sheets):
        sheet = Image.new('RGB', (cols * TW, grid_rows * TH), BACKGROUND)
        chunk = rows[s * per:(s + 1) * per]
        for k, r in enumerate(chunk):
            with Image.open(PHOTOS_DIR / (r['id'] + '.jpg')) as im:
                im = im.convert('RGB')
                tile = im.crop(cover_crop_box(*im.size)).resize((TW, TH), Image.LANCZOS, reducing_gap=3.0)
            sheet.paste(tile, ((k % cols) * TW, (k // cols) * TH))
        out = args.out / f'atlas-{s}.jpg'
        sheet.save(out, 'JPEG', quality=QUALITY, optimize=True, progressive=True)
        total += out.stat().st_size
        print(f'{out}  {len(chunk)} tiles  {out.stat().st_size // 1024} KB')

    # Sheets left over from a longer catalogue would never be requested again; remove them so they do
    # not linger in the repository.
    for old in args.out.glob('atlas-*.jpg'):
        n = old.stem.split('-', 1)[1]
        if n.isdigit() and int(n) >= sheets:
            old.unlink()
            print(f'removed {old} (no longer needed)')
    print(f'{sheets} sheets for {len(rows)} pictures, {total / 1e6:.2f} MB')


if __name__ == '__main__':
    main()
