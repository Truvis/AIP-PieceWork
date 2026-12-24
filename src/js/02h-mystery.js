// 02h-mystery.js: puzzles whose picture is a secret until the last piece is in (or until the player asks).
//
// A mystery is an ordinary saved puzzle with rec.mystery = true. Its saved name is 'Mystery puzzle' and not that
// of the picture, so every place that shows a name (table, saved puzzles, messages, file names, other devices) is
// safe without knowing about mysteries. The places that show pictures or mark them as played ask isSecret() or
// Played.shows(). When the secret is out (Game.unveil), the mark goes and the puzzle takes the picture's name:
// from then on it is a puzzle like any other. rec.clues = how many clues have been given (1: the kind of
// picture, 2: also its title).
//
// It is a secret among friends: the file of an exported mystery names its picture for anyone who opens it in a
// text editor.
/* ───────────────────────── mystery puzzles ───────────────────────── */

const MYSTERY_NAME = 'Mystery puzzle';
// Must the picture of this saved puzzle be kept from the player?
const isSecret = rec => !!(rec && rec.mystery && !(rec.stats && rec.stats.completedAt));
// 'Mystery puzzle', or 'Mystery puzzle 2' … when there is one already.
function mysteryName() {
  const used = new Set(Store.list().map(r => r.name));
  for (let n = 1; ; n++) { const name = n === 1 ? MYSTERY_NAME : `${MYSTERY_NAME} ${n}`; if (!used.has(name)) return name; }
}
// What there is to know about a catalogue picture: { name, kind (its family), credit }.
function pictureFacts(src) {
  const it = src && (src.kind === 'photo' ? photoById(src.id) : src.kind === 'sample' ? DRAWN_INDEX.get(src.id) || sampleById(src.id) : null);
  return it ? { name: it.name, kind: it.family.name, credit: src.kind === 'photo' ? `${it.family.id === 'paintings' ? 'Painting' : 'Photo'}: ${it.credit}` : '' } : { name: 'a picture', kind: 'unknown', credit: '' };
}
// The puzzle's name once the secret is out. A name the player gave it stays; so does the '(2)' of a copy.
function unveiledName(rec) {
  const m = /^Mystery puzzle(?: \d+)?((?: \(\d+\))?)$/.exec(rec.name);
  return m ? pictureFacts(rec.source).name + m[1] : rec.name;
}
