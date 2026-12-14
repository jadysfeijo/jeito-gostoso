/* ================= APP ADMINISTRATIVO ================= */
const S={auth:true,next:null,trmId:null,newCode:null,vp:'desktop',sim:'normal',soon:true,deps:true,collapsed:false,drawer:false,page:'painel',empId:null,created:null,menu:false,busyRole:null,pendVal:null,errRole:null,busyAct:null};
const F={q:'',st:'todos',role:'todos',pin:'todos',pg:1,asc:true};
const PER=8,EMPTY=[];
const DB=()=>S.sim==='empty'?EMPTY:EMP;
const cur=()=>DB().find(x=>x.id===S.empId);
const pl=(n,s,p)=>`${n} ${n===1?s:p}`;
const dep=t=>S.deps?`<span class="dep">${ic('info',13)}${esc(t)}</span>`:'';
const noPerm=()=>S.sim==='noPerm';
const fails=()=>S.sim==='saveFail'||S.sim==='offline';
const save=(ok,ko,ms=850)=>setTimeout(()=>fails()?ko():ok(),ms);
const norm=s=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();

const dev=document.getElementById('device');
let root=null; // definido em main.js
/* testids dos itens: nav.painel, nav.funcionarios, nav.terminais, nav.produtos, nav.estoque, nav.movimentacoes (gerados de NAV) */
const NAV=[['painel','Painel','layout'],['funcionarios','Funcionários','users'],['terminais','Terminais','tablet'],['produtos','Produtos','package'],['estoque','Estoque','archive'],['movimentacoes','Movimentações','refresh']];
const SOON=[['Validades','calendar'],['Relatórios','chart']];
const TITLES={painel:'Painel',funcionarios:'Funcionários',funcDet:'Funcionário',terminais:'Terminais',trmDet:'Terminal',produtos:'Produtos',prodDet:'Produto',prodForm:'Produto',catalogo:'Categorias, marcas e locais',estoque:'Estoque',estDet:'Estoque',movimentacoes:'Movimentações'};
const isCur=k=>S.page===k||(k==='funcionarios'&&S.page==='funcDet')||(k==='terminais'&&S.page==='trmDet')||(k==='produtos'&&['prodDet','prodForm','catalogo'].includes(S.page))||(k==='estoque'&&S.page==='estDet');

