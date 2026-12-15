/* ================= MÓDULO 2 · CATÁLOGO ================= */
/* Regras: docs/modules/module2-catalog-decisions.md (M2-R01…R13). Dados: specifications/fixtures.json → catalog. */
const CATF=FIXTURES.catalog;
const CATS=CATF.categories.map(x=>({...x})),BRANDS=CATF.brands.map(x=>({...x}));
const PRODS=CATF.products.map(x=>({...x}));
const PRES=CATF.presentations.map(x=>({...x,barcodes:x.barcodes.map(c=>({...c}))}));
const E0=[];
const CDB=()=>S.sim==='empty'?E0:CATS,BDB=()=>S.sim==='empty'?E0:BRANDS,PDB=()=>S.sim==='empty'?E0:PRODS;
const PF={q:'',cat:'todas',mode:'todos',stor:'todos',st:'ativos',low:false,pg:1};
const PS={prodId:null,form:null,created:null,code:null};
const curP=()=>PDB().find(p=>p.id===PS.prodId);
const presOf=pid=>PRES.filter(x=>x.productId===pid);
const UNIT={g:['g','Gramas','Peso: carnes, grãos, queijos'],ml:['ml','Mililitros','Volume: leite, óleo, molhos'],un:['un','Unidades','Contagem: latas, garrafas']};
const MODE={bulk:['Código de barras','barcode'],package:['Etiqueta individual','tag']};
const STOR={dry:['Seco','box'],refrigerated:['Refrigerado','thermo'],frozen:['Congelado','snow']};
const UNIT_TID={g:'prod-form.unit-g',ml:'prod-form.unit-ml',un:'prod-form.unit-un'},STOR_TID={dry:'prod-form.storage-dry',refrigerated:'prod-form.storage-refrigerated',frozen:'prod-form.storage-frozen'};
const nf=n=>Number(n).toLocaleString('pt-BR');
const fq=(n,u)=>`${nf(n)} ${u}`;
const catN=id=>CATS.find(c=>c.id===id)?.name||'—';
const brandN=id=>id?BRANDS.find(b=>b.id===id)?.name:null;
/* OQ-M2-04 (10/12/2026): a apresentação tem descrição livre e obrigatória. Nome = marca · descrição. */
const presName=x=>[brandN(x.brandId),x.description].filter(Boolean).join(' · ');
const presFull=x=>x.kind==='pack'?`${presName(x)} (${presName(PRES.find(k=>k.id===x.containedPresentationId))})`:presName(x);
const actCodes=x=>x.barcodes.filter(c=>c.active);
const modeB=m=>`<span class="badge b-mode">${ic(MODE[m][1],13)}${MODE[m][0]}</span>`;
const storT=s=>`<span class="stor">${ic(STOR[s][1],15)}${STOR[s][0]}</span>`;
const fmtD=s=>s.split('-').reverse().join('/');
const noCode=p=>p.controlMode==='bulk'?presOf(p.id).filter(x=>x.active&&!actCodes(x).length).length:0;
function equiv(pk,p){const u=PRES.find(x=>x.id===pk.containedPresentationId);if(!u)return '';const q=pk.containedQuantity;
 return u.defaultContent?`${q} × ${fq(u.defaultContent,p.baseUnit)} = ${fq(q*u.defaultContent,p.baseUnit)}`:`${q} × ${esc(presName(u))} (sem conteúdo padrão)`}
const roAlert=t=>noPerm()?`<div class="alert al-info" data-testid="state.read-only">${ic('lock',20)}<div><b>Somente consulta</b>${t}</div></div>`:'';
function goProd(id){S.page='prodDet';PS.prodId=id;PS.code=null;if(PS.created!==id)PS.created=null;S.drawer=false;S.menu=false;renderApp();const c=dev.querySelector('#content');if(c)c.scrollTop=0;focusSel('.dh h1')}

/* ---------- A09 · Produtos (lista) ---------- */
function prodFiltered(){const q=norm(PF.q.trim());
 return PDB().filter(p=>(!q||norm(p.name).includes(q))&&(PF.cat==='todas'||p.categoryId===+PF.cat)&&(PF.mode==='todos'||p.controlMode===PF.mode)&&(PF.stor==='todos'||p.storageType===PF.stor)&&(PF.st==='todos'||(PF.st==='ativos')===p.active)&&(!PF.low||(p.active&&stockSit(p)!=='ok')))
  .sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))}
