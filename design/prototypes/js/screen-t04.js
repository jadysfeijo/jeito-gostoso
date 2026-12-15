/* ---------- T04 · Consultar produto (tela inicial do terminal ativado) ----------
   Contrato (docs/contracts/module2-catalog-api.md, v0.15.0):
     GET /terminal/catalog/lookup?code={code} → { status:'not_found' } | { status:'found', product{…}, presentation{…} }
     400 código vazio · 401 sessão · 403 terminal revogado · 503 indisponível.
   Sem PIN: qualquer terminal ativo consulta (permissões do Módulo 2). Código inativo é tratado como não cadastrado.
   O dígito verificador é conferido no aparelho (Leitor de código, M2-R08) antes de consultar.
   Revisão de 10/12/2026: a tela inicial é um menu (Buscar produto · Ver um local · Retirar do estoque);
   a busca aceita NOME (GET /terminal/catalog/search, lista enquanto digita) ou CÓDIGO (Enter/leitor/câmera → lookup).
   Módulo 3 (v1.1.0): o menu ganha Consultar por local (T09), Dar entrada (T06), Retirar (T07), Transferir (T08) e
   Descarte e ajuste (T10); o produto mostra o saldo real por local (GET de saldo, API-STOCK-TERMINAL-READS). */
const TL=FIXTURES.demo.terminalLookup;
const T4={value:'',sym:'ean13',manual:false,step:'home',cam:'requesting',err:null,res:null,code:null,prodId:null};
/* step: home | ready (busca) | camera | looking | found | notfound | product */
const T4_ERR={
  invalid:['err','xc','Código inválido','O dígito verificador não confere. Leia o código de novo.'],
  length:['err','xc','Código incompleto',''],
  empty:['warn','barcode','Leia ou digite um código',''],
  unavailable:['err','xc','Não foi possível consultar agora','O servidor não respondeu. Tente de novo em instantes.'],
  network:['warn','wifiOff','Sem conexão com o servidor','Verifique a internet do dispositivo e tente de novo.'],
};
function t4Lookup(code){ /* simula GET /terminal/catalog/lookup sobre o catálogo do protótipo (o mesmo do admin) */
  const x=PRES.find(k=>k.active&&k.barcodes.some(b=>b.active&&b.code===code));const p=x&&PRODS.find(k=>k.id===x.productId&&k.active);
  if(!x||!p)return {status:'not_found'};
  const u=x.kind==='pack'?PRES.find(k=>k.id===x.containedPresentationId):x;
  const base=x.kind==='pack'?(u?.defaultContent?u.defaultContent*x.containedQuantity:null):x.defaultContent;
  return {status:'found',product:{id:p.id,name:p.name,baseUnit:p.baseUnit,controlMode:p.controlMode,storageType:p.storageType},
    presentation:{id:x.id,kind:x.kind,description:x.description,brand:brandN(x.kind==='pack'?u?.brandId:x.brandId)||null,defaultContent:x.kind==='unit'?x.defaultContent:null,containedQuantity:x.kind==='pack'?x.containedQuantity:null,baseQuantity:base,unitName:x.kind==='pack'&&u?presName(u):null,unitContent:u?.defaultContent??null}};
}
const t4Code=()=>`<span class="t4-code" data-testid="t04.code" data-sym="${T4.code.sym}"><span class="mono">${esc(T4.code.value)}</span><small>${SYM[T4.code.sym]}</small></span>`;
const t4Alert=k=>{if(!k)return '';const [t,i,h,d]=T4_ERR[k.kind];return `<div class="talert ${t}" role="alert" data-testid="t04.message" data-kind="${k.kind}">${ic(i,24)}<div><b>${h}</b>${(k.text||d)?`<span>${k.text||d}</span>`:''}</div></div>`};
const t4IsCode=v=>{const c=v.trim();return !!c&&!/\s/.test(c)&&/\d/.test(c)};
function t04HTML(){
  if(T4.step==='home')return t04Home();
  if(T4.step==='camera')return t04Camera();
  if(T4.step==='found')return t04Found();
  if(T4.step==='notfound')return t04NotFound();
  if(T4.step==='product')return t04Product();
  const busy=T4.step==='looking',bad=T4.err&&['invalid','length','empty'].includes(T4.err.kind);
  const q=T4.value.trim(),byName=q.length>=2&&!T4.err&&!busy?t5Search(q):null,codey=t4IsCode(q);
  return `<section class="tscreen t4" data-testid="t04.screen" data-state="${busy?'looking':T4.err?T4.err.kind:byName?'results':'ready'}">
    <button type="button" class="tlink" data-t="t4home" data-testid="t04.back">${ic('cl',20)}Início</button>
    <div><h1>Buscar produto</h1><p class="tlead">Digite o nome ou leia o código de barras.</p></div>
    <form class="t4-form" data-tform="t4" novalidate>
      <div class="tfield creader term-cr" data-testid="code-reader" data-sym="${codey?detectSym(q):''}">
        <label for="t4c">Nome ou código</label>
        <div class="t4-row one">
          <div class="t4-inp">${ic('search',24,'lead')}<input id="t4c" class="tinput" data-testid="code-reader.input" value="${esc(T4.value)}" placeholder="Ex.: creme de leite ou 7891234…" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-describedby="t4m" ${bad?'aria-invalid="true"':''} ${busy?'disabled':''}>
            <button type="button" class="t4-camb" data-t="t4cam" data-testid="t04.camera" aria-label="Ler código com a câmera" ${busy?'disabled':''}>${ic('camera',26)}</button></div>
        </div>
        <div id="t4m" class="t4-hint">${T4.err?t4Alert(T4.err):busy?`<span class="tmuted" role="status">${ic('loader',18,'spin')} Consultando o código…</span>`:codey?`<span class="tmuted">Parece um código (${SYM[detectSym(q)]}). Tecle <b>Enter</b> ou toque em Consultar código.</span>`:`<span class="tmuted">Com leitor USB, é só ler: o código entra aqui e a consulta começa sozinha.</span>`}</div>
      </div>
      ${codey&&!busy?`<button type="submit" class="tbtn s" data-testid="t04.submit">${ic('barcode',22)}Consultar código</button>`:''}
    </form>
    ${byName?(byName.length?`<div class="t5-list" data-testid="t04.results" role="list" aria-label="Produtos encontrados">${byName.map(p=>`<button type="button" class="t5-item" role="listitem" data-t="t4prod:${p.id}" data-testid="t04.product" data-id="${p.id}"><span class="tico sm">${ic('package',24)}</span><span class="t5-it"><b>${esc(p.name)}</b><small>${UNIT[p.baseUnit][1]} · ${STOR[p.storageType][0]}</small></span>${ic('cr',22)}</button>`).join('')}</div>`
      :codey?'':`<div class="tempty small" data-testid="t04.no-results"><p class="tlead">Nenhum produto ativo com “${esc(q)}”.</p><p class="thelp">Confira o nome. Produto novo é cadastrado pelo administrador.</p></div>`):''}
    ${tProto(`<span class="tproto-txt">Exemplos:</span><span class="tproto-row"><button type="button" class="btn sec sm" data-t="t4fill:name" data-testid="proto.lookup-name">Nome “creme”</button><button type="button" class="btn sec sm" data-t="t4fill:unit" data-testid="proto.lookup-unit">Código unitária</button><button type="button" class="btn sec sm" data-t="t4fill:pack" data-testid="proto.lookup-pack">Código coletiva</button><button type="button" class="btn sec sm" data-t="t4fill:new" data-testid="proto.lookup-new">Não cadastrado</button><button type="button" class="btn sec sm" data-t="t4fill:bad" data-testid="proto.lookup-invalid">Dígito inválido</button></span>`)}
  </section>`;
}
function t04Home(){
  const tile=(t,i,h,d,tid,cls='')=>`<button type="button" class="t4-opt ${cls}" data-t="${t}" data-testid="${tid}"><span class="tico">${ic(i,30)}</span><span class="t5-it"><b>${h}</b><small>${d}</small></span>${ic('cr',24)}</button>`;
  const loc=termLoc();
  return `<section class="tscreen t4" data-testid="t04.home">
    <div><h1>O que você quer fazer?</h1><p class="tlead">Consultas não pedem PIN. Movimentações são confirmadas com PIN no final.</p></div>
    <h2 class="t4-h2">Consultar</h2>
    <div class="t4-opts">
      ${tile('t4search','search','Buscar produto','Pelo nome ou pelo código de barras. Mostra o saldo por local','t04.opt-search')}
      ${tile('t4loc','archive','Consultar por local de armazenamento',loc!=null?`Começa por ${esc(locLabel(loc))}, o local deste terminal`:'Veja o que tem no freezer, na câmara ou na prateleira','t04.opt-location')}
    </div>
    <h2 class="t4-h2">Movimentar estoque</h2>
    <div class="t4-opts grid2">
      ${tile('t4op:receipt','package','Dar entrada','Mercadoria que chegou','t04.opt-receipt')}
      ${tile('t4op:withdrawal','logout','Retirar do estoque','Saída para cozinha, produção ou outro destino','t04.opt-withdraw')}
      ${tile('t4op:transfer','refresh','Transferir','Mudar itens de local','t04.opt-transfer')}
      ${tile('t4op:correction','alert','Descarte e ajuste','Só gestor ou administrador','t04.opt-correction','mgr')}
    </div>
    ${S.deps?`<div>${dep('Movimentações: jg_stock_receipt · jg_stock_withdrawal · jg_stock_transfer · jg_stock_correction (M3)')}</div>`:''}
    <div class="t4-more"><span class="tmuted">Outras operações</span><button type="button" class="tlink" data-t="t4ops" data-testid="t04.reference-check">${ic('shield',20)}Conferência de acesso (teste)</button></div>
  </section>`;
}
/* saldo real por local (M3) */
function t4Stock(p){
  const L=stockByLoc(p.id),t=stockTotal(p.id),bu=UNIT[p.baseUnit][0],low=p.minStock!=null&&t<p.minStock;
  if(T.sim==='lookupDown')return `<div class="wide"><dt>Saldo em estoque</dt><dd data-testid="t04.stock" data-state="error" class="tmuted">Não foi possível carregar o saldo agora.</dd></div>`;
  return `<div class="wide"><dt>Saldo em estoque</dt><dd data-testid="t04.stock" data-total="${t}"><b class="t4-total">${fq(t,bu)}</b>${t<=0?' <span class="tbadge err">Sem estoque</span>':low?' <span class="tbadge warn">Abaixo do mínimo</span>':''}</dd>
    ${L.length?`<ul class="t4-locs" data-testid="t04.stock-locations">${L.map(x=>{const n=pkgsOf(p.id,x.loc).length;return `<li data-testid="t04.stock-location" data-id="${x.loc}"><span>${ic(STOR[locById(x.loc).storageType][1],18)}${esc(locLabel(x.loc))}</span><b>${fq(x.q,bu)}</b>${n?`<small>${pl(n,'embalagem','embalagens')}</small>`:''}</li>`}).join('')}</ul>`:''}</div>`;
}
function t04Product(){
  const p=PRODS.find(x=>x.id===T4.prodId),L=presOf(p.id).filter(x=>x.active);
  return `<section class="tscreen wide t4" data-testid="t04.product-view">
    <button type="button" class="tlink" data-t="t4back" data-testid="t04.back">${ic('cl',20)}Voltar à busca</button>
    <div class="t4-card" data-testid="t04.result" data-product-id="${p.id}">
      <h1 data-testid="t04.product-name">${esc(p.name)}</h1>
      <dl class="t4-facts">
        <div><dt>Armazenamento</dt><dd data-testid="t04.storage">${ic(STOR[p.storageType][1],20)}${STOR[p.storageType][0]}</dd></div>
        <div><dt>Estoque em</dt><dd>${UNIT[p.baseUnit][1]}</dd></div>
        ${t4Stock(p)}
      </dl>
    </div>
    <h2 class="t4-h2">Embalagens</h2>
    ${L.length?`<div class="t5-list" data-testid="t04.presentations">${L.map(x=>`<div class="t5-item static ${x.kind==='pack'?'pack':''}" data-testid="t04.presentation-item" data-id="${x.id}"><span class="tico sm">${ic(x.kind==='pack'?'layers':'box',24)}</span><span class="t5-it"><b>${esc(presName(x))}</b><small>${x.kind==='pack'?`Coletiva · ${equiv(x,p)}`:`Unitária · ${x.defaultContent?(p.baseUnit==='un'?'1 unidade':fq(x.defaultContent,p.baseUnit)):'sem conteúdo padrão'}`}</small></span></div>`).join('')}</div>`:`<p class="thelp">Nenhuma embalagem ativa.</p>`}
    ${S.deps?`<div>${dep('Embalagens no terminal: endpoint a definir (OQ-M2-06) · Saldo: API-STOCK-TERMINAL-READS')}</div>`:''}
    <div class="tacts"><button type="button" class="tbtn p" data-t="t4again" data-testid="t04.again">${ic('search',22)}Buscar outro</button></div>
  </section>`;
}
function t04Camera(){
  const c=T4.cam;
  if(c==='unavailable'||c==='denied'){const den=c==='denied';
    return `<section class="tscreen" data-testid="${den?'t04.camera-denied':'t04.camera-unavailable'}">
      <span class="tico warn">${ic(den?'lock':'cameraOff',34)}</span>
      <h1>${den?'Acesso à câmera bloqueado':'Câmera indisponível'}</h1>
      <p class="tlead">${den?'Libere a câmera nas configurações do navegador para este endereço, ou use o leitor USB ou a digitação.':'Não encontramos uma câmera disponível neste dispositivo. Use o leitor USB ou digite o código.'}</p>
      <div class="tacts"><button type="button" class="tbtn p" data-t="t4back" data-testid="t04.type-code">${ic('keyboard',24)}Digitar código</button>
        <button type="button" class="tbtn s" data-t="t4cam" data-testid="t04.camera-retry">${ic('refresh',22)}Tentar de novo</button></div></section>`}
  const req=c==='requesting';
  return `<section class="tscreen wide" data-testid="t04.camera-view" data-state="${c}">
    <h1>Ler código de barras</h1>
    <p class="tlead">${req?'Permita o uso da câmera quando o navegador pedir.':'Aponte a câmera para o código de barras da embalagem.'}</p>
    <div class="viewfinder ${req?'req':''}" data-testid="t04.viewfinder" role="img" aria-label="${req?'Aguardando permissão da câmera':'Imagem da câmera, procurando código de barras'}">
      ${req?`<span class="vf-wait">${ic('loader',34,'spin')}<span>Aguardando a câmera…</span></span>`:`<span class="vf-frame bar" aria-hidden="true"><i></i><i></i><i></i><i></i><b class="vf-line"></b></span><span class="vf-hint">Procurando código de barras…</span>`}
    </div>
    <div class="tacts row2"><button type="button" class="tbtn s" data-t="t4back" data-testid="t04.camera-cancel">${ic('cl',22)}Voltar</button></div>
    ${req?'':tProto(`<span class="tproto-txt">Simular leitura:</span><span class="tproto-row"><button type="button" class="btn sec sm" data-t="t4read:unit" data-testid="proto.read-unit">Unitária</button><button type="button" class="btn sec sm" data-t="t4read:pack" data-testid="proto.read-pack">Coletiva</button><button type="button" class="btn sec sm" data-t="t4read:new" data-testid="proto.read-new">Não cadastrado</button></span>`)}
  </section>`;
}
function t04Found(){
  const {product:p,presentation:x}=T4.res,u=UNIT[p.baseUnit][0];
  const name=[x.brand,x.description].filter(Boolean).join(' · ');
  const qty=x.kind==='pack'?(x.baseQuantity!=null?`${x.containedQuantity} × ${fq(x.unitContent,u)} = <b>${fq(x.baseQuantity,u)}</b>`:`${x.containedQuantity} × ${esc(x.unitName)}<small>Sem conteúdo padrão: a quantidade é informada na entrada</small>`)
    :x.defaultContent!=null?(p.baseUnit==='un'?'1 unidade':`<b>${fq(x.defaultContent,u)}</b>`):'Não definido<small>A quantidade é informada na entrada</small>';
  return `<section class="tscreen t4" data-testid="t04.found" role="status">
    <div class="t4-res-h"><span class="tico ok">${ic('check',30)}</span><div><small>Produto encontrado</small>${t4Code()}</div></div>
    <div class="t4-card" data-testid="t04.result" data-product-id="${p.id}" data-presentation-id="${x.id}">
      <h1 data-testid="t04.product-name">${esc(p.name)}</h1>
      <p class="t4-pres" data-testid="t04.presentation">${esc(name)}</p>
      <dl class="t4-facts">
        <div><dt>Embalagem</dt><dd data-testid="t04.kind">${x.kind==='pack'?`${ic('layers',20)}Coletiva`:`${ic('box',20)}Unitária`}</dd></div>
        <div><dt>Marca</dt><dd data-testid="t04.brand">${x.brand?esc(x.brand):'Sem marca'}</dd></div>
        <div class="wide"><dt>${x.kind==='pack'?'Equivalência':'Conteúdo'}</dt><dd data-testid="t04.quantity">${qty}</dd></div>
        <div><dt>Armazenamento</dt><dd data-testid="t04.storage">${ic(STOR[p.storageType][1],20)}${STOR[p.storageType][0]}</dd></div>
        <div><dt>Estoque em</dt><dd>${UNIT[p.baseUnit][1]}</dd></div>
        ${t4Stock(p)}
      </dl>
    </div>
    <div class="tacts"><button type="button" class="tbtn p" data-t="t4again" data-testid="t04.again">${ic('search',22)}Buscar outro</button><button type="button" class="tbtn s" data-t="t4home" data-testid="t04.home-link">Início</button></div>
  </section>`;
}
function t04NotFound(){
  return `<section class="tscreen center t4" data-testid="t04.not-found" role="alert">
    <span class="tico warn big">${ic('alert',44)}</span>
    <h1>Código não cadastrado — chame o gestor</h1>
    ${t4Code()}
    <p class="tlead">Este código não está ligado a nenhum produto ativo. O gestor de estoque pode vincular agora, com PIN.</p>
    <div class="tacts">
      <button type="button" class="tbtn p" data-t="t4again" data-testid="t04.again">${ic('search',22)}Buscar outro</button>
      <button type="button" class="tbtn s" data-t="t4link" data-testid="t04.link">${ic('link',22)}Vincular código (gestor)</button>
    </div>
  </section>`;
}
/* comportamento */
function t4Reset(step='home'){Object.assign(T4,{value:'',sym:'ean13',manual:false,step,cam:'requesting',err:null,res:null,code:null,prodId:null})}
function t4Submit(hold){
  if(T4.step==='looking')return;
  const v=T4.value.trim();if(!t4IsCode(v)){const L=v.length>=2?t5Search(v):[];if(L.length===1){T4.prodId=L[0].id;T4.step='product';renderTerminal();tFocus('.t4 h1')}return}
  T4.sym=detectSym(v);const r=evalCode(v,T4.sym);
  if(!r.ok){T4.err={kind:r.kind==='digit'?'invalid':r.kind,text:r.kind==='length'?r.msg:''};renderTerminal();tFocus('#t4c');return}
  T4.err=null;T4.code={value:v,sym:T4.sym};T4.step='looking';renderTerminal();if(hold)return;
  setTimeout(()=>{
    if(tFails()){T4.step='ready';T4.err={kind:'network'};renderTerminal();tFocus('[data-testid="t04.message"]');return}
    if(T.sim==='lookupDown'){T4.step='ready';T4.err={kind:'unavailable'};renderTerminal();tFocus('[data-testid="t04.message"]');return}
    const r=t4Lookup(v);
    if(r.status==='found'){T4.res=r;T4.step='found'}else T4.step='notfound';
    renderTerminal();tFocus(T4.step==='found'?'[data-testid="t04.again"]':'.t4 h1');
  },700);
}
function t4Cam(hold){
  T4.step='camera';T4.cam='requesting';T4.err=null;renderTerminal();tFocus('.tscreen h1');if(hold)return;
  setTimeout(()=>{if(T4.step!=='camera'||T4.cam!=='requesting')return;T4.cam=T.sim==='cameraUnavailable'?'unavailable':T.sim==='cameraDenied'?'denied':'scanning';renderTerminal();tFocus('.tscreen h1')},700);
}
const t4Sample=k=>({unit:TL.foundUnit,pack:TL.foundPack,new:TL.notFound,bad:TL.invalid,name:TL.linkSearch}[k]);
function t4Click(k,v){
  if(k==='t4cam'){t4Cam();return true}
  if(k==='t4back'){T4.step='ready';T4.err=null;renderTerminal();tFocus('#t4c');return true}
  if(k==='t4home'){t4Reset('home');renderTerminal();tFocus('.t4 h1');return true}
  if(k==='t4search'){t4Reset('ready');renderTerminal();tFocus('#t4c');return true}
  if(k==='t4prod'){T4.prodId=+v;T4.step='product';renderTerminal();tFocus('.t4 h1');return true}
  if(k==='t4read'){const c=t4Sample(v);Object.assign(T4,{value:c,sym:detectSym(c),manual:false,step:'ready'});t4Submit();return true}
  if(k==='t4fill'){const c=t4Sample(v);Object.assign(T4,{value:c,sym:detectSym(c),manual:false,err:null});renderTerminal();tFocus(v==='name'?'[data-testid="t04.product"]':'[data-testid="t04.submit"]');return true}
  if(k==='t4again'){t4Reset('ready');renderTerminal();tFocus('#t4c');return true}
  if(k==='t4link'){t5Start(T4.code);return true}
  if(k==='t4op'){opStartKind(v);return true}
  if(k==='t4loc'){t9Start();return true}
  if(k==='t4ops'){T.screen='t02';T.op=null;Object.assign(T2,{q:'',sel:null,notice:null});renderTerminal();tFocus('.t2-head h1');return true}
  return false;
}
document.getElementById('device').addEventListener('input',e=>{if(document.body.dataset.view!=='terminal')return;
  if(e.target.id==='t4c'){T4.value=e.target.value;T4.err=null;const pos=e.target.selectionStart;renderTerminal();const i=document.getElementById('t4c');if(i){i.focus();i.setSelectionRange(pos,pos)}}});
