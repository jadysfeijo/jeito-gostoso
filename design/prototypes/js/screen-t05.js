/* ---------- T05 · Vincular código novo (somente gestor) ----------
   Fluxo: código lido na T04 → buscar produto por nome → escolher a apresentação → revisar
          → identificar quem autoriza (T02) → PIN (T03) → vinculado | recusado | já vinculado nesse meio tempo.
   Contratos existentes: GET /terminal/catalog/search?q=; POST /terminal/operations/prepare com
   {kind:'catalog_link_barcode',v:1,code,symbology,presentationId} (tipo jg_catalog_link_barcode) e POST .../confirm.
   Quem pode: stock_manager ou administrator. Recusa sempre neutra: { ok:false, reason:'denied' } — inclusive quando
   outro vínculo do mesmo código aconteceu depois do preparo. Por isso, após 'denied', a T05 consulta o código
   (GET /terminal/catalog/lookup): se ele já estiver vinculado, mostra a tela de conflito; senão, a recusa da T03.
   Falta no backend (OQ-M2-06): listar as apresentações ativas de um produto para o terminal. */
const LOP=FIXTURES.demo.linkOperation;
const T5={code:null,step:'search',q:'',prodId:null,presId:null,err:null};
const LINK_ROLES=['stock_manager','administrator'];
const t5Prod=()=>PRODS.find(p=>p.id===T5.prodId),t5Pres=()=>PRES.find(x=>x.id===T5.presId);
function t5Search(q){const w=norm(q).split(/\s+/).filter(Boolean);return PRODS.filter(p=>p.active&&w.every(t=>norm(p.name).includes(t))).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))}
function t5Start(code){Object.assign(T5,{code,step:'search',q:'',prodId:null,presId:null,err:null});T.op=null;T.screen='t05';renderTerminal();tFocus('#t5q')}
const t5Steps=['Produto','Apresentação','Revisão'];
function t5Head(i){
  return `<div class="t5-head">
    <button type="button" class="tlink" data-t="t5back" data-testid="t05.back">${ic('cl',20)}Voltar</button>
    <div class="t5-meta"><span class="t5-step" data-testid="t05.step" data-step="${i+1}">Passo ${i+1} de 3 · ${t5Steps[i]}</span>${t4CodeOf(T5.code)}</div>
  </div>`;
}
const t4CodeOf=c=>`<span class="t4-code" data-testid="t05.code" data-sym="${c.sym}">${ic('barcode',18)}<span class="mono">${esc(c.value)}</span><small>${SYM[c.sym]}</small></span>`;
function t05HTML(){
  const s=T5.step;
  if(s==='success'||s==='conflict')return t5End();
  if(s==='pres')return t5PresHTML();
  if(s==='review')return t5ReviewHTML();
  const q=T5.q.trim(),L=q?t5Search(q):[],net=tFails();
  return `<section class="t2-wrap t5" data-testid="t05.screen" data-state="search">${t5Head(0)}
    <div class="t2-head"><h1>Para qual produto é este código?</h1><p class="tlead">Busque pelo nome. Produto novo precisa ser cadastrado pelo administrador.</p></div>
    <div class="tsearch" role="search"><label for="t5q" class="sr">Buscar produto pelo nome</label>${ic('search',22,'lead')}
      <input id="t5q" type="search" data-testid="t05.search" placeholder="Nome do produto" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(T5.q)}">
      ${T5.q?`<button type="button" class="tclear" data-t="t5clear" data-testid="t05.clear-search" aria-label="Limpar busca">${ic('x',22)}</button>`:''}</div>
    ${net&&q?`<div class="talert warn" role="alert" data-testid="t05.error" data-kind="network">${ic('wifiOff',24)}<div><b>Sem conexão com o servidor</b><span>Verifique a internet do dispositivo e tente de novo.</span></div></div>`
      :!q?`<p class="thelp" data-testid="t05.search-hint">Digite parte do nome, por exemplo “creme” ou “leite integral”.</p>`
      :L.length?`<div class="t5-list" data-testid="t05.results" role="list" aria-label="Produtos">${L.map(p=>`<button type="button" class="t5-item" role="listitem" data-t="t5prod:${p.id}" data-testid="t05.product" data-id="${p.id}"><span class="tico sm">${ic('package',24)}</span><span class="t5-it"><b>${esc(p.name)}</b><small>${UNIT[p.baseUnit][1]} · ${STOR[p.storageType][0]} · ${MODE[p.controlMode][0]}</small></span>${ic('cr',22)}</button>`).join('')}</div>`
      :`<div class="tempty small" data-testid="t05.no-results"><p class="tlead">Nenhum produto ativo com “${esc(q)}”.</p><p class="thelp">Confira o nome ou peça ao administrador para cadastrar o produto.</p><button type="button" class="tbtn s" data-t="t5clear">Limpar busca</button></div>`}
  </section>`;
}
function t5PresHTML(){
  const p=t5Prod(),all=presOf(p.id).filter(x=>x.active),units=all.filter(x=>x.kind==='unit');
  const tile=(x,pack)=>{const n=actCodes(x).length;return `<button type="button" class="t5-item ${pack?'pack':''}" data-t="t5pres:${x.id}" data-testid="t05.presentation" data-id="${x.id}" data-kind="${x.kind}"><span class="tico sm">${ic(pack?'layers':'box',24)}</span><span class="t5-it"><b>${esc(presName(x))}</b><small>${pack?`Coletiva · ${equiv(x,p)}`:`Unitária · ${x.defaultContent?(p.baseUnit==='un'?'1 unidade':fq(x.defaultContent,p.baseUnit)):'sem conteúdo padrão'}`}</small><small class="${n?'':'warnc'}">${n?pl(n,'código já vinculado','códigos já vinculados'):'Sem código de barras'}</small></span>${ic('cr',22)}</button>`};
  return `<section class="t2-wrap t5" data-testid="t05.screen" data-state="presentation">${t5Head(1)}
    <div class="t2-head"><h1>Qual embalagem?</h1><p class="tlead"><b>${esc(p.name)}</b>. Escolha a apresentação que tem este código.</p></div>
    ${all.length?`<div class="t5-list" data-testid="t05.presentations" role="list">${units.map(u=>tile(u,false)+all.filter(k=>k.kind==='pack'&&k.containedPresentationId===u.id).map(k=>tile(k,true)).join('')).join('')}${all.filter(k=>k.kind==='pack'&&!units.some(u=>u.id===k.containedPresentationId)).map(k=>tile(k,true)).join('')}</div>`
      :`<div class="tempty small" data-testid="t05.no-presentations"><p class="tlead">Este produto ainda não tem apresentações ativas.</p><p class="thelp">Peça ao administrador para cadastrar a marca e o tamanho.</p></div>`}
    ${S.deps?`<div>${dep('Listar apresentações no terminal: endpoint a definir (OQ-M2-06)')}</div>`:''}
  </section>`;
}
function t5ReviewHTML(){
  const p=t5Prod(),x=t5Pres(),n=actCodes(x).length;
  return `<section class="tscreen wide t5" data-testid="t05.screen" data-state="review">${t5Head(2)}
    <div><h1>Confira o vínculo</h1><p class="tlead">Depois de confirmado com PIN, este código passa a identificar a embalagem em todos os terminais.</p></div>
    <dl class="t5-sum" data-testid="t05.summary">
      <div><dt>Código</dt><dd><span class="mono">${esc(T5.code.value)}</span> <small>${SYM[T5.code.sym]}</small></dd></div>
      <div><dt>Produto</dt><dd data-testid="t05.summary-product">${esc(p.name)}</dd></div>
      <div><dt>Apresentação</dt><dd data-testid="t05.summary-presentation">${esc(presName(x))}<small>${x.kind==='pack'?`Coletiva · ${equiv(x,p)}`:'Unitária'}</small></dd></div>
    </dl>
    ${n?`<div class="talert info" data-testid="t05.has-codes">${ic('info',24)}<div><b>Esta apresentação já tem ${pl(n,'código','códigos')}</b><span>O novo código é adicionado; os outros continuam valendo.</span></div></div>`:''}
    <div class="tacts">
      <button type="button" class="tbtn p" data-t="t5go" data-testid="t05.continue">Continuar para o PIN${ic('arrow',22)}</button>
      <button type="button" class="tbtn s" data-t="t5back" data-testid="t05.change">Trocar apresentação</button>
    </div>
    <p class="thelp">Só gestor de estoque ou administrador pode confirmar.</p>
  </section>`;
}
const t5Owner=()=>{const r=t4Lookup(T5.code.value);return r.status==='found'?`${r.product.name} · ${[r.presentation.brand,r.presentation.description].filter(Boolean).join(' · ')}`:TL.conflictOwner};
function t5End(){
  const ok=T5.step==='success',x=t5Pres(),p=t5Prod();
  if(ok)return `<section class="tscreen center" data-testid="t05.success" role="status">
    <span class="tico ok big">${ic('check',44)}</span><h1>Código vinculado</h1>${t4CodeOf(T5.code)}
    <p class="tlead">Agora identifica <b>${esc(p.name)} · ${esc(presName(x))}</b>. Autorizado por <b>${esc(t2Sel()?.n||'')}</b>.</p>
    <div class="tacts"><button type="button" class="tbtn p" data-t="t5check" data-testid="t05.check">${ic('search',22)}Consultar este código</button>
      <button type="button" class="tbtn s" data-t="t5home" data-testid="t05.done">${ic('barcode',22)}Ler outro código</button></div></section>`;
  return `<section class="tscreen center" data-testid="t05.conflict" role="alert">
    <span class="tico warn big">${ic('alert',44)}</span><h1>Este código acabou de ser vinculado</h1>${t4CodeOf(T5.code)}
    <p class="tlead">Enquanto você fazia o vínculo, ele foi ligado a <b data-testid="t05.conflict-owner">${esc(t5Owner())}</b>. Nada foi alterado agora.</p>
    <div class="tacts"><button type="button" class="tbtn p" data-t="t5check" data-testid="t05.check">${ic('search',22)}Consultar este código</button>
      <button type="button" class="tbtn s" data-t="t5home" data-testid="t05.done">${ic('barcode',22)}Ler outro código</button></div></section>`;
}
/* Chamado pela T03 quando a operação é de vínculo. Resultado simulado do backend. */
function t5Outcome(e,pinOk){
  /* simula o backend: 'ok' | 'denied' (neutro). Em linkConflict, outro terminal vinculou o código antes da confirmação. */
  if(T.sim==='linkConflict'){const own=PRES.find(k=>k.id===7);own.barcodes.push({id:Date.now(),code:T5.code.value,symbology:T5.code.sym,active:true})}
  const r=T.sim==='linkConflict'||!e||!pinOk||!e.roles.some(x=>LINK_ROLES.includes(x))?'denied':'ok';
  if(r==='ok'){t5Pres().barcodes.push({id:Date.now(),code:T5.code.value,symbology:T5.code.sym,active:true});return 'ok'}
  /* após 'denied', a tela consulta o código: já vinculado → conflito; senão → recusa genérica */
  return t4Lookup(T5.code.value).status==='found'?'conflict':'denied';
}
function t5Click(k,v){
  if(k==='t5prod'){T5.prodId=+v;T5.step='pres';renderTerminal();tFocus('.t2-head h1');return true}
  if(k==='t5pres'){T5.presId=+v;T5.step='review';renderTerminal();tFocus('.t5 h1');return true}
  if(k==='t5clear'){T5.q='';renderTerminal();tFocus('#t5q');return true}
  if(k==='t5back'){if(T5.step==='review'){T5.step='pres'}else if(T5.step==='pres'){T5.step='search'}else{T.screen='t04';T4.step='notfound'}
    renderTerminal();tFocus(T.screen==='t04'?'.t4 h1':T5.step==='search'?'#t5q':'.t2-head h1');return true}
  if(k==='t5go'){T.op={type:'link'};Object.assign(T2,{q:'',sel:null,notice:null});T.screen='t02';renderTerminal();tFocus('.t2-head h1');return true}
  if(k==='t5check'){T.op=null;Object.assign(T2,{sel:null});t4Reset('ready');Object.assign(T4,{value:T5.code.value,sym:T5.code.sym});T.screen='t04';t4Submit();return true}
  if(k==='t5home'){T.op=null;Object.assign(T2,{sel:null});t4Reset('ready');T.screen='t04';renderTerminal();tFocus('#t4c');return true}
  return false;
}
document.getElementById('device').addEventListener('input',e=>{if(document.body.dataset.view!=='terminal'||e.target.id!=='t5q')return;
  T5.q=e.target.value;const pos=e.target.selectionStart;renderTerminal();const i=document.getElementById('t5q');if(i){i.focus();i.setSelectionRange(pos,pos)}});

