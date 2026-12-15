/* ================= MÓDULO 3 · CONSULTAS E ETIQUETA NO TERMINAL =================
   T09 Consultar por local (sem PIN): começa no local padrão do terminal; lista lotes (BULK) e embalagens (PACKAGE).
   T11 Etiqueta mínima 60×40 mm: impressão em lote após a entrada (T06) e reimpressão pela embalagem (T09).
   Leituras: API-STOCK-TERMINAL-READS. A etiqueta é montada no aparelho a partir dos dados da embalagem (OQ-M3-11). */
const T9={loc:null,q:'',pkg:null,pick:false,state:'ok',noDef:false};   // state: ok | loading | error | network
function t9Start(){Object.assign(T9,{loc:termLoc(),q:'',pkg:null,pick:termLoc()==null,state:'ok',noDef:false});T.op=null;T.screen='t09';renderTerminal();tFocus(T9.pick?'h1':'#t9q')}
function t9Rows(loc){
  const P=new Map();
  LOTS.filter(l=>l.locationId===loc&&l.quantity>0).forEach(l=>{const r=P.get(l.productId)||{lots:[],pkgs:[]};r.lots.push(l);P.set(l.productId,r)});
  PKGS.filter(k=>k.locationId===loc&&k.status==='in_stock').forEach(k=>{const r=P.get(k.productId)||{lots:[],pkgs:[]};r.pkgs.push(k);P.set(k.productId,r)});
  return [...P.entries()].map(([pid,r])=>({p:PRODS.find(x=>x.id===pid),lots:r.lots.sort(lotOrder),pkgs:r.pkgs.sort((a,b)=>(a.expiry||'9').localeCompare(b.expiry||'9')),total:r.lots.reduce((a,l)=>a+l.quantity,0)+r.pkgs.reduce((a,k)=>a+k.quantity,0)})).sort((a,b)=>a.p.name.localeCompare(b.p.name,'pt-BR'));
}
function t09HTML(){
  if(T9.pkg)return t09Package();
  if(T9.pick||T9.loc==null)return t09Pick();
  const l=locById(T9.loc),st=tFails()?'network':T9.state;
  const head=`<button type="button" class="tlink" data-t="t9home" data-testid="t09.back">${ic('cl',20)}Início</button>
    <div class="t2-head"><h1>Consultar por local</h1>
    <div class="opctx" data-testid="t09.location" data-id="${l.id}">${ic(STOR[l.storageType][1],22)}<span><b>${esc(l.name)}</b> · ${STOR[l.storageType][0]}${l.id===termLoc()?' · local deste terminal':''}</span><button type="button" class="tlink sm" data-t="t9pick" data-testid="t09.change-location">Trocar local</button></div></div>`;
  if(st==='loading')return `<section class="t2-wrap" data-testid="t09.screen" data-state="loading">${head}<div class="t9-list" aria-busy="true" data-testid="t09.loading">${Array.from({length:4},()=>'<div class="t9-row tskel" aria-hidden="true"><span class="sk-l"></span></div>').join('')}</div><span class="sr" role="status">Carregando o estoque do local…</span></section>`;
  if(st==='network'||st==='error'){const net=st==='network';return `<section class="t2-wrap" data-testid="t09.screen" data-state="${st}">${head}
    <div class="talert ${net?'warn':'err'}" role="alert" data-testid="t09.error" data-kind="${net?'network':'unavailable'}">${ic(net?'wifiOff':'xc',24)}<div><b>${net?'Sem conexão com o servidor':'Não foi possível carregar o estoque'}</b><span>${net?'Verifique a internet do dispositivo e tente de novo.':'Tente de novo em instantes.'}</span></div></div>
    <div class="tacts narrow"><button type="button" class="tbtn p" data-t="t9retry" data-testid="t09.retry">${ic('refresh',22)}Tentar de novo</button></div></section>`}
  const all=t9Rows(T9.loc),q=norm(T9.q.trim()),rows=q?all.filter(r=>norm(r.p.name).includes(q)||r.pkgs.some(k=>norm(k.code).includes(q))):all;
  if(!all.length||T9.state==='empty')return `<section class="t2-wrap" data-testid="t09.screen" data-state="empty">${head}<div class="tempty" data-testid="t09.empty"><span class="tico">${ic('archive',34)}</span><h2>Nada guardado em ${esc(l.name)}</h2><p class="tlead">Quando houver entrada ou transferência para este local, os itens aparecem aqui.</p></div></section>`;
  return `<section class="t2-wrap" data-testid="t09.screen" data-state="ok">${head}
    <div class="tsearch" role="search"><label for="t9q" class="sr">Buscar neste local</label>${ic('search',22,'lead')}<input id="t9q" type="search" data-testid="t09.search" placeholder="Buscar produto ou etiqueta JG" value="${esc(T9.q)}" autocomplete="off" spellcheck="false">${T9.q?`<button type="button" class="tclear" data-t="t9clear" data-testid="t09.clear-search" aria-label="Limpar busca">${ic('x',22)}</button>`:''}</div>
    <p class="tmuted t9-count" data-testid="t09.count">${pl(rows.length,'produto','produtos')}${q?` com “${esc(T9.q.trim())}”`:''}</p>
    ${rows.length?`<ul class="t9-list" data-testid="t09.list">${rows.map(r=>{const p=r.p,bu=UNIT[p.baseUnit][0],mm=typeMismatch(p,T9.loc);
      return `<li class="t9-row" data-testid="t09.product" data-id="${p.id}"><div class="t9-h"><span class="t5-it"><b>${esc(p.name)}</b><small>${MODE[p.controlMode][0]}${mm?` · <span class="warnc">${STOR[p.storageType][0]}</span>`:''}</small></span><b class="t9-total" data-testid="t09.product-total">${fq(r.total,bu)}</b></div>
        ${r.lots.length?`<ul class="t9-sub">${r.lots.map(x=>`<li data-testid="t09.lot"><span>${x.expiry?`Validade ${fmtDate(x.expiry)}`:'Sem validade'}${x.expiry&&x.expiry<TODAY?' <span class="tbadge err">Vencido</span>':''}</span><b>${fq(x.quantity,bu)}</b></li>`).join('')}</ul>`:''}
        ${r.pkgs.length?`<ul class="t9-sub">${r.pkgs.map(k=>`<li><button type="button" class="t9-pkg" data-t="t9pkg:${k.code}" data-testid="t09.package" data-code="${k.code}">${ic('tag',18)}<span class="mono">${k.code}</span><span>${k.expiry?`Val. ${fmtDate(k.expiry)}`:'Sem validade'}${k.expiry&&k.expiry<TODAY?' <span class="tbadge err">Vencido</span>':''}</span><b>${fq(k.quantity,bu)}</b>${ic('cr',18)}</button></li>`).join('')}</ul>`:''}
      </li>`}).join('')}</ul>`:`<div class="tempty small" data-testid="t09.no-results"><p class="tlead">Nada com “${esc(T9.q.trim())}” neste local.</p><button type="button" class="tbtn s" data-t="t9clear" data-testid="t09.clear-search">Limpar busca</button></div>`}
    ${S.deps?`<div>${dep('Estoque por local: API-STOCK-TERMINAL-READS')}</div>`:''}
  </section>`;
}
const TODAY='2026-12-12';
function t09Pick(){const L=actLocs();
  return `<section class="t2-wrap" data-testid="t09.pick" data-state="pick">${T9.loc!=null?`<button type="button" class="tlink" data-t="t9pickx" data-testid="t09.back">${ic('cl',20)}Voltar</button>`:`<button type="button" class="tlink" data-t="t9home" data-testid="t09.back">${ic('cl',20)}Início</button>`}
    <div class="t2-head"><h1>Qual local?</h1><p class="tlead">${T9.noDef||termLoc()==null?'Este terminal não tem local padrão. Escolha onde quer olhar.':'Escolha o local de armazenamento.'}</p></div>
    <div class="op-tiles" role="list">${L.map(l=>`<button type="button" class="op-tile ${T9.loc===l.id?'sel':''}" role="listitem" data-t="t9loc:${l.id}" data-testid="t09.location-option" data-id="${l.id}">${ic(STOR[l.storageType][1],26)}<b>${esc(l.name)}</b><small>${STOR[l.storageType][0]}${l.id===termLoc()?' · este terminal':''}</small></button>`).join('')}</div></section>`}
