/* ================= MÓDULO 3 · OPERAÇÕES DE ESTOQUE NO TERMINAL =================
   T06 Entrada · T07 Retirada · T08 Transferência · T10 Descarte e ajuste (gestor).
   Um motor só: montar a lista de itens → revisar → T02 (quem confirma) → T03 (PIN) → sucesso.
   Uma operação = vários itens = um PIN (M3-R08). Operações de terminal (operation_requests):
   jg_stock_receipt, jg_stock_withdrawal, jg_stock_transfer (qualquer papel) e jg_stock_correction (gestor/admin).
   O PIN nunca entra no comando. Recusa sempre neutra (mesma da T03/T05). */
/* testids gerados (literais para o validador): t06.screen t07.screen t08.screen t10.screen t06.review t07.review t08.review t10.review
   t06.success t07.success t08.success t10.success t10.mode-discard t10.mode-adjust-out t10.mode-adjust-in
   t10.reason-expired t10.reason-spoiled t10.reason-damaged t10.reason-other */
const OPK={
  receipt:{scr:'t06',title:'Entrada de mercadorias',short:'Entrada',type:'jg_stock_receipt',icon:'logout',verb:'registrar a entrada',who:'Quem está recebendo?',done:'Entrada registrada',again:'Nova entrada',scanL:'Código de barras ou nome do produto',names:true},
  withdrawal:{scr:'t07',title:'Retirada',short:'Retirada',type:'jg_stock_withdrawal',icon:'logout',verb:'registrar a retirada',who:'Quem está retirando?',done:'Retirada registrada',again:'Nova retirada',scanL:'Código de barras ou etiqueta JG',names:false},
  transfer:{scr:'t08',title:'Transferência',short:'Transferência',type:'jg_stock_transfer',icon:'refresh',verb:'registrar a transferência',who:'Quem está transferindo?',done:'Transferência registrada',again:'Nova transferência',scanL:'Código de barras ou etiqueta JG',names:false},
  correction:{scr:'t10',title:'Descarte e ajuste',short:'Correção',type:'jg_stock_correction',icon:'alert',verb:'registrar',who:'Quem vai autorizar?',done:'Correção registrada',again:'Nova correção',scanL:'Código de barras ou etiqueta JG',names:false,managers:true},
};
const SO={kind:null,step:'list',dest:null,mode:null,dir:null,reason:null,note:'',items:[],draft:null,scan:'',msg:null,busy:false,results:null,choose:null,result:null,seq:0,errs:{}};
const MGR=['stock_manager','administrator'];
const termLoc=()=>TRM.find(t=>t.k===T.terminalKey)?.loc??null;
const isOut=()=>SO.kind==='withdrawal'||SO.kind==='transfer'||(SO.kind==='correction'&&!(SO.mode==='adjust'&&SO.dir==='in'));
const isIn=()=>SO.kind==='receipt'||(SO.kind==='correction'&&SO.mode==='adjust'&&SO.dir==='in');
const actLocs=()=>LDBx().filter(l=>l.active);
const locLabel=id=>{const l=locById(id);return l?l.name:'—'};
const typeMismatch=(p,loc)=>{const l=locById(loc);return !!(l&&p&&l.storageType!==p.storageType)};
/* palavras para a equivalência */
const packWord=(x,n)=>{const w=(x.description||'').split(' ')[0].toLowerCase()||'embalagem';return n===1?w:w.replace(/ão$/,'ões').replace(/([^s])$/,'$1s')};
function eqParts(x,n,p){ /* devolve {count, base} */
  const u=x.kind==='pack'?PRES.find(k=>k.id===x.containedPresentationId):x,un=p.baseUnit==='un',bu=UNIT[p.baseUnit][0];
  if(x.kind==='pack'){const q=x.containedQuantity,c=u?.defaultContent;
    return {count:`${n} ${packWord(x,n)} × ${q} = ${nf(n*q)} un`,base:c&&!un?fq(n*q*c,bu):null,total:c?n*q*c:null}}
  const c=x.defaultContent;return {count:un?`${nf(n)} un`:`${nf(n)} un × ${fq(c,bu)}`,base:un?null:fq(n*c,bu),total:c?n*c:null};
}
const hasContent=x=>{const u=x.kind==='pack'?PRES.find(k=>k.id===x.containedPresentationId):x;return !!u?.defaultContent};
/* ---------- componente: lista de itens da operação (DS) ---------- */
function opItemsHTML(items,{removable=true,ctx=SO}={}){
  if(!items.length)return '';
  return `<ul class="oplist" data-testid="oplist" aria-label="Itens da operação">${items.map(it=>{
    const p=PRODS.find(k=>k.id===it.productId),x=it.presentationId?PRES.find(k=>k.id===it.presentationId):null,bu=UNIT[p.baseUnit][0];
    let sub='',qty='',meta=[];
    if(it.type==='bulk'){const e=eqParts(x,it.units,p);sub=esc(presName(x));qty=`<span data-testid="oplist.quantity">${e.count}</span>${e.base?`<b class="opq-base" data-testid="oplist.base">${e.base}</b>`:''}`}
    else if(it.type==='newpkg'){sub=x?esc(presName(x)):'Etiqueta individual';qty=`<span data-testid="oplist.quantity">${pl(it.pkgs.length,'embalagem','embalagens')}: ${it.pkgs.map(k=>fq(k.qty,bu)).join(' · ')}</span><b class="opq-base" data-testid="oplist.base">${fq(it.pkgs.reduce((a,k)=>a+k.qty,0),bu)}</b>`}
    else{sub=`<span class="mono">${esc(it.code)}</span>`;qty=`<span data-testid="oplist.quantity">Embalagem inteira</span><b class="opq-base" data-testid="oplist.base">${fq(it.qty,bu)}</b>`}
    const from=it.from??null,to=it.to??null;
    if(ctx.kind==='transfer')meta.push(`${ic('archive',16)}${esc(locLabel(from))} → ${esc(locLabel(ctx.dest))}`);
    else meta.push(`${ic('archive',16)}${esc(locLabel(from??to))}`);
    if(it.expiry)meta.push(`Validade ${fmtDate(it.expiry)}`);
    if(it.type==='newpkg'&&it.pkgs.some(k=>k.exp))meta.push(`Validade: ${it.pkgs.map(k=>k.exp?fmtDate(k.exp):'—').join(' · ')}`);
    if(it.valueCents!=null)meta.push(`Valor ${brl(it.valueCents)}`);
    const w=[];
    if(it.short)w.push(`<span class="opw warn" data-testid="oplist.warning" data-kind="shortfall">${ic('alert',16)}Saldo insuficiente: há ${fq(it.avail,bu)}. Será registrada a saída de ${fq(it.req,bu)} e o saldo ficará em zero.</span>`);
    if(it.mismatch)w.push(`<span class="opw info" data-testid="oplist.warning" data-kind="location-type">${ic('info',16)}${esc(p.name)} é ${STOR[p.storageType][0].toLowerCase()}; ${esc(locLabel(it.mismatchLoc))} é ${STOR[locById(it.mismatchLoc).storageType][0].toLowerCase()}.</span>`);
    return `<li class="opitem" data-testid="oplist.item" data-id="${it.id}" data-type="${it.type}">
      <span class="tico sm">${ic(it.type==='bulk'?(x.kind==='pack'?'layers':'box'):'tag',24)}</span>
      <div class="opi-main"><b data-testid="oplist.name">${esc(p.name)}</b><small>${sub}</small><div class="opq">${qty}</div><div class="opi-meta">${meta.map(m=>`<span>${m}</span>`).join('')}</div>${w.join('')}</div>
      ${removable?`<button type="button" class="opi-x" data-t="opdel:${it.id}" data-testid="oplist.remove" aria-label="Remover ${esc(p.name)}">${ic('x',22)}</button>`:''}
    </li>`}).join('')}</ul>`;
}
/* recalcula avisos: saldo insuficiente cumulativo por produto+local (M3-R11) e tipo de local (M3-R09) */
function opRecalc(){
  const used=new Map();
  SO.items.forEach(it=>{const p=PRODS.find(k=>k.id===it.productId);it.short=false;it.mismatch=false;
    if(it.type==='bulk'&&isOut()){const key=it.productId+':'+it.from,u=used.get(key)||0,avail=Math.max(0,stockAt(it.productId,it.from)-u);it.req=it.qty;it.avail=avail;it.short=it.qty>avail;used.set(key,u+it.qty)}
    const tgt=SO.kind==='transfer'?SO.dest:isIn()?it.to:null;if(tgt!=null&&typeMismatch(p,tgt)){it.mismatch=true;it.mismatchLoc=tgt}});
}
/* ---------- telas ---------- */
const opHead=(back='Início')=>`<button type="button" class="tlink" data-t="opback" data-testid="op.back">${ic('cl',20)}${back}</button>`;
function opCtx(){
  if(SO.kind==='withdrawal'&&SO.dest)return `<div class="opctx" data-testid="op.context">${ic('logout',20)}<span>Destino: <b>${esc(destN(SO.dest))}</b></span><button type="button" class="tlink sm" data-t="opctx" data-testid="op.change-context">Trocar</button></div>`;
  if(SO.kind==='transfer'&&SO.dest)return `<div class="opctx" data-testid="op.context">${ic('archive',20)}<span>Para: <b>${esc(locLabel(SO.dest))}</b> · ${STOR[locById(SO.dest).storageType][0]}</span><button type="button" class="tlink sm" data-t="opctx" data-testid="op.change-context">Trocar</button></div>`;
  if(SO.kind==='correction'&&SO.mode)return `<div class="opctx" data-testid="op.context">${ic('alert',20)}<span>${SO.mode==='discard'?`Descarte · <b>${DISCARD_R[SO.reason]||'—'}</b>`:`Ajuste ${SO.dir==='in'?'positivo (+)':'negativo (−)'} · <b>${esc(SO.note||'—')}</b>`}</span><button type="button" class="tlink sm" data-t="opctx" data-testid="op.change-context">Trocar</button></div>`;
  return '';
}
function opHTML(){
  const K=OPK[SO.kind],s=SO.step;
  if(s==='start')return opStart();
  if(s==='item')return opItemHTML();
  if(s==='choose')return opChooseHTML();
  if(s==='blocked')return opBlockedHTML();
  if(s==='review')return opReviewHTML();
  if(s==='success')return opSuccessHTML();
  const busy=SO.busy,q=SO.scan.trim(),codey=t4IsCode(q),names=K.names&&q.length>=2&&!codey&&!busy?t5Search(q):null;
  return `<section class="t2-wrap op" data-testid="${K.scr}.screen" data-state="${SO.items.length?'list':'empty'}" data-op="${SO.kind}">
    ${opHead()}<div class="t2-head"><h1>${K.title}</h1>${opCtx()}</div>
    <form class="t4-form" data-tform="op" novalidate>
      <div class="tfield creader term-cr" data-testid="code-reader">
        <label for="opc">${K.scanL}</label>
        <div class="t4-inp">${ic(K.names?'search':'barcode',24,'lead')}<input id="opc" class="tinput" data-testid="code-reader.input" value="${esc(SO.scan)}" placeholder="${K.names?'Leia o código ou digite o nome':'Leia o código ou a etiqueta'}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" ${busy?'disabled':''}><button type="button" class="t4-camb" data-t="opcam" data-testid="op.camera" aria-label="Ler com a câmera" ${busy?'disabled':''}>${ic('camera',26)}</button></div>
        <div class="t4-hint">${busy?`<span class="tmuted" role="status">${ic('loader',18,'spin')} Consultando…</span>`:SO.msg?opMsg(SO.msg):`<span class="tmuted">${K.names?'Com leitor USB, é só ler. Produto com etiqueta individual: busque pelo nome.':'Com leitor USB, é só ler. Embalagem com etiqueta: leia o QR JG.'}</span>`}</div>
      </div>
    </form>
    ${names?(names.length?`<div class="t5-list" data-testid="op.results">${names.map(p=>`<button type="button" class="t5-item" data-t="oppick:${p.id}" data-testid="op.result" data-id="${p.id}"><span class="tico sm">${ic(p.controlMode==='package'?'tag':'package',24)}</span><span class="t5-it"><b>${esc(p.name)}</b><small>${MODE[p.controlMode][0]} · ${STOR[p.storageType][0]}</small></span>${ic('cr',22)}</button>`).join('')}</div>`:`<p class="thelp" data-testid="op.no-results">Nenhum produto ativo com “${esc(q)}”.</p>`):''}
    <div class="op-items"><h2 class="t4-h2">Itens ${SO.items.length?`<span class="tmuted">(${SO.items.length})</span>`:''}</h2>
      ${SO.items.length?opItemsHTML(SO.items):`<div class="tempty small" data-testid="op.empty"><p class="tlead">Nenhum item ainda.</p><p class="thelp">${K.names?'Leia o código de barras da embalagem ou busque o produto pelo nome.':'Leia o código de barras ou o QR da etiqueta JG.'}</p></div>`}</div>
    ${tProto(opProto())}
  </section>`;
}
function opBottom(){if(SO.step!=='list')return '';const n=SO.items.length;
  return `<div class="tbottom" data-testid="op.bottom"><div class="who"><span><small>${OPK[SO.kind].short}</small><b>${n?pl(n,'item','itens'):'Sem itens'}</b></span></div><button type="button" class="tbtn p" data-t="opreview" data-testid="op.go-review" ${n?'':'disabled'}>Revisar${ic('arrow',22)}</button></div>`}