function sbHTML(rail){
 return `<aside class="sb ${rail?'rail':''}" aria-label="Menu principal" data-testid="shell.sidebar">
  <div class="sb-top">${mark(34)}<span class="wm">Jeito Gostoso<small>Estoque · Admin</small></span></div>
  <nav>${NAV.map(([k,l,i])=>`<button type="button" class="nv" data-testid="nav.${k}" data-nav="${k}" data-tip="${l}" ${isCur(k)?'aria-current="page"':''}>${ic(i,20)}<span class="lbl">${l}</span></button>`).join('')}
  ${S.soon?`<div class="grp">Em breve</div>${SOON.map(([l,i])=>`<button type="button" class="nv" aria-disabled="true" data-tip="${l} · em breve">${ic(i,20)}<span class="lbl">${l}</span><span class="badge b-soon">Em breve</span></button>`).join('')}`:''}
  </nav>
  <div class="sb-foot">
   ${dev.dataset.bp==='d'?`<button type="button" class="nv" data-act="collapse" data-testid="shell.collapse" data-tip="${S.collapsed?'Expandir menu':'Recolher menu'}" aria-label="${S.collapsed?'Expandir menu':'Recolher menu'}">${ic(S.collapsed?'panelOpen':'panel',20)}<span class="lbl">Recolher menu</span></button>`:''}
   <button type="button" class="nv" data-testid="shell.logout" data-act="logout" data-tip="Sair">${ic('logout',20)}<span class="lbl">Sair</span></button>
  </div></aside>`;
}
function hdrHTML(){
 const bp=dev.dataset.bp,e=cur();
 const tt=S.page==='trmDet'?curT():null;
 const pp=['prodDet','prodForm','catalogo'].includes(S.page)?curP():null,pcr=S.page==='catalogo'?'<b>Categorias, marcas e locais</b>':S.page==='prodForm'&&PS.form?.mode!=='edit'?'<b>Novo produto</b>':pp?(S.page==='prodForm'?`<button type="button" class="crumb-l" data-prod="${pp.id}">${esc(pp.name)}</button>${ic('cr',14)}<b>Editar</b>`:`<b>${esc(pp.name)}</b>`):'';
 const kp=S.page==='estDet'?PRODS.find(x=>x.id===KS.prodId):null;
 const crumbs=kp?`<button type="button" class="crumb-l" data-nav="estoque">Estoque</button>${ic('cr',14)}<b>${esc(kp.name)}</b>`:pcr?`<button type="button" class="crumb-l" data-nav="produtos">Produtos</button>${ic('cr',14)}${pcr}`:tt?`<button type="button" class="crumb-l" data-nav="terminais">Terminais</button>${ic('cr',14)}<b>${esc(tt.n)}</b>`:S.page==='funcDet'&&e?`<button type="button" class="crumb-l" data-nav="funcionarios">Funcionários</button>${ic('cr',14)}<b>${esc(e.n)}</b>`:`<b>${TITLES[S.page]}</b>`;
 return `<header class="hdr" data-testid="shell.header">
  ${bp!=='d'?`<button type="button" class="btn ghost icon" data-act="drawer" data-testid="shell.menu-toggle" aria-label="Abrir menu">${ic('menu',22)}</button>`:''}
  <span class="mtop-logo">${mark(28)}Jeito Gostoso</span>
  <nav class="crumb" aria-label="Você está em" data-testid="shell.breadcrumb"><span>Início</span>${ic('cr',14)}${crumbs}</nav>
  <div class="usr"><button type="button" data-act="user" data-testid="shell.user-menu" aria-haspopup="menu" aria-expanded="${S.menu}"><span class="av">${ini(SESSION.name)}</span><span class="who"><b>${esc(SESSION.name)}</b><small>${esc(SESSION.roleLabel)}</small></span><span class="chev">${ic('cd',16)}</span></button>
   ${S.menu?`<div class="menu" role="menu"><div class="mh"><b>${esc(SESSION.name)}</b><span>${esc(SESSION.email)}</span><div style="margin-top:6px"><span class="badge b-role admin">Administrador</span></div></div><button type="button" role="menuitem" data-testid="shell.user-menu.logout" data-act="logout">${ic('logout',18)}Sair</button></div>`:''}
  </div></header>`;
}
const skCard=()=>`<div class="card short"><div class="hd"><div class="sk" style="width:44px;height:44px;border-radius:10px;flex:none"></div><div style="flex:1;display:flex;flex-direction:column;gap:8px"><div class="sk" style="height:16px;width:45%"></div><div class="sk" style="height:12px;width:85%"></div></div></div><div class="row"><div class="sk" style="height:24px;width:70px;border-radius:99px"></div><div class="sk" style="height:24px;width:80px;border-radius:99px"></div></div><div class="row"><div class="sk" style="height:32px;width:140px"></div><div class="sk" style="height:32px;width:150px"></div></div></div>`;
const skRows=n=>`<div class="card card-b" data-testid="state.loading" style="display:flex;flex-direction:column;gap:18px">${Array.from({length:n},()=>'<div class="row" style="flex-wrap:nowrap"><div class="sk" style="width:36px;height:36px;border-radius:50%;flex:none"></div><div style="flex:1;display:flex;flex-direction:column;gap:7px"><div class="sk" style="height:14px;width:45%"></div><div class="sk" style="height:12px;width:70%"></div></div></div>').join('')}</div><span class="sr" role="status">Carregando…</span>`;
const errCard=(t)=>`<div class="card" data-testid="state.load-error"><div class="empty"><span class="ico-tile" style="background:var(--err-bg);color:var(--err)">${ic('xc',26)}</span><h3>${t}</h3><p>O servidor não respondeu. Nenhum dado foi alterado.</p><button type="button" class="btn sec" data-act="retry">${ic('refresh',16)}Tentar de novo</button></div></div>`;
const names=l=>{const n=l.map(e=>e.n.split(' ')[0]);return n.length>3?`${n.slice(0,3).join(', ')} e mais ${n.length-3}`:n.join(', ')};
