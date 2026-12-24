// build.mjs — turns the sources in src/ into one self-contained HTML file.
//
// Usage:   node build.mjs
// Needs:   Node 18 or newer. No npm packages: everything it reads is in this repository.
//
// What it writes:
//   index.html          the complete game as one HTML document (fonts, styles, markup and scripts
//                       all inlined). GitHub Pages serves this file; you can also open it from disk.
//                       The pictures are NOT inlined: the page loads them from photos/ next to it.
//   dist/piecework.html the same page without the <!doctype>/<html>/<head> wrapper, for hosts that
//                       add their own document skeleton (a claude.ai artifact is one). Not committed.
//
// How the pieces fit:
//   src/styles.css   contains placeholders such as __FONT_BODY__; each one is replaced with a
//                    base64 data: URL of a font file from fonts/, so the page needs no font server.
//   src/markup.html  is the static HTML body (dialogs, toolbars, the table canvas).
//   src/js/*.js      are concatenated in file-name order into ONE <script type="module">. They share
//                    a single scope, so a later file can use anything an earlier file declared; the
//                    numeric prefixes (00-util.js … 09-main.js) are what keep that order right.
import fs from 'fs';
import path from 'path';
import { createHash } from 'crypto';
import { fileURLToPath } from 'url';

// Absolute path of the folder this script lives in, so the build works from any current directory.
// (fileURLToPath also handles Windows drive letters, which a plain URL .pathname would mangle.)
const root = path.dirname(fileURLToPath(import.meta.url));
/** Resolve a repository-relative path. */
const F = p => path.join(root, p);

/** Read a font file from fonts/ and return it as a data: URL that CSS can use directly. */
const font = f => 'data:font/woff2;base64,' + fs.readFileSync(F('fonts/' + f)).toString('base64');

// Styles: swap each font placeholder for its embedded font. The three families are licensed under
// the SIL Open Font License 1.1; their licence texts sit next to the font files in fonts/.
let css = fs.readFileSync(F('src/styles.css'), 'utf8')
  .replace('__FONT_DISPLAY__', font('young-serif/young-serif-latin-400-normal.woff2'))
  .replace('__FONT_BODY__', font('atkinson-hyperlegible-next/atkinson-hyperlegible-next-latin-400-normal.woff2'))
  .replace('__FONT_BODY_BOLD__', font('atkinson-hyperlegible-next/atkinson-hyperlegible-next-latin-700-normal.woff2'))
  .replace('__FONT_MONO__', font('atkinson-hyperlegible-mono/atkinson-hyperlegible-mono-latin-500-normal.woff2'));
