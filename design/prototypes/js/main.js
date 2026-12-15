/* Inicialização. Carrega por último: todas as funções já existem.
   Visões: #design-system (padrão) | #prototipo. Parâmetros de URL (uso local / automação):
     ?embed=1            modo captura: sem barra do protótipo, viewport ocupa a janela, sem animações e sem toasts
     &view=app|ds        &page=painel|funcionarios|funcDet|terminais|trmDet  &emp=<id>  &trm=<key>
     &sim=<estado>       ver lista em #simSel ou specifications/states.md       &deps=0|1  &soon=0|1  &collapsed=1
     &q= &st= &role= &pin=  (filtros de Funcionários)   &tq= &tst=  (filtros de Terminais)
     &prod=<id>  &pq= &pcat= &pmode= &pstor= &pst=  (Produtos, Módulo 2)
     &action=<ação>      ver JG.actions (abrir modal, menu, criar registro etc.)
   API: window.JG (usada por prototypes/tools/capture.mjs). */
const params=new URLSearchParams(location.search);
const EMBED=params.get('embed')==='1';
if(EMBED){document.body.classList.add('embed');if(params.get('toasts')!=='1')document.body.classList.add('no-toasts')}

dev.innerHTML='<div id="appRoot" style="height:100%"></div><div class="toasts" role="status" aria-live="polite"></div>';
root=document.getElementById('appRoot');
const roDev=new ResizeObserver(()=>{const w=dev.clientWidth;if(!w)return;const bp=w<640?'m':w<1024?'t':'d';if(dev.dataset.bp!==bp){dev.dataset.bp=bp;S.drawer=false;closeRM();if(document.body.dataset.view==='app')renderApp();if(document.body.dataset.view==='terminal')renderTerminal()}});
roDev.observe(dev);
const bpNow=()=>{const w=dev.clientWidth;dev.dataset.bp=w<640?'m':w<1024?'t':'d'};

/* altura da barra do protótipo */
const pbar=document.querySelector('.pbar');new ResizeObserver(()=>document.documentElement.style.setProperty('--pbh',(EMBED?0:pbar.offsetHeight)+'px')).observe(pbar);

/* troca de visão (hash) */
function setView(v){document.body.dataset.view=v;document.querySelectorAll('[data-view]').forEach(b=>{if(b.tagName==='BUTTON')b.setAttribute('aria-pressed',b.dataset.view===v)});closeModal();if(v==='app'){bpNow();renderApp()}if(v==='terminal'){bpNow();renderTerminal()}if(!EMBED)window.scrollTo(0,0)}
document.querySelectorAll('.pbar [data-view]').forEach(b=>b.onclick=()=>{const v=b.dataset.view,h={app:'prototipo',terminal:'terminal',ds:'design-system'}[v];try{history.replaceState(null,'','#'+h)}catch(_){location.hash=h}setView(v)});
const hashView=()=>location.hash==='#prototipo'?'app':location.hash==='#terminal'?'terminal':'ds';
const fromHash=()=>setView(['app','terminal'].includes(params.get('view'))?params.get('view'):hashView());
window.addEventListener('hashchange',()=>setView(hashView()));

document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;const L=document.getElementById('layer');if(L){if(L.dataset.dismiss)closeModal();return}const rmn=dev.querySelector('.rmenu');if(rmn){const f=rmn._from;closeRM();f?.focus();return}if(S.drawer){S.drawer=false;renderApp();dev.querySelector('[data-act=drawer]')?.focus()}else if(S.menu){S.menu=false;renderApp();dev.querySelector('[data-act=user]')?.focus()}});

