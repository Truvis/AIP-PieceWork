# tools/credits.py — checks the picture records and writes CREDITS.md.
#
# Reads the catalogue (src/js/02e-photos.js, through catalogue.py) and the provenance records in
# tools/photo-sources.json, checks that they agree, and writes CREDITS.md at the repository root:
# what each licence asks of you, the pictures that carry conditions in full, the fonts, and every
# picture listed by source with a link to the exact original file.
#
# Usage (from anywhere; needs only Python 3):
#   python3 tools/credits.py           check, then write CREDITS.md
#   python3 tools/credits.py --check   check only, and fail if CREDITS.md is out of date (for CI)
#
# The checks (any failure stops the run and nothing is written):
#   - every catalogue id has a record in photo-sources.json, and every record has a catalogue row;
#   - each record names a known collection and a known licence;
#   - pictures under a licence that asks for attribution (LGPL-3.0, CC BY-SA 4.0) name their author,
#     and the credit line in the catalogue (which the game shows under the preview) names them too;
#   - Unsplash pictures were uploaded before 8 June 2017, when Unsplash stopped using CC0;
#   - the licence texts that CREDITS.md points to exist in LICENSES/.
# The output has no date or other changing detail, so re-running it gives an identical file.
import argparse
import datetime
import json
import sys
from pathlib import Path
from urllib.parse import quote

from catalogue import ROOT, read_catalogue

SOURCES = ROOT / 'tools' / 'photo-sources.json'
OUT = ROOT / 'CREDITS.md'

# How each licence is shown, where its text is, and what it asks of someone who shares the files.
LICENCES = {
    'CC0-1.0': ('CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/', 'LICENSES/CC0-1.0.txt',
                'Nothing. The authors waived their rights; credit is a courtesy.'),
    'public-domain': ('Public domain', None, None, 'Nothing. No copyright applies.'),
    'LGPL-3.0': ('LGPL-3.0', 'https://www.gnu.org/licenses/lgpl-3.0.html', 'LICENSES/LGPL-3.0.txt',
                 'Keep the licence text and the notices below with the files, and keep the way to the original (linked below).'),
    'CC-BY-SA-4.0': ('CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'LICENSES/CC-BY-SA-4.0.txt',
                     'Name the author, link the licence and say what was changed; share adaptations under the same licence.'),
}
NEEDS_AUTHOR = {'LGPL-3.0', 'CC-BY-SA-4.0'}
# Unsplash photos uploaded before this moment (8 June 2017, UTC) were published under CC0 1.0.
UNSPLASH_CC0_UNTIL = datetime.datetime(2017, 6, 8, tzinfo=datetime.timezone.utc)

# The fonts embedded in index.html: unmodified files from the Fontsource npm packages.
FONTS = [
    ('Young Serif', 'young-serif', '@fontsource/young-serif', '5.3.0', 'headings'),
    ('Atkinson Hyperlegible Next', 'atkinson-hyperlegible-next', '@fontsource/atkinson-hyperlegible-next', '5.3.0', 'body text'),
    ('Atkinson Hyperlegible Mono', 'atkinson-hyperlegible-mono', '@fontsource/atkinson-hyperlegible-mono', '5.3.0', 'numbers and keys'),
]


def unsplash_time(image_id):
    """Upload time encoded in an Unsplash image id such as photo-1452274381522-521513015433."""
    return datetime.datetime.fromtimestamp(int(image_id.split('-')[1]) / 1000, datetime.timezone.utc)


def md(text):
    """Make text safe inside a Markdown table cell."""
    return str(text).replace('|', '\\|').replace('\n', ' ')