const selP=(id,tid,lab,val,opts)=>`<div class="field"><label for="${id}">${lab}</label><select class="inp" id="${id}" data-testid="${tid}">${opts.map(([v,t])=>`<option value="${v}" ${String(v)===String(val)?'selected':''}>${t}</option>`).join('')}</select></div>`;
function prodListHTML(){
 const np=noPerm();
 const head=`<div class="ph"><div><h1>Produtos</h1><p>Itens do estoque e as marcas e tamanhos em que chegam. ${dep('Depende da API do catálogo (backlog)')}</p></div><div class="acts"><button type="button" class="btn sec" data-nav="catalogo" data-testid="prod-list.refs">${ic('tag',18)}Categorias, marcas e locais</button><button type="button" class="btn pri" data-act="newProd" data-testid="prod-list.new" ${np?'disabled':''}>${ic('plus',18)}Novo produto</button></div></div>`;
 if(S.sim==='listError')return head+errCard('Não foi possível carregar os produtos');
 if(S.sim==='loadingPage')return head+skRows(6);
 const ro=roAlert('Seu perfil não permite alterar o catálogo. Fale com um administrador.');
 if(!PDB().length)return head+ro+`<div class="card" data-testid="prod-list.empty"><div class="empty"><span class="ico-tile">${ic('package',26)}</span><h3>Nenhum produto cadastrado</h3><p>Comece pelas categorias e marcas e depois cadastre os produtos. Os códigos de barras podem ficar para depois.</p><div class="row" style="justify-content:center"><button type="button" class="btn sec" data-nav="catalogo">${ic('tag',18)}Categorias, marcas e locais</button><button type="button" class="btn pri" data-act="newProd" ${np?'disabled':''}>${ic('plus',18)}Novo produto</button></div></div></div>`;
 const cats=CDB().filter(c=>c.active);
 const tb=`<div class="toolbar t4" role="search" aria-label="Filtrar produtos"><div class="field q"><label for="pq">Buscar</label><div class="ctrl">${ic('search',18,'lead')}<input class="inp" id="pq" data-testid="prod-list.search" type="search" placeholder="Nome do produto" value="${esc(PF.q)}" autocomplete="off"></div></div>
  ${selP('pcat','prod-list.filter-category','Categoria',PF.cat,[['todas','Todas'],...cats.map(c=>[c.id,esc(c.name)])])}
  ${selP('pmode','prod-list.filter-mode','Identificação',PF.mode,[['todos','Todas'],['bulk','Código de barras'],['package','Etiqueta individual']])}
  ${selP('pstor','prod-list.filter-storage','Armazenamento',PF.stor,[['todos','Todos'],['dry','Seco'],['refrigerated','Refrigerado'],['frozen','Congelado']])}
  ${selP('pst','prod-list.filter-status','Situação',PF.st,[['ativos','Ativos'],['inativos','Inativos'],['todos','Todos']])}
  <label class="chk prod-low"><input type="checkbox" id="plow" data-testid="prod-list.filter-low" ${PF.low?'checked':''}> Abaixo do mínimo</label></div>`;
 return head+ro+tb+`<div id="prodRes" style="display:flex;flex-direction:column;gap:16px">${prodResHTML()}</div>`;
}
function prodResHTML(){
 const L=prodFiltered(),tot=PDB().length,pages=Math.max(1,Math.ceil(L.length/PER));if(PF.pg>pages)PF.pg=pages;
 const sl=L.slice((PF.pg-1)*PER,PF.pg*PER),any=PF.q.trim()||PF.cat!=='todas'||PF.mode!=='todos'||PF.stor!=='todos'||PF.st!=='ativos'||PF.low;
 const bar=`<div class="resbar"><span aria-live="polite" data-testid="prod-list.count">${any?`${pl(L.length,'resultado','resultados')} de ${tot}`:pl(L.length,'produto ativo','produtos ativos')}</span>${any?`<button type="button" class="btn ghost sm" data-act="pclear" data-testid="prod-list.clear-filters">${ic('x',14)}Limpar filtros</button>`:''}</div>`;
 if(!L.length)return bar+`<div class="card" data-testid="prod-list.no-results"><div class="empty"><span class="ico-tile">${ic('search',26)}</span><h3>Nenhum produto encontrado</h3><p>${PF.q.trim()?`Nada corresponde a “${esc(PF.q.trim())}” com os filtros atuais.`:'Nenhum produto com esses filtros.'}</p><button type="button" class="btn sec" data-act="pclear">Limpar filtros</button></div></div>`;
 const npres=p=>{const a=presOf(p.id).filter(x=>x.active).length,nc=noCode(p);return `<span class="npres"><b>${a}</b>${nc?`<span class="badge b-warn" title="Apresentações sem código de barras">${ic('alert',13)}${nc} sem código</span>`:''}</span>`};
 const table=`<div class="tblwrap only-wide" data-testid="prod-list.table"><table class="tbl"><thead><tr><th>Nome</th><th>Categoria</th><th>Unidade</th><th>Identificação</th><th>Armazenamento</th><th>Apresentações</th><th class="num">Saldo</th><th>Situação</th></tr></thead><tbody>
  ${sl.map(p=>`<tr class="${p.active?'':'off'}" data-testid="prod-list.row" data-id="${p.id}"><td><button type="button" class="nmbtn" data-prod="${p.id}">${esc(p.name)}</button></td><td>${esc(catN(p.categoryId))}</td><td><span class="mono">${UNIT[p.baseUnit][0]}</span></td><td>${modeB(p.controlMode)}</td><td>${storT(p.storageType)}</td><td>${npres(p)}</td><td class="num">${stockCell(p)}</td><td>${stB(p.active)}</td></tr>`).join('')}</tbody></table></div>`;
 const cards=`<div class="mcards only-narrow" data-testid="prod-list.cards">${sl.map(p=>`<div class="mcard" data-testid="prod-list.card" data-id="${p.id}"><div class="top"><button type="button" class="nmbtn" data-prod="${p.id}">${esc(p.name)}</button>${stB(p.active)}</div><div class="meta"><span class="badge b-role">${esc(catN(p.categoryId))}</span><span class="badge b-role mono">${UNIT[p.baseUnit][0]}</span>${modeB(p.controlMode)}${storT(p.storageType)}</div><div class="meta">${pl(presOf(p.id).filter(x=>x.active).length,'apresentação','apresentações')}${noCode(p)?`<span class="badge b-warn">${ic('alert',13)}${noCode(p)} sem código</span>`:''}</div><div class="meta">${stockCell(p)}</div></div>`).join('')}</div>`;
 const pag=pages>1?`<div class="pg" data-testid="prod-list.pagination"><span>Mostrando ${(PF.pg-1)*PER+1}–${Math.min(PF.pg*PER,L.length)} de ${L.length}</span><nav aria-label="Paginação"><button type="button" data-pp="${PF.pg-1}" ${PF.pg===1?'disabled':''} aria-label="Página anterior">${ic('cl',16)}</button>${Array.from({length:pages},(_,i)=>`<button type="button" data-pp="${i+1}" ${i+1===PF.pg?'aria-current="page"':''}>${i+1}</button>`).join('')}<button type="button" data-pp="${PF.pg+1}" ${PF.pg===pages?'disabled':''} aria-label="Próxima página">${ic('cr',16)}</button></nav></div>`:'';
 return bar+table+cards+pag;
}
/* Módulo 3: saldo real e situação (A09 1.1.0) */
const stockCell=p=>{const t=stockTotal(p.id),s=stockSit(p);return `<span class="stk-cell" data-testid="prod-list.stock"><span class="stk-total">${fq(t,UNIT[p.baseUnit][0])}</span>${p.active&&s!=='ok'?sitB(s):''}</span>`};
function refreshProd(){const r=document.getElementById('prodRes');if(r)r.innerHTML=prodResHTML()}

