import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import worker from '../src/worker.js';
import prices from '../src/prices.js';
import deadlines from '../src/deadlines.js';
import {fixture} from '../tests/d1.js';
const db=fixture(),root=resolve('dist'),port=Number(process.argv.includes('--port')?process.argv[process.argv.indexOf('--port')+1]:process.env.PORT||4173);
const env={DB:db,PUBLIC_DEMO:process.env.PUBLIC_DEMO||"",ALLOWED_ORIGINS:[...new Set([port,4173].flatMap(p=>['http://localhost:'+p,'http://127.0.0.1:'+p]))].join(','),PRICES:prices,DEADLINES:deadlines};
const mime={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp'};
createServer(async(req,res)=>{try{
 const url=new URL(req.url,'http://localhost:'+port);
 if(url.pathname.startsWith('/api/')){const chunks=[];for await(const c of req)chunks.push(c);const request=new Request('http://localhost:'+port+url.pathname.slice(4)+url.search,{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});const r=await worker.fetch(request,env,{waitUntil:p=>p.catch(console.error)});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));return;}
 const path=resolve(root,'.'+(url.pathname==='/'?'/index.html':url.pathname));if(!path.startsWith(root+'/'))throw Error('path');const b=await readFile(path);res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream'});res.end(b);
 }catch{res.writeHead(404);res.end('Not found');}
}).listen(port,'127.0.0.1',()=>console.log('Meridra local em http://localhost:'+port));
