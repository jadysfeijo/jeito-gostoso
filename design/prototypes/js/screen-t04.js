/* ---------- T04 · Consultar produto (tela inicial do terminal ativado) ----------
   Contrato (docs/contracts/module2-catalog-api.md, v0.15.0):
     GET /terminal/catalog/lookup?code={code} → { status:'not_found' } | { status:'found', product{…}, presentation{…} }
     400 código vazio · 401 sessão · 403 terminal revogado · 503 indisponível.
   Sem PIN: qualquer terminal ativo consulta (permissões do Módulo 2). Código inativo é tratado como não cadastrado.
   O dígito verificador é conferido no aparelho (Leitor de código, M2-R08) antes de consultar. */
const TL=FIXTURES.demo.terminalLookup;
const T4={value:'',sym:'ean13',manual:false,step:'ready',cam:'requesting',err:null,res:null,code:null};
/* step: ready | camera | looking | found | notfound */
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
function t04HTML(){
  if(T4.step==='camera')return t04Camera();
  if(T4.step==='found')return t04Found();
  if(T4.step==='notfound')return t04NotFound();
  const busy=T4.step==='looking',bad=T4.err&&['invalid','length','empty'].includes(T4.err.kind);
  return `<section class="tscreen t4" data-testid="t04.screen" data-state="${busy?'looking':T4.err?T4.err.kind:'ready'}">
    <div><h1>Consultar produto</h1><p class="tlead">Leia o código de barras da embalagem para ver o produto.</p></div>
    <button type="button" class="tbtn p t4-cam" data-t="t4cam" data-testid="t04.camera" ${busy?'disabled':''}>${ic('camera',26)}Ler com a câmera</button>
    <div class="t4-or" aria-hidden="true"><span>ou</span></div>
    <form class="t4-form" data-tform="t4" novalidate>
      <div class="tfield creader term-cr" data-testid="code-reader" data-sym="${T4.value?T4.sym:''}">
        <label for="t4c">Leitor USB ou digitação</label>
        <div class="t4-row">
          <div class="t4-inp">${ic('barcode',24,'lead')}<input id="t4c" class="tinput mono" data-testid="code-reader.input" value="${esc(T4.value)}" placeholder="Leia ou digite o código" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search" aria-describedby="t4m" ${bad?'aria-invalid="true"':''} ${busy?'disabled':''}></div>
          <label class="sr" for="t4t">Tipo do código</label><select id="t4t" class="tinput t4-type" data-testid="code-reader.type" ${busy?'disabled':''}>${Object.entries(SYM).map(([k,l])=>`<option value="${k}" ${k===T4.sym?'selected':''}>${l}</option>`).join('')}</select>
        </div>
        <div id="t4m" class="t4-hint">${T4.err?t4Alert(T4.err):`<span class="tmuted">Com leitor USB, é só ler: o código entra aqui e a consulta começa sozinha.</span>`}</div>
      </div>
      <button type="submit" class="tbtn s" data-testid="t04.submit" ${busy?'disabled aria-busy="true"':''}>${busy?`${ic('loader',22,'spin')}Consultando…`:`${ic('search',22)}Consultar`}</button>
      ${T4.err&&['unavailable','network'].includes(T4.err.kind)?`<span class="tmuted t4-retryhint">O código continua no campo. Toque em Consultar para tentar de novo.</span>`:''}
    </form>
    <div class="t4-more"><span class="tmuted">Outras operações</span><button type="button" class="tlink" data-t="t4ops" data-testid="t04.reference-check">${ic('shield',20)}Conferência de acesso (teste)</button></div>
    ${tProto(`<span class="tproto-txt">Preencher com um código de exemplo:</span><span class="tproto-row"><button type="button" class="btn sec sm" data-t="t4fill:unit" data-testid="proto.lookup-unit">Unitária</button><button type="button" class="btn sec sm" data-t="t4fill:pack" data-testid="proto.lookup-pack">Coletiva</button><button type="button" class="btn sec sm" data-t="t4fill:new" data-testid="proto.lookup-new">Não cadastrado</button><button type="button" class="btn sec sm" data-t="t4fill:bad" data-testid="proto.lookup-invalid">Dígito inválido</button></span>`)}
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
      </dl>
    </div>
    <div class="tacts"><button type="button" class="tbtn p" data-t="t4again" data-testid="t04.again">${ic('barcode',24)}Ler outro código</button></div>
  </section>`;
}
function t04NotFound(){
  return `<section class="tscreen center t4" data-testid="t04.not-found" role="alert">
    <span class="tico warn big">${ic('alert',44)}</span>
    <h1>Código não cadastrado — chame o gestor</h1>
    ${t4Code()}
    <p class="tlead">Este código não está ligado a nenhum produto ativo. O gestor de estoque pode vincular agora, com PIN.</p>
    <div class="tacts">
      <button type="button" class="tbtn p" data-t="t4again" data-testid="t04.again">${ic('barcode',24)}Ler outro código</button>
      <button type="button" class="tbtn s" data-t="t4link" data-testid="t04.link">${ic('link',22)}Vincular código (gestor)</button>
    </div>
  </section>`;
}
/* comportamento */
function t4Reset(){Object.assign(T4,{value:'',sym:'ean13',manual:false,step:'ready',cam:'requesting',err:null,res:null,code:null})}
function t4Submit(hold){
  if(T4.step==='looking')return;
  const v=T4.value.trim(),r=evalCode(v,T4.sym);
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
const t4Sample=k=>({unit:TL.foundUnit,pack:TL.foundPack,new:TL.notFound,bad:TL.invalid}[k]);
function t4Click(k,v){
  if(k==='t4cam'){t4Cam();return true}
  if(k==='t4back'){T4.step='ready';renderTerminal();tFocus('#t4c');return true}
  if(k==='t4read'){const c=t4Sample(v);Object.assign(T4,{value:c,sym:detectSym(c),manual:false,step:'ready'});t4Submit();return true}
  if(k==='t4fill'){const c=t4Sample(v);Object.assign(T4,{value:c,sym:detectSym(c),manual:false,err:null});renderTerminal();tFocus('[data-testid="t04.submit"]');return true}
  if(k==='t4again'){t4Reset();renderTerminal();tFocus('#t4c');return true}
  if(k==='t4link'){t5Start(T4.code);return true}
  if(k==='t4ops'){T.screen='t02';T.op=null;Object.assign(T2,{q:'',sel:null,notice:null});renderTerminal();tFocus('.t2-head h1');return true}
  return false;
}
document.getElementById('device').addEventListener('input',e=>{if(document.body.dataset.view!=='terminal')return;
  if(e.target.id==='t4c'){T4.value=e.target.value;if(!T4.manual){T4.sym=T4.value.trim()?detectSym(T4.value):'ean13';const s=document.getElementById('t4t');if(s)s.value=T4.sym}}});
document.getElementById('device').addEventListener('change',e=>{if(document.body.dataset.view!=='terminal')return;
  if(e.target.id==='t4t'){T4.sym=e.target.value;T4.manual=true}});
document.getElementById('device').addEventListener('submit',e=>{if(document.body.dataset.view!=='terminal')return;
  if(e.target.closest('[data-tform=t4]')){e.preventDefault();t4Submit()}});

/* Estados determinísticos (JG.run('t04:<estado>')). */
function t04State(st){
  Object.assign(T,{activated:true,terminalKey:TA.terminalKey,screen:'t04',alert:null,op:null});t4Reset();
  const sim=v=>{T.sim=v;document.getElementById('tsimSel').value=v};sim('normal');
  const fill=k=>{const c=t4Sample(k);Object.assign(T4,{value:c,sym:detectSym(c)})};
  const look=k=>{fill(k);const r=t4Lookup(T4.value);T4.code={value:T4.value,sym:T4.sym};if(r.status==='found'){T4.res=r;T4.step='found'}else T4.step='notfound'};
  const M={
    'ready':()=>{},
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