/* ---------- A10 · Produto: detalhe, apresentações e códigos ---------- */
function prodDetHTML(){
 const p=curP();
 if(S.sim==='loadingPage')return `<div class="dh"><div class="sk" style="width:56px;height:56px;border-radius:14px"></div><div style="flex:1;display:flex;flex-direction:column;gap:8px"><div class="sk" style="height:20px;width:220px"></div><div class="sk" style="height:14px;width:160px"></div></div></div><div class="g-det">${skRows(3)}${skRows(2)}</div>`;
 if(S.sim==='listError')return errCard('Não foi possível carregar o produto');
 if(!p)return `<div class="card"><div class="empty"><h3>Produto não encontrado</h3><button type="button" class="btn sec" data-nav="produtos">Voltar à lista</button></div></div>`;
 const np=noPerm(),ed=!np&&p.active,u=UNIT[p.baseUnit][0];
 let alerts='';
 if(PS.created===p.id)alerts+=`<div class="alert al-ok" role="status" data-testid="prod-detail.created">${ic('ok',20)}<div><b>Produto criado</b>Agora cadastre as apresentações: as marcas e os tamanhos em que ele chega.</div></div>`;
 if(!p.active)alerts+=`<div class="alert al-warn" data-testid="prod-detail.inactive-alert">${ic('alert',20)}<div><b>Produto inativo</b>Não aparece para novas operações. Nada foi apagado.${np?'':`<div class="acts"><button type="button" class="btn sec sm" data-act="reactProd" data-testid="prod-detail.reactivate">${ic('refresh',15)}Reativar produto</button></div>`}</div></div>`;
 alerts+=roAlert('Seu perfil não permite alterar este produto.');
 const all=presOf(p.id),units=all.filter(x=>x.kind==='unit'&&x.active),off=all.filter(x=>!x.active);
 /* OQ-M2-03 (10/12/2026): desativar uma unitária não altera as coletivas formadas por ela; elas aparecem à parte. */
 const orph=all.filter(k=>k.kind==='pack'&&k.active&&!PRES.find(u=>u.id===k.containedPresentationId)?.active);
 const packsOf=x=>all.filter(k=>k.kind==='pack'&&k.active&&k.containedPresentationId===x.id);
 const presBody=units.length||orph.length?units.map(x=>presBlock(x,p,ed,packsOf(x))).join('')+orphHTML(orph,p,ed):!p.active?`<p class="tx3" data-testid="pres.empty">Nenhuma apresentação ativa.</p>`:`<div class="empty" data-testid="pres.empty" style="padding:28px 16px"><span class="ico-tile">${ic('box',24)}</span><h3>Nenhuma apresentação ainda</h3><p>Cadastre a marca e o tamanho da embalagem que você compra, como “Vale Bom · Caixinha 200 g”.</p>${ed?`<button type="button" class="btn pri" data-act="newPres">${ic('plus',18)}Nova apresentação</button>`:''}</div>`;
 const offB=off.length?`<details class="pres-off" data-testid="pres.inactive"><summary>${pl(off.length,'apresentação inativa','apresentações inativas')}</summary>${off.map(x=>`<div class="pres-offi" data-testid="pres.inactive-item" data-id="${x.id}"><span>${esc(presFull(x))}</span><span class="pres-offa"><span class="badge b-off"><span class="dot"></span>Inativa</span>${ed?`<button type="button" class="btn ghost sm" data-act="reactPres" data-id="${x.id}" data-testid="pres.reactivate">Reativar</button>`:''}</span></div>`).join('')}</details>`:'';
 const kv=`<dl class="kv"><dt>Categoria</dt><dd>${esc(catN(p.categoryId))}</dd><dt>Unidade-base</dt><dd>${UNIT[p.baseUnit][1]} <span class="mono">(${u})</span></dd><dt>Identificação</dt><dd>${MODE[p.controlMode][0]}</dd><dt>Armazenamento</dt><dd>${STOR[p.storageType][0]}</dd><dt>Estoque mínimo</dt><dd>${p.minStock!=null?fq(p.minStock,u):'Não definido'}</dd></dl>`;
 const how=p.controlMode==='bulk'?`Cada apresentação é reconhecida pelo <b>código de barras de fábrica</b>. Para dar entrada, a embalagem precisa ter um código vinculado.`:`Cada embalagem recebe uma <b>etiqueta com QR Code</b> na entrada do estoque. Códigos de barras são opcionais. ${dep('Etiqueta JG com QR: T11 (Módulo 3)')}`;
 return `<button type="button" class="btn link back" data-nav="produtos">${ic('cl',16)}Produtos</button>${alerts}
 <div class="dh pdh"><span class="ico-tile lg ${p.active?'':'off'}">${ic('package',26)}</span><div><h1 data-testid="prod-detail.name">${esc(p.name)}</h1><div class="meta" data-testid="prod-detail.badges">${stB(p.active)}${modeB(p.controlMode)}${storT(p.storageType)}</div></div>
  ${ed?`<div class="acts"><button type="button" class="btn sec" data-act="editProd" data-testid="prod-detail.edit">${ic('edit',18)}Editar dados</button><button type="button" class="btn dan-o" data-act="deactProd" data-testid="prod-detail.deactivate">Desativar</button></div>`:''}</div>
 <div class="g-det g-prod">
  <div class="card" data-testid="pres.section"><div class="card-h"><div><h3>Apresentações</h3><p class="sub2">Marcas e tamanhos deste produto. Todas somam no mesmo estoque, em <b>${u}</b>.</p></div>${ed&&units.length?`<button type="button" class="btn sec sm" data-act="newPres" data-testid="pres.new">${ic('plus',16)}Nova apresentação</button>`:''}</div>
   <div class="card-b pres-list">${presBody}${offB}</div></div>
  <div class="vstack">${prodStockCard(p)}<div class="card" data-testid="prod-detail.data"><div class="card-h"><h3>Dados do produto</h3></div><div class="card-b">${kv}</div></div>
   <div class="card" data-testid="prod-detail.mode-help"><div class="card-h"><h3>Como é identificado</h3><span class="badge b-mode mono">${p.controlMode.toUpperCase()}</span></div><div class="card-b"><p class="howp">${how}</p></div></div></div>
 </div>`;
}
/* Módulo 3 (A10 1.2.0): saldo real por local, com atalho para o Estoque (A12) */
function prodStockCard(p){const u=UNIT[p.baseUnit][0],t=stockTotal(p.id),s=stockSit(p),B=stockByLoc(p.id);
 return `<div class="card" data-testid="prod-detail.stock"><div class="card-h"><h3>Estoque</h3>${p.active?sitB(s):''}</div><div class="card-b">
  <p class="stk-big" data-testid="prod-detail.stock-total">${fq(t,u)}</p><p class="tx3">${p.minStock!=null?`Mínimo ${fq(p.minStock,u)}`:'Sem estoque mínimo definido'}</p>
  ${B.length?`<ul class="stk-bylocs">${B.map(x=>`<li data-testid="prod-detail.stock-location"><span>${esc(locLabel(x.loc))}</span><b>${fq(x.q,u)}</b></li>`).join('')}</ul>`:''}
  <div class="row" style="margin-top:12px"><button type="button" class="btn sec sm" data-kprod="${p.id}" data-testid="prod-detail.stock-open">${ic('archive',16)}Ver no estoque</button><button type="button" class="btn ghost sm" data-kmovs="${p.id}" data-testid="prod-detail.stock-movements">Movimentações</button></div></div></div>`}
function orphHTML(L,p,ed){if(!L.length)return '';
 return `<div class="pres-orph" data-testid="pres.orphans"><p class="codes-l">Coletivas de unitárias inativas</p>${L.map(k=>`<div class="pres pack solo" data-testid="pres.item" data-id="${k.id}" data-kind="pack"><div class="pres-h"><span class="ico-tile sm">${ic('layers',16)}</span><div class="pres-t"><b data-testid="pres.name">${esc(presName(k))}</b><span>Coletiva · <span data-testid="pres.equivalence">${equiv(k,p)}</span> · formada por ${esc(presName(PRES.find(u=>u.id===k.containedPresentationId)))} (inativa)</span></div>${ed?`<div class="pres-a"><button type="button" class="btn ghost sm" data-act="deactPres" data-id="${k.id}" data-testid="pres.deactivate">Desativar</button></div>`:''}</div>${codesHTML(k,p,ed)}</div>`).join('')}</div>`}