/* Estados determinísticos (JG.run('t05:<estado>')). */
function t05State(st){
  Object.assign(T,{activated:true,terminalKey:TA.terminalKey,screen:'t05',alert:null,op:null});t3Reset();
  const sim=v=>{T.sim=v;document.getElementById('tsimSel').value=v};sim('normal');
  Object.assign(T5,{code:{value:TL.notFound,sym:'ean13'},step:'search',q:'',prodId:null,presId:null,err:null});
  Object.assign(T2,{q:'',sel:null,notice:null});
  const toPin=emp=>{T5.prodId=1;T5.presId=3;T.op={type:'link'};T2.sel=emp;T.screen='t03'};
  const M={
    'search':()=>{},
    'search-results':()=>{T5.q=TL.linkSearch},
    'search-empty':()=>{T5.q='requeijão'},
    'search-offline':()=>{sim('offline');T5.q=TL.linkSearch},
    'presentation':()=>{T5.prodId=1;T5.step='pres'},
    'review':()=>{T5.prodId=1;T5.presId=3;T5.step='review'},
    'review-has-codes':()=>{T5.prodId=1;T5.presId=1;T5.step='review'},
    'identify':()=>{T5.prodId=1;T5.presId=3;T.op={type:'link'};T.screen='t02'},
    'pin':()=>{toPin(8)},
    'confirming':()=>{toPin(8);T3.pin='1234';renderTerminal();t3Confirm(true)},
    'denied':()=>{toPin(6);T3.msg='denied'},
    'offline':()=>{toPin(8);sim('offline');T3.msg='network'},
    'conflict':()=>{T5.prodId=1;T5.presId=3;T5.step='conflict';T.op={type:'link'};T2.sel=8;const own=PRES.find(k=>k.id===7);if(!own.barcodes.some(b=>b.code===T5.code.value))own.barcodes.push({id:Date.now(),code:T5.code.value,symbology:'ean13',active:true})},
    'success':()=>{T5.prodId=1;T5.presId=3;T5.step='success';T.op={type:'link'};T2.sel=8},
  };
  if(!M[st])throw new Error('JG: estado de T05 desconhecido '+st);
  M[st]();renderTerminal();
}
