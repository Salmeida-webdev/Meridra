import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {fixture} from '../tests/d1.js';
import prices from '../src/prices.js';
import deadlines from '../src/deadlines.js';
import {MeridraStore} from '../.build/public-gateway.js';
const catalog=fixture(),sqlite=new DatabaseSync(':memory:');
const storage={
 sql:{exec(query,...params){
  const statement=sqlite.prepare(query),data=statement.all(...params);
  return {toArray:()=>data,rowsWritten:sqlite.prepare('SELECT changes() AS n').get().n};
 }},
 transactionSync(fn){sqlite.exec('BEGIN IMMEDIATE');try{const result=fn();sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}}
};
let ready;
const ctx={storage,blockConcurrencyWhile(fn){ready=fn();},waitUntil(p){p.catch(()=>{});}};
const store=new MeridraStore(ctx,{DB:catalog,PRICES:prices,DEADLINES:deadlines,ALLOWED_ORIGINS:'https://meridra.netlify.app'});
await ready;
async function call(path,body,token){
 const r=await store.fetch(new Request('https://test'+path,{method:body===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})}));
 return {status:r.status,body:await r.json()};
}
const login=()=>call('/auth/login',{email:'operations@meridra.demo',password:'Meridra2026!'});
const a=await login(),b=await login();assert.equal(a.status,200);assert.equal(b.status,200);
const dash=await call('/dashboard',undefined,a.body.token);assert.equal(dash.status,200);assert.equal(dash.body.carriers.length,12);
const quote=await call('/workspace/quotes',{input:{origin_zipcode:'58000000',destination_zipcode:'50000000',weight:2.5,height:15,width:20,length:30}},a.body.token);
assert.equal(quote.status,200);assert.ok(quote.body.result.services.length);
assert.equal((await call('/workspace/quotes/'+quote.body.id+'/cancel',{},b.body.token)).status,404);
console.log('SQLite operacional, login e isolamento validados.');
sqlite.close();catalog.sqlite.close();
