import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../src/worker.js';
import {fixture} from './d1.js';
import prices from '../src/prices.js';
import deadlines from '../src/deadlines.js';

test('Operações calcula, registra, filtra e encerra cotações com isolamento',async()=>{
 const db=fixture(),env={DB:db,PRICES:prices,DEADLINES:deadlines};
 const call=async(path,body,token)=>{
  const r=await worker.fetch(new Request('https://worker.test'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}),env);
  return {status:r.status,body:await r.json()};
 };
 const login=async role=>(await call('/auth/login',{email:role+'@meridra.demo',password:'Meridra2026!'})).body;
 const ops=await login('operations'),finance=await login('finance'),manager=await login('manager');
 const input={origin_zipcode:'58000000',destination_zipcode:'50000000',weight:2.5,height:15,width:20,length:30,volumes:1,declared_value:350};
 assert.equal((await call('/workspace/quotes',undefined)).status,401);
 assert.equal((await call('/workspace/quotes',undefined,finance.token)).status,403);
 assert.equal((await call('/workspace/quotes',{input:{...input,weight:-1}},ops.token)).status,400);
 const created=await call('/workspace/quotes',{input},ops.token);
 assert.equal(created.status,200);assert.equal(created.body.status,'aberta');assert.ok(created.body.result.services.length);
 const id=created.body.id,carrier_id=created.body.result.services[0].carrier_id;
 const list=await call('/workspace/quotes?source=operacional&status=aberta&q=58000000',undefined,ops.token);
 assert.equal(list.body.total,1);assert.equal(list.body.items[0].id,id);
 assert.equal((await call('/workspace/quotes?source=bad',undefined,ops.token)).status,400);
 assert.equal((await call('/workspace/quotes/'+id+'/select',{carrier_id:'invalido'},ops.token)).status,400);
 const selected=await call('/workspace/quotes/'+id+'/select',{carrier_id},ops.token);
 assert.equal(selected.status,200);assert.equal(selected.body.status,'selecionada');
 assert.equal((await call('/workspace/quotes/'+id+'/cancel',{},ops.token)).status,409);
 const second=await call('/workspace/quotes',{input},ops.token);
 assert.equal((await call('/workspace/quotes/'+second.body.id+'/cancel',{},ops.token)).status,200);
 assert.equal((await call('/workspace/quotes',{company_id:'outside',input},manager.token)).status,403);
 const own=await call('/workspace/quotes',undefined,manager.token);
 assert.ok(own.body.items.every(q=>q.company_id===manager.user.company_id));
 db.sqlite.close();
});
