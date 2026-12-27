import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
const engine=readFileSync('src/engine.js','utf8').replaceAll('export ','');
mkdirSync('.build',{recursive:true});
for(const name of ['worker','prices','deadlines']){
 const source=readFileSync('src/'+name+'.js','utf8').replace(/import \{[^}]+\} from '.\/engine.js';/,'');
 writeFileSync('.build/'+name+'.js',engine+'\n'+source);
}