def check(rows, src):
    """Return a list of problems; empty means the records are consistent."""
    problems = []
    cols, pics = src['collections'], src['pictures']
    ids = {r['id'] for r in rows}
    problems += [f'{i}: in the catalogue but not in photo-sources.json' for i in sorted(ids - pics.keys())]
    problems += [f'{i}: in photo-sources.json but not in the catalogue' for i in sorted(pics.keys() - ids)]
    credit = {r['id']: r['credit'] for r in rows}
    for pid, p in pics.items():
        if p.get('from') not in cols:
            problems.append(f'{pid}: unknown collection "{p.get("from")}"')
        if p.get('licence') not in LICENCES:
            problems.append(f'{pid}: unknown licence "{p.get("licence")}" (known: {", ".join(LICENCES)})')
        if not p.get('path'):
            problems.append(f'{pid}: no path to the original file')
        if p.get('licence') in NEEDS_AUTHOR:
            if not p.get('author'):
                problems.append(f'{pid}: {p["licence"]} asks for attribution, but no author is recorded')
            elif pid in credit and p['author'] not in credit[pid]:
                problems.append(f'{pid}: the catalogue credit "{credit[pid]}" does not name the author {p["author"]}')
        if p.get('unsplash_image') and unsplash_time(p['unsplash_image']) >= UNSPLASH_CC0_UNTIL:
            problems.append(f'{pid}: Unsplash photo uploaded {unsplash_time(p["unsplash_image"]):%Y-%m-%d}, after Unsplash stopped using CC0')
    for _, _, text, _ in LICENCES.values():
        if text and not (ROOT / text).exists():
            problems.append(f'missing licence text {text}')
    return problems


def blob_url(col, path):
    """Link to the exact original file at the recorded commit."""
    return f'{col["repo"]}/blob/{col["commit"]}/{quote(path, safe="/")}'