// Two newer CSS features get a plain stand-in for browsers that lack them: color-mix() (Chrome 111, Firefox
// 113, Safari 16.2) and dvh (Chrome 108, Firefox 101, Safari 15.4). Without it, switches, progress bars and
// pressed buttons would be invisible there. Doing this here means nobody has to remember it for a new rule.
//   dvh        the usual way: the plain declaration first, then the real one, which old browsers skip.
//   color-mix  not possible that way, because it is always used with var(): a browser accepts any declaration
//              with var() at first and finds out too late that it cannot use it, and then there is no colour at
//              all. So the rule gets the plain colour, and a copy inside @supports right behind it the real one.
const standIn = mix => {
  const m = /^color-mix\(in srgb, var\(--([\w-]+)(?:, [^)]*)?\) (\d+)%, (.+)\)$/.exec(mix);
  if (!m) throw new Error('no stand-in for ' + mix);
  const [, token, share, rest] = m, a = Number(share) / 100;
  if (rest !== 'transparent') return a >= 0.5 ? `var(--${token})` : rest;
  // A middle grey shows on the light and the dark theme alike, where --ink is dark or light.
  if (token === 'line') return 'var(--line)';
  if (token === 'mark') return `rgba(233, 161, 0, ${a})`;
  if (token === 'danger') return `rgba(179, 38, 30, ${a})`;
  return `rgba(127, 127, 127, ${Math.min(1, a * 1.7).toFixed(2)})`;
};
const MIX = /color-mix\((?:[^()]|\([^()]*\))*\)/g;
css = css.replace(/([\w-]+:)([^;{}]*\ddvh[^;{}]*)/g, (all, prop, value) => `${prop}${value.replace(/(\d)dvh/g, '$1vh')}; ${all}`);
css = css.replace(/([^{}]+)\{([^{}]*color-mix\([^{}]*)\}/g, (all, before, body) => {
  const plain = `${before}{${body.replace(MIX, standIn)}}`, selector = before.replace(/\/\*[\s\S]*?\*\//g, '').trim();
  // (@supports cannot stand inside @keyframes; the plain colour has to do for an animation)
  if (/^(from|to|[\d.%,\s]+)$/.test(selector)) return plain;
  const real = body.split(';').filter(d => d.includes('color-mix(')).map(d => d.trim()).join('; ');
  return `${plain}\n@supports (color: color-mix(in srgb, red 50%, blue)) { ${selector} { ${real}; } }`;
});
// A placeholder that survived means styles.css and this list disagree: fail loudly instead of
// shipping a page that silently falls back to system fonts.
if (css.includes('__FONT_')) throw new Error('font placeholder left in CSS');
// "</style" anywhere in the CSS (even inside a comment) would end the <style> element early.
if (/<\/style/i.test(css)) throw new Error('"</style" inside styles.css would close the <style> element');

// Scripts: every src/js/*.js file in name order, each preceded by a banner naming its source file
// so the built page is still easy to find your way around in.
const jsFiles = fs.readdirSync(F('src/js')).filter(f => f.endsWith('.js')).sort();
// A fingerprint of the thumbnail sheets goes into their addresses (02f-photolib.js explains why).
const sheets = createHash('sha256');
for (const f of fs.readdirSync(F('photos')).filter(f => /^atlas-\d+\.jpg$/.test(f)).sort()) sheets.update(fs.readFileSync(F('photos/' + f)));
const js = jsFiles.map(f => `/* ${f} */\n` + fs.readFileSync(F('src/js/' + f), 'utf8')).join('\n').replace('__ATLAS_VERSION__', sheets.digest('hex').slice(0, 8));
// The HTML parser does not understand JavaScript: inside a <script> element it only looks for
// "</script". It also treats "<!--" followed by "<script" specially and can swallow the real end
// tag. None of these may appear anywhere in the scripts, comments included.
if (/<\/script/i.test(js)) throw new Error('"</script" inside the JavaScript would close the <script> element');
if (/<!--|<script/i.test(js)) throw new Error('"<!--" or "<script" inside the JavaScript can confuse the HTML parser');
const markup = fs.readFileSync(F('src/markup.html'), 'utf8');

// <head> content shared by both outputs. "claude:viewport-fit-sides" is only read by the claude.ai
// artifact viewer (it lets the table reach the screen edges there); other hosts ignore it.
const head = `<title>Piecework Jigsaw</title>
<meta name="claude:viewport-fit-sides" content="cover">
<meta name="description" content="Jigsaw puzzles from 282 real photographs and public-domain paintings, 44 illustrations or your own pictures, with seven cut styles, trays to sort pieces into, Kids mode, rotation, hints, saved sessions and 13 background music styles.">
<style>
${css}
</style>`;
// <body> content shared by both outputs: the static markup, then the one module script.
// The second, tiny script is written for any browser at all: one that is too old cannot even read the first,
// and would show an empty table without a word.
const body = `${markup}
<script type="module">
${js}
</script>
<script>
window.addEventListener('load', function () { if (!window.__piecework) document.getElementById('tooOld').hidden = false; });
</script>`;

// Tab icon: a marigold puzzle piece drawn as an inline SVG. Without an icon link the browser asks the
// server for /favicon.ico, which on GitHub Pages is a 404 logged in the console on every visit.
// (Only the full document gets it; an artifact host shows its own icon.)
const ICON = `<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cpath fill='%23e9a100' stroke='%237f5300' stroke-width='3' stroke-linejoin='round' d='M8 16H22a6 6 0 1 1 12 0H48V30a6 6 0 1 1 0 12V56H34a6 6 0 1 0-12 0H8V42a6 6 0 1 0 0-12Z'/%3E%3C/svg%3E">`;

// The full document, served by GitHub Pages (or any static host) and openable from disk.
fs.writeFileSync(F('index.html'), `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
${ICON}
${head}
</head>
<body>
${body}
</body>
</html>
`);
// The wrapper-less body for hosts that supply their own document skeleton.
fs.mkdirSync(F('dist'), { recursive: true });
fs.writeFileSync(F('dist/piecework.html'), head + '\n' + body + '\n');

/** File size in KB, for the summary line. */
const kb = f => (fs.statSync(F(f)).size / 1024).toFixed(0) + ' KB';
console.log('built', jsFiles.length, 'scripts →', 'index.html', kb('index.html'), '·', 'dist/piecework.html', kb('dist/piecework.html'));
