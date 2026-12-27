export const modalities=['Econômica','Convencional','Expressa','Mesmo dia','Agendada','Carga fracionada'];
export function validate(x){
 if(!x||typeof x!=='object'||Array.isArray(x)) throw Error('Envie um objeto JSON válido.');
 for(const k of ['origin_zipcode','destination_zipcode']) if(!/^\d{8}$/.test(String(x[k]??'').replace('-',''))) throw Error('CEP inválido: '+k);
 for(const k of ['weight','height','width','length']) if(typeof x[k]!=='number'||!Number.isFinite(x[k])||x[k]<=0||x[k]>10000) throw Error('Medida inválida: '+k);
 if(!Number.isInteger(x.volumes??1)||(x.volumes??1)<1||(x.volumes??1)>100) throw Error('Quantidade de volumes inválida.');
 if(typeof (x.declared_value??0)!=='number'||(x.declared_value??0)<0||(x.declared_value??0)>1e7) throw Error('Valor declarado inválido.');
 if(x.service&&!modalities.includes(x.service)) throw Error('Modalidade inválida.');
 return {...x,origin_zipcode:String(x.origin_zipcode).replace('-',''),destination_zipcode:String(x.destination_zipcode).replace('-',''),volumes:x.volumes??1,declared_value:x.declared_value??0};
}
function businessDay(d,holidays){return d.getUTCDay()!==0&&d.getUTCDay()!==6&&!holidays.has(d.toISOString().slice(0,10));}
export function deadline(c, destination, now=new Date(),holidays=new Set(),origin=""){
 // Work in São Paulo civil time (UTC-3, Brazil has no current DST).
 const local=new Date(now.getTime()-3*3600000); let pickup=new Date(Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate(),12));
 if(local.getUTCHours()>=c.cutoff) pickup.setUTCDate(pickup.getUTCDate()+1);
 while(!businessDay(pickup,holidays)) pickup.setUTCDate(pickup.getUTCDate()+1);
 const regionExtra=origin&&String(destination)[0]!==String(origin)[0]?1:0;
 const days=c.days+c.prep+regionExtra; let delivery=new Date(pickup);
 for(let n=0;n<days;){delivery.setUTCDate(delivery.getUTCDate()+1);if(businessDay(delivery,holidays))n++;}
 return {delivery_days:days,pickup_date:pickup.toISOString().slice(0,10),delivery_date:delivery.toISOString().slice(0,10)};
}
export function calculate(x, carriers, now=new Date(), holidays=new Set(), rules=[], coverage=[]){
 x=validate(x); const zip=Number(x.destination_zipcode), origin=Number(x.origin_zipcode);
 const cubed=x.height*x.width*x.length*x.volumes/6000; const billable=Math.max(x.weight,cubed);
 const round=n=>Math.round((n+Number.EPSILON)*100)/100;
 const services=carriers.filter(c=>c.active&&(c.service!=='Mesmo dia'||x.origin_zipcode.slice(0,2)===x.destination_zipcode.slice(0,2))&&(!coverage.length||coverage.some(v=>v.carrier_id===c.id&&zip>=v.min_zip&&zip<=v.max_zip))&&zip>=c.min_zip&&zip<=c.max_zip&&origin>=0&&origin<=99999999&&billable<=c.max_weight&&Math.max(x.height,x.width,x.length)<=c.max_dimension&&(!x.service||x.service===c.service)&&!JSON.parse(c.restricted||'[]').includes(x.goods||'geral')).map(c=>{
 const rule=rules.filter(r=>r.carrier_id===c.id&&r.max_weight>=billable).sort((a,b)=>a.max_weight-b.max_weight)[0]; const base=round(c.base*(rule?.multiplier??1)),weight=round(billable*c.per_kg),additional=round((x.volumes-1)*c.extra),insurance=round(x.declared_value*c.insurance),discount=round((base+weight+additional+insurance)*c.discount);
 return {carrier_id:c.id,carrier:c.name,service:c.service,price:round(base+weight+additional+insurance-discount),...deadline(c,x.destination_zipcode,now,holidays,x.origin_zipcode),billable_weight:round(billable),breakdown:{base,weight,additional,insurance,discount},valid_until:new Date(now.getTime()+15*60000).toISOString()};
 }).sort((a,b)=>a.price-b.price);
 return services;
}