document.getElementById('device').addEventListener('change',e=>{if(document.body.dataset.view!=='terminal')return;
});
document.getElementById('device').addEventListener('submit',e=>{if(document.body.dataset.view!=='terminal')return;
  if(e.target.closest('[data-tform=t4]')){e.preventDefault();t4Submit()}});

/* Estados determinísticos (JG.run('t04:<estado>')). */
function t04State(st){
  Object.assign(T,{activated:true,terminalKey:TA.terminalKey,screen:'t04',alert:null,op:null});t4Reset('ready');
  const sim=v=>{T.sim=v;document.getElementById('tsimSel').value=v};sim('normal');
  const fill=k=>{const c=t4Sample(k);Object.assign(T4,{value:c,sym:detectSym(c)})};
  const look=k=>{fill(k);const r=t4Lookup(T4.value);T4.code={value:T4.value,sym:T4.sym};if(r.status==='found'){T4.res=r;T4.step='found'}else T4.step='notfound'};
  const M={
    'home':()=>{T4.step='home'},
    'ready':()=>{},
    'search-name':()=>fill('name'),
    'search-name-empty':()=>{T4.value='requeijão'},
    'product':()=>{T4.prodId=1;T4.step='product'},
    'product-package':()=>{T4.prodId=5;T4.step='product'},
    'product-no-stock':()=>{T4.prodId=10;T4.step='product'},
    'typing':()=>fill('unit'),
    'invalid-code':()=>{fill('bad');T4.err={kind:'invalid'}},
    'looking-up':()=>{fill('unit');T4.code={value:T4.value,sym:T4.sym};T4.step='looking'},
    'camera-requesting':()=>{T4.step='camera';T4.cam='requesting'},
    'camera-scanning':()=>{T4.step='camera';T4.cam='scanning'},
    'camera-denied':()=>{T4.step='camera';T4.cam='denied'},
    'camera-unavailable':()=>{T4.step='camera';T4.cam='unavailable'},
    'found-unit':()=>look('unit'),
    'found-pack':()=>look('pack'),
    'not-found':()=>look('new'),
    'lookup-error':()=>{fill('unit');T4.err={kind:'unavailable'}},
    'offline':()=>{sim('offline');fill('unit');T4.err={kind:'network'}},
  };
  if(!M[st])throw new Error('JG: estado de T04 desconhecido '+st);
  M[st]();renderTerminal();
}