const OPMSG={
  unknown:['warn','alert','Código não cadastrado — chame o gestor','Este código não está ligado a nenhum produto ativo. O gestor pode vincular pelo menu Buscar produto.'],
  invalid:['err','xc','Código inválido','O dígito verificador não confere. Leia o código de novo.'],
  'pkg-out':['err','xc','Esta embalagem não está em estoque',''],
  'pkg-unknown':['warn','alert','Etiqueta não encontrada','Nenhuma embalagem com este código. Confira a etiqueta.'],
  'pkg-dup':['warn','info','Embalagem já está na lista',''],
  'pkg-here':['warn','info','A embalagem já está neste local',''],
  'pkg-receipt':['warn','info','Esta etiqueta já é de uma embalagem','Embalagens com etiqueta JG já estão no sistema. Para dar entrada em produto com etiqueta individual, busque pelo nome.'],
  'pkg-adjust-in':['warn','info','Embalagem não entra por ajuste','Ajuste positivo vale só para itens com código de barras. Embalagem sem registro entra pela Entrada de mercadorias.'],
  'package-name':['warn','info','Produto com etiqueta individual','Leia o QR da etiqueta JG da embalagem.'],
  network:['warn','wifiOff','Sem conexão com o servidor','Verifique a internet do dispositivo e tente de novo.'],
  unavailable:['err','xc','Não foi possível consultar agora','O servidor não respondeu. Tente de novo em instantes.'],
  added:['ok','check','Item adicionado',''],
};
const opMsg=m=>{const [t,i,h,d]=OPMSG[m.kind];return `<div class="talert ${t}" role="${t==='ok'?'status':'alert'}" data-testid="op.message" data-kind="${m.kind}">${ic(i,24)}<div><b>${h}</b>${(m.text||d)?`<span>${m.text||d}</span>`:''}</div></div>`};
function opProto(){const k=SO.kind;const b=(t,id,l)=>`<button type="button" class="btn sec sm" data-t="opfill:${t}" data-testid="${id}">${l}</button>`;
  return `<span class="tproto-txt">Exemplos:</span><span class="tproto-row">${k==='receipt'?b('pack','proto.op-bulk-pack','Caixa de creme')+b('unit','proto.op-bulk-unit','Caixinha')+b('name','proto.op-name','Nome “filé”')+b('nocontent','proto.op-nocontent','Sem conteúdo')+b('new','proto.op-unknown','Não cadastrado'):b('leite','proto.op-bulk-leite','Fardo de leite')+b('unit','proto.op-bulk-unit','Caixinha de creme')+b('jg','proto.op-jg','JG em estoque')+b('jgout','proto.op-jg-out','JG já retirada')}</span>`}