function t09Package(){
  const k=PKGS.find(x=>x.code===T9.pkg),p=PRODS.find(x=>x.id===k.productId),x=k.presentationId?PRES.find(y=>y.id===k.presentationId):null,bu=UNIT[p.baseUnit][0];
  return `<section class="tscreen wide" data-testid="t09.package-view" data-code="${k.code}">
    <button type="button" class="tlink" data-t="t9pkgx" data-testid="t09.package-back">${ic('cl',20)}Voltar a ${esc(locLabel(T9.loc))}</button>
    <div class="t4-card"><small>Embalagem com etiqueta</small><h1 data-testid="t09.package-name">${esc(p.name)}</h1>${x?`<p class="t4-pres">${esc(presName(x))}</p>`:''}
      <dl class="t4-facts">
        <div><dt>Código</dt><dd class="mono" data-testid="t09.package-code">${k.code}</dd></div>
        <div><dt>Quantidade</dt><dd data-testid="t09.package-quantity"><b>${fq(k.quantity,bu)}</b></dd></div>
        <div><dt>Validade</dt><dd>${k.expiry?fmtDate(k.expiry):'Sem validade'}</dd></div>
        <div><dt>Local</dt><dd>${ic(STOR[locById(k.locationId).storageType][1],20)}${esc(locLabel(k.locationId))}</dd></div>
        <div><dt>Entrada</dt><dd>${fmtDT(k.receivedAt)}</dd></div>
        <div><dt>Responsável</dt><dd>${esc(empN(k.receivedBy))}</dd></div>
      </dl></div>
    <div class="tacts"><button type="button" class="tbtn p" data-t="t9print" data-testid="t09.reprint">${ic('tag',22)}Reimprimir etiqueta</button></div>
  </section>`;
}
function t9Click(k,v){
  const M={
    t9home:()=>{t4Reset('home');T.screen='t04';renderTerminal();tFocus('h1')},
    t9pick:()=>{T9.pick=true;renderTerminal();tFocus('h1')},
    t9pickx:()=>{T9.pick=false;renderTerminal();tFocus('h1')},
    t9loc:()=>{Object.assign(T9,{loc:+v,pick:false,q:'',state:'loading'});renderTerminal();setTimeout(()=>{T9.state='ok';renderTerminal();tFocus('h1')},500)},
    t9clear:()=>{T9.q='';renderTerminal();tFocus('#t9q')},
    t9retry:()=>{T.sim='normal';document.getElementById('tsimSel').value='normal';T9.state='ok';renderTerminal();tFocus('h1')},
    t9pkg:()=>{T9.pkg=v;renderTerminal();tFocus('h1')},
    t9pkgx:()=>{T9.pkg=null;renderTerminal();tFocus('#t9q')},
    t9print:()=>{T11.labels=[T9.pkg];T11.back='t09';T.screen='t11';renderTerminal();tFocus('h1')},
  };
  if(!M[k])return false;M[k]();return true;
}
document.getElementById('device').addEventListener('input',e=>{if(document.body.dataset.view!=='terminal'||e.target.id!=='t9q')return;
  T9.q=e.target.value;const pos=e.target.selectionStart;renderTerminal();const i=document.getElementById('t9q');if(i){i.focus();i.setSelectionRange(pos,pos)}});

