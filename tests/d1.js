import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
export function fixture(){
 const sqlite=new DatabaseSync(':memory:');sqlite.exec(readFileSync('db/schema.sql','utf8'));sqlite.exec(readFileSync('db/queue.sql','utf8'));for(const sql of readFileSync('db/seed.sql','utf8').trim().split('\n-- @statement\n'))sqlite.exec(sql);sqlite.exec(readFileSync('db/analytics.sql','utf8'));sqlite.exec(readFileSync('db/operator-quotes.sql','utf8'));sqlite.exec(readFileSync('db/tenancy.sql','utf8'));
 const wrap=(sql,p=[])=>({bind(...v){return wrap(sql,v)},async first(){return sqlite.prepare(sql).get(...p)??null},async all(){return {results:sqlite.prepare(sql).all(...p)}},async run(){return sqlite.prepare(sql).run(...p)},execute(){return sqlite.prepare(sql).run(...p)}});
 return {sqlite,prepare:wrap,async batch(stmts){sqlite.exec('BEGIN IMMEDIATE');try{const result=stmts.map(s=>s.execute());sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}}};
}
