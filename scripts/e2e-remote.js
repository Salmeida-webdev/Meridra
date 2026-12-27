// Functional checks against the owned Meridra demonstration API. No load testing.
import assert from 'node:assert/strict';
const base='https://meridra-gateway.lmxsds.workers.dev',stamp=Date.now(),pass='Meridra-QA-2026!';
async function req(path,body,token,key,idem){const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...(key?{'X-API-Key':key}:{}),...(idem?{'Idempotency-Key':idem}:{})},body:body===undefined?undefined:JSON.stringify(body)});return {status:r.status,body:await r.json()};}
async function good(...a){const r=await req(...a);assert.equal(r.status,200,JSON.stringify(r));return r.body;}
const input={origin_zipcode:'58000000',destination_zipcode:'50000000',weight:2.5,height:15,width:20,length:30,volumes:1,declared_value:350};
const email='qa-'+stamp+'@example.invalid',other='qa-other-'+stamp+'@example.invalid';
await good('/auth/signup',{name:'Verificação Meridra '+stamp,email,password:pass,plan:'free'});
const {token}=await good('/auth/login',{email,password:pass});
try{
 await good('/manage/subscription',{action:'upgrade',plan_id:'demo'},token);
 const {id:app}=await good('/manage/apps',{name:'Aplicação QA',environment:'sandbox'},token);
 const {key,id:kid}=await good('/manage/keys',{app_id:app,name:'QA'},token);
 const first=await good('/v1/quotes',input,null,key,'qa-first');
 assert.ok(first.services.length>1);assert.equal(first.usage.remaining,9);
 const replay=await good('/v1/quotes',input,null,key,'qa-first');assert.equal(replay.quote_id,first.quote_id);
 assert.equal((await req('/v1/quotes',{...input,weight:3},null,key,'qa-first')).status,409);
 for(let i=0;i<9;i++)await good('/v1/quotes',input,null,key,'qa-'+i);
 assert.equal((await req('/v1/quotes',input,null,key)).status,429);
 await good('/manage/subscription',{action:'renew'},token);
 assert.equal((await good('/v1/usage',undefined,null,key)).remaining,10);
 await good('/v1/prices',input,null,key);await good('/v1/deadlines',input,null,key);
 const batch=await good('/v1/quotes/batch',{items:[input,input]},null,key,'batch');assert.equal(batch.quotes.length,2);
 await good('/auth/signup',{name:'Isolamento QA '+stamp,email:other,password:pass,plan:'free'});
 const second=await good('/auth/login',{email:other,password:pass});
 try{assert.equal((await req('/manage/keys/revoke',{id:kid},second.token)).status,403);
 const app2=await good('/manage/apps',{name:'QA isolamento',environment:'sandbox'},second.token);
 const key2=await good('/manage/keys',{app_id:app2.id},second.token);
 assert.equal((await req('/v1/quotes/'+first.quote_id,undefined,null,key2.key)).status,404);
 await good('/manage/subscription',{action:'cancel'},second.token);
 }finally{await good('/auth/logout',{},second.token);}
 await good('/manage/keys/revoke',{id:kid},token);
 assert.equal((await req('/v1/quotes',input,null,key)).status,401);
 console.log('OK: cotação, idempotência, quota, renovação, preços, prazos, lote, isolamento e revogação.');
}finally{await good('/manage/subscription',{action:'cancel'},token);await good('/auth/logout',{},token);}
