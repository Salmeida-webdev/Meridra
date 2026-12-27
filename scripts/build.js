import {execFileSync} from 'node:child_process';
import {accessSync,readFileSync} from 'node:fs';
for(const s of ['dist/app.js','src/worker.js','src/engine.js','src/prices.js','src/deadlines.js'])execFileSync(process.execPath,['--check',s]);
for(const s of ['dist/index.html','dist/styles.css','dist/assets/terminal.webp','dist/openapi.json','dist/postman.json'])accessSync(s);
JSON.parse(readFileSync('dist/openapi.json'));JSON.parse(readFileSync('dist/postman.json'));
execFileSync(process.execPath,['scripts/bundle.js'],{stdio:'inherit'});execFileSync(process.execPath,['scripts/security-headers.js'],{stdio:'inherit'});console.log('Build validado.');