function presBlock(x,p,ed,packs){
 const lock=x.conversionLockedAt?`<span class="badge b-off" data-testid="pres.locked" title="Em uso desde ${fmtD(x.conversionLockedAt)}">${ic('lock',13)}Conversão travada</span>`:'';
 const acts=k=>ed?`<div class="pres-a"><button type="button" class="btn ghost sm" data-act="editPres" data-id="${k.id}" data-testid="pres.edit" aria-label="Editar ${esc(presName(k))}">${ic('edit',15)}Editar</button><button type="button" class="btn ghost sm" data-act="deactPres" data-id="${k.id}" data-testid="pres.deactivate" aria-label="Desativar ${esc(presName(k))}">Desativar</button></div>`:'';
 const sub=x.defaultContent?(p.baseUnit==='un'?'1 unidade':`Conteúdo padrão ${fq(x.defaultContent,p.baseUnit)}`):'Sem conteúdo padrão: a quantidade é informada na entrada';
 return `<div class="pres" data-testid="pres.item" data-id="${x.id}" data-kind="unit">
  <div class="pres-h"><span class="ico-tile sm">${ic('box',16)}</span><div class="pres-t"><b data-testid="pres.name">${esc(presName(x))}</b><span>Unitária · ${sub}${lock}</span></div>${acts(x)}</div>
  ${codesHTML(x,p,ed)}
  ${packs.map(k=>`<div class="pres pack" data-testid="pres.item" data-id="${k.id}" data-kind="pack"><div class="pres-h"><span class="ico-tile sm">${ic('layers',16)}</span><div class="pres-t"><b data-testid="pres.name">${esc(presName(k))}</b><span>Coletiva · <span data-testid="pres.equivalence">${equiv(k,p)}</span>${k.conversionLockedAt?`<span class="badge b-off" data-testid="pres.locked">${ic('lock',13)}Conversão travada</span>`:''}</span></div>${acts(k)}</div>${codesHTML(k,p,ed)}</div>`).join('')}
 </div>`;
}
function codesHTML(x,p,ed){
 const A=actCodes(x),open=PS.code&&PS.code.presId===x.id;
 const warn=!A.length&&p.controlMode==='bulk'?`<span class="nocode" data-testid="pres.no-code-warning">${ic('alert',14)}Sem código de barras — será preciso vincular antes de dar entrada</span>`:'';
 const none=!A.length&&p.controlMode==='package'?`<span class="tx3">Nenhum código (opcional com etiqueta individual)</span>`:'';
 return `<div class="codes" data-testid="pres.codes"><span class="codes-l">Códigos</span>
  ${A.map(c=>`<span class="codechip" data-testid="code.item" data-code="${c.code}"><span class="mono">${c.code}</span><small>${SYM[c.symbology]}</small>${ed?`<button type="button" data-act="deactCode" data-id="${c.id}" data-testid="code.deactivate" aria-label="Desativar o código ${c.code}">${ic('x',14)}</button>`:''}</span>`).join('')}
  ${warn}${none}
  ${ed&&!open?`<button type="button" class="btn link sm addc" data-act="addCode" data-id="${x.id}" data-testid="code.add">${ic('plus',15)}Adicionar código</button>`:''}</div>
  ${open?`<div class="addcode" data-testid="code.form">${codeReaderHTML({id:'acode',value:PS.code.value,sym:PS.code.sym,msg:PS.code.msg,label:`Novo código para ${esc(presName(x))}`})}<div class="addcode-a"><button type="button" class="btn sec sm" data-act="codeCancel" data-testid="code.cancel">Cancelar</button><button type="button" class="btn pri sm ${PS.code.busy?'loading':''}" data-act="codeSave" data-testid="code.save" ${PS.code.busy?'disabled':''}>Vincular código</button></div></div>`:''}`;
}
/* vincular código (M2-R07, M2-R08) */
function codeSave(hold){
 const c=PS.code;if(!c||c.busy)return;
 const inp=dev.querySelector('#acode'),sel=dev.querySelector('#acodeT');if(inp){c.value=inp.value.trim();c.sym=sel.value}
 const r=evalCode(c.value,c.sym);
 if(!r.ok){c.msg={kind:r.kind,text:r.msg};renderApp();focusSel('#acode');return}
 const own=PRES.find(x=>x.active&&x.barcodes.some(b=>b.active&&b.code===c.value));
 if(own){const op=PRODS.find(p=>p.id===own.productId);
  c.msg={kind:'dup',text:own.id===c.presId?'Este código já está vinculado a esta apresentação.':`Este código já pertence a <b>${esc(op.name)} · ${esc(presFull(own))}</b>. <button type="button" class="btn link sm" data-prod="${op.id}" data-testid="code.duplicate-owner">Abrir produto</button>`};renderApp();focusSel('#acode');return}
 c.msg=null;c.busy=true;renderApp();if(hold)return;
 save(()=>{const x=PRES.find(k=>k.id===c.presId);x.barcodes.push({id:Date.now(),code:c.value,symbology:c.sym,active:true});PS.code=null;renderApp();toast('ok','Código vinculado',`${c.value} agora identifica ${presName(x)}.`)},
  ()=>{c.busy=false;c.msg={kind:'fail',text:'Não foi possível vincular. Verifique a conexão e tente de novo.'};renderApp()});
}
function askCodeDeact(id){
 const x=PRES.find(k=>k.barcodes.some(b=>b.id===id)),b=x.barcodes.find(k=>k.id===id);
 modal({icon:'barcode',tone:'warn',title:`Desativar o código ${b.code}?`,text:`Ele deixa de identificar ${esc(presName(x))}. Nada é apagado, e o código pode ser vinculado de novo depois.`,ok:'Desativar código',okCls:'dan',
  onSubmit:m=>{m.error('');m.busy(true);save(()=>{b.active=false;m.close();renderApp();toast('ok','Código desativado',b.code)},()=>{m.busy(false);m.error('Não foi possível desativar. O código continua ativo; tente de novo.')})}});
}

