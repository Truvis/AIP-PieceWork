// 02e-embed.js: pictures carried inside the page itself (the standalone build).
//
// The normal page loads its pictures from photos/ beside it. tools/standalone.py makes a single file that
// needs nothing beside it: it adds the pictures to the page as inert text blocks (script elements of type
// text/plain holding base64, which the browser neither runs nor decodes until asked):
//   pw-embed      JSON: { side, ids: [picture ids in sprite-sheet order], atlases: number of sheets }
//   pw-p-<id>     one picture
//   pw-a-<n>      one sprite sheet of gallery thumbnails
// EMBED is null in the normal page, and everything below then does nothing.
/* ───────────────────────── embedded pictures ───────────────────────── */
const EMBED = (() => {
  const n = typeof document === 'undefined' ? null : document.getElementById('pw-embed');
  if (!n) return null;
  try { const m = JSON.parse(n.textContent); return m && Array.isArray(m.ids) ? m : null; } catch { return null; }
})();
// The bytes of an embedded block as a JPEG Blob, or null when the page does not carry it.
function embeddedBlob(id) {
  const n = EMBED && document.getElementById(id);
  if (!n) return null;
  const bin = atob(n.textContent.trim()), a = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  return new Blob([a], { type: 'image/jpeg' });
}
