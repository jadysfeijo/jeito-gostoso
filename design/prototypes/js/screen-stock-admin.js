/* ================= MÓDULO 3 · ESTOQUE NO PAINEL (A12, A13) =================
   A12 Estoque: saldo por produto e local, situação (Suficiente / Abaixo do mínimo / Sem estoque), detalhe com lotes e embalagens.
   A13 Movimentações: histórico imutável (M3-R17) com pedida, aplicada e diferença por item.
   Somente leitura no painel: movimentar estoque é feito nos terminais, com PIN. Leituras: API-STOCK-ADMIN-READS. */
const KF={q:'',cat:'todas',loc:'todos',stor:'todos',sit:'todas',pg:1};
const MF={per:'7',kind:'todos',prod:'todos',loc:'todos',emp:'todos',dest:'todos',div:false,pg:1};
const KS={prodId:null,movId:null};
const ACT_PRODS=()=>PRODS.filter(p=>p.active);
const MOV_TID={receipt:'receipt',withdrawal:'withdrawal',transfer:'transfer',discard:'discard',adjust_in:'adjust_in',adjust_out:'adjust_out'}; /* data-kind literais */
const movB=k=>{const [l,c]=MOV_K[k];return `<span class="mov-k ${c}" data-kind="${k}">${ic(c==='in'?'plus':c==='move'?'refresh':'logout',16)}${l}</span>`};
const divB=`<span class="badge b-warn" data-testid="mov.divergence">${ic('alert',13)}Divergência</span>`;
const movShort=m=>m.items.some(i=>i.shortfall>0);
const movLocs=m=>[...new Set(m.items.flatMap(i=>[i.from,i.to]).filter(x=>x!=null))];
/* ---------- A12 · lista ---------- */
function stockRows(){const q=norm(KF.q.trim());
  return ACT_PRODS().map(p=>({p,t:KF.loc==='todos'?stockTotal(p.id):stockAt(p.id,+KF.loc),total:stockTotal(p.id),sit:stockSit(p)}))
    .filter(r=>(!q||norm(r.p.name).includes(q))&&(KF.cat==='todas'||r.p.categoryId===+KF.cat)&&(KF.stor==='todos'||r.p.storageType===KF.stor)&&(KF.loc==='todos'||r.t>0)&&(KF.sit==='todas'||r.sit===KF.sit))
    .sort((a,b)=>({none:0,low:1,ok:2}[a.sit]-{none:0,low:1,ok:2}[b.sit])||a.p.name.localeCompare(b.p.name,'pt-BR'));
}
function stockListHTML(){
  const head=`<div class="ph"><div><h1>Estoque</h1><p>Saldo atual por produto e local. Entradas, retiradas e ajustes são feitos nos terminais, com PIN. ${dep('API-STOCK-ADMIN-READS')}</p></div><div class="acts"><button type="button" class="btn sec" data-nav="movimentacoes" data-testid="stock-list.movements">${ic('refresh',18)}Movimentações</button></div></div>`;
  if(S.sim==='listError')return head+errCard('Não foi possível carregar o estoque');
  if(S.sim==='loadingPage')return head+skRows(6);
  if(S.sim==='empty'||!ACT_PRODS().length)return head+`<div class="card" data-testid="stock-list.empty"><div class="empty"><span class="ico-tile">${ic('archive',26)}</span><h3>Nenhum produto ativo</h3><p>Cadastre os produtos em Produtos. O saldo aparece aqui depois da primeira entrada feita em um terminal.</p><button type="button" class="btn sec" data-nav="produtos">${ic('package',18)}Ir para Produtos</button></div></div>`;
  const all=ACT_PRODS(),nLow=all.filter(p=>stockSit(p)==='low').length,nNone=all.filter(p=>stockSit(p)==='none').length;
  const sum=`<div class="stk-sum" data-testid="stock-list.summary">
    <button type="button" class="stk-chip ${KF.sit==='low'?'on':''}" data-ksit="low" data-testid="stock-list.summary-low" aria-pressed="${KF.sit==='low'}"><b>${nLow}</b>${nLow===1?'abaixo do mínimo':'abaixo do mínimo'}</button>
    <button type="button" class="stk-chip ${KF.sit==='none'?'on':''}" data-ksit="none" data-testid="stock-list.summary-none" aria-pressed="${KF.sit==='none'}"><b>${nNone}</b>sem estoque</button></div>`;
  const tb=`<div class="toolbar t5" role="search" aria-label="Filtrar estoque"><div class="field q"><label for="kq">Buscar</label><div class="ctrl">${ic('search',18,'lead')}<input class="inp" id="kq" data-testid="stock-list.search" type="search" placeholder="Nome do produto" value="${esc(KF.q)}" autocomplete="off"></div></div>
    ${selP('kcat','stock-list.filter-category','Categoria',KF.cat,[['todas','Todas'],...CDB().filter(c=>c.active).map(c=>[c.id,esc(c.name)])])}
    ${selP('kloc','stock-list.filter-location','Local',KF.loc,[['todos','Todos'],...LDBx().filter(l=>l.active).map(l=>[l.id,esc(l.name)])])}
    ${selP('kstor','stock-list.filter-storage','Armazenamento',KF.stor,[['todos','Todos'],['dry','Seco'],['refrigerated','Refrigerado'],['frozen','Congelado']])}
    ${selP('ksit','stock-list.filter-situation','Situação',KF.sit,[['todas','Todas'],['low','Abaixo do mínimo'],['none','Sem estoque'],['ok','Suficiente']])}</div>`;
  return head+sum+tb+`<div id="stkRes" style="display:flex;flex-direction:column;gap:16px">${stockResHTML()}</div>`;
}
function stockResHTML(){
  const L=stockRows(),pages=Math.max(1,Math.ceil(L.length/PER));if(KF.pg>pages)KF.pg=pages;
  const sl=L.slice((KF.pg-1)*PER,KF.pg*PER),any=KF.q.trim()||KF.cat!=='todas'||KF.loc!=='todos'||KF.stor!=='todos'||KF.sit!=='todas';
  const bar=`<div class="resbar"><span aria-live="polite" data-testid="stock-list.count">${any?`${pl(L.length,'resultado','resultados')} de ${ACT_PRODS().length}`:pl(L.length,'produto ativo','produtos ativos')}</span>${any?`<button type="button" class="btn ghost sm" data-act="kclear" data-testid="stock-list.clear-filters">${ic('x',14)}Limpar filtros</button>`:''}</div>`;
  if(!L.length)return bar+`<div class="card" data-testid="stock-list.no-results"><div class="empty"><span class="ico-tile">${ic('search',26)}</span><h3>Nenhum produto encontrado</h3><p>${KF.q.trim()?`Nada corresponde a “${esc(KF.q.trim())}” com os filtros atuais.`:'Nenhum produto com esses filtros.'}</p><button type="button" class="btn sec" data-act="kclear">Limpar filtros</button></div></div>`;
  const locs=p=>{const B=stockByLoc(p.id);return B.length?`<span class="stk-loc">${B.slice(0,3).map(x=>`<span>${esc(locLabel(x.loc))} · ${fq(x.q,UNIT[p.baseUnit][0])}</span>`).join('')}${B.length>3?`<span>+${B.length-3} locais</span>`:''}</span>`:'<span class="tx3">—</span>'};
  const minT=p=>p.minStock!=null?fq(p.minStock,UNIT[p.baseUnit][0]):'<span class="tx3">Não definido</span>';
  const table=`<div class="tblwrap only-wide" data-testid="stock-list.table"><table class="tbl"><thead><tr><th>Produto</th><th>Categoria</th><th class="num">${KF.loc==='todos'?'Saldo':'Saldo no local'}</th><th class="num">Mínimo</th><th>Onde está</th><th>Situação</th></tr></thead><tbody>
    ${sl.map(r=>`<tr data-testid="stock-list.row" data-id="${r.p.id}" data-sit="${r.sit}"><td><button type="button" class="nmbtn" data-kprod="${r.p.id}">${esc(r.p.name)}</button><span class="stk-mode">${MODE[r.p.controlMode][0]}</span></td><td>${esc(catN(r.p.categoryId))}</td><td class="num stk-total" data-testid="stock-list.total">${fq(r.t,UNIT[r.p.baseUnit][0])}</td><td class="num">${minT(r.p)}</td><td>${locs(r.p)}</td><td>${sitB(r.sit)}</td></tr>`).join('')}</tbody></table></div>`;
  const cards=`<div class="mcards only-narrow" data-testid="stock-list.cards">${sl.map(r=>`<div class="mcard" data-testid="stock-list.card" data-id="${r.p.id}" data-sit="${r.sit}"><div class="top"><button type="button" class="nmbtn" data-kprod="${r.p.id}">${esc(r.p.name)}</button>${sitB(r.sit)}</div><div class="meta"><b class="stk-total">${fq(r.t,UNIT[r.p.baseUnit][0])}</b><span>Mínimo ${minT(r.p)}</span></div><div class="meta">${locs(r.p)}</div></div>`).join('')}</div>`;
  const pag=pages>1?`<div class="pg" data-testid="stock-list.pagination"><span>Mostrando ${(KF.pg-1)*PER+1}–${Math.min(KF.pg*PER,L.length)} de ${L.length}</span><nav aria-label="Paginação"><button type="button" data-kp="${KF.pg-1}" ${KF.pg===1?'disabled':''} aria-label="Página anterior">${ic('cl',16)}</button>${Array.from({length:pages},(_,i)=>`<button type="button" data-kp="${i+1}" ${i+1===KF.pg?'aria-current="page"':''}>${i+1}</button>`).join('')}<button type="button" data-kp="${KF.pg+1}" ${KF.pg===pages?'disabled':''} aria-label="Próxima página">${ic('cr',16)}</button></nav></div>`:'';
  return bar+table+cards+pag;
}
/* ---------- A12 · detalhe do produto no estoque ---------- */
function stockDetHTML(){
  const p=PRODS.find(x=>x.id===KS.prodId);
  if(S.sim==='loadingPage')return skRows(4);
  if(S.sim==='listError')return errCard('Não foi possível carregar o estoque do produto');
  if(!p)return `<div class="card"><div class="empty"><h3>Produto não encontrado</h3><button type="button" class="btn sec" data-nav="estoque">Voltar ao estoque</button></div></div>`;
  const u=UNIT[p.baseUnit][0],t=stockTotal(p.id),s=stockSit(p),B=stockByLoc(p.id),M=MOVS.filter(m=>m.items.some(i=>i.productId===p.id)).sort((a,b)=>b.at.localeCompare(a.at));
  const locBlock=x=>{const l=locById(x.loc),lots=lotsOf(p.id,x.loc),pk=pkgsOf(p.id,x.loc),mm=typeMismatch(p,x.loc);
    return `<div class="stk-locb" data-testid="stock-detail.location" data-id="${x.loc}"><div class="stk-loch"><span class="ico-tile sm">${ic(STOR[l.storageType][1],16)}</span><div><b>${esc(l.name)}</b><span class="tx3">${STOR[l.storageType][0]}${mm?` · <span class="warnt">tipo diferente do produto</span>`:''}</span></div><b class="stk-total">${fq(x.q,u)}</b></div>
      ${lots.length?`<table class="tbl mini"><thead><tr><th>Lote</th><th>Validade</th><th class="num">Quantidade</th></tr></thead><tbody>${lots.map(l=>`<tr data-testid="stock-detail.lot"><td>Entrada ${fmtDate(l.receivedAt)}</td><td>${l.expiry?fmtDate(l.expiry):'Sem validade'}${l.expiry&&l.expiry<TODAY?' <span class="badge b-err">Vencido</span>':''}</td><td class="num">${fq(l.quantity,u)}</td></tr>`).join('')}</tbody></table>`:''}
      ${pk.length?`<table class="tbl mini"><thead><tr><th>Embalagem</th><th>Validade</th><th>Entrada</th><th class="num">Quantidade</th></tr></thead><tbody>${pk.map(k=>`<tr data-testid="stock-detail.package" data-code="${k.code}"><td class="mono">${k.code}</td><td>${k.expiry?fmtDate(k.expiry):'Sem validade'}${k.expiry&&k.expiry<TODAY?' <span class="badge b-err">Vencido</span>':''}</td><td>${fmtDate(k.receivedAt)} · ${esc(empN(k.receivedBy))}</td><td class="num">${fq(k.quantity,u)}</td></tr>`).join('')}</tbody></table>`:''}</div>`};
  return `<button type="button" class="btn link back" data-nav="estoque">${ic('cl',16)}Estoque</button>
  <div class="dh pdh"><span class="ico-tile lg">${ic('archive',26)}</span><div><h1 data-testid="stock-detail.name">${esc(p.name)}</h1><div class="meta">${sitB(s)}${modeB(p.controlMode)}${storT(p.storageType)}</div></div>
    <div class="acts"><button type="button" class="btn sec" data-prod="${p.id}" data-testid="stock-detail.product">${ic('package',18)}Ver produto</button></div></div>
  ${s==='low'?`<div class="alert al-warn" data-testid="stock-detail.low">${ic('alert',20)}<div><b>Abaixo do mínimo</b>Saldo de ${fq(t,u)}; o mínimo é ${fq(p.minStock,u)}.</div></div>`:s==='none'?`<div class="alert al-err" data-testid="stock-detail.none">${ic('xc',20)}<div><b>Sem estoque</b>Nenhum saldo em nenhum local.</div></div>`:''}
  <div class="g-det g-prod">
    <div class="card" data-testid="stock-detail.locations"><div class="card-h"><div><h3>Onde está</h3><p class="sub2">Total de <b data-testid="stock-detail.total">${fq(t,u)}</b>${p.minStock!=null?` · mínimo ${fq(p.minStock,u)}`:' · sem mínimo definido'}</p></div></div>
      <div class="card-b">${B.length?B.map(locBlock).join(''):`<div class="empty" style="padding:24px 12px" data-testid="stock-detail.empty"><span class="ico-tile">${ic('archive',24)}</span><h3>Nada em estoque</h3><p>O saldo aparece aqui depois de uma entrada feita no terminal.</p></div>`}</div></div>
    <div class="card" data-testid="stock-detail.movements"><div class="card-h"><h3>Últimas movimentações</h3><button type="button" class="btn ghost sm" data-kmovs="${p.id}" data-testid="stock-detail.all-movements">Ver todas</button></div>
      <div class="card-b">${M.length?`<ul class="stk-mlist">${M.slice(0,5).map(m=>{const it=m.items.filter(i=>i.productId===p.id),sh=it.some(i=>i.shortfall>0);return `<li><button type="button" class="stk-mrow" data-mov="${m.id}" data-testid="stock-detail.movement"><span class="stk-mt">${movB(m.kind)}${sh?divB:''}<span class="tx3">${fmtDT(m.at)} · ${esc(empN(m.employeeId))}</span></span><b>${fq(it.reduce((a,i)=>a+i.applied,0),u)}</b></button></li>`}).join('')}</ul>`:`<p class="tx3">Nenhuma movimentação ainda.</p>`}</div></div>
  </div>`;
}
/* ---------- A13 · movimentações ---------- */
function movRows(){
  const from=MF.per==='todos'?'':MF.per==='1'?TODAY:new Date(Date.parse(TODAY)-(+MF.per-1)*864e5).toISOString().slice(0,10);
  return MOVS.filter(m=>(!from||m.at.slice(0,10)>=from)&&(MF.kind==='todos'||m.kind===MF.kind||(MF.kind==='adjust'&&m.kind.startsWith('adjust')))&&(MF.prod==='todos'||m.items.some(i=>i.productId===+MF.prod))&&(MF.loc==='todos'||movLocs(m).includes(+MF.loc))&&(MF.emp==='todos'||m.employeeId===+MF.emp)&&(MF.dest==='todos'||m.destinationId===+MF.dest)&&(!MF.div||movShort(m)))
    .sort((a,b)=>b.at.localeCompare(a.at));
}
function movListHTML(){
  const head=`<div class="ph"><div><h1>Movimentações</h1><p>Histórico de entradas, retiradas, transferências, descartes e ajustes feitos nos terminais. Registros não podem ser editados. ${dep('API-STOCK-ADMIN-READS')}</p></div><div class="acts"><button type="button" class="btn sec" data-nav="estoque" data-testid="mov-list.stock">${ic('archive',18)}Estoque</button></div></div>`;
  if(S.sim==='listError')return head+errCard('Não foi possível carregar as movimentações');
  if(S.sim==='loadingPage')return head+skRows(6);
  if(S.sim==='empty'||!MOVS.length)return head+`<div class="card" data-testid="mov-list.empty"><div class="empty"><span class="ico-tile">${ic('refresh',26)}</span><h3>Nenhuma movimentação ainda</h3><p>Entradas, retiradas e ajustes aparecem aqui assim que forem confirmados com PIN em um terminal.</p></div></div>`;
  const used=[...new Set(MOVS.flatMap(m=>m.items.map(i=>i.productId)))].map(id=>PRODS.find(p=>p.id===id)).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
  const emps=[...new Set(MOVS.map(m=>m.employeeId))].map(id=>EMP.find(e=>e.id===id)).filter(Boolean).sort((a,b)=>a.n.localeCompare(b.n,'pt-BR'));
  const tb=`<div class="toolbar t6" role="search" aria-label="Filtrar movimentações">
    ${selP('mper','mov-list.filter-period','Período',MF.per,[['1','Hoje'],['7','Últimos 7 dias'],['30','Últimos 30 dias'],['todos','Tudo']])}
    ${selP('mkind','mov-list.filter-kind','Tipo',MF.kind,[['todos','Todos'],['receipt','Entrada'],['withdrawal','Retirada'],['transfer','Transferência'],['discard','Descarte'],['adjust','Ajuste']])}
    ${selP('mprod','mov-list.filter-product','Produto',MF.prod,[['todos','Todos'],...used.map(p=>[p.id,esc(p.name)])])}
    ${selP('mloc','mov-list.filter-location','Local',MF.loc,[['todos','Todos'],...LDBx().map(l=>[l.id,esc(l.name)])])}
    ${selP('memp','mov-list.filter-employee','Funcionário',MF.emp,[['todos','Todos'],...emps.map(e=>[e.id,esc(e.n)])])}
    ${selP('mdest','mov-list.filter-destination','Destino',MF.dest,[['todos','Todos'],...DESTS.map(d=>[d.id,esc(d.name)+(d.active?'':' (inativo)')])])}
    <label class="chk mov-div"><input type="checkbox" id="mdiv" data-testid="mov-list.filter-divergence" ${MF.div?'checked':''}> Só com divergência</label></div>`;
  return head+tb+`<div id="movRes" style="display:flex;flex-direction:column;gap:16px">${movResHTML()}</div>`;
}
function movResHTML(){
  const L=movRows(),pages=Math.max(1,Math.ceil(L.length/PER));if(MF.pg>pages)MF.pg=pages;
  const sl=L.slice((MF.pg-1)*PER,MF.pg*PER),any=MF.per!=='7'||MF.kind!=='todos'||MF.prod!=='todos'||MF.loc!=='todos'||MF.emp!=='todos'||MF.dest!=='todos'||MF.div;
  const bar=`<div class="resbar"><span aria-live="polite" data-testid="mov-list.count">${pl(L.length,'movimentação','movimentações')}</span>${any?`<button type="button" class="btn ghost sm" data-act="mclear" data-testid="mov-list.clear-filters">${ic('x',14)}Limpar filtros</button>`:''}</div>`;
  if(!L.length)return bar+`<div class="card" data-testid="mov-list.no-results"><div class="empty"><span class="ico-tile">${ic('search',26)}</span><h3>Nenhuma movimentação encontrada</h3><p>Nada com esses filtros no período escolhido.</p><button type="button" class="btn sec" data-act="mclear">Limpar filtros</button></div></div>`;
  const what=m=>{const n=m.items.length,f=m.items[0],p=PRODS.find(x=>x.id===f.productId);return `${esc(p.name)}${n>1?` <span class="tx3">+ ${pl(n-1,'item','itens')}</span>`:''}`};
  const where=m=>{const L=movLocs(m);return m.kind==='transfer'?`${esc(locLabel(m.items[0].from))} → ${esc(locLabel(m.items[0].to))}`:esc(L.map(locLabel).join(', '))};
  const why=m=>m.kind==='withdrawal'?esc(destN(m.destinationId)):m.kind==='discard'?DISCARD_R[m.reason]:m.kind.startsWith('adjust')?esc(m.reason):'<span class="tx3">—</span>';
  const table=`<div class="tblwrap only-wide" data-testid="mov-list.table"><table class="tbl"><thead><tr><th>Data</th><th>Tipo</th><th>Itens</th><th>Local</th><th>Destino ou motivo</th><th>Funcionário</th></tr></thead><tbody>
    ${sl.map(m=>`<tr data-testid="mov-list.row" data-id="${m.id}" data-kind="${m.kind}" data-divergence="${movShort(m)}"><td class="mov-dt"><button type="button" class="nmbtn" data-mov="${m.id}">${fmtDate(m.at)} <span class="tx3">${m.at.slice(11,16)}</span></button></td><td>${movB(m.kind)}${movShort(m)?divB:''}</td><td>${what(m)}</td><td>${where(m)}</td><td>${why(m)}</td><td>${esc(empN(m.employeeId))}</td></tr>`).join('')}</tbody></table></div>`;
  const cards=`<div class="mcards only-narrow" data-testid="mov-list.cards">${sl.map(m=>`<div class="mcard" data-testid="mov-list.card" data-id="${m.id}" data-divergence="${movShort(m)}"><div class="top"><button type="button" class="nmbtn" data-mov="${m.id}">${movB(m.kind)}</button>${movShort(m)?divB:''}</div><div class="meta">${what(m)}</div><div class="meta"><span>${fmtDT(m.at)}</span><span>${esc(empN(m.employeeId))}</span></div><div class="meta"><span>${where(m)}</span><span>${why(m)}</span></div></div>`).join('')}</div>`;
  const pag=pages>1?`<div class="pg" data-testid="mov-list.pagination"><span>Mostrando ${(MF.pg-1)*PER+1}–${Math.min(MF.pg*PER,L.length)} de ${L.length}</span><nav aria-label="Paginação"><button type="button" data-mp="${MF.pg-1}" ${MF.pg===1?'disabled':''} aria-label="Página anterior">${ic('cl',16)}</button>${Array.from({length:pages},(_,i)=>`<button type="button" data-mp="${i+1}" ${i+1===MF.pg?'aria-current="page"':''}>${i+1}</button>`).join('')}<button type="button" data-mp="${MF.pg+1}" ${MF.pg===pages?'disabled':''} aria-label="Próxima página">${ic('cr',16)}</button></nav></div>`:'';
  return bar+table+cards+pag;
}
/* detalhe da movimentação (diálogo, somente leitura) */
function movDetail(id){
  const m=MOVS.find(x=>x.id===id);if(!m)return;
  const rows=m.items.map(i=>{const p=PRODS.find(x=>x.id===i.productId),x=i.presentationId?PRES.find(y=>y.id===i.presentationId):null,u=UNIT[p.baseUnit][0];
    const what=i.packageCode?`<span class="mono">${i.packageCode}</span>`:x?`${esc(presName(x))}${i.unitCount?` · ${i.unitCount} ${x.kind==='pack'?packWord(x,i.unitCount):'un'}`:''}`:'';
    const where=m.kind==='transfer'?`${esc(locLabel(i.from))} → ${esc(locLabel(i.to))}`:esc(locLabel(i.from??i.to));
    return `<li data-testid="mov.item"><div><b>${esc(p.name)}</b><small>${what} · ${where}${i.expiry?` · validade ${fmtDate(i.expiry)}`:''}${i.valueCents!=null?` · ${brl(i.valueCents)}`:''}</small></div><b class="num" data-testid="mov.item-applied">${fq(i.applied,u)}</b>
      ${i.shortfall>0?`<span class="mv-short" data-testid="mov.item-shortfall">${ic('alert',13)} Pedido ${fq(i.requested,u)} · aplicado ${fq(i.applied,u)} · diferença ${fq(i.shortfall,u)}</span>`:''}</li>`}).join('');
  const kv=`<dl class="kv"><dt>Data</dt><dd>${fmtDT(m.at)}</dd><dt>Funcionário</dt><dd>${esc(empN(m.employeeId))}</dd><dt>Terminal</dt><dd>${esc(trmN(m.terminalKey))}</dd>${m.kind==='withdrawal'?`<dt>Destino</dt><dd>${esc(destN(m.destinationId))}</dd>`:''}${m.kind==='discard'?`<dt>Motivo</dt><dd>${DISCARD_R[m.reason]}${m.note?` · ${esc(m.note)}`:''}</dd>`:''}${m.kind.startsWith('adjust')?`<dt>Motivo</dt><dd>${esc(m.reason)}</dd>`:''}</dl>`;
  modal({icon:MOV_K[m.kind][1]==='in'?'plus':MOV_K[m.kind][1]==='move'?'refresh':'logout',tone:movShort(m)?'warn':'info',title:`${MOV_K[m.kind][0]} · ${pl(m.items.length,'item','itens')}`,text:movShort(m)?'Saldo insuficiente em parte dos itens: a saída pedida foi registrada, o saldo ficou em zero e a diferença está abaixo.':'Registro imutável. Para corrigir, faça um ajuste no terminal.',
    body:`<div data-testid="mov.detail" data-id="${m.id}">${kv}<ul class="mov-items" style="margin-top:14px">${rows}</ul></div>`,ok:'Fechar',cancel:''});
}
/* ---------- eventos ---------- */
function goStock(id){S.page='estDet';KS.prodId=id;S.drawer=false;S.menu=false;renderApp();const c=dev.querySelector('#content');if(c)c.scrollTop=0;focusSel('.dh h1')}
function refreshStk(){const r=document.getElementById('stkRes');if(r)r.innerHTML=stockResHTML()}
function refreshMov(){const r=document.getElementById('movRes');if(r)r.innerHTML=movResHTML()}
function stkClick(t){
  const kp=t.closest('[data-kprod]');if(kp){goStock(+kp.dataset.kprod);return true}
  const mv=t.closest('[data-mov]');if(mv){movDetail(+mv.dataset.mov);return true}
  const km=t.closest('[data-kmovs]');if(km){Object.assign(MF,{per:'todos',kind:'todos',prod:km.dataset.kmovs,loc:'todos',emp:'todos',dest:'todos',div:false,pg:1});S.page='movimentacoes';renderApp();return true}
  const ks=t.closest('[data-ksit]');if(ks){KF.sit=KF.sit===ks.dataset.ksit?'todas':ks.dataset.ksit;KF.pg=1;renderApp();return true}
  const lk=t.closest('[data-klow]');if(lk){Object.assign(KF,{q:'',cat:'todas',loc:'todos',stor:'todos',sit:'low',pg:1});S.page='estoque';renderApp();return true}
  const pg=t.closest('#stkRes [data-kp]');if(pg){if(!pg.disabled){KF.pg=+pg.dataset.kp;refreshStk()}return true}
  const mp=t.closest('#movRes [data-mp]');if(mp){if(!mp.disabled){MF.pg=+mp.dataset.mp;refreshMov()}return true}
  const a=t.closest('[data-act]');if(!a)return false;
  if(a.dataset.act==='kclear'){Object.assign(KF,{q:'',cat:'todas',loc:'todos',stor:'todos',sit:'todas',pg:1});renderApp();focusSel('#kq');return true}
  if(a.dataset.act==='mclear'){Object.assign(MF,{per:'7',kind:'todos',prod:'todos',loc:'todos',emp:'todos',dest:'todos',div:false,pg:1});renderApp();return true}
  return false;
}
function stkChange(t){
  const k={kcat:'cat',kloc:'loc',kstor:'stor',ksit:'sit'}[t.id];if(k){KF[k]=t.value;KF.pg=1;if(k==='sit')renderApp();else refreshStk();return true}
  const m={mper:'per',mkind:'kind',mprod:'prod',mloc:'loc',memp:'emp',mdest:'dest'}[t.id];if(m){MF[m]=t.value;MF.pg=1;refreshMov();return true}
  if(t.id==='mdiv'){MF.div=t.checked;MF.pg=1;refreshMov();return true}
  return false;
}
function stkInput(t){if(t.id==='kq'){KF.q=t.value;KF.pg=1;refreshStk();return true}return false}