/* apresentação: nova, editar (conversão travada), desativar (M2-R03, R04, R09) */
function presModal(p,{edit=null,prefill=null}={}){
 const u=UNIT[p.baseUnit][0],isUn=p.baseUnit==='un',units=presOf(p.id).filter(x=>x.kind==='unit'&&x.active&&x.id!==edit?.id);
 const v=edit||prefill||{};const kind=v.kind||'unit',lock=!!edit?.conversionLockedAt;
 const brands=BDB().filter(b=>b.active||b.id===v.brandId);
 const lockA=lock?`<div class="alert al-info" data-testid="pres.locked-alert">${ic('lock',20)}<div><b>Conversão travada desde ${fmtD(edit.conversionLockedAt)}</b>Esta apresentação já foi usada em movimentações, então ${kind==='pack'?'a quantidade e a unitária contida não mudam mais':'o conteúdo padrão não muda mais'}. Para mudar, desative-a e crie outra.<div class="acts"><button type="button" class="btn sec sm" data-pres-replace data-testid="pres.replace">Desativar e criar nova</button></div></div></div>`:'';
 const body=`${lockA}
  ${edit?'':`<fieldset class="kindsel"><legend>Tipo</legend><div class="segc" role="radiogroup"><label><input type="radio" name="pkind" value="unit" data-testid="pres.form-kind-unit" ${kind==='unit'?'checked':''}><span>${ic('box',16)}Unitária<small>Marca e tamanho</small></span></label><label><input type="radio" name="pkind" value="pack" data-testid="pres.form-kind-pack" ${kind==='pack'?'checked':''} ${units.length?'':'disabled'}><span>${ic('layers',16)}Coletiva<small>${units.length?'Caixa ou fardo com N unidades':'Cadastre uma unitária antes'}</small></span></label></div></fieldset>`}
  <div data-k="unit" ${kind==='unit'?'':'hidden'}><div class="fgrid2">
   <div class="field"><label for="pBrand">Marca</label><select class="inp" id="pBrand" data-testid="pres.form-brand"><option value="">Sem marca</option>${brands.map(b=>`<option value="${b.id}" ${b.id===v.brandId?'selected':''}>${esc(b.name)}</option>`).join('')}</select><div class="hint">Opcional, como em hortifrúti.</div></div>
   <div class="field"><label for="pDescU">Descrição <span class="req" aria-hidden="true">*</span></label><input class="inp" id="pDescU" data-testid="pres.form-description" value="${kind==='unit'?esc(v.description||''):''}" placeholder="Caixinha 200 g" autocomplete="off" aria-describedby="pDescUM"><div class="hint" id="pDescUM">Tamanho e tipo da embalagem.</div></div></div>
   <div class="field"><label for="pCont">Conteúdo padrão</label><div class="ctrl sfx"><input class="inp" id="pCont" data-testid="pres.form-content" inputmode="numeric" value="${isUn?1:(v.defaultContent??'')}" ${isUn||lock?'disabled':''} aria-describedby="pContM" autocomplete="off"><span class="sfx-u">${u}</span>${lock?ic('lock',16,'lk'):''}</div><div class="hint" id="pContM">${isUn?'Produto contado em unidades: o conteúdo é sempre 1.':'Opcional. Só pré-preenche a quantidade na entrada do estoque; quem recebe sempre confirma.'}</div></div>
  </div>
  <div data-k="pack" ${kind==='pack'?'':'hidden'}><div class="fgrid2">
   <div class="field"><label for="pIn">Contém <span class="req" aria-hidden="true">*</span></label><div class="ctrl sfx"><select class="inp" id="pIn" data-testid="pres.form-contains" ${lock?'disabled':''} aria-describedby="pInM">${(lock?presOf(p.id).filter(x=>x.id===edit.containedPresentationId):units).map(x=>`<option value="${x.id}" ${x.id===v.containedPresentationId?'selected':''}>${esc(presName(x))}</option>`).join('')}</select></div><div class="hint" id="pInM">Uma apresentação unitária deste produto.</div></div>
   <div class="field"><label for="pQty">Quantidade de unidades <span class="req" aria-hidden="true">*</span></label><div class="ctrl sfx"><input class="inp" id="pQty" data-testid="pres.form-quantity" inputmode="numeric" value="${v.containedQuantity??''}" ${lock?'disabled':''} aria-describedby="pQtyM" autocomplete="off"><span class="sfx-u">un.</span>${lock?ic('lock',16,'lk'):''}</div><div class="hint" id="pQtyM">Número inteiro, pelo menos 2.</div></div></div>
   <div class="field"><label for="pDescP">Descrição <span class="req" aria-hidden="true">*</span></label><input class="inp" id="pDescP" data-testid="pres.form-pack-description" value="${kind==='pack'?esc(v.description||''):''}" placeholder="Caixa com 27" autocomplete="off" aria-describedby="pDescPM"><div class="hint" id="pDescPM">Como a embalagem é chamada no recebimento.</div></div>
   <div class="eqbox" data-testid="pres.form-equivalence" aria-live="polite"></div>
  </div>`;
 modal({icon:edit?'edit':'plus',tone:'info',title:edit?'Editar apresentação':'Nova apresentação',text:`${esc(p.name)} · estoque em ${u}`,ok:edit?'Salvar':'Criar apresentação',body,
  onOpen:L=>{
   const k=()=>edit?kind:(L.querySelector('[name=pkind]:checked')?.value||'unit');
   const eq=()=>{const box=L.querySelector('.eqbox'),uid=+L.querySelector('#pIn')?.value,q=L.querySelector('#pQty').value.trim(),un=PRES.find(x=>x.id===uid);
    if(!un){box.innerHTML='';return}
    const n=/^\d+$/.test(q)?+q:null;
    box.innerHTML=n&&n>=2?(un.defaultContent?`${ic('layers',16)}<span><b>${n} × ${fq(un.defaultContent,u)} = ${fq(n*un.defaultContent,u)}</b> por embalagem</span>`:`${ic('info',16)}<span><b>${n} × ${esc(presName(un))}</b>. Sem conteúdo padrão na unitária: a quantidade em ${u} é informada na entrada.</span>`):`${ic('layers',16)}<span>A equivalência aparece aqui.</span>`};
   L.querySelectorAll('[name=pkind]').forEach(r=>r.onchange=()=>{L.querySelectorAll('[data-k]').forEach(d=>d.hidden=d.dataset.k!==k());eq()});
   L.querySelector('#pQty').addEventListener('input',eq);L.querySelector('#pIn')?.addEventListener('change',eq);eq();
   L.querySelector('[data-pres-replace]')?.addEventListener('click',()=>{closeModal();askPresDeact(edit,()=>presModal(p,{prefill:{kind,brandId:edit.brandId,description:edit.description,containedPresentationId:edit.containedPresentationId}}))});
   L.querySelector('.modal').dataset.testid='pres.form';
   requestAnimationFrame(()=>L.querySelector(k()==='pack'?'#pQty:not([disabled]),#pDescP':'#pDescU')?.focus());
  },
  onSubmit:m=>{const L=m.L,kk=edit?kind:(L.querySelector('[name=pkind]:checked')?.value||'unit');let first=null;const bad=(i,id,msg,def)=>{fieldMsg(i,id,msg,def);if(msg&&!first)first=i};
   const r={kind:kk};
   if(kk==='unit'){const d=L.querySelector('#pDescU'),c=L.querySelector('#pCont');const dv=d.value.trim().replace(/\s+/g,' '),cv=c.value.trim();
    bad(d,'pDescUM',dv?'':'Informe a descrição, como “Caixinha 200 g”.','Tamanho e tipo da embalagem.');
    if(!isUn&&!lock)bad(c,'pContM',cv&&!(/^\d+$/.test(cv)&&+cv>0)?'Use um número inteiro maior que zero, sem vírgula.':'','Opcional. Só pré-preenche a quantidade na entrada do estoque; quem recebe sempre confirma.');
    Object.assign(r,{description:dv,brandId:+L.querySelector('#pBrand').value||null,defaultContent:isUn?1:(cv?+cv:null)})}
   else{const d=L.querySelector('#pDescP'),q=L.querySelector('#pQty');const dv=d.value.trim().replace(/\s+/g,' '),qv=q.value.trim();
    if(!lock)bad(q,'pQtyM',/^\d+$/.test(qv)&&+qv>=2?'':'A coletiva precisa de um número inteiro de pelo menos 2 unidades.','Número inteiro, pelo menos 2.');
    bad(d,'pDescPM',dv?'':'Informe a descrição, como “Caixa com 27”.','Como a embalagem é chamada no recebimento.');
    Object.assign(r,{description:dv,containedPresentationId:+L.querySelector('#pIn').value,containedQuantity:+qv})}
   if(first){first.focus();return}
   m.error('');m.busy(true);
   save(()=>{if(edit){edit.description=r.description;if(kk==='unit')edit.brandId=r.brandId;if(!lock){if(kk==='unit')edit.defaultContent=r.defaultContent;else{edit.containedPresentationId=r.containedPresentationId;edit.containedQuantity=r.containedQuantity}}}
     else PRES.push({id:Math.max(...PRES.map(x=>x.id))+1,productId:p.id,kind:kk,brandId:kk==='unit'?r.brandId:null,description:r.description,defaultContent:kk==='unit'?r.defaultContent:null,containedPresentationId:kk==='pack'?r.containedPresentationId:null,containedQuantity:kk==='pack'?r.containedQuantity:null,conversionLockedAt:null,active:true,barcodes:[]});
     m.close();PS.created=null;renderApp();toast('ok',edit?'Apresentação atualizada':'Apresentação criada',!edit&&p.controlMode==='bulk'?'Vincule o código de barras quando tiver a embalagem em mãos.':'')},
    ()=>{m.busy(false);m.error('Não foi possível salvar a apresentação. Verifique a conexão e tente de novo.')})}});
}
function askPresDeact(x,then){
 const nm=presName(x),packs=x.kind==='unit'?PRES.filter(k=>k.active&&k.containedPresentationId===x.id):[];
 modal({icon:'alert',tone:'warn',title:`Desativar “${esc(nm)}”?`,text:'Ela deixa de aparecer para novas operações. Nada é apagado e o histórico continua.',ok:then?'Desativar e continuar':'Desativar apresentação',okCls:'dan',
  body:packs.length?`<div class="alert al-warn">${ic('alert',20)}<div><b>${packs.length===1?`A coletiva “${esc(presName(packs[0]))}” é formada por ela`:`${packs.length} coletivas são formadas por ela`}</b>Ela continua como está: só a unitária é desativada, e os códigos dela continuam registrados nela.</div></div>`:'',
  onSubmit:m=>{m.error('');m.busy(true);save(()=>{x.active=false;m.close();renderApp();toast('ok','Apresentação desativada',nm);then?.()},()=>{m.busy(false);m.error('Não foi possível desativar. A apresentação continua ativa; tente de novo.')})}});
 document.querySelector('#layer .modal').dataset.testid='pres.deactivate-dialog';
}
/* Decisão 09/12/2026 (OQ-M2-03, parte do produto): desativar o produto desativa em cascata todas as apresentações e os códigos delas. */
function askProdDeact(p){
 const pr=presOf(p.id).filter(x=>x.active),nc=pr.reduce((n,x)=>n+actCodes(x).length,0);
 const cas=pr.length?`<div class="alert al-warn" data-testid="prod-detail.cascade">${ic('alert',20)}<div><b>Também serão desativados: ${pl(pr.length,'apresentação','apresentações')}${nc?` e ${pl(nc,'código','códigos')} de barras`:''}</b>Os códigos ficam livres para ser vinculados a outra apresentação.</div></div>`:'';
 modal({icon:'alert',tone:'warn',title:`Desativar “${esc(p.name)}”?`,text:'O produto deixa de aparecer para novas operações. Nada é apagado e o histórico continua.',ok:'Desativar produto',okCls:'dan',
  body:`${cas}<div class="note-dep"><p class="tx3" style="margin:0;font-size:13px">O estoque e as movimentações já registrados não mudam.</p></div>`,
  onSubmit:m=>{m.error('');m.busy(true);save(()=>{p.active=false;pr.forEach(x=>{x.active=false;x.barcodes.forEach(b=>b.active=false)});PS.code=null;m.close();renderApp();toast('ok','Produto desativado',pr.length?`${p.name} e ${pl(pr.length,'apresentação','apresentações')}.`:p.name)},()=>{m.busy(false);m.error('Não foi possível desativar. O produto continua ativo; tente de novo.')})}});
}

