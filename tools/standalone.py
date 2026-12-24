# tools/standalone.py: makes the game one single file, pictures included.
#
# Usage:   node build.mjs && python3 tools/standalone.py            about 60 pictures (some 20 MB)
#          python3 tools/standalone.py --all                        every freely licensed picture (some 80 MB)
#          python3 tools/standalone.py --count 100 --side 1280 --quality 72 --out some/file.html
# Needs:   Python 3, Pillow. Reads index.html, so build first (npm run standalone does both).
#
# index.html alone already plays the illustrations, but its photographs live in photos/ beside it. This tool
# writes dist/piecework-standalone.html, which has pictures inside: send it by e-mail, put it on a USB stick or
# a shared drive, open it by double-click, with no network and no server. src/js/02e-embed.js reads them.
#
# Which pictures: all those of Kids mode and the two that a first game may open with, then a selection that
# is as even as possible over the families. Only CC0 and public-domain pictures are taken, so the file can
# be passed on without conditions; the few under CC BY-SA or LGPL stay out. The game's own list of picture
# credits (Help) still names the source of each.
import argparse
import base64
import io
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

from PIL import Image

from atlas import TH, TW, cover_crop_box
from catalogue import PHOTOS_DIR, ROOT, atlas_grid, read_catalogue

FIRST = ['tiger-at-rest', 'resting-buck']


def is_free(row):
    return not re.search(r'BY-SA|LGPL', row['credit'])


def choose(rows, count):
    """The pictures to embed, in catalogue order (which is the gallery order)."""
    text = (ROOT / 'src/js/08c-kids.js').read_text(encoding='utf-8')
    kids = re.findall(r"'([a-z0-9-]+)'", re.search(r'const KIDS_PHOTOS = \[(.*?)\];', text, re.S).group(1))
    free = [r for r in rows if not r['hidden'] and is_free(r)]
    ids = {r['id'] for r in free}
    picked = [i for i in dict.fromkeys(FIRST + kids) if i in ids]
    per = defaultdict(int)
    family = {r['id']: r['family'] for r in free}
    for i in picked:
        per[family[i]] += 1
    left = defaultdict(list)
    for r in free:
        if r['id'] not in picked:
            left[r['family']].append(r['id'])
    # Always top up the family that has the fewest so far.
    while len(picked) < count and any(left.values()):
        fam = min((f for f in left if left[f]), key=lambda f: (per[f], f))
        picked.append(left[fam].pop(0))
        per[fam] += 1
    chosen = set(picked)
    return [r for r in free if r['id'] in chosen], dict(sorted(per.items()))


def jpeg(im, quality):
    out = io.BytesIO()
    im.save(out, 'JPEG', quality=quality, optimize=True, progressive=True)
    return base64.b64encode(out.getvalue()).decode('ascii')


def main():
    ap = argparse.ArgumentParser(description='Make one HTML file with the pictures inside.')
    ap.add_argument('--count', type=int, default=60, help='how many pictures (default 60)')
    ap.add_argument('--all', action='store_true', help='every CC0 or public-domain picture')
    ap.add_argument('--side', type=int, default=1600, help='longest side in pixels (default 1600)')
    ap.add_argument('--quality', type=int, default=76, help='JPEG quality (default 76)')
    ap.add_argument('--out', type=Path, default=ROOT / 'dist/piecework-standalone.html', help='file to write')
    a = ap.parse_args()

    page = (ROOT / 'index.html').read_text(encoding='utf-8')
    if 'pw-embed' not in page:
        sys.exit('index.html is from an older build: run  node build.mjs  first')
    rows = read_catalogue()
    chosen, per = choose(rows, 10 ** 6 if a.all else a.count)
    cols, lines = atlas_grid()
    # Block ids and picture ids are plain lower-case words and hyphens (checked by read_catalogue) and
    # base64 has no '<', so nothing here can end the script element early.
    block = '<script type="text/plain" id="{}">{}</script>'
    blocks, sheets = [], []
    for n, row in enumerate(chosen):
        im = Image.open(PHOTOS_DIR / f"{row['id']}.jpg").convert('RGB')
        if n % (cols * lines) == 0:
            sheets.append(Image.new('RGB', (cols * TW, lines * TH)))
        t = n % (cols * lines)
        sheets[-1].paste(im.crop(cover_crop_box(*im.size)).resize((TW, TH), Image.LANCZOS), ((t % cols) * TW, (t // cols) * TH))
        im.thumbnail((a.side, a.side), Image.LANCZOS)
        blocks.append(block.format('pw-p-' + row['id'], jpeg(im, a.quality)))
    for i, s in enumerate(sheets):
        blocks.append(block.format(f'pw-a-{i}', jpeg(s, 74)))
    manifest = json.dumps({'side': a.side, 'ids': [r['id'] for r in chosen], 'atlases': len(sheets)})
    blocks.append(f'<script type="application/json" id="pw-embed">{manifest}</script>')
    note = ('<!-- Piecework Jigsaw, single-file edition: the game (MIT License) and '
            f'{len(chosen)} pictures, each CC0 or public domain. Sources: Help in the game, and CREDITS.md in the project. -->')
    page = page.replace('282 real photographs and public-domain paintings', f'{len(chosen)} real photographs and public-domain paintings', 1)
    page = page.replace('<!doctype html>\n', '<!doctype html>\n' + note + '\n', 1)
    head, tail = page.rsplit('</body>', 1)
    a.out.parent.mkdir(parents=True, exist_ok=True)
    a.out.write_text(head + '\n'.join(blocks) + '\n</body>' + tail, encoding='utf-8', newline='\n')
    print(f'{a.out}: {len(chosen)} pictures, {a.out.stat().st_size / 2 ** 20:.1f} MB')
    print('per family:', ', '.join(f'{f} {n}' for f, n in per.items()))


if __name__ == '__main__':
    main()
