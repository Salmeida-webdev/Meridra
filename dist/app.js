const API=['localhost','127.0.0.1'].includes(location.hostname)?'/api':'https://meridra-public-gateway.lmxsds.workers.dev';
const $=s=>document.querySelector(s), app=$('#app'), overlay=$('#overlay');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=v=>Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const num=v=>Number(v||0).toLocaleString('pt-BR');
const dt=v=>v?new Date(v).toLocaleString('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Sao_Paulo'}):'—';
const brand=(light=false)=>'<span class="brand '+(light?'light':'')+'"><img src="/assets/brand'+(light?'-light':'')+'.webp" alt="Meridra" width="260" height="52"></span>';
const ico=n=>'<img alt="" src="/assets/icons/'+esc(n)+'.png">';
const icon=n=>'<span class="iconbox">'+ico(n)+'</span>';
const btn=(label,action,cls='',extra='')=>'<button type="button" class="btn '+cls+'" data-action="'+action+'" '+extra+'>'+label+'</button>';
const field=(label,name,type='text',value='',extra='',full=false)=>'<label class="field '+(full?'full':'')+'">'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>';
const select=(label,name,opts,full=false)=>'<label class="field '+(full?'full':'')+'">'+label+'<select name="'+name+'">'+opts.map(([v,t])=>'<option value="'+esc(v)+'">'+esc(t)+'</option>').join('')+'</select></label>';
const roles=[['owner','Proprietário'],['admin','Administrador'],['operations','Operações'],['manager','Gestor da empresa'],['developer','Desenvolvedor'],['finance','Financeiro']];
let token=sessionStorage.getItem('meridra-session')||'', user=null, data=null, page='overview', publicData=null, playKey='', lastResponse=null, lastQuote=null;
const sample={origin_zipcode:'58000000',destination_zipcode:'50000000',weight:2.5,height:15,width:20,length:30,volumes:1,declared_value:350};
async function api(path,body,opts={}){
 const publicPath=path.startsWith('/public')||path.startsWith('/auth/login')||path.startsWith('/auth/signup')||path==='/contact';
 const headers={...(body===undefined?{}:{'Content-Type':'application/json'}),...(!publicPath&&token?{Authorization:'Bearer '+token}:{}),...(opts.headers||{})};
 let r;try{r=await fetch(API+path,{method:body===undefined?'GET':'POST',headers,signal:AbortSignal.timeout(18000),...(body===undefined?{}:{body:JSON.stringify(body)})});}catch{throw Error('Não foi possível conectar ao serviço. Tente novamente.');}
 const out=await r.json();if(!r.ok)throw Object.assign(Error(out.error||'Falha na operação.'),{status:r.status});return out;
}
let toastTimer;
function toast(t){const el=$('#toast');el.textContent=t;el.style.display='block';clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.style.display='none',4200);}
function modal(title,body){overlay.innerHTML='<div class="modal-bg"><section role="dialog" aria-modal="true" aria-label="'+esc(title)+'" class="modal"><div class="between"><h2>'+esc(title)+'</h2><button class="close" data-action="close" aria-label="Fechar">×</button></div>'+body+'</section></div>';setTimeout(()=>overlay.querySelector('input,select,button')?.focus(),30);}
function close(){overlay.innerHTML='';}
function footer(){return '<footer class="footer"><div class="wrap between"><div>'+brand(true)+'<div class="demo-label">DEMO</div></div><small>Desenvolvido por LMX Soluções Digitais/Segundo Almeida</small></div></footer>';}
function quoteFields(){return '<div class="form-grid">'+field('CEP de origem','origin_zipcode','text',sample.origin_zipcode,'pattern="[0-9]{8}" maxlength="8" required')+field('CEP de destino','destination_zipcode','text',sample.destination_zipcode,'pattern="[0-9]{8}" maxlength="8" required')+field('Peso (kg)','weight','number',sample.weight,'step="any" min="0.01" required')+field('Volumes','volumes','number',1,'min="1" max="100" required')+field('Altura (cm)','height','number',sample.height,'step="any" min="0.01" required')+field('Largura (cm)','width','number',sample.width,'step="any" min="0.01" required')+field('Comprimento (cm)','length','number',sample.length,'step="any" min="0.01" required')+field('Valor declarado (R$)','declared_value','number',350,'step="0.01" min="0" required')+select('Modalidade','service',[['','Todas as modalidades'],...['Econômica','Convencional','Expressa','Mesmo dia','Agendada','Carga fracionada'].map(x=>[x,x])],true)+select('Mercadoria','goods',[['geral','Geral'],['perigosa','Perigosa'],['frágil','Frágil'],['perecível','Perecível']],true)+'</div>';}
function quoteInput(f){let x=Object.fromEntries(new FormData(f));for(const k of ['weight','height','width','length','volumes','declared_value'])x[k]=Number(x[k]);return x;}
function results(services){if(!services?.length)return '<div class="empty">Nenhuma opção disponível para estes dados.</div>';return '<div class="toolbar"><label>Ordenar <select id="sort-results"><option value="price">Menor preço</option><option value="delivery_days">Menor prazo</option></select></label></div><div class="result-list" id="quote-results">'+services.map((s,i)=>'<button class="result" data-action="quote-detail" data-index="'+i+'"><div class="result-head"><strong>'+esc(s.carrier)+'</strong><span class="price">'+money(s.price)+'</span></div><div class="between"><small>'+esc(s.service)+' · '+s.delivery_days+' dias úteis</small>'+(i===0?'<span class="tag">Menor preço</span>':'')+'</div></button>').join('')+'</div>';}
function landing(){
 user=null;data=null;page='overview';
 const feature=(photo,number,title,desc,target)=>'<article class="feature"><div class="feature-media"><img alt="" loading="lazy" decoding="async" src="/assets/'+photo+'.webp"><span>'+number+'</span></div><div class="feature-body"><h3>'+title+'</h3><p>'+desc+'</p><button class="inline-link" data-action="'+(target==='docs'?'docs':'jump')+'" '+(target==='docs'?'':'data-target="'+target+'"')+'>Explorar <span aria-hidden="true">↗</span></button></div></article>';
 app.innerHTML='<header><div class="wrap top"><a href="#" data-action="home">'+brand()+'</a><nav class="nav" id="topnav" aria-label="Navegação principal"><button data-action="jump" data-target="produtos">Produtos</button><button data-action="jump" data-target="fluxo">Como funciona</button><button data-action="jump" data-target="simulador">Simulador</button><button data-action="jump" data-target="planos">Planos</button><button data-action="docs">Documentação</button></nav><div class="actions">'+btn('Acessar portal','login','')+'<button class="btn menu-toggle" data-action="menu" aria-label="Abrir menu">☰</button></div></div></header>'+
 '<main><section class="hero"><div class="hero-inner"><div class="hero-copy"><div class="eyebrow">Infraestrutura para logística</div><h1>Fretes conectados.<br><em>Decisões precisas.</em></h1><p>Compare preços e prazos de transporte em uma API. Integre sua operação e acompanhe cada consulta em um só portal.</p><div class="actions">'+btn('Acessar portal','login','lime')+btn('Simular frete','jump','outline','data-target="simulador"')+'</div></div><div class="hero-visual"><img src="/assets/terminal.webp" alt="Terminal intermodal com caminhões e contêineres ao anoitecer" fetchpriority="high" width="1600" height="900"><div class="hero-caption"><span class="live-dot"></span><span>Rede de serviços <strong>Preço · Prazo · Cobertura</strong></span></div></div></div></section>'+
 '<div class="strip"><div class="wrap strip-inner">'+[['code','API REST versionada'],['shield','Acesso protegido'],['route','Comparação de fretes'],['activity','Consumo rastreável']].map(([i,t])=>'<div class="strip-item">'+ico(i)+'<span>'+t+'</span></div>').join('')+'</div></div>'+
 '<section class="section product-section" id="produtos"><div class="wrap"><div class="section-heading"><div><div class="kicker">Produtos</div><h2>Da cotação à integração</h2><p>Três pontos de entrada para uma operação logística conectada.</p></div></div><div class="cards">'+
 feature('road','01','Cotação de fretes','Compare tarifas por peso, cubagem, modalidade e cobertura de CEP.','simulador')+
 feature('warehouse','02','Prazos de entrega','Considere dias úteis, preparação e horários de coleta em cada resposta.','simulador')+
 feature('operator','03','Portal de integração','Gerencie aplicações, credenciais e consumo com acesso por perfil.','docs')+'</div></div></section>'+
 '<section class="section journey-section" id="fluxo"><div class="wrap journey"><div class="journey-image"><img src="/assets/tablet.webp" alt="Profissional consultando uma rota no terminal" loading="lazy" width="1200" height="800"></div><div class="journey-copy"><div class="kicker">Como funciona</div><h2>Da origem à resposta</h2><p>Explore as etapas de uma consulta pela plataforma.</p><div class="journey-tabs" role="group" aria-label="Etapas da integração">'+['Enviar dados','Comparar opções','Acompanhar consumo'].map((t,i)=>'<button data-action="journey-step" data-step="'+i+'" aria-pressed="'+(i===0)+'"><span>0'+(i+1)+'</span>'+t+'</button>').join('')+'</div><div id="journey-detail" class="journey-detail">Informe CEPs, peso, dimensões e modalidade no simulador ou envie o JSON pela API.</div></div></div></section>'+
 '<section class="section" id="simulador"><div class="wrap"><div class="section-heading"><div><div class="kicker">Simulador</div><h2>Compare uma entrega</h2><p>Informe os dados e consulte as opções calculadas pelo motor Meridra.</p></div></div><div class="quote-layout"><form class="card" id="public-quote" data-form="public-quote">'+quoteFields()+'<div class="form-actions"><button class="btn">Calcular frete</button></div></form><div class="card result-panel"><div class="kicker">Resultado da consulta</div><h3>Opções de entrega</h3><div id="public-results"><div class="quote-guide"><p>Calcule o frete para comparar as opções disponíveis nesta rota.</p><div class="guide-item">'+ico('route')+'<span><strong>Cobertura</strong><small>Serviços disponíveis entre os CEPs</small></span></div><div class="guide-item">'+ico('clock')+'<span><strong>Prazo</strong><small>Dias úteis estimados para entrega</small></span></div><div class="guide-item">'+ico('chart')+'<span><strong>Preço</strong><small>Valor calculado para a carga informada</small></span></div></div></div></div></div></div></section>'+
 '<section class="section plans-section" id="planos"><div class="wrap"><div class="section-heading"><div><div class="kicker">Assinaturas</div><h2>Planos por utilização</h2><p>Compare a franquia mensal e o limite de requisições por minuto.</p></div></div><div class="plans" id="public-plans">'+planCards()+'</div></div></section>'+
 '<section class="section developer-section"><div class="wrap developer-grid"><div><div class="kicker">Para desenvolvedores</div><h2>Uma API pronta para integrar</h2><p>Consulte os contratos, gere uma chave e teste requisições no playground do portal.</p><div class="actions">'+btn('Consultar documentação','docs','lime')+btn('Falar com a equipe','contact','outline')+'</div></div><div class="developer-code"><div class="code-head"><span>POST</span> /v1/quotes</div><pre>'+esc(JSON.stringify(sample,null,2))+'</pre></div></div></section>'+
 '<section class="section"><div class="wrap faq-layout"><div><div class="kicker">Suporte</div><h2>Perguntas frequentes</h2><p class="faq-help">Explore os detalhes da integração e consulte a referência técnica.</p>'+btn('Consultar documentação','docs','outline')+'</div><div class="faq"><details><summary>Como funciona o consumo?</summary><p>Cada cotação concluída consome uma unidade. Repetições com a mesma chave de idempotência preservam o consumo.</p></details><details><summary>Existe cobrança real?</summary><p>Os planos e as faturas são simulados neste ambiente.</p></details><details><summary>Preciso contratar uma transportadora?</summary><p>O ambiente utiliza transportadoras fictícias e tabelas próprias.</p></details></div></div></section></main>'+footer();
}
function planCards(){return (publicData?.plans||[['free','Gratuito',100,5,0],['starter','Inicial',5000,30,49],['pro','Profissional',25000,120,149],['business','Empresarial',100000,300,399]].map(([id,name,quota,rpm,price])=>({id,name,quota,rpm,price}))).filter(p=>['free','starter','pro','business'].includes(p.id)).sort((a,b)=>a.price-b.price).map(p=>'<article class="plan '+(p.id==='pro'?'featured':'')+'"><div class="kicker">'+esc(p.name)+'</div><div class="price">'+money(p.price)+'</div><small>Mensalidade simulada</small><strong>'+num(p.quota)+' consultas/mês</strong><small>'+p.rpm+' requisições por minuto</small>'+btn('Contratar','signup',p.id==='pro'?'lime':'outline','data-plan="'+esc(p.id)+'"')+'</article>').join('');}
function loginModal(){modal('Acessar o portal','<form data-form="login"><div class="form-grid">'+select('Perfil de acesso','profile',roles,true)+field('E-mail','email','email','owner@meridra.demo','required',true)+field('Senha','password','password','Meridra2026!','required',true)+'</div><p class="notice">Selecione um perfil para preencher o acesso. Cada sessão de demonstração possui um ambiente isolado. Você também pode entrar com uma conta cadastrada.</p><div class="form-actions"><button class="btn">Entrar no portal</button>'+btn('Criar empresa','signup','outline')+'</div></form>');}
function signupModal(plan='free'){modal('Cadastrar empresa','<form data-form="signup"><div class="form-grid">'+field('Nome da empresa','name','text','','minlength="3" required',true)+field('E-mail do responsável','email','email','','required',true)+field('Senha','password','password','','minlength="10" required',true)+select('Plano','plan',(publicData?.plans||[{id:'free',name:'Gratuito'},{id:'starter',name:'Inicial'},{id:'pro',name:'Profissional'},{id:'business',name:'Empresarial'}]).filter(p=>p.id!=='demo').map(p=>[p.id,p.name]),true)+'</div><div class="form-actions"><button class="btn">Criar assinatura simulada</button></div></form>');overlay.querySelector('[name=plan]').value=plan;}
function contactModal(){modal('Contato comercial','<form data-form="contact"><div class="form-grid">'+field('Nome','name','text','','required',true)+field('E-mail','email','email','','required',true)+'<label class="field full">Mensagem<textarea name="message" required maxlength="1000"></textarea></label></div><div class="form-actions"><button class="btn">Registrar contato</button></div></form>');}
const endpoints=[['POST','/v1/quotes','Cotação completa'],['POST','/v1/prices','Consultar preços'],['POST','/v1/deadlines','Consultar prazos'],['POST','/v1/quotes/batch','Cotação em lote'],['GET','/v1/quotes/{id}','Consultar cotação'],['GET','/v1/carriers','Transportadoras'],['GET','/v1/services','Modalidades'],['GET','/v1/coverage','Cobertura'],['GET','/v1/usage','Consumo'],['GET','/v1/limits','Limites'],['GET','/v1/status','Disponibilidade']];
function docs(){return '<div class="section-heading"><div><div class="kicker">Referência técnica</div><h2>Documentação da API</h2><p>Autentique com o cabeçalho X-API-Key. Cada cotação concluída consome uma unidade.</p></div></div><div class="split"><div class="card"><h3>Início rápido</h3><p>Crie uma aplicação, gere uma chave e envie uma requisição JSON ao gateway.</p><div class="toolbar"><select id="lang-select">'+['cURL','JavaScript','TypeScript','Python','PHP','C#'].map(x=>'<option>'+x+'</option>').join('')+'</select>'+btn('Copiar','copy-code','small outline')+'</div><pre class="code" id="example-code">'+esc(codeExample('cURL'))+'</pre><div class="actions">'+btn('OpenAPI','openapi','small outline')+btn('Postman','postman','small outline')+'</div></div><div class="card"><h3>Endpoints v1</h3><div class="row-list">'+endpoints.map(([m,p,t])=>'<div class="row-item"><div><strong>'+esc(p)+'</strong><small>'+t+'</small></div><span class="tag">'+m+'</span></div>').join('')+'</div></div></div><div class="card" style="margin-top:16px"><h3>Respostas e limites</h3><p>200 indica sucesso. 400 sinaliza dados inválidos, 401 credencial inválida, 403 acesso suspenso, 422 ausência de cobertura e 429 limite excedido. Use Idempotency-Key para repetir uma operação sem consumo duplicado.</p></div>';}
function codeExample(lang){const url=API+'/v1/quotes',body=JSON.stringify(sample);return ({'cURL':"curl -X POST '"+url+"' \\\n  -H 'X-API-Key: SUA_CHAVE' \\\n  -H 'Content-Type: application/json' \\\n  -d '"+body+"'",'JavaScript':"const r = await fetch('"+url+"', {\n  method: 'POST',\n  headers: {'X-API-Key':'SUA_CHAVE','Content-Type':'application/json'},\n  body: JSON.stringify("+body+")\n});\nconsole.log(await r.json());",'TypeScript':"const payload: Record<string, string | number> = "+body+";\nconst r = await fetch('"+url+"', {method:'POST', headers:{'X-API-Key':'SUA_CHAVE','Content-Type':'application/json'}, body:JSON.stringify(payload)});\nconsole.log(await r.json());",'Python':"import requests\nr = requests.post('"+url+"', headers={'X-API-Key':'SUA_CHAVE'}, json="+body+")\nprint(r.json())",'PHP':"<?php\n$ch = curl_init('"+url+"');\ncurl_setopt_array($ch, [CURLOPT_POST=>true, CURLOPT_RETURNTRANSFER=>true, CURLOPT_HTTPHEADER=>['X-API-Key: SUA_CHAVE','Content-Type: application/json'], CURLOPT_POSTFIELDS=>'"+body+"']);\necho curl_exec($ch);",'C#':'using System.Net.Http;\nvar client = new HttpClient();\nclient.DefaultRequestHeaders.Add("X-API-Key", "SUA_CHAVE");\nvar body = new StringContent("""'+body+'""", System.Text.Encoding.UTF8, "application/json");\nConsole.WriteLine(await (await client.PostAsync("'+url+'", body)).Content.ReadAsStringAsync());'})[lang];}
function publicView(kind){app.innerHTML='<header><div class="wrap top"><a href="#" data-action="home">'+brand()+'</a>'+btn('Voltar ao site','home','outline')+'</div></header><main class="section"><div class="wrap" id="public-view"></div></main>'+footer();if(kind==='docs')$('#public-view').innerHTML=docs();else{$('#public-view').innerHTML='<h2 class="page-title">Disponibilidade dos serviços</h2><div class="card" style="margin-top:16px"><span class="live-dot"></span>Consultando gateway…</div>';api('/health').then(h=>{$('#public-view').innerHTML='<h2 class="page-title">Disponibilidade dos serviços</h2><div class="card" style="margin-top:16px"><span class="tag">Gateway operacional</span><p>Banco '+(h.database?'conectado':'indisponível')+'</p></div><div class="card" style="margin-top:16px"><h3>Ocorrências demonstrativas</h3>'+(publicData?.status||[]).map(i=>'<div class="row-item"><strong>'+esc(i.title)+'</strong><span class="tag">'+esc(i.status)+'</span></div>').join('')+'</div>';}).catch(e=>toast(e.message));}}
const navigation=[
 ['overview','Visão geral','grid'],['commercial','Visão comercial','chart'],['quotes','Cotações','route'],['playground','Playground','flask'],['apps','Aplicações','layers'],['keys','Credenciais','key'],['usage','Consumo','chart'],['billing','Planos e faturas','file'],['companies','Empresas','building'],['users','Usuários','user'],['carriers','Transportadoras','box'],['monitor','Monitoramento','activity'],['docs','Documentação','code'],['audit','Auditoria','shield']
];
const access={owner:navigation.map(x=>x[0]),admin:navigation.map(x=>x[0]),operations:['overview','quotes','carriers','monitor','docs','audit'],manager:['overview','commercial','quotes','playground','apps','keys','usage','billing','users','docs'],developer:['overview','quotes','playground','apps','keys','usage','docs'],finance:['overview','usage','billing','docs']};
const permitted=p=>!!user&&access[user.role]?.includes(p);
const roleName=r=>roles.find(x=>x[0]===r)?.[1]||r;
const displayName=()=>user?.name?.startsWith('Perfil ')?roleName(user.role):user?.name||'Equipe';
const empty=t=>'<div class="empty">'+esc(t||'Nenhum registro encontrado.')+'</div>';
const tag=(t)=>'<span class="tag '+(['suspended','revoked','cancelled','vencida simulada'].includes(t)?'bad':t==='pendente simulada'?'warn':'')+'">'+esc(({active:'Ativo',suspended:'Suspenso',revoked:'Revogada',cancelled:'Cancelado'})[t]||t)+'</span>';
const row=(title,sub,act='',state='')=>'<div class="row-item"><div><strong>'+esc(title)+'</strong><small>'+esc(sub)+'</small></div><div class="actions">'+(state?tag(state):'')+act+'</div></div>';
const act=(label,action,id='',cls='outline')=>btn(label,action,'small '+cls,'data-id="'+esc(id)+'"');
const companyName=id=>data?.companies.find(c=>c.id===id)?.name||id;
const metric=(label,value,sub,iconName,target)=>'<button class="metric" data-action="go" data-page="'+target+'"><div class="between">'+icon(iconName)+'<span class="tag">Detalhar</span></div><div class="value">'+esc(value)+'</div><div class="label">'+esc(label)+'</div><small>'+esc(sub)+'</small></button>';
function bars(items,key,labelKey,action='chart-detail'){
 if(!items.length)return empty('Sem dados no período.');
 const max=Math.max(1,...items.map(x=>Number(x[key])));
 return '<div class="chart">'+items.map((x,i)=>'<div class="barcol"><button style="height:'+Math.max(3,Number(x[key])/max*83)+'%" data-action="'+action+'" data-index="'+i+'" title="'+esc(x[labelKey]+' · '+num(x[key]))+'" aria-label="'+esc(x[labelKey]+' '+num(x[key]))+'"></button><small>'+esc(labelKey==='month'?String(x[labelKey]).slice(5):x[labelKey])+'</small></div>').join('')+'</div>';
}
function overview(){
 const global=['owner','admin','operations'].includes(user.role)&&data.companies.length>1;
 const active=data.subscriptions.filter(s=>s.status==='active'),mrr=active.reduce((a,s)=>a+s.price,0);
 const quota=data.subscriptions.reduce((a,s)=>a+s.quota+s.quota_extra,0),pct=quota?Math.min(100,100*data.live.units/quota):0;
 const recent=data.logs,ok=recent.filter(x=>x.status<400).length,rate=recent.length?Math.round(ok/recent.length*100):null;
 const ops=user.role==='operations',finance=user.role==='finance';
 const vals=ops?[['Requisições recentes',num(recent.length),'Amostra operacional','activity','monitor'],['Sucesso',rate===null?'—':rate+'%','Chamadas recentes','shield','monitor'],['Fila pendente',num(data.pending?.n),'Processamentos','layers','monitor'],['Transportadoras',num(data.carriers.length),'Tarifas disponíveis','box','carriers']]:finance?[['Receita mensal',money(mrr),'Simulada','chart','billing'],['Faturas',num(data.invoices.length),'Registros disponíveis','file','billing'],['Consumo atual',num(data.live.units),'Período vigente','activity','usage'],['Assinaturas',num(active.length),'Ativas','layers','billing']]:global?[['Empresas cadastradas',num(data.companies.length),'Base demonstrativa','building','companies'],['Receita mensal',money(mrr),'Simulação de assinaturas','chart','billing'],['Consumo atual',num(data.live.units),'Chamadas reais do período','activity','usage'],['Assinantes ativos',num(active.length),'Assinaturas em operação','layers','billing']]:
 [['Aplicações ativas',num(data.apps.filter(a=>a.status==='active').length),'Integrações cadastradas','layers','apps'],['Consultas realizadas',num(data.live.units),'Período atual','route','usage'],['Saldo de consultas',num(Math.max(0,quota-data.live.units)),'Franquia disponível','chart','usage'],['Chaves disponíveis',num(data.keys.filter(k=>k.status==='active').length),'Credenciais ativas','key','keys']];
 const hist=data.history.slice(-12);
 const carriers=data.historical.map(h=>({...h,name:data.carriers.find(c=>c.id===h.carrier_id)?.name||h.carrier_id})).sort((a,b)=>b.total-a.total).slice(0,5);
 const mx=Math.max(1,...carriers.map(c=>c.total));
 return '<div class="dashboard-banner"><div><div class="eyebrow">Central Meridra</div><h2>Olá, '+esc(displayName())+'</h2><p>Acompanhe os indicadores e acesse os serviços da operação.</p></div><img src="/assets/dock.webp" alt="" width="700" height="467" fetchpriority="high"></div>'+
 '<div class="metrics">'+vals.map(v=>metric(...v)).join('')+'</div>'+
 '<div class="dashboard-grid"><section class="card"><div class="between"><h3>Evolução das cotações</h3><span class="tag">Histórico sintético</span></div><p class="notice">Últimos 12 meses · selecione uma barra para detalhar.</p>'+bars(hist,'quotes','month')+'</section>'+
 '<section class="card"><h3>Franquia atual</h3><p class="notice">Consumo real registrado no gateway.</p><div class="price">'+pct.toFixed(1).replace('.',',')+'%</div><div class="progress"><i style="width:'+pct+'%"></i></div><p class="notice">'+num(data.live.units)+' de '+num(quota)+' consultas</p><hr style="border:0;border-top:1px solid var(--line)"><div class="between"><strong>Sucesso recente</strong><span class="tag">'+(rate===null?'Sem chamadas':rate+'%')+'</span></div>'+btn('Abrir monitoramento','go','small outline','data-page="monitor"')+'</section></div>'+
 '<div class="dashboard-grid"><section class="card"><h3>Transportadoras consultadas</h3><p class="notice">Distribuição do histórico sintético.</p><div class="stack">'+(carriers.map(c=>'<div><div class="between"><strong>'+esc(c.name)+'</strong><small>'+num(c.total)+'</small></div><div class="progress"><i style="width:'+100*c.total/mx+'%"></i></div></div>').join('')||empty())+'</div></section>'+
 '<section class="card"><h3>Ações rápidas</h3><div class="stack">'+(permitted('playground')?btn('Testar API','go','outline','data-page="playground"'):'')+(permitted('quotes')?btn('Consultar cotações','go','outline','data-page="quotes"'):'')+(permitted('docs')?btn('Abrir documentação','go','outline','data-page="docs"'):'')+'</div></section></div>';
}
function shell(){
 const nav=navigation.filter(n=>permitted(n[0]));
 app.innerHTML='<div class="shell"><button class="side-scrim" data-action="side" aria-label="Fechar navegação"></button><aside class="sidebar" id="sidebar">'+brand(true)+'<div class="side-label">Portal de gestão</div><nav class="side-nav">'+nav.map(([id,n,i])=>'<button class="'+(page===id?'active':'')+'" data-action="go" data-page="'+id+'">'+ico(i)+esc(n)+'</button>').join('')+'</nav><div class="side-bottom">'+btn('Sair do portal','logout','small soft')+'</div></aside>'+
 '<main class="workspace"><div class="worktop"><div class="actions"><button class="btn small outline mobile-side" data-action="side" aria-label="Abrir navegação">☰</button>'+brand()+'</div><div class="identity"><div class="avatar">'+esc(displayName()[0]?.toUpperCase()||'M')+'</div><div class="who"><strong>'+esc(displayName())+'</strong><br><small>'+esc(roleName(user.role))+'</small></div></div></div>'+
 '<div id="view"></div><div class="workspace-footer between"><span>Desenvolvido por LMX Soluções Digitais/Segundo Almeida</span><span>DEMO</span></div></main></div>';
 renderPage();
}
function head(title,desc,actions=''){return '<div class="section-heading"><div><div class="kicker">Portal Meridra</div><h2 class="page-title">'+esc(title)+'</h2><p>'+esc(desc)+'</p></div><div class="actions">'+actions+'</div></div>';}
function searchable(content){return '<div class="toolbar"><input id="search" type="search" placeholder="Buscar registros" aria-label="Buscar registros"></div><div class="row-list" id="search-list">'+content+'</div>';}
function companySelect(){return select('Empresa','company_id',data.companies.map(c=>[c.id,c.name]),true);}
function appOptions(){return data.apps.map(a=>[a.id,a.name+' · '+companyName(a.company_id)]);}
function renderPage(){
 const view=$('#view');if(!view)return;
 if(!data){view.innerHTML='<div class="dashboard-banner"><div><div class="eyebrow">Portal Meridra</div><h2>Olá, '+esc(displayName())+'</h2><p>Sua sessão está ativa. Os indicadores estão sendo consultados.</p></div><img src="/assets/dock.webp" alt=""></div><div class="card pending-panel" role="status"><h3>Preparando seus indicadores</h3><p>Você pode atualizar a consulta se os dados demorarem a chegar.</p>'+btn('Atualizar indicadores','retry-dashboard','outline')+'</div>';return;}
 const owner=['owner','admin'].includes(user.role),manager=owner||user.role==='manager',dev=manager||user.role==='developer';
 if(page==='overview'){view.innerHTML=overview();return;}
 if(page==='docs'){view.innerHTML=docs();return;}
 if(page==='commercial'){
 const regions=data.regions||[],total=regions.reduce((a,x)=>a+x.total,0),avg=total?regions.reduce((a,x)=>a+x.price*x.total,0)/total:0,days=total?regions.reduce((a,x)=>a+x.days*x.total,0)/total:0;
 const cm=(label,value,kind)=>'<button class="metric" data-action="commercial-detail" data-kind="'+kind+'"><div class="between">'+icon('chart')+'<span class="tag">Detalhar</span></div><div class="value">'+esc(value)+'</div><div class="label">'+label+'</div><small>Histórico sintético</small></button>';
 view.innerHTML=head('Visão comercial','Indicadores de cotações históricas demonstrativas.')+'<div class="metrics">'+cm('Cotações',num(total),'total')+cm('Preço médio',money(avg),'price')+cm('Prazo médio',days.toFixed(1)+' dias','days')+cm('Regiões',num(regions.length),'regions')+'</div><div class="dashboard-grid"><div class="card"><h3>Consultas por região</h3>'+bars(regions,'total','region','region-detail')+'</div><div class="card"><h3>Receita recorrente simulada</h3><div class="price">'+money(data.subscriptions.filter(x=>x.status==='active').reduce((a,x)=>a+x.price,0)*12)+'</div><p class="notice">Projeção anual baseada nas assinaturas ativas.</p>'+btn('Ver assinaturas','go','outline','data-page="billing"')+'</div></div><div class="card"><h3>Modalidades consultadas</h3>'+data.carriers.slice(0,12).map(c=>row(c.name,c.service,act('Condições','carrier-detail',c.id))).join('')+'</div>';return;}

 if(page==='playground'){view.innerHTML=head('Playground da API','Execute chamadas reais no gateway usando uma credencial da aplicação.')+
 '<div class="quote-layout"><form class="card" data-form="playground"><h3>Requisição</h3><div class="form-grid">'+select('Endpoint','endpoint',endpoints.map(([m,p])=>[p,m+' '+p]),true)+field('Chave de API','api_key','password',playKey,'placeholder="md_test_..." required',true)+
 '<label class="field full">Corpo JSON<textarea name="body" class="codeinput">'+esc(JSON.stringify(sample,null,2))+'</textarea></label></div><div class="form-actions"><button class="btn">Executar</button>'+btn('Formatar JSON','format','outline small')+btn('Gerar chave','new-key','outline small')+'</div></form>'+
 '<div class="card"><h3>Resposta</h3><div id="play-response">'+(lastResponse?responseView(lastResponse):empty('Execute uma requisição para ver a resposta.'))+'</div></div></div>'+
 '<div class="card" style="margin-top:16px"><h3>Sandbox de falhas</h3><form data-form="sandbox"><div class="form-grid">'+select('Cenário','scenario',['sucesso','sem cobertura','peso excedido','dimensões inválidas','transportadora indisponível','serviço indisponível','latência elevada','credencial inválida','credencial revogada','assinatura suspensa','franquia esgotada','renovação'].map(x=>[x,x]),true)+'</div><div class="form-actions"><button class="btn">Simular cenário</button></div><div id="sandbox-result"></div></form></div>';return;}
 if(page==='quotes'){renderQuoteWorkspace();return;}
 if(page==='apps'){view.innerHTML=head('Aplicações','Integrações vinculadas às empresas.',dev?act('Nova aplicação','new-app','',''):'')+searchable(data.apps.map(a=>row(a.name,companyName(a.company_id)+' · '+a.environment,dev?act(a.status==='active'?'Suspender':'Ativar','toggle-app',a.id):'',a.status)).join('')||empty());return;}
 if(page==='keys'){view.innerHTML=head('Credenciais','Chaves protegidas, com exibição integral apenas na criação.',dev?act('Gerar chave','new-key','',''):'')+searchable(data.keys.map(k=>row(k.name,k.prefix+'… · '+(data.apps.find(a=>a.id===k.app_id)?.name||''),dev&&k.status==='active'?act('Revogar','revoke-key',k.id):'',k.status)).join('')||empty());return;}
 if(page==='usage'){
 const current=data.subscriptions.map(s=>({name:s.company_name,quota:s.quota+s.quota_extra,used:0}));
 const grouped=data.usage.filter(u=>u.period).map(u=>({name:u.endpoint.split('/').pop(),units:u.units,period:u.period}));
 view.innerHTML=head('Consumo','Medição persistente por endpoint e período.',act('Exportar CSV','export-usage','','outline'))+
 '<div class="metrics">'+metric('Consultas atuais',num(data.live.units),'Período vigente','activity','usage')+metric('Aplicações',num(data.apps.length),'Cadastradas','layers','apps')+'</div>'+
 '<div class="card"><h3>Consumo por endpoint</h3><div class="row-list">'+(grouped.map(u=>row(u.name,u.period,num(u.units)+' unidades')).join('')||empty('Sem consumo registrado.'))+'</div></div>'+
 '<div class="card" style="margin-top:16px"><h3>Detalhamento de utilização</h3><div class="toolbar"><select id="usage-filter"><option value="">Todos os períodos</option>'+[...new Set((data.usageDetails||[]).map(x=>x.period))].map(v=>'<option>'+esc(v)+'</option>').join('')+'</select></div><div class="row-list" id="usage-detail">'+usageRows('')+'</div></div>';return;}
 if(page==='billing'){view.innerHTML=head('Planos e faturas','Assinaturas e faturamento exclusivamente demonstrativos.',(owner&&!user.workspace_id?act('Configurar plano','edit-plan','','outline'):'')+(manager?act('Alterar assinatura','subscription','',''):'') )+
 '<div class="cards">'+data.subscriptions.slice(0,12).map(s=>'<article class="card"><div class="between"><h3>'+esc(s.plan_name)+'</h3>'+tag(s.status)+'</div><p>'+esc(s.company_name)+'</p><div class="price">'+money(s.price)+'</div><small>'+num(s.quota+s.quota_extra)+' consultas por período</small></article>').join('')+'</div>'+
 '<div class="card" style="margin-top:18px"><div class="between"><h3>Faturas demonstrativas</h3>'+act('Exportar Excel','export-invoices','','outline')+'</div><div class="toolbar"><select id="invoice-filter"><option value="">Todos os estados</option><option>paga simulada</option><option>pendente simulada</option><option>vencida simulada</option></select></div><div class="row-list" id="invoice-rows">'+invoiceRows('')+'</div></div>'+
 '<div class="card" style="margin-top:16px"><h3>Histórico de assinaturas</h3><div class="row-list">'+(data.subscriptionHistory.map(h=>row(h.action,companyName(h.company_id)+' · '+dt(h.created_at))).join('')||empty())+'</div></div>';return;}
 if(page==='companies'){view.innerHTML=head('Empresas','Gestão das empresas assinantes.',owner?act('Cadastrar empresa','new-company','',''):'')+
 searchable(data.companies.map(c=>row(c.name,c.email,owner?act(c.status==='active'?'Suspender':'Ativar','toggle-company',c.id):'',c.status)).join('')||empty());return;}
 if(page==='users'){view.innerHTML=head('Usuários','Acessos e permissões por empresa.',manager?act('Convidar usuário','new-user','',''):'')+
 searchable(data.users.map(u=>row(u.name,u.email+' · '+roleName(u.role),manager?act(u.status==='active'?'Suspender':'Ativar','toggle-user',u.id):'',u.status)).join('')||empty());return;}
 if(page==='carriers'){view.innerHTML=head('Transportadoras','Tarifas, modalidades e condições de entrega simuladas.',owner?act('Nova transportadora','new-carrier','','')+act('Nova faixa','new-tariff')+act('Cobertura','new-coverage')+act('Feriado','new-holiday'):'')+
 '<div class="fleet-grid">'+data.carriers.map((c,i)=>'<article class="fleet-card"><div class="fleet-photo"><img loading="lazy" decoding="async" src="/assets/fleet/'+(i%12+1)+'.webp" alt="" width="512" height="512"><div>'+tag(c.active?'active':'suspended')+'</div></div><div class="fleet-body"><div class="kicker">'+esc(c.service)+'</div><h3>'+esc(c.name)+'</h3><div class="fleet-facts"><span>'+c.days+' dias de transporte</span><span>Até '+num(c.max_weight)+' kg</span></div><div class="price">'+money(c.base)+'</div><small>Tarifa base</small><div class="form-actions">'+(owner?act('Editar tarifa','edit-carrier',c.id):'')+act('Condições','carrier-detail',c.id)+'</div></div></article>').join('')+'</div>';return;}
 if(page==='monitor'){
 const ls=data.logs,success=ls.filter(l=>l.status<400).length,ms=ls.length?Math.round(ls.reduce((a,l)=>a+l.ms,0)/ls.length):0;
 const sorted=ls.map(x=>x.ms).sort((a,b)=>a-b),pct=p=>sorted.length?sorted[Math.min(sorted.length-1,Math.ceil(p*sorted.length)-1)]:'—';
 view.innerHTML=head('Monitoramento','Métricas das últimas requisições reais registradas.',act('Atualizar','refresh','','outline'))+
 '<div class="metrics">'+metric('Requisições',num(ls.length),'Amostra recente','activity','monitor')+metric('Sucesso',ls.length?Math.round(success/ls.length*100)+'%':'—','Na amostra','shield','monitor')+metric('Latência média',ms+' ms','Na amostra','clock','monitor')+metric('P95 / P99',pct(.95)+' / '+pct(.99),'Milissegundos','chart','monitor')+'</div>'+
 '<div class="card"><h3>Processamentos pendentes</h3><div class="price">'+num(data.pending?.n)+'</div></div><div class="card" style="margin-top:16px"><h3>Requisições recentes</h3>'+searchable(ls.map(l=>row(l.method+' '+l.endpoint,dt(l.created*1000)+' · '+l.ms+' ms',act('Detalhes','log-detail',l.id),String(l.status))).join('')||empty('Nenhuma chamada registrada.'))+'</div>'+
 '<div class="card" style="margin-top:16px"><h3>Incidentes</h3>'+(owner||user.role==='operations'?act('Registrar incidente','new-incident','','outline'):'')+'<div class="row-list">'+data.incidents.map(i=>row(i.title,i.detail,'',i.status)).join('')+'</div></div>';return;}
 if(page==='audit'){view.innerHTML=head('Auditoria','Alterações administrativas registradas no banco.')+searchable(data.audit.map(a=>row(a.action,a.actor+' · '+dt(a.created_at),act('Detalhes','audit-detail',a.id))).join('')||empty());return;}
}
let quoteState={page:1,source:'',status:'',q:''},quoteData=null,quoteRequest=0;
const quoteLabels={aberta:'Aberta',selecionada:'Selecionada',cancelada:'Cancelada',calculada:'Calculada',sem_cobertura:'Sem cobertura'};
const quoteDate=v=>v?dt(v.includes('T')?v:v.replace(' ','T')+'Z'):'—';
function quoteStatus(q){return '<span class="tag '+(q.status==='cancelada'||q.status==='sem_cobertura'?'bad':q.status==='aberta'?'warn':'')+'">'+esc(quoteLabels[q.status]||q.status)+'</span>';}
function renderQuoteWorkspace(){
 const view=$('#view');if(!view)return;
 view.innerHTML=head('Cotações','Calcule fretes, compare transportadoras e acompanhe o histórico.',btn('Nova cotação','workspace-new','')+btn('Atualizar','workspace-refresh','outline'))+
 '<div id="quote-workspace" aria-live="polite"><div class="card">Consultando cotações…</div></div>';
 void loadQuoteWorkspace();
}
async function loadQuoteWorkspace(openId=''){
 const seq=++quoteRequest,root=$('#quote-workspace');if(!root)return;
 try{
  const params=new URLSearchParams(quoteState),r=await api('/workspace/quotes?'+params.toString());
  if(seq!==quoteRequest||page!=='quotes'||!root.isConnected)return;
  quoteData=r;paintQuoteWorkspace(root,r);
  if(openId){const q=r.items.find(x=>x.id===openId);if(q)quoteWorkspaceDetail(q);}
 }catch(e){if(seq===quoteRequest&&root.isConnected)root.innerHTML='<div class="card"><h3>Não foi possível consultar</h3><p>'+esc(e.message)+'</p>'+btn('Tentar novamente','workspace-refresh')+'</div>';}
}
function paintQuoteWorkspace(root,r){
 const count=k=>r.counts.find(x=>x.status===k)?.n||0;
 const stats=[['Total encontrado',r.total,'route'],['Abertas',count('aberta'),'clock'],['Selecionadas',count('selecionada'),'shield'],['Via API',r.total-count('aberta')-count('selecionada')-count('cancelada')-count('sem_cobertura'),'code']];
 const cards=r.items.map(q=>{
  const best=q.result.services?.[0],i=q.input;
  return '<article class="workspace-quote-card"><div class="between"><span class="kicker">'+(q.source==='api'?'Integração API':'Cotação operacional')+'</span>'+quoteStatus(q)+'</div>'+
  '<h3>'+esc(i.origin_zipcode)+' <span class="route-arrow">→</span> '+esc(i.destination_zipcode)+'</h3>'+
  '<p>'+esc(q.company_name)+' · '+esc(quoteDate(q.created_at))+'</p>'+
  '<div class="quote-card-facts"><span>'+esc(i.weight)+' kg</span><span>'+esc(i.volumes||1)+' volume(s)</span><span>'+esc(q.origin_name)+'</span></div>'+
  '<div class="quote-card-bottom"><div><small>'+(best?'A partir de':'Cobertura')+'</small><strong>'+(Number.isFinite(best?.price)?money(best.price):best?.delivery_days!==undefined?best.delivery_days+' dias úteis':'Indisponível')+'</strong></div>'+
  btn('Ver detalhes','workspace-detail','outline small','data-id="'+esc(q.id)+'"')+'</div></article>';
 }).join('');
 root.innerHTML='<div class="quote-stat-grid">'+stats.map(([label,value,i])=>'<div class="quote-stat">'+icon(i)+'<div><small>'+label+'</small><strong>'+num(value)+'</strong></div></div>').join('')+'</div>'+
 '<form class="card quote-filters" data-form="quote-filter">'+
 field('Buscar por ID, CEP ou empresa','q','search',quoteState.q,'placeholder="Digite para buscar"')+
 select('Origem','source',[['','Todas'],['operacional','Operacional'],['api','API']])+
 select('Estado','status',[['','Todos'],...Object.entries(quoteLabels)])+
 '<button class="btn">Filtrar</button>'+btn('Limpar','workspace-clear','outline')+'</form>'+
 (cards?'<div class="workspace-quote-grid">'+cards+'</div>':'<div class="card quote-empty"><div class="iconbox">'+ico('route')+'</div><h3>Nenhuma cotação encontrada</h3><p>'+(quoteState.q||quoteState.source||quoteState.status?'Ajuste os filtros ou crie uma cotação.':'Crie uma cotação para comparar preços e prazos e registrar a escolha da transportadora.')+'</p>'+btn('Nova cotação','workspace-new')+'</div>')+
 '<div class="quote-pagination"><small>'+num(r.total)+' registro(s) · Página '+r.page+'</small><div class="actions">'+
 (r.page>1?btn('Anterior','workspace-prev','outline small'):'')+(r.page*r.limit<r.total?btn('Próxima','workspace-next','outline small'):'')+'</div></div>';
 const f=root.querySelector('form');f.elements.source.value=quoteState.source;f.elements.status.value=quoteState.status;
}
function newWorkspaceQuote(){
 formModal('Nova cotação operacional','workspace-create',companySelect()+quoteFields()+'<p class="notice field full">O cálculo operacional fica registrado nesta área e não consome a franquia da API.</p>','Calcular e registrar');
 overlay.querySelector('[name=company_id]').value=user.company_id;
}
function quoteWorkspaceDetail(q){
 const options=q.result.services||[],editable=q.source==='operacional'&&q.status==='aberta',expired=editable&&q.expires_at<=Date.now();
 const choices=options.map(s=>'<div class="quote-option"><div class="between"><strong>'+esc(s.carrier)+'</strong><span class="price">'+money(s.price)+'</span></div>'+
 '<p>'+esc(s.service)+' · '+esc(s.delivery_days??'—')+' dias úteis'+(s.delivery_date?' · Entrega '+esc(s.delivery_date.split('-').reverse().join('/')):'')+'</p>'+
 (editable&&!expired?btn('Selecionar transportadora','workspace-select','outline small','data-id="'+esc(q.id)+'" data-carrier="'+esc(s.carrier_id)+'"'):'')+
 (q.selected_carrier===s.carrier_id&&q.selected_carrier?'<span class="tag">Selecionada</span>':'')+'</div>').join('');
 modal('Detalhes da cotação','<div class="quote-detail-head">'+quoteStatus(q)+'<p>'+esc(q.company_name)+' · '+esc(quoteDate(q.created_at))+'</p><strong>'+esc(q.input.origin_zipcode)+' → '+esc(q.input.destination_zipcode)+'</strong><p>'+esc(q.input.weight)+' kg · '+esc(q.input.volumes||1)+' volume(s)</p></div>'+
 (expired?'<p class="notice">Cotação expirada. Crie uma nova para selecionar uma opção.</p>':'')+
 '<div class="quote-options">'+(choices||'<p>Nenhuma transportadora disponível para esta carga.</p>')+'</div>'+
 (editable?'<div class="form-actions">'+btn('Cancelar cotação','workspace-cancel','outline','data-id="'+esc(q.id)+'"')+'</div>':''));
}
function invoiceRows(status){return data.invoices.filter(v=>!status||v.status===status).map(v=>row(companyName(v.company_id)+' · '+v.period,money(v.amount),act('Imprimir','print-invoice',v.id)+(['owner','admin','manager','finance'].includes(user.role)?act('Marcar paga','pay-invoice',v.id):''),v.status)).join('')||empty();}
function usageRows(period){return (data.usageDetails||[]).filter(x=>!period||x.period===period).map(x=>row(x.endpoint,companyName(x.company_id)+' · '+x.hour+' UTC · '+x.app_id+' · '+x.key_id,num(x.units)+' unidades')).join('')||empty('Sem consumo registrado.');}
function responseView(r){return '<div class="between"><span class="tag '+(r.status>=400?'bad':'')+'">HTTP '+r.status+'</span><small>'+r.ms+' ms</small></div><pre class="code">'+esc(JSON.stringify(r.body,null,2))+'</pre><div class="actions">'+btn('Exportar JSON','export-response','small outline')+'</div>';}
let dashboardRequest=0;
async function refresh(){data=await api('/dashboard');shell();}
async function loadDashboard(){
 const request=++dashboardRequest;
 try{const result=await api('/dashboard');if(request!==dashboardRequest||!token)return;data=result;user=result.me||user;shell();}
 catch(err){if(request!==dashboardRequest)return;const box=$('.pending-panel');if(box)box.innerHTML='<h3>Não foi possível atualizar os indicadores</h3><p>'+esc(err.message)+'</p>'+btn('Tentar novamente','retry-dashboard','outline');}
}
async function enter(t,u){token=t;user=u;data=null;sessionStorage.setItem('meridra-session',t);page='overview';close();shell();window.scrollTo(0,0);void loadDashboard();}
function formModal(title,kind,fields,submit='Salvar'){modal(title,'<form data-form="'+kind+'"><div class="form-grid">'+fields+'</div><div class="form-actions"><button class="btn">'+submit+'</button></div></form>');}
function createApp(){formModal('Nova aplicação','new-app',companySelect()+field('Nome','name','text','','required',true)+field('Descrição','description','text','','',true)+select('Ambiente','environment',[['sandbox','Sandbox'],['commercial','Comercial demonstrativo']],true));}
function createKey(){formModal('Gerar credencial','new-key',select('Aplicação','app_id',appOptions(),true)+field('Nome da chave','name','text','Integração','required',true),'Gerar chave');}
function subscriptionModal(){formModal('Gerenciar assinatura','subscription',companySelect()+select('Plano','plan_id',data.plans.map(p=>[p.id,p.name]),true)+select('Ação','action',[['upgrade','Alterar plano'],['renew','Renovar'],['cancel','Cancelar'],['credits','Adicionar créditos'],...(user.role==='owner'||user.role==='admin'?[['suspend','Suspender'],['activate','Reativar']]:[])],true)+field('Créditos adicionais','units','number',0,'min="0" max="100000"')+field('Limite financeiro (R$)','financial_limit','number','','min="0" step="0.01"'));}
function download(name,content,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
function csv(name,rows){if(!rows.length)return toast('Sem registros para exportar.');const cols=Object.keys(rows[0]),cell=v=>'"'+String(v??'').replaceAll('"','""').replace(/^[=+@-]/,"'$&")+'"';download(name,'\ufeff'+[cols.map(cell).join(';'),...rows.map(r=>cols.map(k=>cell(r[k])).join(';'))].join('\n'),'text/csv;charset=utf-8');}
function excel(rows){if(!rows.length)return toast('Sem registros para exportar.');const cols=Object.keys(rows[0]),line=a=>'<Row>'+a.map(x=>'<Cell><Data ss:Type="String">'+esc(x)+'</Data></Cell>').join('')+'</Row>';download('Meridra-faturas.xls','<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Faturas"><Table>'+line(cols)+rows.map(r=>line(cols.map(k=>r[k]))).join('')+'</Table></Worksheet></Workbook>','application/vnd.ms-excel');}
function details(title,obj){modal(title,'<pre class="code">'+esc(JSON.stringify(obj,null,2))+'</pre>'+btn('Copiar JSON','copy-detail','small outline'));}
let detailValue=null, quoted=[];
function showDetail(title,obj){detailValue=obj;details(title,obj);}
async function action(el){
 const a=el.dataset.action,id=el.dataset.id;
 if(a==='journey-step'){const messages=['Informe CEPs, peso, dimensões e modalidade no simulador ou envie o JSON pela API.','Compare os serviços disponíveis por preço e prazo. A cobertura e os limites são avaliados em cada consulta.','Consulte o consumo por aplicação e período no portal. Chaves e permissões controlam o acesso.'];document.querySelectorAll('[data-action=journey-step]').forEach(b=>b.setAttribute('aria-pressed',String(b===el)));$('#journey-detail').textContent=messages[Number(el.dataset.step)];return;}
 if(a==='workspace-new'){newWorkspaceQuote();return;}
 if(a==='workspace-refresh'){await loadQuoteWorkspace();return;}
 if(a==='workspace-clear'){quoteState={page:1,source:'',status:'',q:''};await loadQuoteWorkspace();return;}
 if(a==='workspace-prev'||a==='workspace-next'){quoteState.page=Math.max(1,quoteState.page+(a==='workspace-next'?1:-1));await loadQuoteWorkspace();return;}
 if(a==='workspace-detail'){const q=quoteData?.items.find(x=>x.id===id);if(q)quoteWorkspaceDetail(q);return;}
 if(a==='workspace-select'||a==='workspace-cancel'){
  const q=quoteData?.items.find(x=>x.id===id),carrier=el.dataset.carrier||'';
  const option=q?.result.services?.find(x=>x.carrier_id===carrier);
  if(!q||(a==='workspace-select'&&!option))return;
  modal(a==='workspace-select'?'Confirmar seleção':'Cancelar cotação','<p>'+(option?'Selecionar '+esc(option.carrier)+' por '+money(option.price)+'?':'Encerrar esta cotação sem selecionar transportadora?')+'</p><div class="form-actions">'+
   btn('Confirmar','workspace-confirm','','data-id="'+esc(id)+'" data-mode="'+(a==='workspace-select'?'select':'cancel')+'" data-carrier="'+esc(carrier)+'"')+btn('Voltar','close','outline')+'</div>');return;
 }
 if(a==='workspace-confirm'){
  el.disabled=true;
  try{await api('/workspace/quotes/'+encodeURIComponent(id)+'/'+el.dataset.mode,{carrier_id:el.dataset.carrier});close();await loadQuoteWorkspace();toast('Cotação atualizada.');}finally{el.disabled=false;}return;
 }
 if(a==='retry-dashboard'){void loadDashboard();return;}
 if(a==='close'){close();return;}
 if(a==='home'){close();landing();window.scrollTo(0,0);return;}
 if(a==='menu'){$('#topnav')?.classList.toggle('open');return;}
 if(a==='side'){$('#sidebar')?.classList.toggle('open');return;}
 if(a==='jump'){if(!$('#'+el.dataset.target))landing();$('#'+el.dataset.target)?.scrollIntoView({behavior:'smooth'});$('#topnav')?.classList.remove('open');return;}
 if(a==='login'){loginModal();return;}
 if(a==='signup'){signupModal(el.dataset.plan);return;}
 if(a==='contact'){contactModal();return;}
 if(a==='docs'||a==='status'){close();if(user&&a==='docs'){page='docs';shell();}else{publicView(a);window.scrollTo(0,0);}return;}
 if(a==='go'){const p=el.dataset.page||'playground';if(!permitted(p)){toast('Acesso disponível em outro perfil.');return;}page=p;shell();window.scrollTo(0,0);return;}
 if(a==='logout'){++dashboardRequest;try{await api('/auth/logout',{});}finally{token='';user=null;data=null;playKey='';lastResponse=null;sessionStorage.removeItem('meridra-session');close();landing();window.scrollTo(0,0);}return;}
 if(a==='new-app'){createApp();return;}
 if(a==='new-key'){if(!data.apps.length){toast('Cadastre uma aplicação primeiro.');return;}createKey();return;}
 if(a==='subscription'){subscriptionModal();return;}
 if(a==='edit-plan'){formModal('Configurar plano','edit-plan',select('Plano','id',data.plans.map(p=>[p.id,p.name]),true)+field('Franquia mensal','quota','number',100,'min="1" required')+field('Limite por minuto','rpm','number',5,'min="1" required')+field('Mensalidade simulada','price','number',0,'min="0" step="0.01" required',true));return;}
 if(a==='new-company'){formModal('Nova empresa','new-company',field('Empresa','name','text','','required',true)+field('E-mail','email','email','','required',true)+field('Senha inicial','password','password','','minlength="10" required',true)+select('Plano','plan',data.plans.filter(p=>p.id!=='demo').map(p=>[p.id,p.name]),true),'Cadastrar');return;}
 if(a==='new-user'){formModal('Convidar usuário','new-user',companySelect()+field('Nome','name','text','','required',true)+field('E-mail','email','email','','required',true)+field('Senha inicial','password','password','','minlength="10" required',true)+select('Perfil','role',[[ 'developer','Desenvolvedor'],['finance','Financeiro'],...(['owner','admin'].includes(user.role)?[['manager','Gestor'],['operations','Operações'],['admin','Administrador']]:[])],true),'Criar acesso');return;}
 if(a==='new-carrier'){formModal('Nova transportadora','new-carrier',field('Nome','name','text','','required',true)+select('Modalidade','service',['Econômica','Convencional','Expressa','Mesmo dia','Agendada','Carga fracionada'].map(x=>[x,x]),true)+field('Tarifa base','base','number',10,'min="0" step="0.01" required')+field('Dias','days','number',2,'min="0" max="60" required'));return;}
 if(a==='edit-carrier'){const c=data.carriers.find(x=>x.id===id);formModal('Editar '+c.name,'edit-carrier',field('Tarifa base','base','number',c.base,'min="0" step="0.01" required')+field('Dias de transporte','days','number',c.days,'min="0" max="60" required')+
 [['Preço por kg','per_kg'],['Adicional por volume','extra'],['Seguro (fração)','insurance'],['Desconto (fração)','discount'],['Preparação (dias)','prep'],['Horário limite','cutoff'],['Peso máximo (kg)','max_weight'],['Dimensão máxima (cm)','max_dimension']].map(([label,k])=>field(label,k,'number',c[k],'min="0" step="any" required')).join('')+select('Disponibilidade','active',[['true','Ativa'],['false','Suspensa']],true));overlay.querySelector('form').dataset.id=id;overlay.querySelector('[name=active]').value=String(!!c.active);return;}
 if(a==='new-tariff'){formModal('Nova faixa tarifária','new-tariff',select('Transportadora','carrier_id',data.carriers.map(c=>[c.id,c.name]),true)+field('Peso máximo (kg)','max_weight','number',10,'min="0.01" step="any" required')+field('Multiplicador','multiplier','number',1,'min="0.01" step="any" required'));return;}
 if(a==='new-coverage'){formModal('Nova cobertura','new-coverage',select('Transportadora','carrier_id',data.carriers.map(c=>[c.id,c.name]),true)+field('CEP inicial','min_zip','text','00000000','pattern="[0-9]{8}" required')+field('CEP final','max_zip','text','99999999','pattern="[0-9]{8}" required')+field('Região','region','text','','required',true));return;}
 if(a==='new-holiday'){formModal('Configurar feriado','new-holiday',field('Data','date','date','','required')+field('Nome','name','text','','required'));return;}
 if(a==='new-incident'){formModal('Registrar incidente','new-incident',field('Título','title','text','','required',true)+select('Estado','status',[['investigando','Investigando'],['manutenção','Manutenção'],['resolvido','Resolvido']],true)+'<label class="field full">Descrição<textarea name="detail" required></textarea></label>');return;}
 if(a==='revoke-key'){modal('Revogar credencial','<p>A chave deixará de funcionar imediatamente.</p><div class="form-actions">'+btn('Confirmar revogação','confirm-revoke','','data-id="'+esc(id)+'"')+'</div>');return;}
 if(a==='confirm-revoke'){await api('/manage/keys/revoke',{id});close();await refresh();toast('Credencial revogada.');return;}
 if(a==='toggle-app'){let x=data.apps.find(v=>v.id===id);await api('/manage/app-status',{id,status:x.status==='active'?'suspended':'active'});await refresh();toast('Aplicação atualizada.');return;}
 if(a==='toggle-company'){let x=data.companies.find(v=>v.id===id);await api('/manage/company-status',{id,status:x.status==='active'?'suspended':'active'});await refresh();toast('Empresa atualizada.');return;}
 if(a==='toggle-user'){let x=data.users.find(v=>v.id===id);await api('/manage/user-status',{id,status:x.status==='active'?'suspended':'active'});await refresh();toast('Usuário atualizado.');return;}
 if(a==='pay-invoice'){await api('/manage/invoice',{id,status:'paga simulada'});await refresh();toast('Pagamento simulado registrado.');return;}
 if(a==='print-invoice'){let v=data.invoices.find(x=>x.id===id);modal('Fatura demonstrativa','<div class="print-invoice"><h2>Meridra</h2><p>Fatura '+esc(v.id)+'</p><p>'+esc(companyName(v.company_id))+' · '+esc(v.period)+'</p><h3>'+money(v.amount-v.credit)+'</h3><p>'+esc(v.status)+'</p><small>Documento demonstrativo sem cobrança real.</small></div><div class="form-actions">'+btn('Imprimir / salvar PDF','print')+'</div>');return;}
 if(a==='print'){window.print();return;}
 if(a==='export-invoices'){let s=$('#invoice-filter')?.value||'';excel(data.invoices.filter(v=>!s||v.status===s));return;}
 if(a==='export-usage'){const p=$('#usage-filter')?.value||'';csv('Meridra-consumo.csv',(data.usageDetails||[]).filter(x=>!p||x.period===p));return;}
 if(a==='export-response'){if(lastResponse)download('Meridra-resposta.json',JSON.stringify(lastResponse.body,null,2),'application/json');return;}
 if(a==='openapi'){const r=await fetch('/openapi.json');download('Meridra-openapi.json',await r.text(),'application/json');return;}
 if(a==='postman'){const r=await fetch('/postman.json');download('Meridra-postman.json',await r.text(),'application/json');return;}
 if(a==='copy-code'||a==='copy-detail'){const t=a==='copy-code'?$('#example-code').textContent:JSON.stringify(detailValue,null,2);await navigator.clipboard.writeText(t);toast('Copiado.');return;}
 if(a==='history-quote'){const q=data.quotes[Number(id)];showDetail('Cotação '+q.id,JSON.parse(q.result));return;}
 if(a==='quote-detail'){let q=quoted[Number(el.dataset.index)];if(q)showDetail(q.carrier,q);return;}
 if(a==='commercial-detail'){showDetail('Indicadores comerciais',{historico:'Sintético',regioes:data.regions,meses:data.history});return;}
 if(a==='region-detail'){showDetail('Região',data.regions[Number(el.dataset.index)]);return;}
 if(a==='carrier-detail'){showDetail('Condições da transportadora',{transportadora:data.carriers.find(c=>c.id===id),faixas:data.tariffRules.filter(c=>c.carrier_id===id),cobertura:data.coverage.filter(c=>c.carrier_id===id)});return;}
 if(a==='chart-detail'){const x=data.history.slice(-12)[Number(el.dataset.index)];if(x)showDetail('Histórico sintético',x);return;}
 if(a==='log-detail'){showDetail('Requisição',data.logs.find(x=>x.id===id));return;}
 if(a==='audit-detail'){showDetail('Registro de auditoria',data.audit.find(x=>x.id===id));return;}
 if(a==='refresh'){await refresh();toast('Dados atualizados.');return;}
 if(a==='format'){const el=$('[data-form=playground] [name=body]');el.value=JSON.stringify(JSON.parse(el.value),null,2);return;}
}
document.addEventListener('click',async e=>{const el=e.target.closest('[data-action]');if(!el)return;e.preventDefault();try{await action(el);}catch(err){toast(err.message);}});
document.addEventListener('change',e=>{
 if(e.target.name==='profile'){const f=e.target.form;f.elements.email.value=e.target.value+'@meridra.demo';f.elements.password.value='Meridra2026!';}
 if(e.target.id==='invoice-filter')$('#invoice-rows').innerHTML=invoiceRows(e.target.value);
 if(e.target.id==='usage-filter')$('#usage-detail').innerHTML=usageRows(e.target.value);
 if(e.target.id==='lang-select')$('#example-code').textContent=codeExample(e.target.value);
 if(e.target.id==='sort-results'&&quoted.length){quoted.sort((a,b)=>a[e.target.value]-b[e.target.value]);let target=$('#public-results')||$('#play-response');if(target){target.innerHTML=results(quoted);target.querySelector('select').value=e.target.value;}}
});
document.addEventListener('input',e=>{if(e.target.id==='search'){const q=e.target.value.toLocaleLowerCase('pt-BR');document.querySelectorAll('#search-list .row-item').forEach(x=>x.hidden=!x.textContent.toLocaleLowerCase('pt-BR').includes(q));}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){close();$('#sidebar')?.classList.remove('open');}});
document.addEventListener('submit',async e=>{
 const f=e.target,kind=f.dataset.form;if(!kind)return;e.preventDefault();const b=Object.fromEntries(new FormData(f)),submit=f.querySelector('button:not([type=button])');if(submit)submit.disabled=true;
 f.querySelector('.form-error')?.remove();const submitText=submit?.textContent;if(kind==='login'&&submit){submit.textContent='Entrando…';submit.setAttribute('aria-busy','true');}
 try{
 if(kind==='quote-filter'){quoteState={page:1,q:b.q||'',source:b.source||'',status:b.status||''};await loadQuoteWorkspace();return;}
 if(kind==='workspace-create'){
  const input=quoteInput(f);delete input.company_id;const r=await api('/workspace/quotes',{company_id:b.company_id,input});
  close();quoteState={page:1,source:'',status:'',q:''};await loadQuoteWorkspace(r.id);toast('Cotação registrada.');return;
 }
 if(kind==='login'){const r=await api('/auth/login',{...b,demo_workspace_token:sessionStorage.getItem('meridra-workspace')||''});if(r.workspace_token)sessionStorage.setItem('meridra-workspace',r.workspace_token);await enter(r.token,r.user);}
 else if(kind==='signup'){await api('/auth/signup',b);close();toast('Empresa cadastrada. Entre com suas credenciais.');loginModal();const form=overlay.querySelector('form');form.elements.email.value=b.email;form.elements.password.value=b.password;}
 else if(kind==='contact'){await api('/contact',b);close();toast('Contato registrado.');}
 else if(kind==='public-quote'){const r=await api('/public/quote',quoteInput(f));quoted=r.services.sort((a,b)=>a.price-b.price);$('#public-results').innerHTML=results(quoted);}
 else if(kind==='playground'){
 playKey=b.api_key;const ep=b.endpoint.replace('{id}',encodeURIComponent(prompt('ID da cotação')||''));const method=['/v1/quotes','/v1/prices','/v1/deadlines','/v1/quotes/batch'].includes(ep)?'POST':'GET';
 const body=method==='POST'?JSON.stringify(JSON.parse(b.body)):undefined,start=performance.now();
 const r=await fetch(API+ep,{method,headers:{'X-API-Key':playKey,'Content-Type':'application/json','Idempotency-Key':crypto.randomUUID()},body});
 lastResponse={status:r.status,ms:Math.round(performance.now()-start),body:await r.json()};$('#play-response').innerHTML=responseView(lastResponse);data=await api('/dashboard');
 }
 else if(kind==='sandbox'){const r=await api('/sandbox',b);$('#sandbox-result').innerHTML='<div class="notice">HTTP '+r.status+' · '+esc(r.message)+'</div>';}
 else{
 const routes={'new-app':'apps','new-key':'keys','subscription':'subscription','new-company':'companies','new-user':'users','new-carrier':'carrier-create','edit-carrier':'carrier','new-incident':'incidents','edit-plan':'plan','new-tariff':'tariff','new-coverage':'coverage','new-holiday':'holiday'};
 if(!routes[kind])throw Error('Ação desconhecida.');
 if(kind==='edit-carrier'){b.id=f.dataset.id;b.base=Number(b.base);b.days=Number(b.days);b.active=b.active==='true';}
 const r=await api('/manage/'+routes[kind],b);close();await refresh();
 if(kind==='new-key'){playKey=r.key;modal('Credencial criada','<p>Copie agora. A chave completa não será exibida novamente.</p><pre class="code" id="secret-key">'+esc(r.key)+'</pre>'+btn('Copiar chave','copy-key','outline')+btn('Fechar','close','small'));}else toast('Operação concluída.');
 }
 }catch(err){if(kind==='login'){const msg=document.createElement('p');msg.className='error form-error';msg.setAttribute('role','alert');msg.textContent=err.message;f.append(msg);}else toast(err.message||'Falha de conexão.');}finally{if(submit){submit.disabled=false;if(submitText)submit.textContent=submitText;submit.removeAttribute('aria-busy');}}
});
document.addEventListener('click',async e=>{if(e.target.closest('[data-action=copy-key]')){try{await navigator.clipboard.writeText($('#secret-key').textContent);toast('Chave copiada.');}catch{toast('Selecione e copie a chave.');}}});
async function init(){
 landing();
 void api('/public').then(r=>{publicData=r;if($('#public-plans'))$('#public-plans').innerHTML=planCards();}).catch(()=>{});
 if(token){try{data=await api('/dashboard');user=data.me||{name:'Equipe Meridra',role:data.role};shell();}catch(err){if(err.status===401){token='';sessionStorage.removeItem('meridra-session');}else toast(err.message);}}
}
init();
