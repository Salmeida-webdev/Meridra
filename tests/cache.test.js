import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import prices from '../src/prices.js';
import deadlines from '../src/deadlines.js';
import {fixture} from './d1.js';

test('cache reutiliza cálculos e invalida após mudança de tarifa',async()=>{
 const db=fixture();let calls=0;
 const env={DB:db,PRICES:{fetch:r=>{calls++;return prices.fetch(r)}},DEADLINES:deadlines};
 const call=async(path,body,headers={})=>{
  const r=await worker.fetch(new Request('https://worker.test'+path,{method:'POST',headers:{'Content-Type':'application/json',...headers},body:JSON.stringify(body)}),env);
  return {status:r.status,body:await r.json()};
 };
 const login=await call('/auth/login',{email:'developer@meridra.demo',password:'Meridra2026!'});
 const key=await call('/manage/keys',{app_id:'app-0'},{Authorization:'Bearer '+login.body.token});
 const input={origin_zipcode:'58000000',destination_zipcode:'50000000',weight:2,height:11,width:13,length:17};
 const headers={'X-API-Key':key.body.key};
 const first=await call('/v1/quotes',input,headers);
 const second=await call('/v1/quotes',input,headers);
 assert.equal(first.status,200);assert.equal(second.status,200);
 assert.equal(calls,1);assert.notEqual(first.body.quote_id,second.body.quote_id);
 db.sqlite.exec("UPDATE carriers SET base=base+100,updated_at='2099-01-01' WHERE id=(SELECT id FROM carriers LIMIT 1)");
 const third=await call('/v1/quotes',input,headers);
 assert.equal(third.status,200);assert.equal(calls,2);
 db.sqlite.close();
});