/* reativação (OQ-M2-02, decidida em 09/12/2026): produto e apresentação podem voltar.
   Reativar o produto não reativa as apresentações: cada uma volta pelo próprio botão. */
function reactProd(p){
 if(PRODS.some(x=>x.active&&x.id!==p.id&&norm(x.name)===norm(p.name))){toast('warn','Não foi possível reativar',`Já existe um produto ativo chamado “${p.name}”.`);return}
 save(()=>{p.active=true;renderApp();toast('ok','Produto reativado','As apresentações continuam inativas: reative as que voltarem a ser usadas.')},()=>toast('err','Não foi possível reativar','Verifique a conexão e tente de novo.'));
}
function reactPres(x){
 const clash=actCodes(x).find(c=>PRES.some(k=>k.active&&k.id!==x.id&&k.barcodes.some(b=>b.active&&b.code===c.code)));
 if(clash){const o=PRES.find(k=>k.active&&k.id!==x.id&&k.barcodes.some(b=>b.active&&b.code===clash.code));toast('warn','Não foi possível reativar',`O código ${clash.code} agora pertence a ${presFull(o)}. Desative-o lá antes.`);return}
 save(()=>{x.active=true;renderApp();toast('ok','Apresentação reativada',actCodes(x).length?presFull(x):`${presFull(x)}. Ela está sem código ativo; vincule de novo se precisar.`)},()=>toast('err','Não foi possível reativar','Verifique a conexão e tente de novo.'));
}