/* início: destino (T07), local de destino (T08), modo e motivo (T10) */
function opStart(){
  const K=OPK[SO.kind];
  if(SO.kind==='withdrawal'){const L=DESTS.filter(d=>d.active);
    return `<section class="t2-wrap op" data-testid="t07.destination" data-op="withdrawal">${opHead()}<div class="t2-head"><h1>Retirada</h1><p class="tlead">Para onde vão os itens?</p></div>
      ${L.length?`<div class="op-tiles" role="list">${L.map(d=>`<button type="button" class="op-tile ${SO.dest===d.id?'sel':''}" role="listitem" data-t="opdest:${d.id}" data-testid="t07.destination-option" data-id="${d.id}">${ic('logout',26)}<b>${esc(d.name)}</b></button>`).join('')}</div>`:`<div class="tempty small" data-testid="t07.no-destinations"><p class="tlead">Nenhum destino cadastrado.</p><p class="thelp">Peça ao administrador para cadastrar em Produtos › Categorias, marcas e locais.</p></div>`}
      ${S.deps?`<div>${dep('Destinos: GET de destinos ativos para o terminal (API-STOCK-TERMINAL-READS)')}</div>`:''}</section>`}
  if(SO.kind==='transfer'){const L=actLocs();
    return `<section class="t2-wrap op" data-testid="t08.destination" data-op="transfer">${opHead()}<div class="t2-head"><h1>Transferência</h1><p class="tlead">Para qual local os itens vão?</p></div>
      <div class="op-tiles" role="list">${L.map(l=>`<button type="button" class="op-tile ${SO.dest===l.id?'sel':''}" role="listitem" data-t="opdest:${l.id}" data-testid="t08.location-option" data-id="${l.id}">${ic(STOR[l.storageType][1],26)}<b>${esc(l.name)}</b><small>${STOR[l.storageType][0]}${l.id===termLoc()?' · este terminal':''}</small></button>`).join('')}</div></section>`}
  /* correção */
  const e=SO.errs||{};
  return `<section class="tscreen wide op" data-testid="t10.start" data-op="correction">${opHead()}<div><h1>Descarte e ajuste</h1><p class="tlead">Só gestor de estoque ou administrador confirma, com PIN.</p></div>
    <fieldset class="op-seg"><legend>O que vai registrar?</legend>
      <div class="op-segrow">${[['discard','Descarte','alert','Vencido, estragado ou com avaria'],['adjust-out','Ajuste negativo (−)','logout','Saiu sem registro'],['adjust-in','Ajuste positivo (+)','plus','Apareceu sem registro (código de barras)']].map(([v,l,i,d])=>{const sel=v==='discard'?SO.mode==='discard':SO.mode==='adjust'&&('adjust-'+SO.dir)===v;return `<button type="button" class="op-tile ${sel?'sel':''}" data-t="opmode:${v}" data-testid="t10.mode-${v}" aria-pressed="${sel}">${ic(i,26)}<b>${l}</b><small>${d}</small></button>`}).join('')}</div></fieldset>
    ${SO.mode==='discard'?`<fieldset class="op-seg"><legend>Motivo do descarte</legend><div class="op-chips">${Object.entries(DISCARD_R).map(([k,l])=>`<button type="button" class="op-chip ${SO.reason===k?'sel':''}" data-t="opreason:${k}" data-testid="t10.reason-${k}" aria-pressed="${SO.reason===k}">${l}</button>`).join('')}</div>${e.reason?`<p class="terr" data-testid="t10.error-reason">${e.reason}</p>`:''}</fieldset>`:''}
    ${SO.mode?`<div class="tfield"><label for="opnote">${SO.mode==='discard'?`Observação ${SO.reason==='other'?'<span class="req">*</span>':'<span class="tmuted">(opcional)</span>'}`:'Motivo do ajuste <span class="req">*</span>'}</label><input id="opnote" class="tinput" data-testid="t10.note" value="${esc(SO.note)}" placeholder="${SO.mode==='discard'?'Ex.: embalagem estufada':'Ex.: contagem do freezer'}" autocomplete="off" ${e.note?'aria-invalid="true"':''}>${e.note?`<p class="terr" data-testid="t10.error-note">${e.note}</p>`:''}</div>`:''}
    <div class="tacts"><button type="button" class="tbtn p" data-t="opstartok" data-testid="t10.continue" ${SO.mode?'':'disabled'}>Continuar${ic('arrow',22)}</button></div>
    ${S.deps?`<div>${dep('Motivo por operação, não por item (OQ-M3-05)')}</div>`:''}
  </section>`;
}
/* escolha de apresentação (entrada BULK pelo nome) */
function opChooseHTML(){
  const p=PRODS.find(k=>k.id===SO.choose),L=presOf(p.id).filter(x=>x.active);
  return `<section class="t2-wrap op" data-testid="t06.choose" data-op="receipt">${opHead('Voltar')}
    <div class="t2-head"><h1>Qual embalagem chegou?</h1><p class="tlead"><b>${esc(p.name)}</b> · código de barras de fábrica</p></div>
    <div class="t5-list">${L.map(x=>{const code=actCodes(x).length,cont=hasContent(x),ok=code&&cont;
      return `<button type="button" class="t5-item ${x.kind==='pack'?'pack':''} ${ok?'':'dis'}" ${ok?`data-t="opchoose:${x.id}"`:'aria-disabled="true"'} data-testid="t06.presentation" data-id="${x.id}"><span class="tico sm">${ic(x.kind==='pack'?'layers':'box',24)}</span><span class="t5-it"><b>${esc(presName(x))}</b><small>${x.kind==='pack'?`Coletiva · ${equiv(x,p)}`:`Unitária${x.defaultContent?` · ${p.baseUnit==='un'?'1 unidade':fq(x.defaultContent,p.baseUnit)}`:''}`}</small>${ok?'':`<small class="warnc">${!code?'Sem código de barras: o gestor precisa vincular antes':'Sem conteúdo cadastrado: peça ao administrador'}</small>`}</span>${ok?ic('cr',22):''}</button>`}).join('')}</div>
  </section>`;
}
/* BULK sem conteúdo (M3-R06) */
function opBlockedHTML(){const x=PRES.find(k=>k.id===SO.blocked),p=PRODS.find(k=>k.id===x.productId);
  return `<section class="tscreen center op" data-testid="t06.no-content" role="alert">${opHead('Voltar')}
    <span class="tico warn big">${ic('alert',44)}</span><h1>Esta embalagem não tem conteúdo cadastrado</h1>
    <p class="tlead"><b>${esc(p.name)} · ${esc(presName(x))}</b> usa código de barras, mas não tem o conteúdo (peso, volume ou unidades) que a entrada precisa para calcular o saldo.</p>
    <p class="thelp">Peça ao administrador para cadastrar o conteúdo da apresentação, ou para mudar o produto para etiqueta individual.</p>
    <div class="tacts"><button type="button" class="tbtn p" data-t="opback" data-testid="t06.no-content-back">Voltar à lista</button></div></section>`}
