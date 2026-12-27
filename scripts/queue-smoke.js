import assert from 'node:assert/strict';
const base='https://meridra-gateway.lmxsds.workers.dev',email='queue-qa-'+Date.now()+'@example.invalid',password='Meridra-QA-2026!';
async function req(p,b,h={}){const r=await fetch(base+p,{method:b===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...h},body:b===undefined?undefined:JSON.stringify(b)});return {status:r.status,body:await r.json()};}
async function ok(...a){const r=await req(...a);assert.ok(r.status<300,JSON.stringify(r));return r.body;}
await ok('/auth/signup',{name:'Teste de fila QA',email,password,plan:'free'});
const l=await ok('/auth/login',{email,password}),auth={Authorization:'Bearer '+l.token};
try{
 const a=await ok('/manage/apps',{name:'Fila QA'},auth),k=await ok('/manage/keys',{app_id:a.id},auth);
 const input={origin_zipcode:'58000000',destination_zipcode:'50000000',weight:2,height:10,width:10,length:10};
 const h={'X-API-Key':k.key,'Prefer':'respond-async','Idempotency-Key':'queue-qa'};
 const job=await ok('/v1/quotes/batch',{items:[input,input]},h);
 let result;for(let i=0;i<15;i++){result=await ok(job.location,undefined,{'X-API-Key':k.key});if(result.status==='completed'||result.status==='failed')break;await new Promise(r=>setTimeout(r,1000));}
 assert.equal(result.status,'completed',JSON.stringify(result));assert.equal(result.result.body.quotes.length,2);
 const replay=await ok('/v1/quotes/batch',{items:[input,input]},h);assert.equal(replay.job_id,job.job_id);
 await ok('/manage/keys/revoke',{id:k.id},auth);
 console.log('OK: fila persistente, serviços internos, lote assíncrono e idempotência.');
}finally{await ok('/manage/subscription',{action:'cancel'},auth);await ok('/auth/logout',{},auth);}
