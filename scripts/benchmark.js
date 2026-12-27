import {DatabaseSync} from 'node:sqlite';
import {readFileSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {calculate} from '../src/engine.js';
const db=new DatabaseSync(':memory:');db.exec(readFileSync('db/schema.sql','utf8'));for(const sql of readFileSync('db/seed.sql','utf8').trim().split('\n-- @statement\n'))db.exec(sql);
const carriers=db.prepare('SELECT * FROM carriers').all(),rules=db.prepare('SELECT * FROM tariff_rules').all(),coverage=db.prepare('SELECT * FROM coverage').all(),holidays=new Set(db.prepare('SELECT date FROM holidays').all().map(x=>x.date));
const input={origin_zipcode:'58000000',destination_zipcode:'50000000',weight:2.5,height:15,width:20,length:30,volumes:1,declared_value:350};
const results=[];
for(const volume of [100,1000,5000,10000]){
 const times=[],cpu=process.cpuUsage(),start=performance.now();let failures=0;
 for(let i=0;i<volume;i++){const t=performance.now();try{if(!calculate(input,carriers,new Date('2026-12-28T12:00:00Z'),holidays,rules,coverage).length)failures++;}catch{failures++;}times.push(performance.now()-t);}
 const elapsed=performance.now()-start,used=process.cpuUsage(cpu);times.sort((a,b)=>a-b);const pct=p=>Number(times[Math.ceil(p*times.length)-1].toFixed(3));
 results.push({volume,elapsed_ms:Number(elapsed.toFixed(2)),quotes_per_second:Math.round(volume/(elapsed/1000)),p50_ms:pct(.5),p95_ms:pct(.95),p99_ms:pct(.99),failures,cpu_ms:Math.round((used.user+used.system)/1000),rss_mb:Math.round(process.memoryUsage().rss/1048576)});
}
const report={date:new Date().toISOString(),runtime:process.version,platform:process.platform,scope:'Motor local em memória, execução sequencial, dados SQLite carregados previamente. Sem HTTP, Cloudflare ou serviços externos.',results};
writeFileSync('docs/performance.json',JSON.stringify(report,null,2));
writeFileSync('docs/desempenho.md','# Relatório de desempenho local\n\nData UTC: '+report.date+'\n\n'+report.scope+'\n\n| Consultas | Tempo (ms) | Consultas/s | P50 (ms) | P95 (ms) | P99 (ms) | Falhas | CPU (ms) | RSS (MB) |\n|---:|---:|---:|---:|---:|---:|---:|---:|---:|\n'+results.map(r=>'| '+Object.values(r).join(' | ')+' |').join('\n')+'\n\nRuntime '+report.runtime+' / '+report.platform+'. RSS é a memória residente do processo no fim de cada cenário. Os resultados não garantem capacidade de produção. O teste não mede rede, D1, limites de Workers ou concorrência distribuída. O teste de concorrência do gateway é executado separadamente em tests/gateway.test.js.\n');
console.log(JSON.stringify(report,null,2));db.close();