/* ---------- T11 · Etiqueta mínima 60×40 mm ---------- */
const T11={labels:[],back:'receipt',state:'ready'};   // state: ready | printing | sent
const labelQR=code=>{try{const q=qrcode(0,'M');q.addData(code);q.make();return q.createSvgTag({cellSize:2,margin:0,scalable:true})}catch(_){return ''}};
function labelHTML(code){
  const k=PKGS.find(x=>x.code===code),p=PRODS.find(x=>x.id===k.productId),bu=UNIT[p.baseUnit][0];
  return `<article class="jglabel" data-testid="t11.label" data-code="${code}" aria-label="Etiqueta ${code}">
    <div class="jl-qr" data-testid="t11.qr" role="img" aria-label="QR Code ${code}">${labelQR(code)}</div>
    <div class="jl-txt"><b class="jl-name" data-testid="t11.label-name">${esc(p.name)}</b>
      <span class="jl-qty" data-testid="t11.label-quantity">${fq(k.quantity,bu)}</span>
      <span>Entrada ${fmtDate(k.receivedAt)}</span>
      <span class="jl-val">Val. ${k.expiry?fmtDate(k.expiry):'—'}</span>
      <span>${esc(locLabel(k.locationId))} · ${esc(empN(k.receivedBy).split(' ')[0])}</span></div>
    <span class="jl-code mono" data-testid="t11.label-code">${code}</span>
  </article>`;
}
function t11HTML(){
  const n=T11.labels.length,busy=T11.state==='printing';
  return `<section class="tscreen wide t11" data-testid="t11.screen" data-state="${T11.state}">
    <button type="button" class="tlink" data-t="t11back" data-testid="t11.back">${ic('cl',20)}Voltar</button>
    <div><h1>${n>1?`Imprimir ${n} etiquetas`:'Imprimir etiqueta'}</h1><p class="tlead">Etiqueta 60 × 40 mm. Cole na embalagem; o QR é lido na retirada, na transferência e no descarte.</p></div>
    ${T11.state==='sent'?`<div class="talert ok" role="status" data-testid="t11.sent">${ic('check',24)}<div><b>Enviado para impressão</b><span>Se a etiqueta não sair, confira a impressora e toque em Imprimir de novo.</span></div></div>`:''}
    <div class="t11-sheet" data-testid="t11.preview">${T11.labels.map(labelHTML).join('')}</div>
    <div class="tacts row2"><button type="button" class="tbtn p" data-t="t11print" data-testid="t11.print" ${busy?'disabled aria-busy="true"':''}>${busy?ic('loader',22,'spin')+'Abrindo impressão…':ic('tag',22)+(T11.state==='sent'?'Imprimir de novo':'Imprimir')}</button><button type="button" class="tbtn s" data-t="t11pdf" data-testid="t11.pdf">${ic('download',22)}Baixar PDF</button></div>
    <p class="thelp">A impressão usa a janela do navegador. Escolha a impressora de etiquetas e o tamanho 60 × 40 mm.</p>
    ${S.deps?`<div>${dep('Etiqueta gerada no aparelho a partir da embalagem (OQ-M3-11)')}</div>`:''}
  </section>`;
}
function t11Click(k){
  const M={
    t11back:()=>{T11.state='ready';if(T11.back==='t09'){T.screen='t09';renderTerminal();tFocus('h1')}else{T.screen=OPK[T11.back].scr;renderTerminal();tFocus('h1')}},
    t11print:()=>{T11.state='printing';renderTerminal();setTimeout(()=>{T11.state='sent';renderTerminal();tFocus('[data-testid="t11.sent"]');if(typeof EMBED!=='undefined'&&!EMBED)try{window.print()}catch(_){}},700)},
    t11pdf:()=>{T11.state='sent';renderTerminal()},
  };
  if(!M[k])return false;M[k]();return true;
}

