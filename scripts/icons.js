import {writeFileSync,mkdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const paths={
 route:'<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h7a4 4 0 0 0 0-8h-5a3 3 0 0 1 0-6h6"/>',
 code:'<path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16"/>',
 layers:'<path d="m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5m-18 5 9 5 9-5"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3"/>',
 box:'<path d="m12 3 9 5v9l-9 5-9-5V8l9-5Zm-9 5 9 5 9-5m-9 5v9M7 5.8l9 5"/>',
 shield:'<path d="m12 3 8 3v6c0 5-5 8-8 10-3-2-8-5-8-10V6l8-3Z"/><path d="m8 12 3 3 5-6"/>',
 chart:'<path d="M3 20h18M6 16v-5m6 5V5m6 11V8"/>',
 key:'<circle cx="8" cy="9" r="5"/><path d="m12 13 8 8m-3-5 3-3m-1 6 3-3"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-7 16-7 16 0"/>',
 activity:'<path d="M2 12h5l3-8 4 16 3-8h5"/>',
 grid:'<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
 building:'<path d="M4 21V5l9-3v19m0-14h7v14M2 21h20M7 8h2m-2 4h2m-2 4h2m7-5h2m-2 4h2"/>',
 file:'<path d="M5 3h9l5 5v13H5zM14 3v6h5M8 13h8m-8 4h6"/>',
 flask:'<path d="M9 3h6m-5 0v7L4 20h16l-6-10V3M7 15h10"/>'
};
mkdirSync('dist/assets/icons',{recursive:true});
for(const [name,p] of Object.entries(paths)){let svg='<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 24 24"><g fill="none" stroke="#123D46" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">'+p+'</g></svg>';let tmp='/tmp/meridra-icon-'+name+'.svg';writeFileSync(tmp,svg);execFileSync('inkscape',[tmp,'--export-filename=dist/assets/icons/'+name+'.png']);}
