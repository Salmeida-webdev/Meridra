import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const digest='sha384-'+createHash('sha384').update(readFileSync('dist/app.js')).digest('base64');
const file='dist/index.html';
let html=readFileSync(file,'utf8').replace(/ (?:integrity|crossorigin)="[^"]*"/g,'');
html=html.replace('src="/app.js"','src="/app.js" integrity="'+digest+'" crossorigin="anonymous"');
writeFileSync(file,html);
const csp="default-src 'self'; script-src '"+digest+"' 'strict-dynamic'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://meridra-public-gateway.lmxsds.workers.dev; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'";
writeFileSync('dist/_headers','/*\n  Content-Security-Policy: '+csp+'\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n  Permissions-Policy: camera=(), microphone=(), geolocation=()\n  X-Frame-Options: DENY\n\n/app.js\n  Cache-Control: no-cache\n\n/index.html\n  Cache-Control: no-cache\n\n/assets/*\n  Cache-Control: public, max-age=86400\n');
