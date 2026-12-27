import {calculate} from './engine.js';
export default {async fetch(request){
 try{const b=await request.json(),now=new Date(b.now);const results=(b.inputs||[b.input]).map(input=>calculate(input,b.carriers,now,new Set(b.holidays),b.rules,b.coverage));return Response.json({results});}
 catch{return Response.json({error:'Dados de preço inválidos.'},{status:400});}
}};