/* formulário do item */
function opItemHTML(){
  const d=SO.draft,p=PRODS.find(k=>k.id===d.productId),bu=UNIT[p.baseUnit][0],E=d.errs||{};
  const inList=loc=>SO.items.filter(i=>i.type==='bulk'&&i.productId===p.id&&i.from===loc&&i.id!==d.editId).reduce((a,i)=>a+i.qty,0);
  const locOpts=(sel,withStock)=>(sel==null?'<option value="" selected>Escolha o local…</option>':'')+actLocs().map(l=>`<option value="${l.id}" ${l.id===sel?'selected':''}>${esc(l.name)} · ${withStock?`${fq(Math.max(0,stockAt(p.id,l.id)-inList(l.id)),bu)} disponível`:STOR[l.storageType][0]}${l.id===termLoc()?' (este terminal)':''}</option>`).join('');
  let body='';
  if(d.type==='bulk'){const x=PRES.find(k=>k.id===d.presentationId),e=eqParts(x,d.units||0,p),word=x.kind==='pack'?packWord(x,2):'unidades',qw=/as$/.test(word)||word==='unidades'?'Quantas':'Quantos';
    const loc=isOut()?d.from:d.to,avail=isOut()?Math.max(0,stockAt(p.id,loc)-SO.items.filter(i=>i.type==='bulk'&&i.productId===p.id&&i.from===loc&&i.id!==d.editId).reduce((a,i)=>a+i.qty,0)):null;
    const short=isOut()&&loc!=null&&e.total!=null&&d.units>0&&e.total>avail;
    body=`<div class="tfield"><label for="opn">${qw} ${word}?</label>
      <div class="op-step"><button type="button" class="tbtn s" data-t="opdec" data-testid="op.qty-minus" aria-label="Diminuir">−</button><input id="opn" class="tinput" inputmode="numeric" data-testid="op.qty" value="${d.units||''}" aria-describedby="opeq" autocomplete="off" ${E.units?'aria-invalid="true"':''}><button type="button" class="tbtn s" data-t="opinc" data-testid="op.qty-plus" aria-label="Aumentar">+</button></div>
      <p class="op-eq" id="opeq" data-testid="op.equivalence">${d.units>0?`${e.count}${e.base?` = <b>${e.base}</b>`:''}`:'Informe a quantidade contada.'}</p>${E.units?`<p class="terr" data-testid="op.error-qty">${E.units}</p>`:''}</div>
      ${isIn()?`<div class="tfield"><label for="opexp">Validade <span class="tmuted">(opcional)</span></label><input id="opexp" type="date" class="tinput" data-testid="op.expiry" value="${d.expiry||''}"></div>`:''}
      <div class="tfield"><label for="oploc">${isOut()?'Sai de':'Local'}</label><select id="oploc" class="tinput" data-testid="op.location" ${E.loc?'aria-invalid="true"':''}>${locOpts(loc,isOut())}</select>${E.loc?`<p class="terr" data-testid="op.error-location">${E.loc}</p>`:''}
        ${short?`<div class="talert warn" data-testid="op.shortfall" role="alert">${ic('alert',24)}<div><b>Saldo insuficiente em ${esc(locLabel(loc))}</b><span>Há ${fq(avail,bu)}. A ${SO.kind==='transfer'?'transferência':SO.kind==='withdrawal'?'retirada':'baixa'} de ${fq(e.total,bu)} será registrada, ${SO.kind==='transfer'?'só o que existe será movido':'o saldo ficará em zero'} e a diferença de ${fq(e.total-avail,bu)} aparece como divergência para o administrador.</span></div></div>`:''}
        ${isIn()&&loc!=null&&typeMismatch(p,loc)?opMismatch(p,loc):''}</div>
      ${SO.kind==='receipt'?opValueField(d,E):''}`;
  }else{ /* nova(s) embalagem(ns) PACKAGE na entrada */
    const L=presOf(p.id).filter(x=>x.active);
    body=`${L.length?`<div class="tfield"><label for="oppres">Apresentação <span class="tmuted">(opcional)</span></label><select id="oppres" class="tinput" data-testid="op.presentation"><option value="">Sem apresentação</option>${L.map(x=>`<option value="${x.id}" ${x.id===d.presentationId?'selected':''}>${esc(presName(x))}</option>`).join('')}</select></div>`:''}
      <fieldset class="op-pkgs"><legend>Embalagens <span class="tmuted">· cada uma recebe uma etiqueta JG</span></legend>
        ${d.pkgs.map((k,i)=>`<div class="op-pkg" data-testid="op.package-row"><span class="op-pkgn">${i+1}</span>
          <div class="tfield"><label for="opq${i}">Quantidade <span class="req">*</span></label><div class="t4-inp sfx"><input id="opq${i}" class="tinput" inputmode="numeric" data-testid="op.package-qty" data-i="${i}" value="${k.qty}" autocomplete="off" ${E['q'+i]?'aria-invalid="true"':''}><span class="op-u">${bu}</span></div>${E['q'+i]?`<p class="terr" data-testid="op.error-package-qty">${E['q'+i]}</p>`:''}</div>
          <div class="tfield"><label for="ope${i}">Validade</label><input id="ope${i}" type="date" class="tinput" data-testid="op.package-expiry" data-i="${i}" value="${k.exp}"></div>
          ${d.pkgs.length>1?`<button type="button" class="opi-x" data-t="oppkgdel:${i}" data-testid="op.package-remove" aria-label="Remover embalagem ${i+1}">${ic('x',22)}</button>`:''}</div>`).join('')}
        <button type="button" class="tlink" data-t="oppkgadd" data-testid="op.package-add">${ic('plus',20)}Adicionar embalagem</button></fieldset>
      <div class="tfield"><label for="oploc">Local</label><select id="oploc" class="tinput" data-testid="op.location" ${E.loc?'aria-invalid="true"':''}>${locOpts(d.to,false)}</select>${E.loc?`<p class="terr" data-testid="op.error-location">${E.loc}</p>`:''}${d.to!=null&&typeMismatch(p,d.to)?opMismatch(p,d.to):''}</div>
      ${opValueField(d,E)}`;
  }
  const x=d.presentationId?PRES.find(k=>k.id===d.presentationId):null;
  return `<section class="tscreen wide op" data-testid="op.item" data-type="${d.type}" data-op="${SO.kind}">${opHead('Voltar')}
    <div class="t4-card op-prod"><small>${d.type==='bulk'?MODE.bulk[0]:MODE.package[0]}</small><h1 data-testid="op.item-name">${esc(p.name)}</h1>${x?`<p class="t4-pres">${esc(presName(x))}${x.kind==='pack'?` · ${equiv(x,p)}`:''}</p>`:''}${d.code?`<span class="t4-code"><span class="mono">${esc(d.code)}</span><small>${SYM[detectSym(d.code)]}</small></span>`:''}</div>
    ${body}
    <div class="tacts row2"><button type="button" class="tbtn s" data-t="opback" data-testid="op.item-cancel">Cancelar</button><button type="button" class="tbtn p" data-t="opadd" data-testid="op.item-add">${d.editId?'Salvar item':`Adicionar à ${OPK[SO.kind].short.toLowerCase()}`}</button></div>
    ${S.deps&&SO.kind==='receipt'?`<div>${dep('Valor da compra: total do item, opcional (M3-R08)')}</div>`:''}
  </section>`;
}
const opMismatch=(p,loc)=>`<div class="talert info" data-testid="op.location-warning" role="status">${ic('info',24)}<div><b>Local de tipo diferente</b><span>${esc(p.name)} é guardado em ${STOR[p.storageType][0].toLowerCase()}; ${esc(locLabel(loc))} é ${STOR[locById(loc).storageType][0].toLowerCase()}. Confira antes de continuar.</span></div></div>`;
const opValueField=(d,E)=>`<div class="tfield"><label for="opval">Valor da compra <span class="tmuted">(opcional, total do item)</span></label><div class="t4-inp sfx pre"><span class="op-pre">R$</span><input id="opval" class="tinput" inputmode="decimal" data-testid="op.value" value="${esc(d.value||'')}" placeholder="0,00" autocomplete="off" ${E.value?'aria-invalid="true"':''}></div>${E.value?`<p class="terr" data-testid="op.error-value">${E.value}</p>`:''}</div>`;
function opReviewHTML(){
  const K=OPK[SO.kind],nShort=SO.items.filter(i=>i.short).length,nPkg=SO.items.filter(i=>i.type==='newpkg').reduce((a,i)=>a+i.pkgs.length,0);
  return `<section class="tscreen wide op" data-testid="${K.scr}.review" data-op="${SO.kind}">${opHead('Voltar aos itens')}
    <div><h1>Revise ${SO.kind==='receipt'?'a entrada':SO.kind==='withdrawal'?'a retirada':SO.kind==='transfer'?'a transferência':SO.mode==='discard'?'o descarte':'o ajuste'}</h1><p class="tlead">${pl(SO.items.length,'item','itens')}. Um único PIN confirma tudo.</p></div>
    ${opCtx()}
    ${nShort?`<div class="talert warn" data-testid="op.review-shortfall" role="alert">${ic('alert',24)}<div><b>${pl(nShort,'item com saldo insuficiente','itens com saldo insuficiente')}</b><span>A ${SO.kind==='transfer'?'transferência move só o que existe':'saída será registrada, o saldo ficará em zero'} e a diferença aparece para o administrador.</span></div></div>`:''}
    ${nPkg?`<div class="talert info" data-testid="op.review-labels">${ic('tag',24)}<div><b>${pl(nPkg,'embalagem vai receber','embalagens vão receber')} etiqueta JG</b><span>Depois de confirmar, você pode imprimir as etiquetas.</span></div></div>`:''}
    ${opItemsHTML(SO.items)}
    <div class="tacts"><button type="button" class="tbtn p" data-t="opconfirm" data-testid="op.confirm" ${SO.items.length?'':'disabled'}>Confirmar com PIN${ic('arrow',22)}</button><button type="button" class="tbtn s" data-t="opback" data-testid="op.add-more">Adicionar mais itens</button></div>
    <p class="thelp">${K.managers?'Só gestor de estoque ou administrador pode confirmar.':'Qualquer funcionário ativo pode confirmar.'}</p>
  </section>`;
}
function opSuccessHTML(){
  const K=OPK[SO.kind],r=SO.result,labels=r.packages||[];
  return `<section class="tscreen wide op" data-testid="${K.scr}.success" role="status">
    <div class="t4-res-h"><span class="tico ok">${ic('check',30)}</span><div><small>${K.done}</small><b class="op-sum">${pl(r.items.length,'item','itens')} · por ${esc(r.by)}</b></div></div>
    ${r.shortfall?`<div class="talert warn" data-testid="op.success-shortfall">${ic('alert',24)}<div><b>${pl(r.shortfall,'item com divergência','itens com divergência')}</b><span>${SO.kind==='transfer'?'Foi movido só o que havia; a diferença ficou registrada para o administrador.':'A saída pedida foi registrada, o saldo ficou em zero e a diferença ficou registrada para o administrador.'}</span></div></div>`:''}
    ${opItemsHTML(r.items,{removable:false,ctx:{kind:SO.kind,dest:SO.dest}})}
    ${labels.length?`<div class="t4-card" data-testid="t06.codes"><small>Etiquetas geradas</small><p class="op-codes">${labels.map(k=>`<span class="t4-code"><span class="mono">${k.code}</span></span>`).join('')}</p></div>`:''}
    <div class="tacts">${labels.length?`<button type="button" class="tbtn p" data-t="opprint" data-testid="t06.print-labels">${ic('tag',22)}Imprimir ${pl(labels.length,'etiqueta','etiquetas')}</button>`:''}
      <button type="button" class="tbtn ${labels.length?'s':'p'}" data-t="opagain" data-testid="op.again">${K.again}</button><button type="button" class="tbtn s" data-t="ophome" data-testid="op.home">Início</button></div>
  </section>`;
}
/* ---------- comportamento ---------- */
function opStartKind(kind){
  Object.assign(SO,{kind,step:kind==='receipt'?'list':'start',dest:null,mode:null,dir:null,reason:null,note:'',items:[],draft:null,scan:'',msg:null,busy:false,choose:null,result:null,errs:{}});
  T.op=null;Object.assign(T2,{q:'',sel:null,notice:null});T.screen=OPK[kind].scr;renderTerminal();tFocus(kind==='receipt'?'#opc':'h1');
}
function opNewDraft(type,p,x,code){
  const loc=termLoc(); /* sem local padrão no terminal: nada pré-selecionado (OQ-M3-09) */
  SO.draft={type,productId:p.id,presentationId:x?.id||null,units:1,expiry:'',to:loc,from:SO.kind==='transfer'&&loc===SO.dest?null:loc,value:'',pkgs:[{qty:'',exp:''}],code:code||null,errs:{}};
  SO.step='item';SO.msg=null;SO.scan='';renderTerminal();tFocus(type==='bulk'?'#opn':'#opq0');
}
function opScan(){
  const v=SO.scan.trim();if(!v)return;
  if(/^JG-\d{6}$/i.test(v))return opScanPkg(v.toUpperCase());
  if(!t4IsCode(v)){if(OPK[SO.kind].names){const L=t5Search(v);if(L.length===1)opPick(L[0].id)}return}
  const sym=detectSym(v),r=evalCode(v,sym);
  if(!r.ok){SO.msg={kind:'invalid'};renderTerminal();tFocus('#opc');return}
  SO.busy=true;renderTerminal();
  setTimeout(()=>{SO.busy=false;
    if(tFails()){SO.msg={kind:'network'};renderTerminal();return}
    if(T.sim==='lookupDown'){SO.msg={kind:'unavailable'};renderTerminal();return}
    const x=PRES.find(k=>k.active&&k.barcodes.some(b=>b.active&&b.code===v)),p=x&&PRODS.find(k=>k.id===x.productId&&k.active);
    if(!x||!p){SO.msg={kind:'unknown'};renderTerminal();tFocus('[data-testid="op.message"]');return}
    if(SO.kind==='receipt'&&!hasContent(x)){SO.blocked=x.id;SO.step='blocked';SO.scan='';renderTerminal();tFocus('h1');return}
    if(isOut()&&!hasContent(x)){SO.msg={kind:'unknown',text:'Esta apresentação não tem conteúdo cadastrado. Peça ao administrador.'};renderTerminal();return}
    opNewDraft('bulk',p,x,v);
  },500);
}
function opScanPkg(code){
  const k=PKGS.find(x=>x.code===code);SO.scan='';
  if(SO.kind==='receipt'){SO.msg={kind:'pkg-receipt'};renderTerminal();return}
  if(SO.kind==='correction'&&SO.dir==='in'){SO.msg={kind:'pkg-adjust-in'};renderTerminal();return}
  if(!k){SO.msg={kind:'pkg-unknown'};renderTerminal();tFocus('[data-testid="op.message"]');return}
  const p=PRODS.find(x=>x.id===k.productId);
  if(k.status!=='in_stock'){SO.msg={kind:'pkg-out',text:`${code} · ${p.name}: ${PKG_ST[k.status]} em ${fmtDT(k.lastMovementAt)}.`};renderTerminal();tFocus('[data-testid="op.message"]');return}
  if(SO.items.some(i=>i.code===code)){SO.msg={kind:'pkg-dup',text:`${code} já foi lida nesta operação.`};renderTerminal();return}
  if(SO.kind==='transfer'&&k.locationId===SO.dest){SO.msg={kind:'pkg-here',text:`${code} já está em ${locLabel(SO.dest)}.`};renderTerminal();return}
  SO.items.push({id:++SO.seq,type:'pkg',productId:k.productId,presentationId:k.presentationId,code,qty:k.quantity,from:k.locationId,expiry:k.expiry});
  opRecalc();SO.msg={kind:'added',text:`${p.name} · ${code}`};renderTerminal();tFocus('#opc');
}
function opPick(pid){
  const p=PRODS.find(k=>k.id===pid);SO.scan='';
  if(p.controlMode==='package'){if(SO.kind!=='receipt'){SO.msg={kind:'package-name'};renderTerminal();return}return opNewDraft('newpkg',p,null)}
  SO.choose=pid;SO.step='choose';renderTerminal();tFocus('h1');
}
function opReadDraft(){const d=SO.draft;if(!d)return;const q=id=>dev.querySelector(id);
  if(q('#opn'))d.units=/^\d+$/.test(q('#opn').value.trim())?+q('#opn').value.trim():q('#opn').value.trim()===''?0:NaN;
  if(q('#opexp'))d.expiry=q('#opexp').value;
  if(q('#oploc')){const v=q('#oploc').value?+q('#oploc').value:null;if(isOut())d.from=v;else d.to=v}
  if(q('#opval'))d.value=q('#opval').value;
  if(q('#oppres'))d.presentationId=+q('#oppres').value||null;
  dev.querySelectorAll('[data-testid="op.package-qty"]').forEach(i=>d.pkgs[+i.dataset.i].qty=i.value.trim());
  dev.querySelectorAll('[data-testid="op.package-expiry"]').forEach(i=>d.pkgs[+i.dataset.i].exp=i.value);
}
function opAdd(){
  opReadDraft();const d=SO.draft,E={},p=PRODS.find(k=>k.id===d.productId);
  let cents=null;if(d.value&&d.value.trim()){const t=d.value.trim().replace(/\./g,'').replace(',','.');if(!/^\d+(\.\d{1,2})?$/.test(t))E.value='Use um valor em reais, como 189,90.';else cents=Math.round(+t*100)}
  const L_=isOut()?d.from:d.to;
  if(L_==null)E.loc='Escolha o local.';
  else if(SO.kind==='transfer'&&d.from===SO.dest)E.loc=`O destino da transferência é ${locLabel(SO.dest)}. Escolha outro local de origem.`;
  if(d.type==='bulk'){if(!Number.isInteger(d.units)||d.units<1)E.units='Informe um número inteiro maior que zero.'}
  else d.pkgs.forEach((k,i)=>{if(!/^\d+$/.test(k.qty)||+k.qty<1)E['q'+i]=`Informe a quantidade em ${UNIT[p.baseUnit][0]}, número inteiro.`});
  d.errs=E;if(Object.keys(E).length){renderTerminal();tFocus('[aria-invalid="true"]');return}
  const base={id:d.editId||++SO.seq,productId:p.id,presentationId:d.presentationId,valueCents:SO.kind==='receipt'?cents:null};
  let it;
  if(d.type==='bulk'){const x=PRES.find(k=>k.id===d.presentationId),e=eqParts(x,d.units,p);it={...base,type:'bulk',units:d.units,qty:e.total,expiry:isIn()?(d.expiry||null):null,from:isOut()?d.from:null,to:isIn()?d.to:null}}
  else it={...base,type:'newpkg',pkgs:d.pkgs.map(k=>({qty:+k.qty,exp:k.exp||null})),to:d.to};
  if(d.editId)SO.items=SO.items.map(i=>i.id===d.editId?it:i);else SO.items.push(it);
  opRecalc();SO.draft=null;SO.step='list';SO.msg={kind:'added',text:p.name};renderTerminal();tFocus('#opc');
}
/* resultado simulado do backend (motor DB-STOCK-ENGINE): aplica os itens e devolve pedida/aplicada/diferença */
function opCommit(e){
  const at=new Date().toISOString().slice(0,16),items=[],pk=[];let short=0;
  SO.items.forEach(it=>{
    if(it.type==='bulk'){
      if(SO.kind==='receipt'||isIn()){addLot(it.productId,it.to,it.qty,it.expiry,at);items.push({...it})}
      else{const r=applyBulkOut(it.productId,it.from,it.qty);if(SO.kind==='transfer'&&r.applied)addLot(it.productId,SO.dest,r.applied,null,at);if(r.shortfall)short++;items.push({...it,applied:r.applied,shortfall:r.shortfall,short:r.shortfall>0,avail:r.applied,req:it.qty})}
    }else if(it.type==='newpkg'){it.pkgs.forEach(k=>{const n=NEXT_PKG++,code=`JG-${String(n).padStart(6,'0')}`;const rec={id:n,code,productId:it.productId,presentationId:it.presentationId,locationId:it.to,quantity:k.qty,expiry:k.exp,status:'in_stock',receivedAt:at,receivedBy:e.id,lastMovementAt:at};PKGS.push(rec);pk.push(rec)});items.push({...it})}
    else{const k=PKGS.find(x=>x.code===it.code);if(SO.kind==='transfer')k.locationId=SO.dest;else k.status=SO.kind==='withdrawal'?'withdrawn':SO.mode==='discard'?'discarded':'adjusted_out';k.lastMovementAt=at;items.push({...it})}
  });
  /* M3-R16: a primeira movimentação trava a conversão da apresentação */
  SO.items.forEach(i=>{const x=i.presentationId&&PRES.find(k=>k.id===i.presentationId);if(x&&!x.conversionLockedAt)x.conversionLockedAt=at.slice(0,10)});
  const kind=SO.kind==='correction'?(SO.mode==='discard'?'discard':SO.dir==='in'?'adjust_in':'adjust_out'):SO.kind;
  MOVS.unshift({id:Date.now(),kind,at,employeeId:e.id,terminalKey:T.terminalKey,destinationId:SO.kind==='withdrawal'?SO.dest:null,reason:SO.mode==='discard'?SO.reason:SO.mode==='adjust'?SO.note:null,note:SO.mode==='discard'?SO.note:null,
    items:items.map(i=>({productId:i.productId,presentationId:i.presentationId,packageCode:i.code||null,unitCount:i.units||null,from:i.from??null,to:SO.kind==='transfer'?SO.dest:i.to??null,requested:i.qty??(i.pkgs?i.pkgs.reduce((a,k)=>a+k.qty,0):0),applied:i.applied??(i.qty??(i.pkgs?i.pkgs.reduce((a,k)=>a+k.qty,0):0)),shortfall:i.shortfall||0,valueCents:i.valueCents??null}))});
  SO.result={items,packages:pk,shortfall:short,by:e.n,at};
}
/* registro para T02/T03 */
const TOPS={};
['receipt','withdrawal','transfer','correction'].forEach(k=>{TOPS[k]={
  title:()=>OPK[k].who,
  lead:()=>OPK[k].managers?'Só gestor de estoque ou administrador pode confirmar. O PIN será pedido na próxima etapa.':'Toque no seu nome. O PIN será pedido na próxima etapa.',
  bar:()=>OPK[k].managers?'Vai autorizar':'Vai confirmar',
  card:()=>`<div class="t3-op" data-testid="t03.operation" data-operation-type="${OPK[k].type}"><span class="tico sm">${ic(k==='receipt'?'package':k==='transfer'?'refresh':k==='withdrawal'?'logout':'alert',26)}</span><div><small>Operação</small><b data-testid="t03.operation-name">${k==='correction'?(SO.mode==='discard'?'Descarte':'Ajuste de estoque'):OPK[k].title}</b><span>${pl(SO.items.length,'item','itens')}${k==='withdrawal'?` · destino ${esc(destN(SO.dest))}`:k==='transfer'?` · para ${esc(locLabel(SO.dest))}`:''}</span></div></div>`,
  dep:()=>`${OPK[k].type}: comando versionado, PIN fora do comando; recusa neutra`,
  outcome:(e,pinOk)=>(!e||!pinOk||(OPK[k].managers&&!e.roles.some(r=>MGR.includes(r))))?'denied':'ok',
  onOk:e=>{opCommit(e);T.op=null;SO.step='success';T.screen=OPK[k].scr;renderTerminal();tFocus('h1')},
  onExit:()=>{T.op=null;SO.step='review';T.screen=OPK[k].scr;renderTerminal();tFocus('h1')},
}});
function opClick(kk,v){
  if(!kk.startsWith('op'))return false;
  const M={
    opback:()=>{if(SO.step==='item'||SO.step==='choose'||SO.step==='blocked'){SO.draft=null;SO.step='list'}else if(SO.step==='review'){SO.step='list'}else if(SO.step==='list'&&SO.kind!=='receipt'&&!SO.items.length){SO.step='start'}else{t4Reset('home');T.screen='t04'}renderTerminal();tFocus('h1')},
    opctx:()=>{SO.step='start';renderTerminal();tFocus('h1')},
    opdest:()=>{SO.dest=+v;SO.step='list';opRecalc();renderTerminal();tFocus('#opc')},
    opmode:()=>{if(v==='discard'){SO.mode='discard';SO.dir='out'}else{SO.mode='adjust';SO.dir=v.split('-')[1];SO.reason=null}SO.errs={};SO.items=[];renderTerminal()},
    opreason:()=>{SO.reason=v;SO.errs={};renderTerminal()},
    opstartok:()=>{const n=dev.querySelector('#opnote');SO.note=n?n.value.trim():'';const E={};
      if(SO.mode==='discard'&&!SO.reason)E.reason='Escolha o motivo do descarte.';
      if(SO.mode==='discard'&&SO.reason==='other'&&!SO.note)E.note='Descreva o motivo na observação.';
      if(SO.mode==='adjust'&&!SO.note)E.note='Informe o motivo do ajuste.';
      SO.errs=E;if(Object.keys(E).length){renderTerminal();return}SO.step='list';renderTerminal();tFocus('#opc')},
    opcam:()=>{SO.msg=null;renderTerminal()},
    oppick:()=>opPick(+v),
    opchoose:()=>{const x=PRES.find(k=>k.id===+v);opNewDraft('bulk',PRODS.find(k=>k.id===x.productId),x,actCodes(x)[0]?.code)},
    opinc:()=>{opReadDraft();SO.draft.units=(Number.isInteger(SO.draft.units)?SO.draft.units:0)+1;renderTerminal();tFocus('[data-testid="op.qty-plus"]')},
    opdec:()=>{opReadDraft();SO.draft.units=Math.max(1,(Number.isInteger(SO.draft.units)?SO.draft.units:1)-1);renderTerminal();tFocus('[data-testid="op.qty-minus"]')},
    oppkgadd:()=>{opReadDraft();SO.draft.pkgs.push({qty:'',exp:''});renderTerminal();tFocus(`#opq${SO.draft.pkgs.length-1}`)},
    oppkgdel:()=>{opReadDraft();SO.draft.pkgs.splice(+v,1);renderTerminal()},
    opadd:()=>opAdd(),
    opdel:()=>{SO.items=SO.items.filter(i=>i.id!==+v);opRecalc();SO.msg=null;renderTerminal();tFocus(SO.step==='review'?'h1':'#opc')},
    opreview:()=>{opRecalc();SO.step='review';SO.msg=null;renderTerminal();tFocus('h1')},
    opconfirm:()=>{T.op={type:SO.kind};Object.assign(T2,{q:'',sel:null,notice:null});T.screen='t02';renderTerminal();tFocus('.t2-head h1')},
    opagain:()=>opStartKind(SO.kind),
    ophome:()=>{t4Reset('home');T.screen='t04';renderTerminal();tFocus('h1')},
    opprint:()=>{T11.labels=SO.result.packages.map(k=>k.code);T11.back=SO.kind;T.screen='t11';renderTerminal();tFocus('h1')},
    opfill:()=>{const S_=FIXTURES.demo.stock,c={pack:S_.bulkPackCode,unit:S_.bulkUnitCode,leite:S_.leiteBoxCode,jg:S_.inStockCode,jgout:S_.withdrawnCode,new:TL.notFound,nocontent:S_.noContentCode,name:'filé'}[v];SO.scan=c;SO.msg=null;renderTerminal();if(v!=='name')opScan();else tFocus('[data-testid="op.result"]')},
  };
  if(!M[kk])return false;M[kk]();return true;
}
const devEl=document.getElementById('device');
devEl.addEventListener('input',e=>{if(document.body.dataset.view!=='terminal')return;
  if(e.target.id==='opc'){SO.scan=e.target.value;SO.msg=null;if(OPK[SO.kind]?.names){const pos=e.target.selectionStart;renderTerminal();const i=document.getElementById('opc');if(i){i.focus();i.setSelectionRange(pos,pos)}}}
  if(e.target.id==='opn'&&SO.draft){opReadDraft();const box=document.getElementById('opeq');if(box&&Number.isInteger(SO.draft.units)&&SO.draft.units>0){const x=PRES.find(k=>k.id===SO.draft.presentationId),p=PRODS.find(k=>k.id===SO.draft.productId),q=eqParts(x,SO.draft.units,p);box.innerHTML=`${q.count}${q.base?` = <b>${q.base}</b>`:''}`}}});