/* ---------- A10 · Produto: cadastro e edição ---------- */
function openProdForm(edit){
 const p=edit?curP():null;
 PS.form=p?{mode:'edit',id:p.id,name:p.name,cat:p.categoryId,unit:p.baseUnit,orig:p.baseUnit,cA:'1',cB:'',ctl:p.controlMode,stor:p.storageType,min:p.minStock??'',errs:{},alert:null,busy:false}
  :{mode:'new',name:'',cat:'',unit:'',ctl:'',stor:'',min:'',errs:{},alert:null,busy:false};
 S.page='prodForm';S.drawer=false;S.menu=false;renderApp();const c=dev.querySelector('#content');if(c)c.scrollTop=0;focusSel('#pfName');
}
const rcard=(name,val,cur,icon,title,desc,tid,dis,extra='')=>`<label class="rcard ${dis?'dis':''}"><input type="radio" name="${name}" value="${val}" data-testid="${tid}" ${cur===val?'checked':''} ${dis?'disabled':''}><span class="rc-b">${ic(icon,22,'rc-i')}<span class="rc-t"><b>${title}</b>${desc?`<span>${desc}</span>`:''}${extra}</span><span class="rc-dot" aria-hidden="true"></span></span></label>`;
function prodFormHTML(){
 const f=PS.form;if(!f)return '';
 const E=f.errs,ed=f.mode==='edit',cats=CDB().filter(c=>c.active||c.id===f.cat),u=f.unit?UNIT[f.unit][0]:'';
 const em=(k,def='')=>E[k]?`<div class="errmsg" id="e-${k}">${ic('alert',15)}${E[k]}</div>`:(def?`<div class="hint" id="e-${k}">${def}</div>`:'');
 const inv=k=>E[k]?'aria-invalid="true"':'';
 const n=Object.keys(E).length;
 const lockN=ed?`<p class="lockn" data-testid="prod-form.mode-locked">${ic('lock',15)}A forma de identificação não muda depois do cadastro.</p>`:'';
 return `<button type="button" class="btn link back" ${ed?`data-prod="${f.id}"`:'data-nav="produtos"'}>${ic('cl',16)}${ed?esc(f.name):'Produtos'}</button>
 <div class="ph"><div><h1>${ed?'Editar produto':'Novo produto'}</h1><p>${ed?'A forma de identificação fica travada depois do cadastro.':'Código de barras não é exigido agora: ele é vinculado depois, aqui ou pelo gestor no terminal.'}</p></div></div>
 ${n?`<div class="alert al-err" role="alert" data-testid="prod-form.errors">${ic('xc',20)}<div><b>${n===1?'Revise o campo destacado':`Revise os ${n} campos destacados`}</b>O produto ainda não foi salvo.</div></div>`:''}
 ${f.alert==='fail'?`<div class="alert al-err" role="alert" data-testid="prod-form.error">${ic('xc',20)}<div><b>Não foi possível salvar o produto</b>Verifique a conexão e tente de novo. Nada foi alterado.</div></div>`:''}
 <form class="card pform" id="prodForm" novalidate data-testid="prod-form" ${f.busy?'aria-busy="true"':''}>
  <fieldset class="fsec" ${f.busy?'disabled':''}><legend class="fs-t"><span class="n">1</span><span>Identificação</span></legend>
   <div class="fgrid2"><div class="field"><label for="pfName">Nome <span class="req" aria-hidden="true">*</span></label><input class="inp" id="pfName" data-testid="prod-form.name" value="${esc(f.name)}" autocomplete="off" placeholder="Creme de leite" aria-required="true" ${inv('name')} aria-describedby="e-name">${em('name','Nome genérico, sem marca nem tamanho.')}</div>
   <div class="field"><label for="pfCat">Categoria <span class="req" aria-hidden="true">*</span></label><select class="inp" id="pfCat" data-testid="prod-form.category" aria-required="true" ${inv('cat')} aria-describedby="e-cat"><option value="">Escolha…</option>${cats.map(c=>`<option value="${c.id}" ${c.id===+f.cat?'selected':''}>${esc(c.name)}</option>`).join('')}</select>${em('cat',cats.length?'':'Nenhuma categoria ativa. Cadastre em Categorias, marcas e locais.')}</div></div>
  </fieldset>
  <fieldset class="fsec" aria-describedby="e-unit" ${f.busy?'disabled':''}><legend class="fs-t"><span class="n">2</span><span>Unidade-base <span class="req" aria-hidden="true">*</span></span></legend><p class="fs-d">Todo o estoque deste produto é contado nesta unidade, sempre em números inteiros.</p>
   <div class="rcards three ${E.unit?'bad':''}">${Object.entries(UNIT).map(([k,[s,l,d]])=>rcard('unit',k,f.unit,k==='un'?'layers':k==='ml'?'thermo':'package',`${l} <span class="mono">(${s})</span>`,d,UNIT_TID[k],false)).join('')}</div>${ed?unitChangeHTML(f):''}${em('unit')}
  </fieldset>
  <fieldset class="fsec" aria-describedby="e-ctl" ${f.busy?'disabled':''}><legend class="fs-t"><span class="n">3</span><span>Como o produto é identificado no estoque? <span class="req" aria-hidden="true">*</span></span></legend><p class="fs-d">É a escolha mais importante do cadastro: define como cada item é reconhecido quando entra e quando sai.</p>
   <div class="rcards two ${E.ctl?'bad':''}">
    ${rcard('ctl','bulk',f.ctl,'barcode','Código de barras da embalagem','Para itens industrializados que já chegam com código de barras. Embalagens iguais têm o mesmo código, e o terminal reconhece o produto pela leitura.','prod-form.mode-bulk',ed,'<span class="rc-ex">Ex.: creme de leite, arroz, refrigerante · <span class="mono">BULK</span></span>')}
    ${rcard('ctl','package',f.ctl,'tag','Etiqueta individual','Para o que não tem código de fábrica ou é porcionado na cozinha. Cada embalagem ganha uma etiqueta com QR Code na entrada do estoque.','prod-form.mode-package',ed,'<span class="rc-ex">Ex.: carne porcionada, queijo em peça, hortifrúti · <span class="mono">PACKAGE</span></span>')}
   </div>${lockN}
   ${em('ctl')}<p class="fs-tip">${ic('info',15)}<span>Se o produto nunca vai ter código de barras de fábrica, escolha <b>Etiqueta individual</b>.</span></p>
  </fieldset>
  <fieldset class="fsec" aria-describedby="e-stor" ${f.busy?'disabled':''}><legend class="fs-t"><span class="n">4</span><span>Armazenamento padrão <span class="req" aria-hidden="true">*</span></span></legend><p class="fs-d">Onde o produto costuma ficar guardado. Validade e conservação ficam para o Módulo 5.</p>
   <div class="rcards three sm ${E.stor?'bad':''}">${Object.entries(STOR).map(([k,[l,i]])=>rcard('stor',k,f.stor,i,l,'',STOR_TID[k],false)).join('')}</div>${em('stor')}
  </fieldset>
  <fieldset class="fsec" ${f.busy?'disabled':''}><legend class="fs-t"><span class="n">5</span><span>Estoque mínimo</span></legend>
   <div class="field" style="max-width:320px"><label for="pfMin">Quantidade mínima (opcional)</label><div class="ctrl sfx"><input class="inp" id="pfMin" data-testid="prod-form.min-stock" inputmode="numeric" value="${esc(f.min)}" autocomplete="off" ${inv('min')} aria-describedby="e-min"><span class="sfx-u" data-testid="prod-form.min-unit">${u||'—'}</span></div>${em('min',`Número inteiro${u?` em ${u}`:' na unidade-base'}. Deixe vazio se não quiser definir.`)}</div>
  </fieldset>
  <div class="card-f"><button type="button" class="btn sec" ${ed?`data-prod="${f.id}"`:'data-nav="produtos"'} ${f.busy?'disabled':''}>Cancelar</button><button type="submit" class="btn pri ${f.busy?'loading':''}" data-testid="prod-form.save" ${f.busy?'disabled':''}>${ed?'Salvar alterações':'Salvar produto'}</button></div>
 </form>`;
}
/* OQ-M2-05 (10/12/2026): a unidade-base pode mudar. Com estoque, exige um fator de conversão
   (A unidades antigas = B novas). Saldo, mínimo e conteúdos padrão são convertidos; o que gerar fração é recusado (M2-R01).
   Movimentações já registradas continuam na unidade em que foram feitas (OQ-M2-03). */
function convPlan(f){const p=PRODS.find(x=>x.id===f.id),o=UNIT[f.orig][0],n=UNIT[f.unit][0];
 const A=/^\d+$/.test(f.cA)&&+f.cA>0?+f.cA:null,B=/^\d+$/.test(f.cB)&&+f.cB>0?+f.cB:null;
 const mv=String(f.min).trim(),rows=[['Saldo em estoque',stockTotal(p.id)]];if(/^\d+$/.test(mv))rows.push(['Estoque mínimo',+mv]);
 presOf(p.id).filter(x=>x.kind==='unit'&&x.defaultContent&&f.orig!=='un').forEach(x=>rows.push([`Conteúdo de ${presName(x)}${x.active?'':' (inativa)'}`,x.defaultContent]));
 return {p,o,n,A,B,rows:rows.map(([l,v])=>({l,v,c:A&&B?v*B/A:null}))}}
function unitChangeHTML(f){
 if(f.unit===f.orig)return `<p class="lockn" data-testid="prod-form.unit-change-note">${ic('info',15)}Trocar a unidade muda como o estoque deste produto é contado.</p>`;
 const P=convPlan(f),E=f.errs;
 if(!stockTotal(P.p.id))return `<div class="alert al-info" data-testid="prod-form.unit-change-note">${ic('info',20)}<div><b>Sem itens em estoque: a unidade muda direto</b>De ${P.o} para ${P.n}. O estoque mínimo e o conteúdo padrão das apresentações não são convertidos; revise-os depois de salvar.</div></div>`;
 const bad=P.rows.filter(r=>r.c!=null&&!Number.isInteger(r.c));
 return `<div class="convbox" data-testid="prod-form.conversion"><div class="cv-h">${ic('refresh',18)}<div><b>Há ${fq(stockTotal(P.p.id),P.o)} em estoque. Informe a conversão.</b><span>O saldo, o mínimo e o conteúdo das apresentações passam para ${P.n}. As movimentações já registradas continuam em ${P.o}. As descrições das apresentações não mudam.</span></div></div>
  <div class="cv-row"><div class="ctrl sfx"><label class="sr" for="cvA">Quantidade em ${P.o}</label><input class="inp" id="cvA" data-testid="prod-form.conversion-from" inputmode="numeric" value="${esc(f.cA)}" ${E.conv?'aria-invalid="true"':''} aria-describedby="e-conv"><span class="sfx-u">${P.o}</span></div><span class="cv-eq">=</span><div class="ctrl sfx"><label class="sr" for="cvB">Quantidade em ${P.n}</label><input class="inp" id="cvB" data-testid="prod-form.conversion-to" inputmode="numeric" value="${esc(f.cB)}" placeholder="?" ${E.conv?'aria-invalid="true"':''} aria-describedby="e-conv"><span class="sfx-u">${P.n}</span></div></div>
  ${E.conv?`<div class="errmsg" id="e-conv" data-testid="prod-form.conversion-error">${ic('alert',15)}${E.conv}</div>`:`<div class="hint" id="e-conv">Números inteiros. Ex.: 1 ${P.o} = 1 ${P.n}${P.o==='un'?' ou 1 un = 395 g':''}.</div>`}
  <table class="cvtab" data-testid="prod-form.conversion-preview"><thead><tr><th>Item</th><th>Hoje</th><th>Depois</th></tr></thead><tbody>${P.rows.map(r=>`<tr class="${r.c!=null&&!Number.isInteger(r.c)?'bad':''}"><td>${esc(r.l)}</td><td>${fq(r.v,P.o)}</td><td>${r.c==null?'—':Number.isInteger(r.c)?fq(r.c,P.n):`${nf(Math.round(r.c*100)/100)} ${P.n}<small class="cv-frac">gera fração</small>`}</td></tr>`).join('')}</tbody></table>
  ${bad.length?'':''}</div>`;
}
function readProdForm(){const f=PS.form,F_=dev.querySelector('#prodForm');if(!F_)return;
 f.name=F_.querySelector('#pfName').value;f.cat=F_.querySelector('#pfCat').value;f.min=F_.querySelector('#pfMin').value;
 ['unit','ctl','stor'].forEach(k=>{const r=F_.querySelector(`[name=${k}]:checked`);if(r)f[k]=r.value});
 const a=F_.querySelector('#cvA'),b=F_.querySelector('#cvB');if(a){f.cA=a.value.trim();f.cB=b.value.trim()}}
