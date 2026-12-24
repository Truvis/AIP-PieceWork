// docker/nginx-conf.mjs: fills in the web server configuration while the image is built.
//
// Usage: node docker/nginx-conf.mjs index.html docker/nginx.conf.template > default.conf
//
// The Content-Security-Policy header names the page's script by its SHA-256, so a browser runs that script
// and no other. The fingerprint has to come from the page just built, hence this step.
import fs from 'fs';
import { createHash } from 'crypto';

const [page, template] = process.argv.slice(2).map(f => fs.readFileSync(f, 'utf8'));
// Every script element of the page (there is one; the check below notices if that ever changes).
const scripts = [...page.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m => m[1]);
if (scripts.length !== 1) throw new Error(`expected one script in the page, found ${scripts.length}`);
if (!template.includes('__SCRIPT_HASH__')) throw new Error('the template has no __SCRIPT_HASH__');
process.stdout.write(template.replaceAll('__SCRIPT_HASH__', 'sha256-' + createHash('sha256').update(scripts[0], 'utf8').digest('base64')));