/* ---------- Estados determinísticos: JG.run('t09:<estado>'), JG.run('t11:<estado>') ---------- */
function t09State(st){
  Object.assign(T,{activated:true,terminalKey:TA.terminalKey,alert:null,op:null});t3Reset();
  const sim=v=>{T.sim=v;document.getElementById('tsimSel').value=v};sim('normal');
  T.screen='t09';Object.assign(T9,{loc:termLoc(),q:'',pkg:null,pick:false,state:'ok',noDef:false});
  const M={
    'default':()=>{},
    'other-location':()=>{T9.loc=4},
    'pick':()=>{T9.pick=true},
    'no-default':()=>{T9.noDef=true;T9.loc=null;T9.pick=true},
    'search':()=>{T9.loc=4;T9.q='creme'},
    'no-results':()=>{T9.q='requeijão'},
    'empty':()=>{T9.state='empty'},
    'loading':()=>{T9.state='loading'},
    'error':()=>{T9.state='error'},
    'offline':()=>{sim('offline')},
    'package':()=>{T9.pkg='JG-000118'},
  };
  if(!M[st])throw new Error('JG: estado de T09 desconhecido '+st);
  M[st]();renderTerminal();
}
function t11State(st){
  Object.assign(T,{activated:true,terminalKey:TA.terminalKey,alert:null,op:null,screen:'t11'});
  const M={
    'single':()=>{Object.assign(T11,{labels:['JG-000118'],back:'t09',state:'ready'})},
    'batch':()=>{Object.assign(T11,{labels:['JG-000120','JG-000121','JG-000122'],back:'receipt',state:'ready'})},
    'printing':()=>{Object.assign(T11,{labels:['JG-000120','JG-000121'],back:'receipt',state:'printing'})},
    'sent':()=>{Object.assign(T11,{labels:['JG-000120','JG-000121'],back:'receipt',state:'sent'})},
  };
  if(!M[st])throw new Error('JG: estado de T11 desconhecido '+st);
  M[st]();renderTerminal();
}

