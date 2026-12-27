import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
test('frontend publicado exige o hash do módulo e restringe scripts',()=>{
 const html=readFileSync('dist/index.html','utf8'),headers=readFileSync('dist/_headers','utf8');
 const digest='sha384-'+createHash('sha384').update(readFileSync('dist/app.js')).digest('base64');
 assert.ok(html.includes('integrity="'+digest+'"'));
 assert.equal((html.match(/crossorigin=/g)||[]).length,1);
 assert.ok(headers.includes("script-src '"+digest+"' 'strict-dynamic'"));
 assert.ok(!headers.match(/script-src[^;]*unsafe-inline/));
 assert.ok(headers.includes('https://meridra-public-gateway.lmxsds.workers.dev'));
});
