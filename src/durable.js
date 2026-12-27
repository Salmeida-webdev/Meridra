// This module is appended to the public Worker bundle by scripts/bundle.js.
// Each public deployment uses a SQLite-backed Durable Object for live writes.
// D1 supplies the immutable demonstration catalog during initialization.
function sqliteAdapter(storage){
 const sql=storage.sql;
 const prepare=(query,params=[])=>{
  const execute=()=>{
   const cursor=sql.exec(query,...params),results=cursor.toArray();
   return {success:true,results,meta:{changes:cursor.rowsWritten}};
  };
  return {bind(...p){return prepare(query,p);},async first(){return execute().results[0]??null;},
   async all(){return execute();},async run(){return execute();},execute};
 };
 return {prepare,async batch(statements){return storage.transactionSync(()=>statements.map(s=>s.execute()));}};
}
export class MeridraStore {
 constructor(ctx,env){
  this.ctx=ctx;this.env=env;
  ctx.blockConcurrencyWhile(async()=>{
   const sql=ctx.storage.sql;
   sql.exec('CREATE TABLE IF NOT EXISTS meridra_meta (version INTEGER PRIMARY KEY)');
   if(sql.exec('SELECT version FROM meridra_meta WHERE version=1').toArray().length)return;
   const filters={
    plans:'',companies:" WHERE id IN ('co-0','co-1','co-2','co-3','co-4')",
    users:" WHERE email IN ('owner@meridra.demo','admin@meridra.demo','operations@meridra.demo','manager@meridra.demo','developer@meridra.demo','finance@meridra.demo')",
    subscriptions:" WHERE company_id IN ('co-0','co-1','co-2','co-3','co-4')",
    apps:" WHERE company_id IN ('co-0','co-1','co-2','co-3','co-4')",
    invoices:" WHERE company_id IN ('co-0','co-1','co-2','co-3','co-4')",
    carriers:' WHERE workspace_id IS NULL',coverage:" WHERE carrier_id IN (SELECT id FROM carriers WHERE workspace_id IS NULL)",
    tariff_rules:" WHERE carrier_id IN (SELECT id FROM carriers WHERE workspace_id IS NULL)",
    holidays:'',incidents:' WHERE workspace_id IS NULL',
    history_monthly:" WHERE company_id IN ('co-0','co-1','co-2','co-3','co-4')",
    history_carriers:" WHERE company_id IN ('co-0','co-1','co-2','co-3','co-4')",
    history_regions:" WHERE company_id IN ('co-0','co-1','co-2','co-3','co-4')"
   };
   const tables=await Promise.all(Object.entries(filters).map(async([name,where])=>{
    const result=await env.DB.prepare('SELECT * FROM '+name+where).all();return [name,result.results];
   }));
   ctx.storage.transactionSync(()=>{
    for(const stmt of MERIDRA_SCHEMA)sql.exec(stmt);
    for(const [table,rows] of tables)for(const row of rows){
     const cols=Object.keys(row);sql.exec('INSERT INTO '+table+' ('+cols.join(',')+') VALUES ('+cols.map(()=>'?').join(',')+')',...cols.map(c=>row[c]));
    }
    sql.exec('INSERT INTO meridra_meta(version) VALUES(1)');
   });
  });
 }
 async fetch(request){
  const env={DB:sqliteAdapter(this.ctx.storage),PUBLIC_DEMO:'1',ALLOWED_ORIGINS:this.env.ALLOWED_ORIGINS,PRICES:this.env.PRICES,DEADLINES:this.env.DEADLINES};
  if(new URL(request.url).pathname==='/_internal/scheduled'){
   await gateway.scheduled({},env,this.ctx);return new Response('ok');
  }
  return gateway.fetch(request,env,this.ctx);
 }
}
export default {
 async fetch(request,env){
  if(new URL(request.url).pathname.startsWith('/_internal/'))return new Response('Not found',{status:404});
  return env.STORE.get(env.STORE.idFromName('meridra-public-v1')).fetch(request);
 },
 async scheduled(event,env,ctx){
  ctx.waitUntil(env.STORE.get(env.STORE.idFromName('meridra-public-v1')).fetch('https://internal/_internal/scheduled'));
 }
};