/* ---------- API de automação ---------- */
const frames=(n=2)=>new Promise(r=>{const f=()=>--n?requestAnimationFrame(f):r();requestAnimationFrame(f)});
/* Abre o menu de ações da linha visível (tabela ou card), rolando até ela antes. */
async function openVisibleMenu(sel,open){const b=[...dev.querySelectorAll(sel)].find(x=>x.offsetParent!==null);if(!b)throw new Error('JG: linha não encontrada '+sel);b.closest('tr,.mcard').scrollIntoView({block:'center'});await frames(3);open(b)}
/* Estados de A01 para captura (síncronos, sem temporizador). */
function authState(st){
  const fill=()=>{A.email=SESSION.email;A.pw=LOGIN.password};
  S.auth=false;
  const M={
    'invalid-fields':()=>{A.view='login';submitLogin()},
    'password-visible':()=>{fill();A.showPw=true},
    'authenticating':()=>{fill();submitLogin(true)},
    'success':()=>{fill();A.status='success'},
    'wrong-credentials':()=>{A.email=SESSION.email;A.pw='';A.alert='invalid'},
    'network-error':()=>{fill();A.alert='network'},
    'unavailable':()=>{fill();A.alert='unavailable'},
    'session-expired':()=>{A.email=SESSION.email;A.notice='expired'},
    'logged-out':()=>{A.notice='loggedOut'},
    'forgot':()=>{A.view='forgot';A.fEmail=''},
    'forgot-sending':()=>{A.view='forgot';A.fEmail=SESSION.email;submitForgot(true)},
    'forgot-network-error':()=>{A.view='forgot';A.fEmail=SESSION.email;A.fAlert='network'},
    'forgot-sent':()=>{A.view='sent';A.fEmail=SESSION.email},
    'reset':()=>{A.view='reset'},
    'reset-mismatch':()=>{A.view='reset';A.r1=FIXTURES.demo.resetPasswordSample.new;A.r2=FIXTURES.demo.resetPasswordSample.mismatch;submitReset()},
    'reset-saving':()=>{A.view='reset';A.r1=A.r2=FIXTURES.demo.resetPasswordSample.new;submitReset(true)},
    'reset-invalid-link':()=>{A.view='invalid'},
    'reset-done':()=>{A.view='done'},
    'login-after-reset':()=>{A.view='login';A.notice='resetDone'},
  };
  if(!M[st])throw new Error('JG: estado de login desconhecido '+st);
  M[st]();renderApp();
}
/* Módulo 2: preenche o cadastro com um produto válido (dados de fixtures.demo.catalog). */
function fillProd(){Object.assign(PS.form,{name:FIXTURES.demo.catalog.newProductName,cat:1,unit:'g',ctl:'bulk',stor:'refrigerated',min:'1000'})}
function goPres(id){const x=PRES.find(k=>k.id===id);goProd(x.productId)}
const byId=id=>DB().find(x=>x.id===+id), byKey=k=>TDB().find(x=>x.k===+k);
const JG={
  version:document.documentElement.dataset.version,
  S,F,TF,PF,PS,
  /* Aplica um estado declarativo e redesenha. Campos: page, emp, trm, sim, deps, soon, collapsed, vp, filters{q,st,role,pin}, tfilters{q,st} */
  apply(o={}){
    if(o.sim){S.sim=o.sim;simSel.value=o.sim}
    if('deps' in o){S.deps=!!o.deps;document.getElementById('depChk').checked=S.deps}
    if('soon' in o){S.soon=!!o.soon;document.getElementById('soonChk').checked=S.soon}
    if('collapsed' in o)S.collapsed=!!o.collapsed;
    if(o.filters)Object.assign(F,o.filters,{pg:o.filters.pg||1});
    if(o.tfilters)Object.assign(TF,o.tfilters);
    if(o.emp!=null)S.empId=+o.emp;
    if(o.trm!=null)S.trmId=+o.trm;
    if(o.prod!=null)PS.prodId=+o.prod;
    if(o.pfilters)Object.assign(PF,o.pfilters,{pg:o.pfilters.pg||1});
    if(o.kfilters)Object.assign(KF,o.kfilters,{pg:o.kfilters.pg||1});
    if(o.mfilters)Object.assign(MF,o.mfilters,{pg:o.mfilters.pg||1});
    if(o.kprod!=null)KS.prodId=+o.kprod;
    if(o.view==='terminal'){if(o.tsim){T.sim=o.tsim;document.getElementById('tsimSel').value=o.tsim}if(document.body.dataset.view!=='terminal')setView('terminal');else{bpNow();renderTerminal()}return JG.ready()}
    if(o.page)S.page=o.page;
    if(o.auth===false){S.auth=false;A.view='login'}
    if(o.vp&&!EMBED)document.querySelector('[data-vp='+o.vp+']')?.click();
    if(document.body.dataset.view!=='app')setView('app');else{bpNow();renderApp()}
    return JG.ready();
  },
  /* Ações síncronas para chegar a estados que dependem de interação. */
  actions:{
    'drawer':()=>{S.drawer=true;renderApp()},
    'user-menu':()=>{S.menu=true;renderApp()},
    'emp-row-menu':id=>openVisibleMenu('[data-rm="'+id+'"]',b=>openRM(b,+id)),
    'trm-row-menu':k=>openVisibleMenu('[data-rt="'+k+'"]',b=>openRT(b,+k)),
    'new-employee':()=>newEmp(),
    'new-employee-invalid':()=>{newEmp();document.querySelector('#layer [data-ok]').click()},
    'employee-created':()=>{const d=FIXTURES.demo,id=Math.max(...EMP.map(x=>x.id))+1;EMP.push({id,n:d.newEmployeeName,roles:[],active:true,pin:false});S.created=id;goEmp(id)},
    'pin':id=>pinModal(byId(id)),
    'pin-mismatch':id=>{pinModal(byId(id));document.getElementById('p1').value='1234';document.getElementById('p2').value='1235';document.querySelector('#layer [data-ok]').click()},
    'deactivate':id=>askDeact(byId(id)),
    'revoke-admin-role':id=>{goEmp(+id);const i=dev.querySelector('[data-role=administrator]');i.checked=false;roleChange(i)},
    'session-expired':()=>mExp(()=>{S.next=S.page;signOut('expired',true)}),
    'auth':st=>authState(st),
    't01':st=>t01State(st),
    't02':st=>t02State(st),
    't03':st=>t03State(st),'t04':st=>t04State(st),'t05':st=>t05State(st),
    /* Módulo 3 · estoque no terminal */
    't06':st=>opState('receipt',st),'t07':st=>opState('withdrawal',st),'t08':st=>opState('transfer',st),'t10':st=>opState('correction',st),
    't09':st=>t09State(st),'t11':st=>t11State(st),
    'new-terminal':()=>newTrm(),
    /* Módulo 3 · estoque no painel (A12, A13, A11) */
    'stock-detail':id=>goStock(+id),
    'mov-detail':id=>movDetail(+id),
    'dest-deactivate':id=>refToggle('dest',+id),
    'dest-add-duplicate':()=>{S.page='catalogo';renderApp();dev.querySelector('#add-dest').value='cozinha';refAdd('dest')},
    /* Módulo 2 · catálogo (A09–A11) */
    'prod-new':()=>openProdForm(false),
    'prod-new-invalid':()=>{openProdForm(false);submitProd()},
    'prod-new-filled':()=>{openProdForm(false);fillProd();renderApp()},
    'prod-saving':()=>{openProdForm(false);fillProd();renderApp();submitProd(true)},
    'prod-save-error':()=>{openProdForm(false);fillProd();PS.form.alert='fail';renderApp()},
    'prod-edit':id=>{PS.prodId=+id;openProdForm(true)},
    'prod-created':()=>{const d=FIXTURES.demo.catalog,id=Math.max(...PRODS.map(p=>p.id))+1;PRODS.push({id,name:d.newProductName,categoryId:1,baseUnit:'g',controlMode:'bulk',storageType:'refrigerated',minStock:null,active:true});PS.created=id;goProd(id)},
    'prod-reactivate-conflict':()=>{PRODS.push({id:99,name:'Farinha de trigo',categoryId:2,baseUnit:'g',controlMode:'bulk',storageType:'dry',minStock:null,active:true});goProd(15);reactProd(curP())},
    'prod-unit-conversion':()=>{PS.prodId=1;openProdForm(true);Object.assign(PS.form,{unit:'ml',cA:'1',cB:'1'});renderApp()},
    'prod-unit-conversion-fraction':()=>{PS.prodId=1;openProdForm(true);Object.assign(PS.form,{unit:'ml',cA:'3',cB:'2'});renderApp();submitProd()},
    'prod-unit-change-free':()=>{PS.prodId=8;openProdForm(true);Object.assign(PS.form,{unit:'un'});renderApp()},
    'prod-deactivate':id=>{goProd(+id);askProdDeact(curP())},
    'pres-new':id=>{goProd(+id);presModal(curP())},
    'pres-new-pack':id=>{goProd(+id);presModal(curP());const L=document.getElementById('layer');const r=L.querySelector('[data-testid="pres.form-kind-pack"]');r.checked=true;r.dispatchEvent(new Event('change'));L.querySelector('#pQty').value='24';L.querySelector('#pQty').dispatchEvent(new Event('input'));L.querySelector('#pDescP').value='Caixa com 24'},
    'pres-edit':id=>{goPres(+id);presModal(curP(),{edit:PRES.find(x=>x.id===+id)})},
    'pres-orphan':id=>{const x=PRES.find(k=>k.id===+id);x.active=false;goPres(+id)},
    'pres-deactivate':id=>{goPres(+id);askPresDeact(PRES.find(x=>x.id===+id))},
    'code-add':id=>{goPres(+id);PS.code={presId:+id,value:'',sym:'ean13',msg:null,busy:false};renderApp();dev.querySelector('#acode').focus()},
    'code-duplicate':id=>{goPres(+id);PS.code={presId:+id,value:FIXTURES.demo.catalog.duplicateCode,sym:'ean13',msg:null,busy:false};renderApp();codeSave()},
    'code-invalid':id=>{goPres(+id);PS.code={presId:+id,value:FIXTURES.demo.catalog.invalidCheckDigitCode,sym:'ean13',msg:null,busy:false};renderApp();codeSave()},
    'code-saving':id=>{goPres(+id);PS.code={presId:+id,value:FIXTURES.demo.catalog.newValidCode,sym:'ean13',msg:null,busy:false};renderApp();codeSave(true);dev.querySelector('[data-testid="code.form"]').scrollIntoView({block:'center'})},
    'code-deactivate':id=>{const x=PRES.find(k=>k.barcodes.some(b=>b.id===+id));goPres(x.id);askCodeDeact(+id)},
    'ref-add-duplicate':()=>{S.page='catalogo';RS.add.cat=FIXTURES.demo.catalog.duplicateCategory;renderApp();refAdd('cat')},
    'ref-rename':id=>{S.page='catalogo';const x=BRANDS.find(b=>b.id===+id);RS.ren={k:'brand',id:x.id,value:x.name,err:null,busy:false};renderApp();dev.querySelector('#ren-brand').focus()},
    'loc-edit':id=>{S.page='catalogo';const x=LOCS.find(l=>l.id===+id);RS.ren={k:'loc',id:x.id,value:x.name,type:x.storageType,err:null,busy:false};renderApp();dev.querySelector('#ren-loc').focus()},
    'loc-add-duplicate':()=>{S.page='catalogo';RS.add.loc=FIXTURES.demo.catalog.duplicateLocation;RS.addType='frozen';renderApp();refAdd('loc')},
    'loc-deactivate':id=>{S.page='catalogo';renderApp();refToggle('loc',+id)},
    'trm-location':k=>{S.page='trmDet';S.trmId=+k;renderApp();askTrmLoc(curT())},
    'cat-deactivate':id=>{S.page='catalogo';renderApp();refToggle('cat',+id)},
    'terminal-created':()=>{const code=genCode(),k=Math.max(...TRM.map(x=>x.k))+1;TRM.push({k,n:FIXTURES.demo.newTerminalName,id:shortId(code),st:'pendente',code});S.newCode={k,code};goTrm(k)},
    'revoke':k=>askRevoke(byKey(k)),
    'revoke-ack':k=>{askRevoke(byKey(k));const c=document.getElementById('ackRev');c.checked=true;c.dispatchEvent(new Event('change'))},
  },
  run(spec){if(!spec)return JG.ready();const [name,arg]=String(spec).split(':');const fn=JG.actions[name];if(!fn)throw new Error('JG: ação desconhecida '+name);return Promise.resolve(fn(arg)).then(()=>JG.ready())},
  ready(){return (document.fonts?document.fonts.ready:Promise.resolve()).then(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))},
};
window.JG=JG;

