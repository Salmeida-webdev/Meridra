import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
const engine=readFileSync('src/engine.js','utf8').replaceAll('export ','');
mkdirSync('.build',{recursive:true});
for(const name of ['worker','prices','deadlines']){
 const source=readFileSync('src/'+name+'.js','utf8').replace(/import \{[^}]+\} from '.\/engine.js';/,'');
 writeFileSync('.build/'+name+'.js',engine+'\n'+source);
}
const statements=name=>readFileSync('db/'+name+'.sql','utf8').trim().split('\n-- @statement\n');
const schema=[...statements('schema'),...statements('queue'),...statements('operator-quotes'),...statements('tenancy'),...statements('analytics').slice(0,3)];
const gateway=readFileSync('.build/worker.js','utf8').replace('export default {','const gateway = {');
writeFileSync('.build/public-gateway.js',gateway+'\nconst MERIDRA_SCHEMA='+JSON.stringify(schema)+';\n'+readFileSync('src/durable.js','utf8'));
