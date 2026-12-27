const base='https://meridra-gateway.lmxsds.workers.dev';
async function req(path,body,token){const r=await fetch(base+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:body===undefined?undefined:JSON.stringify(body)});let b=await r.json();if(!r.ok)throw Error(path+' '+r.status+' '+JSON.stringify(b));return b;}
console.log('health',await req('/health'));
const l=await req('/auth/login',{email:'owner@meridra.demo',password:'Meridra2026!'});
const d=await req('/dashboard',undefined,l.token);
console.log('dashboard',{companies:d.companies.length,apps:d.apps.length,carriers:d.carriers.length,historyMonths:d.history.length,role:d.role});
await req('/auth/logout',{},l.token);
