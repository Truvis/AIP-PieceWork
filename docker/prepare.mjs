// docker/prepare.mjs: the last step of the image's build stage. Writes the two files the web server needs.
//
// Usage: node docker/prepare.mjs index.html docker/nginx.conf.template <output folder>
//
//   index.html    the page, marked as having a server that keeps puzzles (src/js/03c-sync.js looks for the
//                 mark). Only this copy gets it: the page in the repository and the single-file edition save
//                 in the browser and never look for a server.
//   default.conf  the nginx configuration. Its Content-Security-Policy names the page's script by its SHA-256,
//                 so a browser runs that script and no other; the fingerprint comes from the page just built.
import fs from 'fs';
import path from 'path';
import { createHash } from 'crypto';

const [pageFile, templateFile, out] = process.argv.slice(2);
const page = fs.readFileSync(pageFile, 'utf8'), template = fs.readFileSync(templateFile, 'utf8');
// Every script element of the page (there is one; the check below notices if that ever changes).
const scripts = [...page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
if (scripts.length !== 1) throw new Error(`expected one script in the page, found ${scripts.length}`);
if (!template.includes('__SCRIPT_HASH__')) throw new Error('the template has no __SCRIPT_HASH__');
const mark = '<meta charset="utf-8">';
if (page.split(mark).length !== 2) throw new Error('cannot find the place for the sync mark');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), page.replace(mark, mark + '\n<meta name="piecework-sync" content="sync/">'));
fs.writeFileSync(path.join(out, 'default.conf'), template.replaceAll('__SCRIPT_HASH__', 'sha256-' + createHash('sha256').update(scripts[0], 'utf8').digest('base64')));