/* estado inicial: hash + parâmetros de URL */
fromHash();
if(params.get('view')==='terminal'){
  const o={view:'terminal'};if(params.has('tsim'))o.tsim=params.get('tsim');JG.apply(o);if(params.has('action'))JG.run(params.get('action'));
}else if(params.get('view')==='app'||params.has('page')){
  const o={};['page','emp','trm','prod','sim'].forEach(k=>{if(params.has(k))o[k]=params.get(k)});
  ['deps','soon','collapsed'].forEach(k=>{if(params.has(k))o[k]=params.get(k)==='1'});
  if(!EMBED&&params.has('vp'))o.vp=params.get('vp');
  const f={};['q','st','role','pin'].forEach(k=>{if(params.has(k))f[k]=params.get(k)});if(Object.keys(f).length)o.filters=f;
  const pf={};[['pq','q'],['pcat','cat'],['pmode','mode'],['pstor','stor'],['pst','st']].forEach(([a,b])=>{if(params.has(a))pf[b]=params.get(a)});if(Object.keys(pf).length)o.pfilters=pf;
  const tf={};if(params.has('tq'))tf.q=params.get('tq');if(params.has('tst'))tf.st=params.get('tst');if(Object.keys(tf).length)o.tfilters=tf;
  JG.apply(o);
  if(params.has('action'))JG.run(params.get('action'));
}