def render(rows, src):
    """Build the text of CREDITS.md."""
    cols, pics = src['collections'], src['pictures']
    by_id = {r['id']: r for r in rows}
    count = {k: sum(p['licence'] == k for p in pics.values()) for k in LICENCES}
    shown = sum(not r['hidden'] for r in rows)
    out = []
    w = out.append

    w('# Credits\n')
    w('<!-- Generated by tools/credits.py from tools/photo-sources.json and src/js/02e-photos.js. '
      'Edit those and run  python3 tools/credits.py  instead of editing this file. -->\n')
    w(f'This repository contains third-party material: {len(rows)} pictures in `photos/` ({shown} in the '
      f'gallery and {len(rows) - shown} kept only so that saved puzzles still open), the gallery thumbnails '
      'made from them (`photos/atlas-*.jpg`), and three fonts in `fonts/`. Everything else, including the '
      '44 illustrations and the background music, is generated by the code in `src/` and contains no '
      'third-party images or recordings. The project\'s own code is under the MIT License (`LICENSE`), '
      'which does not cover the third-party material listed here; see README.md.\n')

    w('## At a glance\n')
    w('| Licence | Pictures | What it asks of anyone who shares the files |')
    w('|---|---:|---|')
    for k, (name, url, text, asks) in LICENCES.items():
        if count[k]:
            label = f'[{name}]({url})' if url else name
            w(f'| {label} | {count[k]} | {asks} |')
    w('')
    proc = src['processing']
    w(f'**How the pictures were changed** ({proc["date"]}): every original was {proc["steps"]} '
      'Paintings marked "(detail)" show part of the painting, as the source file already did. The licence '
      'texts are in `LICENSES/`.\n')

    w('## Pictures with conditions\n')
    w('These pictures are not public domain or CC0. Their notices must stay with the files.\n')
    for r in rows:
        p = pics[r['id']]
        if p['licence'] not in NEEDS_AUTHOR:
            continue
        name, url, text, _ = LICENCES[p['licence']]
        col = cols[p['from']]
        ow, oh = p['original_size']
        change = (f'scaled from {ow} × {oh} to {r["w"]} × {r["h"]} pixels' if (ow, oh) != (r['w'], r['h'])
                  else f'kept at {ow} × {oh} pixels')
        w(f'### {r["name"]} (`photos/{r["id"]}.jpg`)\n')
        w(f'- **Author:** {p["author"]}')
        w(f'- **Licence:** [{name}]({url}), full text in `{text}`'
          + (f' (stated as "{p["licence_as_stated"]}" in `{p["licence_source"]}`)' if p.get('licence_source') else ''))
        w(f'- **Original:** [{p["path"]}]({blob_url(col, p["path"])}) in {col["name"]}'
          + (f', titled "{p["title"]}"' if p.get('title') else ''))
        w(f'- **Changes:** {change} and saved as JPEG ({proc["date"]}).\n')

    w('## Fonts\n')
    w('Embedded in `index.html` as data, unmodified from the Fontsource packages (Latin subsets).\n')
    w('| Font | Used for | Files | Copyright | Licence |')
    w('|---|---|---|---|---|')
    for name, folder, pkg, ver, use in FONTS:
        first = (ROOT / 'fonts' / folder / 'OFL.txt').read_text(encoding='utf-8').split('\n', 1)[0]
        copyright_line = first.split(')', 1)[0] + ')' if ')' in first else first
        w(f'| {name} | {use} | `fonts/{folder}/` ({pkg} {ver}) | {md(copyright_line)} | '
          f'[SIL OFL 1.1](https://openfontlicense.org), text in `fonts/{folder}/OFL.txt` |')
    w('')

    w('## All pictures, by source\n')
    for key, col in cols.items():
        members = [r for r in rows if pics[r['id']]['from'] == key]
        if not members:
            continue
        lic = col['licence']
        lic_label = LICENCES[lic][0] if lic in LICENCES else lic
        w(f'### {col["name"]}\n')
        w(f'[{col["repo"].removeprefix("https://github.com/")}]({col["repo"]}) at commit '
          f'[`{col["commit"][:12]}`]({col["repo"]}/tree/{col["commit"]}) · {len(members)} pictures · licence: {lic_label}\n')
        for e in col['evidence']:
            w(f'- {e}')
        times = [unsplash_time(pics[r['id']]['unsplash_image']) for r in members if pics[r['id']].get('unsplash_image')]
        if times:
            w(f'- Upload times of the pictures used here: {min(times):%Y-%m-%d} to {max(times):%Y-%m-%d}.')
        w('')
        w('| Picture | Author | Original file | Licence |')
        w('|---|---|---|---|')
        for r in members:
            p = pics[r['id']]
            who = p.get('author') or 'not recorded'
            if p.get('year'):
                who += f', {p["year"]}' + (' (detail)' if p.get('detail') else '')
            link = f'[{md(p["path"].rsplit("/", 1)[-1] if key != "kde" else p["path"])}]({blob_url(col, p["path"])})'
            if p.get('page'):
                link += f' · [Unsplash page]({p["page"]})'
            name = md(r['name']) + (' (hidden)' if r['hidden'] else '')
            w(f'| {name} `{r["id"]}` | {md(who)} | {link} | {LICENCES[p["licence"]][0]} |')
        w('')
    return '\n'.join(out).rstrip('\n') + '\n'


def main():
    ap = argparse.ArgumentParser(description='Check the picture records and write CREDITS.md.')
    ap.add_argument('--check', action='store_true', help='only check; exit 1 if CREDITS.md is missing or out of date')
    args = ap.parse_args()
    rows = read_catalogue()
    src = json.loads(SOURCES.read_text(encoding='utf-8'))
    problems = check(rows, src)
    if problems:
        sys.exit('credits.py: nothing written:\n  ' + '\n  '.join(problems))
    text = render(rows, src)
    if args.check:
        current = OUT.read_text(encoding='utf-8') if OUT.exists() else ''
        if current != text:
            sys.exit('CREDITS.md is out of date: run  python3 tools/credits.py')
        print('CREDITS.md is up to date')
        return
    OUT.write_text(text, encoding='utf-8')
    print(f'wrote {OUT.relative_to(ROOT)}: {len(rows)} pictures, {len(src["collections"])} sources')


if __name__ == '__main__':
    main()