devEl.addEventListener('change',e=>{if(document.body.dataset.view!=='terminal'||!SO.draft)return;
  if(e.target.id==='oploc'){opReadDraft();renderTerminal();tFocus('#oploc')}});
devEl.addEventListener('submit',e=>{if(document.body.dataset.view!=='terminal')return;if(e.target.closest('[data-tform=op]')){e.preventDefault();opScan()}});

/* ---------- Estados determinísticos: JG.run('t06:<estado>') etc. ---------- */
function opState(kind,st){
  Object.assign(T,{activated:true,terminalKey:TA.terminalKey,alert:null,op:null});t3Reset();
  const sim=v=>{T.sim=v;document.getElementById('tsimSel').value=v};sim('normal');
  opStartKind(kind);
  const S_=FIXTURES.demo.stock,P=id=>PRODS.find(p=>p.id===id),X=id=>PRES.find(x=>x.id===id);
  const bulk=(presId,units,loc)=>{const x=X(presId),p=P(x.productId),e=eqParts(x,units,p);SO.items.push({id:++SO.seq,type:'bulk',productId:p.id,presentationId:x.id,units,qty:e.total,expiry:null,from:isOut()?(loc??termLoc()):null,to:isIn()?(loc??termLoc()):null,valueCents:null})};
  const pkg=code=>{const k=PKGS.find(x=>x.code===code);SO.items.push({id:++SO.seq,type:'pkg',productId:k.productId,presentationId:k.presentationId,code,qty:k.quantity,from:k.locationId,expiry:k.expiry})};
  const draft=(presId,units,loc)=>{const x=X(presId);opNewDraft('bulk',P(x.productId),x,actCodes(x)[0]?.code);SO.draft.units=units;if(loc!=null){if(isOut())SO.draft.from=loc;else SO.draft.to=loc}};
  const toPin=(emp)=>{opRecalc();SO.step='review';T.op={type:kind};T2.sel=emp;T.screen='t03'};
  const commit=emp=>{opRecalc();opCommit(EMP.find(e=>e.id===emp));SO.step='success'};
  const receipt=()=>{bulk(2,3,4);SO.items[0].expiry='2027-04-30';SO.items[0].valueCents=56700;SO.items.push({id:++SO.seq,type:'newpkg',productId:5,presentationId:9,pkgs:[{qty:1980,exp:'2027-01-25'},{qty:2040,exp:'2027-01-25'}],to:2,valueCents:12300})};
  const W={
    receipt:{
      'empty':()=>{},
      'list':()=>{receipt();opRecalc()},
      'item-bulk':()=>draft(2,3,4),
      'item-location-warning':()=>draft(2,3),
      'item-package':()=>{opNewDraft('newpkg',P(5),null);Object.assign(SO.draft,{to:2,pkgs:[{qty:'1980',exp:'2027-01-25'},{qty:'2040',exp:''}]})},
      'item-package-invalid':()=>{opNewDraft('newpkg',P(5),null);Object.assign(SO.draft,{to:2,pkgs:[{qty:'1980',exp:''},{qty:'',exp:''}]});renderTerminal();opAdd()},
      'choose-presentation':()=>{SO.choose=1;SO.step='choose'},
      'no-content':()=>{SO.blocked=S_.noContentPresentationId;SO.step='blocked'},
      'unknown-code':()=>{SO.scan=TL.notFound;SO.msg={kind:'unknown'}},
      'name-search':()=>{SO.scan='leite'},
      'review':()=>{receipt();opRecalc();SO.step='review'},
      'identify':()=>{receipt();opRecalc();SO.step='review';T.op={type:kind};T.screen='t02'},
      'pin':()=>{receipt();toPin(6)},
      'denied':()=>{receipt();toPin(6);T3.msg='denied'},
      'offline':()=>{receipt();toPin(6);sim('offline');T3.msg='network'},
      'success':()=>{receipt();commit(6)},
    },
    withdrawal:{
      'destination':()=>{},
      'empty':()=>{SO.dest=1;SO.step='list'},
      'list':()=>{SO.dest=1;SO.step='list';bulk(1,5,4);pkg('JG-000118');opRecalc()},
      'item-bulk':()=>{SO.dest=1;SO.step='list';draft(6,1,1)},
      'shortfall':()=>{SO.dest=2;SO.step='list';draft(6,1,1);SO.draft.units=1;bulk(5,3,1);opRecalc()},
      'package-out':()=>{SO.dest=1;SO.step='list';SO.msg={kind:'pkg-out',text:`JG-000117 · Filé de frango: ${PKG_ST.withdrawn} em ${fmtDT('2026-12-08T14:10')}.`}},
      'review-shortfall':()=>{SO.dest=2;SO.step='list';bulk(6,1,1);pkg('JG-000118');opRecalc();SO.step='review'},
      'pin':()=>{SO.dest=1;SO.step='list';bulk(1,5,4);toPin(6)},
      'denied':()=>{SO.dest=1;SO.step='list';bulk(1,5,4);toPin(6);T3.msg='denied'},
      'offline':()=>{SO.dest=1;SO.step='list';bulk(1,5,4);toPin(6);sim('offline');T3.msg='network'},
      'success':()=>{SO.dest=2;SO.step='list';bulk(6,1,1);pkg('JG-000118');commit(6)},
    },
    transfer:{
      'destination':()=>{},
      'empty':()=>{SO.dest=3;SO.step='list'},
      'list':()=>{SO.dest=3;SO.step='list';pkg('JG-000120');bulk(1,10,4);opRecalc()},
      'item-bulk':()=>{SO.dest=3;SO.step='list';draft(1,10,4)},
      'location-warning':()=>{SO.dest=2;SO.step='list';bulk(1,10,4);opRecalc()},
      'shortfall':()=>{SO.dest=4;SO.step='list';draft(6,1,1)},
      'package-here':()=>{SO.dest=2;SO.step='list';SO.msg={kind:'pkg-here',text:`JG-000120 já está em ${locLabel(2)}.`}},
      'review':()=>{SO.dest=3;SO.step='list';pkg('JG-000120');bulk(1,10,4);opRecalc();SO.step='review'},
      'pin':()=>{SO.dest=3;SO.step='list';pkg('JG-000120');toPin(7)},
      'denied':()=>{SO.dest=3;SO.step='list';pkg('JG-000120');toPin(7);T3.msg='denied'},
      'success':()=>{SO.dest=3;SO.step='list';pkg('JG-000120');bulk(1,10,4);commit(7)},
    },
    correction:{
      'start':()=>{},
      'discard-reason':()=>{SO.mode='discard';SO.dir='out';SO.reason='expired'},
      'discard-other-invalid':()=>{SO.mode='discard';SO.dir='out';SO.reason='other';renderTerminal();opClick('opstartok')},
      'adjust-in':()=>{SO.mode='adjust';SO.dir='in';SO.note='Caixa encontrada na câmara';SO.step='list';draft(20,1,1)},
      'list':()=>{SO.mode='discard';SO.dir='out';SO.reason='expired';SO.step='list';pkg('JG-000118');bulk(18,2,5);opRecalc()},
      'package-out':()=>{SO.mode='discard';SO.dir='out';SO.reason='spoiled';SO.step='list';SO.msg={kind:'pkg-out',text:`JG-000116 · Carne moída: ${PKG_ST.discarded} em ${fmtDT('2026-12-05T16:40')}.`}},
      'review':()=>{SO.mode='discard';SO.dir='out';SO.reason='expired';SO.step='list';pkg('JG-000118');opRecalc();SO.step='review'},
      'identify':()=>{SO.mode='discard';SO.dir='out';SO.reason='expired';SO.step='list';pkg('JG-000118');opRecalc();SO.step='review';T.op={type:kind};T.screen='t02'},
      'pin':()=>{SO.mode='discard';SO.dir='out';SO.reason='expired';SO.step='list';pkg('JG-000118');toPin(8)},
      'denied':()=>{SO.mode='discard';SO.dir='out';SO.reason='expired';SO.step='list';pkg('JG-000118');toPin(6);T3.msg='denied'},
      'success':()=>{SO.mode='discard';SO.dir='out';SO.reason='expired';SO.step='list';pkg('JG-000118');commit(8)},
    },
  };
  if(!W[kind][st])throw new Error(`JG: estado de ${OPK[kind].scr.toUpperCase()} desconhecido ${st}`);
  W[kind][st]();renderTerminal();
}
