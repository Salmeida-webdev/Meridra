import {deadline} from './engine.js';
export default {async fetch(request){
 try{const b=await request.json(),now=new Date(b.now),holidays=new Set(b.holidays);const results=(b.inputs||[b.input]).map(input=>b.carriers.map(c=>({carrier_id:c.id,...deadline(c,input.destination_zipcode,now,holidays,input.origin_zipcode)})));return Response.json({results});}
 catch{return Response.json({error:'Dados de prazo inválidos.'},{status:400});}
}};