function submitProd(hold){
 readProdForm();const f=PS.form,E={},nm=f.name.trim().replace(/\s+/g,' ');
 if(!nm)E.name='Informe o nome do produto.';
 else if(PRODS.some(p=>p.active&&p.id!==f.id&&norm(p.name)===norm(nm)))E.name='Já existe um produto ativo com esse nome.';
 if(!f.cat)E.cat='Escolha uma categoria.';
 if(!f.unit)E.unit='Escolha a unidade-base.';
 if(!f.ctl)E.ctl='Escolha como o produto é identificado.';
 if(!f.stor)E.stor='Escolha o armazenamento padrão.';
 const mv=String(f.min).trim();if(mv&&!/^\d+$/.test(mv))E.min='Use um número inteiro, sem vírgula nem ponto.';
 if(f.mode==='edit'&&f.unit!==f.orig){const P=convPlan(f);if(stockTotal(P.p.id)){if(!P.A||!P.B)E.conv='Informe a conversão com números inteiros maiores que zero.';else if(P.rows.some(r=>!Number.isInteger(r.c)))E.conv='Com esse fator, algum valor ficaria com fração. Ajuste o fator ou os valores.'}}
 f.errs=E;f.alert=null;
 if(Object.keys(E).length){renderApp();const k=['name','cat','unit','ctl','stor','min','conv'].find(x=>E[x]);focusSel({name:'#pfName',cat:'#pfCat',unit:'[name=unit]',ctl:'[name=ctl]',stor:'[name=stor]',min:'#pfMin',conv:'#cvB'}[k]);return}
 f.busy=true;renderApp();if(hold)return;
 save(()=>{const data={name:nm,categoryId:+f.cat,storageType:f.stor,minStock:mv?+mv:null,baseUnit:f.unit};
  if(f.mode==='edit'){const pr=PRODS.find(p=>p.id===f.id);if(f.unit!==f.orig&&stockTotal(pr.id)){const P=convPlan(f),k=P.B/P.A;LOTS.forEach(l=>{if(l.productId===pr.id)l.quantity*=k});PKGS.forEach(x=>{if(x.productId===pr.id)x.quantity*=k});if(data.minStock!=null)data.minStock*=k;presOf(pr.id).forEach(x=>{if(x.kind==='unit'&&x.defaultContent&&f.orig!=='un')x.defaultContent*=k})}
   if(f.unit==='un')presOf(pr.id).forEach(x=>{if(x.kind==='unit')x.defaultContent=1});
   Object.assign(pr,data);PS.form=null;goProd(f.id);toast('ok','Produto atualizado',nm)}
  else{const id=Math.max(...PRODS.map(p=>p.id))+1;PRODS.push({id,...data,baseUnit:f.unit,controlMode:f.ctl,active:true});PS.form=null;PS.created=id;goProd(id);toast('ok','Produto criado',nm)}},
  ()=>{f.busy=false;f.alert='fail';renderApp();focusSel('[data-testid="prod-form.save"]')});
}

/* ---------- eventos do catálogo (chamados por app-render.js) ---------- */
function catClick(t){
 const pr=t.closest('[data-prod]');if(pr){goProd(+pr.dataset.prod);return true}
 const pp=t.closest('#prodRes [data-pp]');if(pp){if(!pp.disabled){PF.pg=+pp.dataset.pp;refreshProd();dev.querySelector('#content').scrollTop=0}return true}
 const a=t.closest('[data-act]');if(!a)return refClick(t);
 const k=a.dataset.act,p=curP(),id=+a.dataset.id;
 const M={
  newProd:()=>openProdForm(false),editProd:()=>openProdForm(true),deactProd:()=>p&&askProdDeact(p),
  pclear:()=>{Object.assign(PF,{q:'',cat:'todas',mode:'todos',stor:'todos',st:'ativos',low:false,pg:1});renderApp();focusSel('#pq')},
  newPres:()=>p&&presModal(p),reactProd:()=>p&&reactProd(p),reactPres:()=>reactPres(PRES.find(x=>x.id===id)),editPres:()=>presModal(p,{edit:PRES.find(x=>x.id===id)}),deactPres:()=>askPresDeact(PRES.find(x=>x.id===id)),
  addCode:()=>{PS.code={presId:id,value:'',sym:'ean13',msg:null,busy:false};renderApp();focusSel('#acode')},
  codeCancel:()=>{PS.code=null;renderApp()},codeSave:()=>codeSave(),deactCode:()=>askCodeDeact(id),
 };
 if(M[k]){M[k]();return true}
 return refClick(t);
}
function catChange(t){
 if(t.id==='plow'){PF.low=t.checked;PF.pg=1;refreshProd();return true}
 const key={pcat:'cat',pmode:'mode',pstor:'stor',pst:'st'}[t.id];if(key){PF[key]=t.value;PF.pg=1;refreshProd();return true}
 if(t.closest('#prodForm')&&t.name==='unit'){if(PS.form.mode==='edit'){readProdForm();renderApp();focusSel(`[name=unit][value=${t.value}]`);return true}const s=dev.querySelector('[data-testid="prod-form.min-unit"]');if(s)s.textContent=UNIT[t.value][0];return true}
 return false;
}
function catInput(t){if(t.id==='pq'){PF.q=t.value;PF.pg=1;refreshProd();return true}
 if(t.id==='cvA'||t.id==='cvB'){readProdForm();const box=dev.querySelector('[data-testid="prod-form.conversion-preview"]');if(box){const tmp=document.createElement('div');tmp.innerHTML=unitChangeHTML(PS.form);box.replaceWith(tmp.querySelector('[data-testid="prod-form.conversion-preview"]'))}return true}return refInput(t)}
function catAfter(){
 if(S.page==='prodDet'&&PS.code)bindCodeReader(dev,'acode',{onSubmit:()=>codeSave(),onChange:()=>{const i=dev.querySelector('#acode');PS.code.value=i.value;PS.code.sym=dev.querySelector('#acodeT').value}});
 const f=dev.querySelector('#prodForm');if(f)f.onsubmit=e=>{e.preventDefault();submitProd()};
 refAfter();
}
