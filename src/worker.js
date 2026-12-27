import {validate,calculate,deadline,modalities} from './engine.js';
const enc=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
const id=()=>crypto.randomUUID();
const hash=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
async function password(s,salt){const k=await crypto.subtle.importKey('raw',enc.encode(s),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:enc.encode(salt),iterations:100000},k,256));}
const all=async(db,sql,...p)=>(await db.prepare(sql).bind(...p).all()).results??[];
const one=async(db,sql,...p)=>db.prepare(sql).bind(...p).first();
const run=async(db,sql,...p)=>db.prepare(sql).bind(...p).run();
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const json=(obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
const read=async r=>{let s=await r.text();if(s.length>100000)fail(413,'Corpo muito grande.');try{return JSON.parse(s||'{}')}catch{fail(400,'JSON inválido.')}};
const str=(s,n=120)=>typeof s==='string'?s.trim().slice(0,n):'';
const period=()=>new Date().toISOString().slice(0,7);
const roles=['owner','admin','operations','manager','developer','finance'];
const globalRoles=['owner','admin','operations'];
const scope=(u,alias='')=>globalRoles.includes(u.role)&&u.is_demo&&u.workspace_id?{sql:alias+'company_id IN (SELECT id FROM companies WHERE workspace_id=?)',p:[u.workspace_id]}:globalRoles.includes(u.role)&&u.is_demo?{sql:alias+'company_id IN (SELECT id FROM companies WHERE is_demo=1 AND workspace_id IS NULL)',p:[]}:{sql:alias+'company_id=?',p:[u.company_id]};
async function audit(db,u,action,detail,company=u.company_id){await run(db,'INSERT INTO audit(id,company_id,actor,action,detail) VALUES(?,?,?,?,?)',id(),company,u.email,action,detail);}
async function session(db,r){const t=r.headers.get('Authorization')?.replace(/^Bearer /,'')||'';if(!t)fail(401,'Entre para continuar.');const u=await one(db,'SELECT u.id,u.company_id,u.name,u.email,u.role,c.is_demo,c.workspace_id FROM sessions s JOIN users u ON u.id=s.user_id JOIN companies c ON c.id=u.company_id WHERE s.token_hash=? AND s.expires>? AND u.status=? AND c.status=?',await hash(t),Date.now(),'active','active');if(!u)fail(401,'Sessão expirada.');return u;}
async function apiKey(db,r,keyId=null){const key=r.headers.get('X-API-Key')||r.headers.get('Authorization')?.replace(/^Bearer /,'')||'';const k=await one(db,'SELECT k.*,a.status AS app_status,a.services AS app_services,c.status AS company_status,c.workspace_id,s.status AS sub_status,s.period,p.quota,s.quota_extra,p.rpm FROM api_keys k JOIN apps a ON a.id=k.app_id JOIN companies c ON c.id=k.company_id JOIN subscriptions s ON s.company_id=c.id JOIN plans p ON p.id=s.plan_id WHERE '+(keyId?'k.id=?':'k.token_hash=?'),keyId||await hash(key));
if(!k||k.status!=='active'||k.app_status!=='active'||k.company_status!=='active'||k.expires&&k.expires<=Date.now())fail(401,'Credencial inválida ou revogada.');if(k.sub_status!=='active')fail(403,'Assinatura suspensa.');return k;}
let pricingCache=null;
const resultCache=new Map(), RESULT_TTL=60000, RESULT_MAX=256;
async function pricing(db,wid=null){
 const holidayTable=wid?'workspace_holidays':'holidays', hp=wid?' WHERE workspace_id=?':'', params=wid?[wid]:[];
 const version=await one(db,"SELECT (SELECT group_concat(id||updated_at,'|') FROM (SELECT id,updated_at FROM carriers WHERE workspace_id IS ? ORDER BY id))||':'||COALESCE((SELECT group_concat(date,'|') FROM (SELECT date FROM "+holidayTable+hp+" ORDER BY date)),'') AS revision",wid,...params);
 const revision=String(wid||'public')+':'+version.revision;
 if(pricingCache&&pricingCache.revision===revision&&Date.now()-pricingCache.at<60000)return pricingCache;
 const [carriers,holidayRows,rules,coverage]=await Promise.all([
 all(db,'SELECT * FROM carriers WHERE workspace_id IS ?',wid),all(db,'SELECT date FROM '+holidayTable+hp,...params),
 all(db,'SELECT t.* FROM tariff_rules t JOIN carriers c ON c.id=t.carrier_id WHERE c.workspace_id IS ?',wid),
 all(db,'SELECT t.* FROM coverage t JOIN carriers c ON c.id=t.carrier_id WHERE c.workspace_id IS ?',wid)]);
 return pricingCache={revision,at:Date.now(),carriers,holidays:new Set(holidayRows.map(h=>h.date)),rules,coverage};
}
async function cachedCompute(inputs,config,env){
 const now=Date.now(),minute=Math.floor(now/RESULT_TTL);
 const keys=await Promise.all(inputs.map(x=>hash(JSON.stringify([config.revision,minute,x]))));
 const missing=[]; const results=keys.map((key,i)=>{const entry=resultCache.get(key);if(entry&&entry.expires>now)return entry.value;missing.push(i);return null;});
 if(missing.length){const computed=await computeMany(missing.map(i=>inputs[i]),config,env);
  missing.forEach((i,j)=>{results[i]=computed[j];if(resultCache.size>=RESULT_MAX)resultCache.delete(resultCache.keys().next().value);resultCache.set(keys[i],{value:computed[j],expires:now+RESULT_TTL});});
 }
 return results;
}
async function computeMany(inputs,config,env){
 const now=new Date(),{carriers,holidays,rules,coverage}=config;
 if(!env?.PRICES||!env?.DEADLINES)return inputs.map(x=>calculate(x,carriers,now,holidays,rules,coverage));
 const body=JSON.stringify({inputs,carriers,holidays:[...holidays],rules,coverage,now:now.toISOString()});
 const request=()=>new Request('https://meridra.internal/compute',{method:'POST',headers:{'Content-Type':'application/json'},body});
 const [p,d]=await Promise.all([env.PRICES.fetch(request()),env.DEADLINES.fetch(request())]);
 if(!p.ok||!d.ok)fail(503,'Serviço interno indisponível.');
 const [prices,dates]=await Promise.all([p.json(),d.json()]);
 return prices.results.map((services,i)=>services.map(s=>({...s,...dates.results[i].find(d=>d.carrier_id===s.carrier_id)})));
}
async function compute(input,config,env){return (await computeMany([input],config,env))[0];}
async function publicData(db){return {plans:await all(db,'SELECT * FROM plans WHERE id<>?','demo'),status:await all(db,'SELECT * FROM incidents WHERE workspace_id IS NULL ORDER BY created_at DESC LIMIT 12')};}
async function listDashboard(db,u){
 const {sql:w,p}=scope(u),global=globalRoles.includes(u.role)&&u.is_demo;
 const restricted=(sql,allowed)=>allowed?all(db,sql,...p):Promise.resolve([]);
 const queries={
  companies:global?all(db,'SELECT id,name,email,status,created_at FROM companies WHERE is_demo=1 AND workspace_id IS ? ORDER BY name',u.workspace_id||null):all(db,'SELECT id,name,email,status,created_at FROM companies WHERE id=?',u.company_id),
  subscriptions:all(db,'SELECT s.*,p.name AS plan_name,p.quota,p.rpm,p.price,c.name AS company_name FROM subscriptions s JOIN plans p ON p.id=s.plan_id JOIN companies c ON c.id=s.company_id WHERE '+scope(u,'s.').sql,...p),
  usage:all(db,'SELECT period,endpoint,SUM(units) AS units FROM usage_events WHERE '+w+' GROUP BY period,endpoint ORDER BY period',...p),
  live:one(db,'SELECT COALESCE(SUM(e.units),0) AS units FROM usage_events e JOIN subscriptions s ON s.company_id=e.company_id AND s.period=e.period WHERE '+scope(u,'e.').sql,...p),
  logs:all(db,'SELECT * FROM request_logs WHERE '+w+' ORDER BY created DESC LIMIT 60',...p),
  apps:all(db,'SELECT * FROM apps WHERE '+w+' ORDER BY created_at DESC LIMIT 200',...p),
  keys:all(db,'SELECT id,company_id,app_id,name,prefix,services,expires,last_used,status,created_at FROM api_keys WHERE '+w+' ORDER BY created_at DESC LIMIT 200',...p),
  invoices:restricted('SELECT * FROM invoices WHERE '+w+' ORDER BY created_at DESC LIMIT 100',['owner','admin','manager','finance'].includes(u.role)),
  quotes:all(db,'SELECT id,input,result,created_at FROM quotes WHERE '+w+' ORDER BY created_at DESC LIMIT 30',...p),
  users:restricted('SELECT id,company_id,name,email,role,status FROM users WHERE '+w+' LIMIT 200',['owner','admin','manager'].includes(u.role)),
  audit:restricted('SELECT * FROM audit WHERE '+w+' ORDER BY created_at DESC LIMIT 50',['owner','admin','operations'].includes(u.role)),
  history:all(db,'SELECT month,SUM(total) AS quotes,ROUND(SUM(price_sum)/SUM(total),2) AS price,ROUND(SUM(days_sum)/SUM(total),1) AS days FROM history_monthly WHERE '+w+' GROUP BY month ORDER BY month',...p),
  historical:all(db,'SELECT carrier_id,SUM(total) AS total FROM history_carriers WHERE '+w+' GROUP BY carrier_id',...p),
  pending:one(db,"SELECT COUNT(*) AS n FROM jobs WHERE status IN ('pending','processing') AND "+w,...p),
  usageDetails:all(db,"SELECT company_id,app_id,key_id,period,endpoint,strftime('%Y-%m-%d %H:00',created,'unixepoch') AS hour,SUM(units) AS units FROM usage_events WHERE "+w+" GROUP BY company_id,app_id,key_id,period,endpoint,hour ORDER BY hour DESC LIMIT 500",...p),
  subscriptionHistory:all(db,'SELECT * FROM subscription_history WHERE '+w+' ORDER BY created_at DESC LIMIT 100',...p),
  regions:all(db,'SELECT region,SUM(total) AS total,ROUND(SUM(price_sum)/SUM(total),2) AS price,ROUND(SUM(days_sum)/SUM(total),1) AS days FROM history_regions WHERE '+w+' GROUP BY region',...p),
  tariffRules:all(db,'SELECT t.* FROM tariff_rules t JOIN carriers c ON c.id=t.carrier_id WHERE c.workspace_id IS ? ORDER BY t.carrier_id,t.max_weight',u.workspace_id||null),
  coverage:all(db,'SELECT t.* FROM coverage t JOIN carriers c ON c.id=t.carrier_id WHERE c.workspace_id IS ? ORDER BY t.carrier_id,t.min_zip',u.workspace_id||null),
  holidays:u.workspace_id?all(db,'SELECT date,name FROM workspace_holidays WHERE workspace_id=? ORDER BY date',u.workspace_id):all(db,'SELECT * FROM holidays ORDER BY date'),
  plans:all(db,'SELECT * FROM plans'),
  carriers:all(db,'SELECT * FROM carriers WHERE workspace_id IS ? ORDER BY name',u.workspace_id||null),
  incidents:all(db,'SELECT * FROM incidents WHERE workspace_id IS ? ORDER BY created_at DESC LIMIT 30',u.workspace_id||null)
 };
 const results=Object.fromEntries(await Promise.all(Object.entries(queries).map(async([key,value])=>[key,await value])));
 return {...results,me:{name:u.name,email:u.email,role:u.role,company_id:u.company_id,workspace_id:u.workspace_id},role:u.role};
}
async function login(db,r,b){
 const email=str(b.email).toLowerCase(), pass=str(b.password,200);
 const identity=await hash((r.headers.get('CF-Connecting-IP')||'local')+'|'+email), now=Math.floor(Date.now()/1000);
 const rate=await one(db,'INSERT INTO auth_attempts(identity,count,reset) VALUES(?,1,?) ON CONFLICT(identity) DO UPDATE SET count=CASE WHEN reset<=? THEN 1 ELSE count+1 END,reset=CASE WHEN reset<=? THEN excluded.reset ELSE reset END RETURNING count',identity,now+60,now,now);
 if(rate.count>15)fail(429,'Aguarde um minuto antes de tentar novamente.');
 const u=await one(db,'SELECT u.*,c.is_demo FROM users u JOIN companies c ON c.id=u.company_id WHERE u.email=? AND u.status=? AND c.status=?',email,'active','active');
 if(!u||await password(pass,u.salt)!==u.password_hash)fail(401,'Credenciais inválidas.');
 const token=random();await run(db,'INSERT INTO sessions VALUES(?,?,?)',await hash(token),u.id,Date.now()+8*3600000);
 await run(db,'DELETE FROM auth_attempts WHERE identity=?',identity);
 return {token,user:{name:u.name,email:u.email,role:u.role,company_id:u.company_id,workspace_id:u.workspace_id}};
}
// Public demo accounts are templates. Each browser receives its own isolated workspace.
async function demoLogin(db,r,b){
 const email=str(b.email).toLowerCase(),role=email.split('@')[0];
 if(!roles.includes(role)||email!==role+'@meridra.demo')fail(401,'Credenciais inválidas.');
 await publicLimit(db,r,'demo-login-'+role,30);
 const template=await one(db,"SELECT u.* FROM users u JOIN companies c ON c.id=u.company_id WHERE u.email=? AND c.workspace_id IS NULL AND c.is_demo=1",email);
 if(!template||await password(str(b.password,200),template.salt)!==template.password_hash)fail(401,'Credenciais inválidas.');
 let workspaceToken=str(b.demo_workspace_token,128),wid;
 if(workspaceToken){
  const w=await one(db,'SELECT id FROM workspaces WHERE token_hash=?',await hash(workspaceToken));
  if(!w)fail(401,'Ambiente expirado. Abra uma nova sessão.');
  wid=w.id;
 }else{
  await publicLimit(db,r,'demo-create',5);
  wid=id();workspaceToken=random();
  const prefix=wid+':';
  const statements=[
   db.prepare('INSERT INTO workspaces(id,token_hash) VALUES(?,?)').bind(wid,await hash(workspaceToken)),
   db.prepare("INSERT INTO companies(id,name,email,status,created_at,is_demo,workspace_id) SELECT ?||id,name,email,status,created_at,1,? FROM companies WHERE workspace_id IS NULL AND is_demo=1 AND id IN ('co-0','co-1','co-2','co-3','co-4')").bind(prefix,wid),
   db.prepare("INSERT INTO users(id,company_id,name,email,role,password_hash,salt,status) SELECT ?||u.id,?||u.company_id,u.name,u.role||'+'||?||'@demo.invalid',u.role,u.password_hash,u.salt,u.status FROM users u WHERE u.email IN ('owner@meridra.demo','admin@meridra.demo','operations@meridra.demo','manager@meridra.demo','developer@meridra.demo','finance@meridra.demo')").bind(prefix,prefix,wid),
   db.prepare("INSERT INTO subscriptions(id,company_id,plan_id,status,period,quota_extra,financial_limit) SELECT ?||id,?||company_id,plan_id,status,?,quota_extra,financial_limit FROM subscriptions WHERE company_id IN ('co-0','co-1','co-2','co-3','co-4')").bind(prefix,prefix,period()),
   db.prepare("INSERT INTO apps(id,company_id,name,description,environment,owner,services,status) SELECT ?||id,?||company_id,name,description,environment,owner,services,status FROM apps WHERE company_id IN ('co-0','co-1','co-2','co-3','co-4')").bind(prefix,prefix),
   db.prepare("INSERT INTO invoices(id,company_id,period,amount,status,credit) SELECT ?||id,?||company_id,period,amount,status,credit FROM invoices WHERE company_id IN ('co-0','co-1','co-2','co-3','co-4')").bind(prefix,prefix),
   db.prepare("INSERT INTO carriers(id,name,service,region,min_zip,max_zip,max_weight,max_dimension,base,per_kg,extra,insurance,discount,days,prep,cutoff,active,restricted,updated_at,workspace_id) SELECT ?||id,name,service,region,min_zip,max_zip,max_weight,max_dimension,base,per_kg,extra,insurance,discount,days,prep,cutoff,active,restricted,updated_at,? FROM carriers WHERE workspace_id IS NULL").bind(prefix,wid),
   db.prepare('INSERT INTO coverage(id,carrier_id,min_zip,max_zip,region) SELECT ?||t.id,?||t.carrier_id,t.min_zip,t.max_zip,t.region FROM coverage t JOIN carriers c ON c.id=t.carrier_id WHERE c.workspace_id IS NULL').bind(prefix,prefix),
   db.prepare('INSERT INTO tariff_rules(id,carrier_id,max_weight,multiplier) SELECT ?||t.id,?||t.carrier_id,t.max_weight,t.multiplier FROM tariff_rules t JOIN carriers c ON c.id=t.carrier_id WHERE c.workspace_id IS NULL').bind(prefix,prefix),
   db.prepare('INSERT INTO workspace_holidays(workspace_id,date,name) SELECT ?,date,name FROM holidays').bind(wid),
   db.prepare("INSERT INTO history_monthly SELECT ?||company_id,month,total,price_sum,days_sum FROM history_monthly WHERE company_id IN ('co-0','co-1','co-2','co-3','co-4')").bind(prefix),
   db.prepare("INSERT INTO history_carriers SELECT ?||company_id,?||carrier_id,total FROM history_carriers WHERE company_id IN ('co-0','co-1','co-2','co-3','co-4')").bind(prefix,prefix),
   db.prepare("INSERT INTO history_regions SELECT ?||company_id,region,total,price_sum,days_sum FROM history_regions WHERE company_id IN ('co-0','co-1','co-2','co-3','co-4')").bind(prefix),
   db.prepare('INSERT INTO incidents(id,title,status,detail,created_at,workspace_id) SELECT ?||id,title,status,detail,created_at,? FROM incidents WHERE workspace_id IS NULL').bind(prefix,wid)
  ];
  await db.batch(statements);
 }
 const u=await one(db,"SELECT u.*,c.workspace_id FROM users u JOIN companies c ON c.id=u.company_id WHERE u.id=? AND u.status='active' AND c.status='active' AND c.workspace_id=?",wid+':'+template.id,wid);
 if(!u)fail(403,'Perfil indisponível neste ambiente.');
 const token=random();await run(db,'INSERT INTO sessions VALUES(?,?,?)',await hash(token),u.id,Date.now()+8*3600000);
 return {token,workspace_token:workspaceToken,user:{name:u.name,email,role:u.role,company_id:u.company_id,workspace_id:wid}};
}
async function publicLimit(db,r,kind,max){
 const identity=await hash(kind+'|'+(r.headers.get('CF-Connecting-IP')||'local')),now=Math.floor(Date.now()/1000);
 const rate=await one(db,'INSERT INTO auth_attempts(identity,count,reset) VALUES(?,1,?) ON CONFLICT(identity) DO UPDATE SET count=CASE WHEN reset<=? THEN 1 ELSE count+1 END,reset=CASE WHEN reset<=? THEN excluded.reset ELSE reset END RETURNING count',identity,now+60,now,now);
 if(rate.count>max)fail(429,'Limite de solicitações atingido. Aguarde um minuto.');
}
async function signup(db,b,demo=false,wid=null){
 const name=str(b.name), email=str(b.email).toLowerCase(), pass=str(b.password,200), plan=str(b.plan)||'free';
 if(email.endsWith('@meridra.demo')||email.endsWith('@demo.invalid'))fail(400,'E-mail reservado.');
 if(name.length<3||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||pass.length<10)fail(400,'Informe empresa, e-mail e senha de pelo menos 10 caracteres.');
 if(!await one(db,'SELECT id FROM plans WHERE id=? AND id<>?',plan,'demo'))fail(400,'Plano inválido.');
 if(await one(db,'SELECT id FROM users WHERE email=?',email))fail(409,'E-mail já cadastrado.');
 const cid=id(),uid=id(),salt=random(),ph=await password(pass,salt);
 await db.batch([
 db.prepare('INSERT INTO companies(id,name,email,is_demo,workspace_id) VALUES(?,?,?,?,?)').bind(cid,name,email,demo?1:0,wid),
 db.prepare('INSERT INTO users(id,company_id,name,email,role,password_hash,salt) VALUES(?,?,?,?,?,?,?)').bind(uid,cid,name,email,'manager',ph,salt),
 db.prepare('INSERT INTO subscriptions(id,company_id,plan_id,period) VALUES(?,?,?,?)').bind(id(),cid,plan,period()),
 db.prepare('INSERT INTO subscription_history(id,company_id,plan_id,action) VALUES(?,?,?,?)').bind(id(),cid,plan,'contratação'),
 db.prepare('INSERT INTO invoices(id,company_id,period,amount,status) SELECT ?,?,?,price,? FROM plans WHERE id=?').bind(id(),cid,period(),'simulada',plan)
 ]);return {created:true};
}
async function management(db,u,r,path,b){
 const allowed=(arr)=>{if(!arr.includes(u.role))fail(403,'Permissão insuficiente.');};
 const verifyCompany=async cid=>{if(cid===u.company_id)return cid;if(globalRoles.includes(u.role)&&u.is_demo&&await one(db,'SELECT id FROM companies WHERE id=? AND is_demo=1 AND workspace_id IS ?',cid,u.workspace_id||null))return cid;fail(403,'Empresa fora do seu acesso.');};
 if(path==='/apps'&&r.method==='POST'){allowed(['owner','admin','manager','developer']);let cid=await verifyCompany(str(b.company_id)||u.company_id);let name=str(b.name);if(!name)fail(400,'Nome obrigatório.');const env=['sandbox','commercial'].includes(b.environment)?b.environment:'sandbox';let app=id();await run(db,'INSERT INTO apps(id,company_id,name,description,environment,owner,services) VALUES(?,?,?,?,?,?,?)',app,cid,name,str(b.description,500),env,u.email,JSON.stringify(['quotes','prices','deadlines']));await audit(db,u,'app.create',name,cid);return {id:app};}
 if(path==='/keys'&&r.method==='POST'){allowed(['owner','admin','manager','developer']);const app=await one(db,'SELECT * FROM apps WHERE id=?',str(b.app_id));if(!app)fail(404,'Aplicação não encontrada.');await verifyCompany(app.company_id);const key='md_'+(app.environment==='sandbox'?'test_':'live_')+random(),kid=id();await run(db,'INSERT INTO api_keys(id,company_id,app_id,name,token_hash,prefix,services,expires) VALUES(?,?,?,?,?,?,?,?)',kid,app.company_id,app.id,str(b.name)||'Integração',await hash(key),key.slice(0,15),app.services,b.expires?Number(b.expires):null);await audit(db,u,'key.create',kid,app.company_id);return {key,id:kid};}
 if(path==='/keys/revoke'&&r.method==='POST'){allowed(['owner','admin','manager','developer']);const k=await one(db,'SELECT * FROM api_keys WHERE id=?',str(b.id));if(!k)fail(404,'Chave não encontrada.');await verifyCompany(k.company_id);await run(db,"UPDATE api_keys SET status='revoked' WHERE id=?",k.id);await audit(db,u,'key.revoke',k.id,k.company_id);return {ok:true};}
 if(path==='/subscription'&&r.method==='POST'){allowed(['owner','admin','manager','finance']);let cid=await verifyCompany(str(b.company_id)||u.company_id),s=await one(db,'SELECT * FROM subscriptions WHERE company_id=?',cid),act=str(b.action),plan=str(b.plan_id)||s.plan_id;if(!['upgrade','renew','cancel','suspend','activate','credits'].includes(act))fail(400,'Ação inválida.');if(['suspend','activate'].includes(act)&&!['owner','admin'].includes(u.role))fail(403,'Ação administrativa.');let pl=await one(db,'SELECT * FROM plans WHERE id=?',plan);if(!pl)fail(400,'Plano inválido.');let status=act==='cancel'?'cancelled':act==='suspend'?'suspended':'active';let per=act==='renew'?new Date().toISOString():s.period;let extra=act==='credits'?Math.min(100000,Math.max(0,Number(b.units)||0)):act==='renew'?0:s.quota_extra;
 await db.batch([db.prepare('UPDATE subscriptions SET plan_id=?,status=?,period=?,quota_extra=?,financial_limit=?,updated_at=CURRENT_TIMESTAMP WHERE company_id=?').bind(plan,status,per,extra,b.financial_limit!==undefined&&b.financial_limit!==''?Math.max(0,Number(b.financial_limit)):s.financial_limit,cid),db.prepare('INSERT INTO subscription_history(id,company_id,plan_id,action) VALUES(?,?,?,?)').bind(id(),cid,plan,act),db.prepare('INSERT INTO invoices(id,company_id,period,amount,status) VALUES(?,?,?,?,?)').bind(id(),cid,per,act==='cancel'||act==='suspend'?0:pl.price,'simulada')]);await audit(db,u,'subscription.'+act,plan,cid);return {ok:true};}
 if(path==='/companies'&&r.method==='POST'){allowed(['owner','admin']);return signup(db,{...b,plan:b.plan||'free'},true,u.workspace_id||null);}
 if(path==='/company-status'&&r.method==='POST'){allowed(['owner','admin']);let cid=await verifyCompany(str(b.id));if(!['active','suspended'].includes(b.status))fail(400,'Estado inválido.');await run(db,'UPDATE companies SET status=? WHERE id=?',b.status,cid);await audit(db,u,'company.status',b.status,cid);return {ok:true};}
 if(path==='/users'&&r.method==='POST'){allowed(['owner','admin','manager']);let cid=await verifyCompany(str(b.company_id)||u.company_id),email=str(b.email).toLowerCase(),role=str(b.role);if(email.endsWith('@meridra.demo')||email.endsWith('@demo.invalid')||!['developer','finance',...(globalRoles.includes(u.role)?['manager','operations','admin']:[])].includes(role)||!email.includes('@')||str(b.password).length<10)fail(400,'Dados de usuário inválidos.');let salt=random();await run(db,'INSERT INTO users(id,company_id,name,email,role,password_hash,salt) VALUES(?,?,?,?,?,?,?)',id(),cid,str(b.name)||email,email,role,await password(b.password,salt),salt);await audit(db,u,'user.create',email,cid);return {ok:true};}
 if(path==='/carrier'&&r.method==='POST'){
 allowed(['owner','admin']);let c=await one(db,'SELECT * FROM carriers WHERE id=?',str(b.id));if(!c||(c.workspace_id||null)!==(u.workspace_id||null))fail(404,'Transportadora não encontrada.');
 const values={};for(const [k,max] of Object.entries({base:100000,per_kg:10000,extra:10000,insurance:1,discount:1,days:60,prep:60,cutoff:23,max_weight:100000,max_dimension:10000})){let v=b[k]===undefined?c[k]:Number(b[k]);if(!Number.isFinite(v)||v<0||v>max)fail(400,'Tarifa inválida: '+k);values[k]=v;}
 const keys=Object.keys(values),sql="UPDATE carriers SET "+keys.map(k=>k+'=?').join(',')+",active=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?";
 await db.batch([db.prepare('INSERT INTO tariff_history(id,carrier_id,snapshot) VALUES(?,?,?)').bind(id(),c.id,JSON.stringify(c)),db.prepare(sql).bind(...keys.map(k=>values[k]),b.active===false?0:1,c.id)]);await audit(db,u,'carrier.update',c.id);return {ok:true};}
 if(path==='/app-status'&&r.method==='POST'){allowed(['owner','admin','manager','developer']);let a=await one(db,'SELECT * FROM apps WHERE id=?',str(b.id));if(!a)fail(404,'Aplicação não encontrada.');await verifyCompany(a.company_id);if(!['active','suspended'].includes(b.status))fail(400,'Estado inválido.');await run(db,'UPDATE apps SET status=? WHERE id=?',b.status,a.id);await audit(db,u,'app.status',a.id,a.company_id);return {ok:true};}
 if(path==='/user-status'&&r.method==='POST'){allowed(['owner','admin','manager']);let a=await one(db,'SELECT * FROM users WHERE id=?',str(b.id));if(!a)fail(404,'Usuário não encontrado.');await verifyCompany(a.company_id);if(a.id===u.id||!['active','suspended'].includes(b.status))fail(400,'Alteração inválida.');await run(db,'UPDATE users SET status=? WHERE id=?',b.status,a.id);await audit(db,u,'user.status',a.id,a.company_id);return {ok:true};}
 if(path==='/invoice'&&r.method==='POST'){allowed(['owner','admin','finance','manager']);let a=await one(db,'SELECT * FROM invoices WHERE id=?',str(b.id));if(!a)fail(404,'Fatura não encontrada.');await verifyCompany(a.company_id);if(!['paga simulada','pendente simulada','vencida simulada'].includes(b.status))fail(400,'Estado inválido.');await run(db,'UPDATE invoices SET status=? WHERE id=?',b.status,a.id);await audit(db,u,'invoice.status',a.id,a.company_id);return {ok:true};}
 if(path==='/plan'&&r.method==='POST'){allowed(['owner','admin']);if(u.workspace_id)fail(403,'Planos são administrados pela plataforma.');let q=Number(b.quota),rpm=Number(b.rpm),price=Number(b.price);if(!Number.isInteger(q)||q<1||q>1000000||!Number.isInteger(rpm)||rpm<1||rpm>5000||!Number.isFinite(price)||price<0)fail(400,'Plano inválido.');let plan=str(b.id);if(!await one(db,'SELECT id FROM plans WHERE id=?',plan))fail(404,'Plano não encontrado.');await run(db,'UPDATE plans SET quota=?,rpm=?,price=? WHERE id=?',q,rpm,price,plan);await audit(db,u,'plan.update',plan);return {ok:true};}
 if(path==='/carrier-create'&&r.method==='POST'){
 allowed(['owner','admin']);let name=str(b.name),service=str(b.service),base=Number(b.base),days=Number(b.days);if(!name||!modalities.includes(service)||!Number.isFinite(base)||base<0||!Number.isInteger(days)||days<0||days>60)fail(400,'Transportadora inválida.');
 let cid=id();await db.batch([
 db.prepare('INSERT INTO carriers(id,name,service,region,min_zip,max_zip,max_weight,max_dimension,base,per_kg,extra,insurance,discount,days,prep,cutoff,active,restricted,workspace_id) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(cid,name,service,'Brasil',0,99999999,1000,250,base,1.2,3,.0015,0,days,1,16,1,'[]',u.workspace_id||null),
 db.prepare('INSERT INTO coverage VALUES(?,?,?,?,?)').bind(id(),cid,0,99999999,'Brasil'),
 db.prepare('INSERT INTO tariff_rules VALUES(?,?,?,?)').bind(id(),cid,1000,1)
 ]);await audit(db,u,'carrier.create',cid);return {id:cid};}
 if(path==='/tariff'&&r.method==='POST'){
 allowed(['owner','admin']);const cid=str(b.carrier_id),weight=Number(b.max_weight),mult=Number(b.multiplier);if(!await one(db,'SELECT id FROM carriers WHERE id=? AND workspace_id IS ?',cid,u.workspace_id||null)||!Number.isFinite(weight)||weight<=0||weight>100000||!Number.isFinite(mult)||mult<=0||mult>100)fail(400,'Faixa tarifária inválida.');
 await db.batch([db.prepare('INSERT INTO tariff_rules VALUES(?,?,?,?)').bind(id(),cid,weight,mult),db.prepare("UPDATE carriers SET updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(cid)]);await audit(db,u,'tariff.create',cid);return {ok:true};}
 if(path==='/coverage'&&r.method==='POST'){
 allowed(['owner','admin']);const cid=str(b.carrier_id),min=Number(b.min_zip),max=Number(b.max_zip);if(!await one(db,'SELECT id FROM carriers WHERE id=? AND workspace_id IS ?',cid,u.workspace_id||null)||!Number.isInteger(min)||!Number.isInteger(max)||min<0||max>99999999||min>max)fail(400,'Faixa de CEP inválida.');
 await db.batch([db.prepare('INSERT INTO coverage VALUES(?,?,?,?,?)').bind(id(),cid,min,max,str(b.region)||'Brasil'),db.prepare("UPDATE carriers SET updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(cid)]);await audit(db,u,'coverage.create',cid);return {ok:true};}
 if(path==='/holiday'&&r.method==='POST'){allowed(['owner','admin']);let date=str(b.date),name=str(b.name);if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!name)fail(400,'Feriado inválido.');if(u.workspace_id)await run(db,'INSERT OR REPLACE INTO workspace_holidays VALUES(?,?,?)',u.workspace_id,date,name);else await run(db,'INSERT OR REPLACE INTO holidays VALUES(?,?)',date,name);pricingCache=null;await audit(db,u,'holiday.update',date);return {ok:true};}
 if(path==='/incidents'&&r.method==='POST'){allowed(['owner','admin','operations']);let title=str(b.title);if(!title)fail(400,'Título obrigatório.');await run(db,'INSERT INTO incidents(id,title,status,detail,workspace_id) VALUES(?,?,?,?,?)',id(),title,str(b.status)||'investigando',str(b.detail,500),u.workspace_id||null);return {ok:true};}
 fail(404,'Operação não encontrada.');
}
// Operational quotes use the signed-in workspace and remain separate from API consumption.
async function quoteWorkspace(db,u,r,url,env){
 if(!['owner','admin','operations','manager','developer'].includes(u.role))fail(403,'Permissão insuficiente.');
 const path=url.pathname, w=scope(u,'q.');
 const verifyCompany=async cid=>{
  if(cid===u.company_id&&await one(db,"SELECT id FROM companies WHERE id=? AND status='active'",cid))return cid;
  if(globalRoles.includes(u.role)&&u.is_demo&&await one(db,"SELECT id FROM companies WHERE id=? AND is_demo=1 AND status='active' AND workspace_id IS ?",cid,u.workspace_id||null))return cid;
  fail(403,'Empresa fora do seu acesso.');
 };
 if(path==='/workspace/quotes'&&r.method==='GET'){
  const p=url.searchParams,source=p.get('source')||'',status=p.get('status')||'',term=str(p.get('q'),100);
  if(!['','operacional','api'].includes(source)||!['','aberta','selecionada','cancelada','calculada','sem_cobertura'].includes(status))fail(400,'Filtro inválido.');
  const limit=25,offset=(Math.min(10000,Math.max(1,Math.floor(Number(p.get('page'))||1)))-1)*limit;
  const cte=`WITH entries AS (
   SELECT q.id,q.company_id,q.input,q.result,q.status,q.selected_carrier,q.created_at,q.expires_at,'operacional' AS source,c.name AS company_name,u.name AS origin_name
   FROM operator_quotes q JOIN companies c ON c.id=q.company_id JOIN users u ON u.id=q.created_by WHERE ${w.sql}
   UNION ALL
   SELECT q.id,q.company_id,q.input,q.result,'calculada',NULL,q.created_at,0,'api',c.name,COALESCE(a.name,'Aplicação')
   FROM quotes q JOIN companies c ON c.id=q.company_id LEFT JOIN apps a ON a.id=q.app_id WHERE ${w.sql}
  ) `;
  const filter=" WHERE (?='' OR source=?) AND (?='' OR status=?) AND (?='' OR lower(id||' '||company_name||' '||origin_name||' '||json_extract(input,'$.origin_zipcode')||' '||json_extract(input,'$.destination_zipcode')) LIKE ?)";
  const args=[...w.p,...w.p,source,source,status,status,term.toLowerCase(),'%'+term.toLowerCase().replace(/[%_]/g,'')+'%'];
  const [rows,counts]=await Promise.all([
   all(db,cte+'SELECT * FROM entries'+filter+' ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?',...args,limit,offset),
   all(db,cte+'SELECT status,COUNT(*) AS n FROM entries'+filter+' GROUP BY status',...args)
  ]);
  return {items:rows.map(q=>({...q,input:JSON.parse(q.input),result:JSON.parse(q.result)})),counts,page:offset/limit+1,limit,total:counts.reduce((n,c)=>n+c.n,0)};
 }
 if(path==='/workspace/quotes'&&r.method==='POST'){
  const b=await read(r),cid=await verifyCompany(str(b.company_id)||u.company_id);
  let input;try{input=validate(b.input);}catch(e){fail(400,e.message);}
  const services=await cachedCompute([input],await pricing(db,u.workspace_id||null),env);const options=services[0];
  const qid=id(),expires=Date.now()+15*60000,status=options.length?'aberta':'sem_cobertura';
  const result={quote_id:qid,currency:'BRL',services:options};
  await db.batch([
   db.prepare('INSERT INTO operator_quotes(id,company_id,created_by,input,result,status,expires_at) VALUES(?,?,?,?,?,?,?)').bind(qid,cid,u.id,JSON.stringify(input),JSON.stringify(result),status,expires),
   db.prepare('INSERT INTO audit(id,company_id,actor,action,detail) VALUES(?,?,?,?,?)').bind(id(),cid,u.email,'quote.create',qid)
  ]);
  return {id:qid,status,result,expires_at:expires};
 }
 const match=path.match(/^\/workspace\/quotes\/([a-zA-Z0-9-]+)\/(select|cancel)$/);
 if(match&&r.method==='POST'){
  const b=await read(r),q=await one(db,'SELECT q.* FROM operator_quotes q WHERE q.id=? AND '+w.sql,match[1],...w.p);
  if(!q)fail(404,'Cotação não encontrada.');
  if(q.status!=='aberta')fail(409,'Esta cotação já foi encerrada.');
  const action=match[2],carrier=action==='select'?str(b.carrier_id):null;
  if(action==='select'){
   if(q.expires_at<=Date.now())fail(409,'Cotação expirada. Faça um novo cálculo.');
   if(!JSON.parse(q.result).services.some(s=>s.carrier_id===carrier))fail(400,'Transportadora inválida.');
  }
  const status=action==='select'?'selecionada':'cancelada';
  const changed=await run(db,"UPDATE operator_quotes SET status=?,selected_carrier=?,updated_at=CURRENT_TIMESTAMP WHERE id=? AND status='aberta'",status,carrier,q.id);
  if(!changed.meta?.changes&&!changed.changes)fail(409,'Cotação já alterada.');
  await audit(db,u,'quote.'+action,q.id,q.company_id);return {ok:true,status};
 }
 fail(404,'Rota não encontrada.');
}
async function commercial(db,r,url,keyId=null,ctx=null,env=null){
 const start=Date.now(), path=url.pathname, rid=id();let k,units=0,status=200,output;
 try{
 k=await apiKey(db,r,keyId);const name=path.replace('/v1/',''), required=name.startsWith('quotes')?'quotes':name;
 if(['quotes','prices','deadlines'].includes(required)&&(!JSON.parse(k.services).includes(required)||!JSON.parse(k.app_services).includes(required)))fail(403,'Serviço não autorizado.');
 if(r.method==='GET'){
 if(name==='usage'||name==='limits'){let u=await one(db,'SELECT COALESCE(SUM(units),0) AS consumed FROM usage_events WHERE company_id=? AND period=?',k.company_id,k.period);output={...u,limit:k.quota+k.quota_extra,remaining:k.quota+k.quota_extra-u.consumed,rpm:k.rpm};}
 else if(name==='carriers'||name==='services'||name==='coverage'){let page=Math.max(1,Number(url.searchParams.get('page'))||1),limit=Math.min(100,Math.max(1,Number(url.searchParams.get('limit'))||20));output=name==='services'?{data:modalities}: {data:await all(db,name==='coverage'?'SELECT t.* FROM coverage t JOIN carriers c ON c.id=t.carrier_id WHERE c.workspace_id IS ? ORDER BY t.id LIMIT ? OFFSET ?':'SELECT * FROM carriers WHERE active=1 AND workspace_id IS ? ORDER BY name LIMIT ? OFFSET ?',k.workspace_id||null,limit,(page-1)*limit),page,limit};}
 else if(name.startsWith('jobs/')){let j=await one(db,'SELECT id,status,result FROM jobs WHERE id=? AND company_id=? AND app_id=?',name.slice(5),k.company_id,k.app_id);if(!j)fail(404,'Processamento não encontrado.');output={id:j.id,status:j.status,result:j.result?JSON.parse(j.result):null};}
 else if(name==='status')output={status:'operational',services:['gateway','prices','deadlines']};
 else if(name.startsWith('quotes/')){let q=await one(db,'SELECT result FROM quotes WHERE id=? AND company_id=?',name.slice(7),k.company_id);if(!q)fail(404,'Cotação não encontrada.');output=JSON.parse(q.result);}
 else fail(404,'Endpoint desconhecido.');
 }else if(r.method==='POST'&&['quotes','prices','deadlines','quotes/batch'].includes(name)){
 const body=await read(r), inputs=name==='quotes/batch'?body.items:[body];if(!Array.isArray(inputs)||!inputs.length||inputs.length>50)fail(400,'Envie de 1 a 50 consultas.');
 if(name==='quotes/batch'&&r.headers.get('Prefer')==='respond-async'&&ctx){
 const normalized=inputs.map(validate);const idem=str(r.headers.get('Idempotency-Key'),128)||null,fp=await hash(JSON.stringify(body));let job=idem?await one(db,'SELECT id,fingerprint,status FROM jobs WHERE company_id=? AND app_id=? AND idem=?',k.company_id,k.app_id,idem):null;
 if(job&&job.fingerprint!==fp)fail(409,'Chave de idempotência usada com outros dados.');
 if(!job){const jid=id();try{await run(db,'INSERT INTO jobs(id,company_id,app_id,key_id,idem,fingerprint,payload,status,updated) VALUES(?,?,?,?,?,?,?,?,?)',jid,k.company_id,k.app_id,k.id,idem,fp,JSON.stringify({items:normalized}),'pending',Date.now());job={id:jid,status:'pending'};}catch(e){if(!idem)throw e;job=await one(db,'SELECT id,fingerprint,status FROM jobs WHERE company_id=? AND app_id=? AND idem=?',k.company_id,k.app_id,idem);if(!job||job.fingerprint!==fp)fail(409,'Conflito de idempotência.');}}
 ctx.waitUntil(processJob(db,job.id,env));status=202;return json({job_id:job.id,status:job.status,location:'/v1/jobs/'+job.id},202);
 }
 const normalized=inputs.map(validate), idem=str(r.headers.get('Idempotency-Key'),128)||null, fingerprint=await hash(JSON.stringify(body));
 if(idem){let prev=await one(db,'SELECT fingerprint,response FROM usage_events WHERE company_id=? AND app_id=? AND idem=?',k.company_id,k.app_id,idem);if(prev){if(prev.fingerprint!==fingerprint)fail(409,'Chave de idempotência usada com outros dados.');return json(JSON.parse(prev.response));}}
 if(r.headers.get('X-Meridra-Signature')){const sig=r.headers.get('X-Meridra-Signature'),stamp=r.headers.get('X-Meridra-Timestamp')||'';if(Math.abs(Date.now()/1000-Number(stamp))>300)fail(401,'Assinatura expirada.');const raw=r.headers.get('X-API-Key')||r.headers.get('Authorization')?.replace(/^Bearer /,'')||'';const key=await crypto.subtle.importKey('raw',enc.encode(await hash(raw)),{name:'HMAC',hash:'SHA-256'},false,['verify']);if(!/^[a-f0-9]{64}$/.test(sig))fail(401,'Assinatura inválida.');if(!await crypto.subtle.verify('HMAC',key,Uint8Array.from(sig.match(/../g),v=>parseInt(v,16)),enc.encode(stamp+'.'+JSON.stringify(body))))fail(401,'Assinatura inválida.');}
 const config=await pricing(db,k.workspace_id||null);
 const calculated=await cachedCompute(normalized,config,env);const results=calculated.map(services=>{if(!services.length)fail(422,'Sem cobertura ou fora dos limites de transporte.');if(name==='prices')services=services.map(({carrier,service,price,breakdown})=>({carrier,service,price,breakdown}));if(name==='deadlines')services=services.map(({carrier,service,delivery_days,pickup_date,delivery_date})=>({carrier,service,delivery_days,pickup_date,delivery_date}));return {quote_id:id(),currency:'BRL',services};});
 units=results.length;output=name==='quotes/batch'?{quotes:results}:results[0];output.request_id=rid;output.usage={consumed:units,remaining:k.quota+k.quota_extra-units-(await one(db,'SELECT COALESCE(SUM(units),0) AS n FROM usage_events WHERE company_id=? AND period=?',k.company_id,k.period)).n};
 const statements=[db.prepare('INSERT INTO usage_events(id,company_id,app_id,key_id,period,endpoint,units,idem,fingerprint,response,created) VALUES(?,?,?,?,?,?,?,?,?,?,?)').bind(id(),k.company_id,k.app_id,k.id,k.period,path,units,idem,fingerprint,JSON.stringify(output),Math.floor(Date.now()/1000))];
 results.forEach((q,i)=>statements.push(db.prepare('INSERT INTO quotes(id,company_id,app_id,input,result) VALUES(?,?,?,?,?)').bind(q.quote_id,k.company_id,k.app_id,JSON.stringify(normalized[i]),JSON.stringify(q))));
 statements.push(db.prepare('UPDATE api_keys SET last_used=CURRENT_TIMESTAMP WHERE id=?').bind(k.id));
 try{await db.batch(statements)}catch(e){if(idem){let prev=await one(db,'SELECT fingerprint,response FROM usage_events WHERE company_id=? AND app_id=? AND idem=?',k.company_id,k.app_id,idem);if(prev&&prev.fingerprint===fingerprint)return json(JSON.parse(prev.response));}if(String(e).includes('quota_exceeded')||String(e).includes('rate_exceeded'))fail(429,'Franquia ou limite por minuto excedido.');if(String(e).includes('access_blocked'))fail(403,'Acesso bloqueado.');throw e;}
 }else fail(404,'Endpoint desconhecido.');
 if(units){const used=await one(db,'SELECT COALESCE(SUM(units),0) AS n FROM usage_events WHERE company_id=? AND period=?',k.company_id,k.period);output.usage.remaining=k.quota+k.quota_extra-used.n;} return json(output);
 }catch(e){status=e.status||400;units=0;return json({error:e.status?e.message:'Dados inválidos ou serviço indisponível.',request_id:rid},status);}
 finally{try{if(k)await run(db,'INSERT INTO request_logs VALUES(?,?,?,?,?,?,?,?,?,?,?)',rid,k?.company_id??null,k?.app_id??null,k?.prefix??null,path,r.method,status,Date.now()-start,units,'gateway',Math.floor(Date.now()/1000));}catch{}}
}
async function processJob(db,jid,env){
 const now=Date.now(),job=await one(db,"UPDATE jobs SET status='processing',attempts=attempts+1,updated=? WHERE id=? AND (status='pending' OR (status='processing' AND updated<?)) AND attempts<3 RETURNING *",now,jid,now-120000);
 if(!job)return;
 try{
 const r=new Request('https://internal.test/v1/quotes/batch',{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':job.id},body:job.payload});
 const response=await commercial(db,r,new URL(r.url),job.key_id,null,env);const result=await response.json();
 await run(db,'UPDATE jobs SET status=?,result=?,updated=? WHERE id=?',response.ok?'completed':'failed',JSON.stringify({http_status:response.status,body:result}),Date.now(),jid);
 }catch{await run(db,'UPDATE jobs SET status=?,updated=? WHERE id=?',job.attempts<3?'pending':'failed',Date.now(),jid);}
}
export default {async fetch(r,env,ctx){
 const origin=r.headers.get('Origin'), allowed=(env.ALLOWED_ORIGINS||'').split(',').filter(Boolean),cors=origin&&allowed.includes(origin)?{'Access-Control-Allow-Origin':origin,'Vary':'Origin','Access-Control-Allow-Headers':'Authorization,Content-Type,X-API-Key,Idempotency-Key,X-Meridra-Signature,X-Meridra-Timestamp,Prefer','Access-Control-Allow-Methods':'GET,POST,OPTIONS'}:{};
 if(origin&&!allowed.includes(origin))return json({error:'Origem não autorizada.'},403);
 if(r.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 let res;try{const url=new URL(r.url),p=url.pathname,db=env.DB;
 if(p.startsWith('/v1/'))res=await commercial(db,r,url,null,ctx,env);
 else if(p==='/public/quote'&&r.method==='POST'){const key=await hash('publicquote|'+(r.headers.get('CF-Connecting-IP')||'local')),now=Math.floor(Date.now()/1000);const rate=await one(db,'INSERT INTO auth_attempts(identity,count,reset) VALUES(?,1,?) ON CONFLICT(identity) DO UPDATE SET count=CASE WHEN reset<=? THEN 1 ELSE count+1 END,reset=CASE WHEN reset<=? THEN excluded.reset ELSE reset END RETURNING count',key,now+60,now,now);if(rate.count>20)fail(429,'Limite de simulações atingido.');let b=validate(await read(r));let c=await pricing(db);res=json({services:await compute(b,c,env),simulation:true});}
 else if(p==='/public'&&r.method==='GET')res=json(await publicData(db));
 else if(p==='/health')res=json({status:'ok',database:!!await one(db,'SELECT 1 AS ok')});
 else if(p==='/auth/login'&&r.method==='POST'){
  const b=await read(r),email=str(b.email).toLowerCase();
  if(env.PUBLIC_DEMO==='1'&&email.endsWith('@meridra.demo'))res=json(await demoLogin(db,r,b));
  else {if(env.PUBLIC_DEMO==='1'&&email.endsWith('@demo.invalid'))fail(401,'Credenciais inválidas.');res=json(await login(db,r,b));}
 }
 else if(p==='/auth/signup'&&r.method==='POST'){await publicLimit(db,r,'signup',5);res=json(await signup(db,await read(r)));}
 else if(p==='/contact'&&r.method==='POST'){await publicLimit(db,r,'contact',10);let b=await read(r);if(!str(b.name)||!str(b.email).includes('@')||!str(b.message,1000))fail(400,'Preencha os campos.');await run(db,'INSERT INTO contacts(id,name,email,message) VALUES(?,?,?,?)',id(),str(b.name),str(b.email),str(b.message,1000));res=json({ok:true});}
 else{const u=await session(db,r);if(p==='/auth/logout'){await run(db,'DELETE FROM sessions WHERE token_hash=?',await hash((r.headers.get('Authorization')||'').replace(/^Bearer /,'')));res=json({ok:true});}
 else if(p.startsWith('/workspace/quotes'))res=json(await quoteWorkspace(db,u,r,url,env));
 else if(p==='/dashboard')res=json(await listDashboard(db,u));
 else if(p==='/sandbox'&&r.method==='POST'){if(!['owner','admin','manager','developer'].includes(u.role))fail(403,'Permissão insuficiente.');let b=await read(r);const cases={'sucesso':200,'sem cobertura':422,'peso excedido':422,'dimensões inválidas':400,'transportadora indisponível':503,'serviço indisponível':503,'latência elevada':200,'credencial inválida':401,'credencial revogada':401,'assinatura suspensa':403,'franquia esgotada':429,'renovação':200};if(!Object.hasOwn(cases,b.scenario))fail(400,'Cenário inválido.');res=json({simulation:true,scenario:b.scenario,status:cases[b.scenario],message:'Cenário simulado sem consumo de franquia.'});}
 else if(p.startsWith('/manage/')&&r.method==='POST')res=json(await management(db,u,r,p.slice(7),await read(r)));
 else fail(404,'Rota não encontrada.');}
 }catch(e){res=json({error:e.status?e.message:'Não foi possível concluir a operação.'},e.status||400);}
 for(const [k,v] of Object.entries(cors))res.headers.set(k,v);return res;
},async scheduled(event,env,ctx){
 const jobs=await all(env.DB,"SELECT id FROM jobs WHERE status='pending' OR (status='processing' AND updated<?) ORDER BY updated LIMIT 10",Date.now()-120000);
 for(const j of jobs)await processJob(env.DB,j.id,env);
}};