/* ---------- Design System: Lista de itens da operação (Módulo 3) ----------
   Reutilizada em T06, T07, T08 e T10. Inserida na página do DS depois do Leitor de código. */
{const host=document.getElementById('dsMain');if(host&&!document.getElementById('s-oplist')){
  const sec=document.createElement('section');sec.className='sec';sec.id='s-oplist';
  const X=id=>PRES.find(x=>x.id===id),P=id=>PRODS.find(p=>p.id===id);
  const bulk=(id,presId,units,loc,extra={})=>{const x=X(presId),p=P(x.productId),e=eqParts(x,units,p);return {id,type:'bulk',productId:p.id,presentationId:x.id,units,qty:e.total,from:loc,to:loc,expiry:null,valueCents:null,...extra}};
  const demo=[
    bulk(1,2,3,4,{expiry:'2027-04-30',valueCents:56700}),
    {id:2,type:'newpkg',productId:5,presentationId:9,pkgs:[{qty:1980,exp:'2027-01-25'},{qty:2040,exp:'2027-01-25'}],to:2,valueCents:null},
    {id:3,type:'pkg',productId:4,presentationId:8,code:'JG-000118',qty:1240,from:1,expiry:'2026-12-18'},
    bulk(4,6,1,1,{short:true,avail:9000,req:12000}),
    bulk(5,1,10,2,{mismatch:true,mismatchLoc:2}),
  ];
  sec.innerHTML=`<h2>Lista de itens da operação</h2><p class="lead">Uma operação de estoque junta vários itens e é confirmada com um único PIN. Cada linha mostra o produto, a quantidade contada com a equivalência na unidade-base, o local e o botão de remover. Avisos ficam dentro da linha e não bloqueiam. Reutilizada em T06, T07, T08 e T10.</p>
  <div class="term ds-oplist" data-testid="ds.oplist">${opItemsHTML(demo,{ctx:{kind:'receipt'}})}</div>
  <div class="note"><b>Variações.</b> Código de barras: “3 caixas × 27 = 81 un” e o total em g, ml ou un. Etiqueta individual nova: uma linha por produto com as quantidades de cada embalagem. Embalagem lida pelo QR: código JG e “Embalagem inteira”. Avisos: saldo insuficiente (amarelo) e local de tipo diferente (azul). Na revisão e no sucesso a lista aparece sem o botão de remover.</div>`;
  document.getElementById('s-sel').before(sec);if(typeof io!=='undefined')io.observe(sec);
}}
