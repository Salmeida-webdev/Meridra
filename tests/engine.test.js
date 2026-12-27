import test from 'node:test';
import assert from 'node:assert/strict';
import {calculate,validate,deadline} from '../src/engine.js';
const x={origin_zipcode:'58000000',destination_zipcode:'50000000',weight:2,height:15,width:20,length:30,volumes:1,declared_value:100};
const c={id:'a',name:'Rota',service:'Expressa',min_zip:0,max_zip:99999999,active:1,max_weight:100,max_dimension:100,base:10,per_kg:2,extra:3,insurance:.01,discount:0,days:2,prep:1,cutoff:16,restricted:'[]'};
test('validação rejeita CEP, dimensões e volumes inválidos',()=>{for(const patch of [{origin_zipcode:'1'},{weight:-1},{width:0},{volumes:0},{service:'inexistente'}])assert.throws(()=>validate({...x,...patch}));});
test('preço considera tarifa, cubagem, adicionais, seguro e desconto',()=>{const r=calculate({...x,volumes:2},[c],new Date('2026-12-28T12:00:00Z'));assert.equal(r[0].price,20);assert.equal(r[0].billable_weight,3);});
test('cobertura, restrição e peso eliminam opções',()=>{assert.equal(calculate(x,[c],new Date(),new Set(),[],[{carrier_id:'b',min_zip:0,max_zip:99999999}]).length,0);assert.equal(calculate({...x,weight:101},[c]).length,0);assert.equal(calculate({...x,goods:'perigosa'},[{...c,restricted:'["perigosa"]'}]).length,0);});
test('prazo respeita horário, fim de semana e feriado',()=>{const r=deadline({...c,days:1,prep:0},'50000000',new Date('2026-12-25T20:00:00Z'),new Set(['2026-12-28']),'58000000');assert.equal(r.pickup_date,'2026-12-29');assert.equal(r.delivery_date,'2026-12-30');});
