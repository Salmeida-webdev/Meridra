import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import {fixture} from './d1.js';
import prices from '../src/prices.js';
import deadlines from '../src/deadlines.js';
test('demonstrações isolam empresas, tarifas, chaves, cotações e permissões',async()=>{
 const db=fixture(),env={DB:db,PUBLIC_DEMO:'1',PRICES:prices,DEADLINES:deadlines};
 async function call(path,body,token,extra={}){
  const r=await worker.fetch(new Request('https://test'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
  return {status:r.status,body:await r.json()};
 }
 const login=(role,w)=>call('/auth/login',{email:role+'@meridra.demo',password:'Meridra2026!',demo_workspace_token:w});
 const a=await login('owner'),b=await login('owner');
 assert.equal(a.status,200);assert.equal(b.status,200);assert.notEqual(a.body.workspace_token,b.body.workspace_token);
 const at=a.body.token,bt=b.body.token,ad=(await call('/dashboard',undefined,at)).body,bd=(await call('/dashboard',undefined,bt)).body;
 assert.equal(ad.companies.length,5);assert.ok(ad.companies.every(c=>!bd.companies.some(d=>d.id===c.id)));
 assert.ok(ad.carriers.every(c=>!bd.carriers.some(d=>d.id===c.id)));
 const manager=await login('manager',a.body.workspace_token);assert.equal(manager.status,200);
 assert.equal(manager.body.user.workspace_id,a.body.user.workspace_id);
 assert.equal((await call('/manage/company-status',{id:bd.companies[0].id,status:'suspended'},at)).status,403);
 assert.equal((await call('/manage/carrier',{id:bd.carriers[0].id,base:99},at)).status,404);
 assert.equal((await call('/manage/tariff',{carrier_id:bd.carriers[0].id,max_weight:10,multiplier:2},at)).status,400);
 assert.equal((await call('/manage/holiday',{date:'2030-01-01',name:'Teste'},at)).status,200);
 assert.ok(!(await call('/dashboard',undefined,bt)).body.holidays.some(h=>h.date==='2030-01-01'));
 assert.equal((await call('/manage/plan',{id:'free',quota:200,rpm:10,price:1},at)).status,403);
 const input={origin_zipcode:'58000000',destination_zipcode:'50000000',weight:2.5,height:15,width:20,length:30,volumes:1,declared_value:350};
 const quote=await call('/workspace/quotes',{input},at);assert.equal(quote.status,200);
 assert.equal((await call('/workspace/quotes/'+quote.body.id+'/cancel',{},bt)).status,404);
 assert.equal((await call('/workspace/quotes',{input,company_id:bd.companies[0].id},at)).status,403);
 const key=await call('/manage/keys',{app_id:ad.apps[0].id,name:'Teste'},at);assert.equal(key.status,200);
 const carriers=await call('/v1/carriers',undefined,null,{'X-API-Key':key.body.key});assert.equal(carriers.status,200);
 assert.ok(carriers.body.data.every(c=>c.workspace_id===a.body.user.workspace_id));
 assert.equal((await call('/auth/login',{email:'owner@meridra.demo',password:'errada'})).status,401);
 assert.equal((await call('/auth/login',{email:'owner@meridra.demo',password:'Meridra2026!',demo_workspace_token:'invalido'})).status,401);
 assert.equal((await call('/auth/signup',{name:'Teste',email:'owner@meridra.demo',password:'Meridra2026!'})).status,400);
 db.sqlite.close();
});
