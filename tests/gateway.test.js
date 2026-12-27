import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import {fixture} from './d1.js';
test('gateway local mantém quota sob chamadas concorrentes e revoga chave',async()=>{
 const db=fixture(),env={DB:db,ALLOWED_ORIGINS:'https://example.test'};
 const call=async(path,body,headers={})=>{const r=await worker.fetch(new Request('https://worker.test'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)}),env);return {status:r.status,body:await r.json()}};
 const login=await call('/auth/login',{email:'developer@meridra.demo',password:'Meridra2026!'});assert.equal(login.status,200);
 const auth={Authorization:'Bearer '+login.body.token};
 const k=await call('/manage/keys',{app_id:'app-0'},auth);assert.equal(k.status,200);
 const input={origin_zipcode:'58000000',destination_zipcode:'50000000',weight:2,height:10,width:10,length:10};
 const responses=await Promise.all(Array.from({length:20},(_,i)=>call('/v1/quotes',input,{'X-API-Key':k.body.key,'Idempotency-Key':'local-'+i})));
 assert.equal(responses.filter(r=>r.status===200).length,10);assert.equal(responses.filter(r=>r.status===429).length,10);
 const revoke=await call('/manage/keys/revoke',{id:k.body.id},auth);assert.equal(revoke.status,200);
 assert.equal((await call('/v1/quotes',input,{'X-API-Key':k.body.key})).status,401);
 assert.equal((await call('/dashboard',undefined,{Origin:'https://evil.test',...auth})).status,403);
 db.sqlite.close();
});
