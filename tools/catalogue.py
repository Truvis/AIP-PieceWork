# tools/catalogue.py — reads the picture catalogue for the other Python tools (atlas.py and credits.py).
#
# The catalogue lives in the game's own source, the PHOTOS rows in src/js/02e-photos.js, so that file
# stays the single place where ids, gallery order, sizes and credit lines are written down. This module
# only reads it; it never writes it.
#
# Not meant to be run by itself:  from catalogue import read_catalogue, atlas_grid, ROOT, PHOTOS_DIR
import json
import re
from pathlib import Path

# The repository root (this file is in tools/), so the tools work from any current directory.
ROOT = Path(__file__).resolve().parent.parent
CATALOGUE = ROOT / 'src' / 'js' / '02e-photos.js'
PHOTOS_DIR = ROOT / 'photos'

# The meaning of each position in a PHOTOS row, in order. `hidden` is optional (absent means shown).
FIELDS = ('id', 'name', 'family', 'level', 'w', 'h', 'credit', 'tags', 'hidden')


def read_catalogue(path=CATALOGUE):
    """Return every PHOTOS row, in catalogue order, as a dict keyed by FIELDS.

    Each row sits on a line of its own and uses only JSON-compatible syntax (double-quoted strings and
    plain numbers), so each line is read with json.loads instead of a JavaScript parser. Anything else
    between the opening "const PHOTOS = [" and the closing "].map(" is an error, reported with its
    line number, so a malformed row cannot be skipped silently.
    """
    text = path.read_text(encoding='utf-8')
    start = text.index('const PHOTOS = [')
    end = text.index('\n].map(', start)
    first_line = text.count('\n', 0, start) + 2  # line number of the first row
    rows, seen = [], set()
    for n, line in enumerate(text[start:end].split('\n')[1:], first_line):
        s = line.strip()
        if not s or s.startswith('//'):
            continue
        try:
            values = json.loads(s.rstrip(','))
        except json.JSONDecodeError as e:
            raise ValueError(f'{path.name} line {n}: not a JSON-style row ({e})') from None
        if not isinstance(values, list) or len(values) not in (8, 9):
            raise ValueError(f'{path.name} line {n}: expected 8 or 9 values')
        row = dict(zip(FIELDS, values))
        row['hidden'] = bool(row.get('hidden'))
        if not re.fullmatch(r'[a-z0-9]+(-[a-z0-9]+)*', row['id']):
            raise ValueError(f'{path.name} line {n}: id "{row["id"]}" must be lower-case words joined by hyphens')
        if row['id'] in seen:
            raise ValueError(f'{path.name} line {n}: duplicate id "{row["id"]}"')
        seen.add(row['id'])
        rows.append(row)
    return rows


def atlas_grid(path=CATALOGUE):
    """Return (columns, rows) of one sprite sheet, from `const PHOTO_ATLAS = { cols: 6, rows: 4 }`."""
    m = re.search(r'const PHOTO_ATLAS = \{\s*cols:\s*(\d+),\s*rows:\s*(\d+)\s*\}', path.read_text(encoding='utf-8'))
    if not m:
        raise ValueError(f'{path.name}: PHOTO_ATLAS not found')
    return int(m.group(1)), int(m.group(2))
