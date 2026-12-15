/* ---------- T03 · Confirmação de operação por PIN ----------
   Contrato real: POST terminal/operations/confirm  { operationId, employeeId, pin }  (Bearer = sessão do terminal)
     → { ok:true, operationId }  |  { ok:false, reason:'denied' }  |  { ok:false, reason:'unavailable' }
   'denied' reúne PIN incorreto, falta do perfil Operador, tentativa não admitida e operação inválida/já usada:
   a UI NÃO distingue esses casos nem presume bloqueio ou número de tentativas.
   PIN: 4 dígitos (decisão OQ-06); o backend atual exige 6 (OQ-19). PIN só em memória, apagado após cada envio. */
const OP=FIXTURES.demo.terminalOperation;
const T3={pin:'',state:'idle',msg:null,shake:false};   // state: idle | confirming | success
const T3_MSG={
  denied:['err','xc','PIN não confirmado','Digite o PIN de novo. Se continuar, fale com o administrador.'],
  unavailable:['err','xc','Não foi possível confirmar agora','O servidor não respondeu. Nada foi autorizado. Tente de novo em instantes.'],
  network:['warn','wifiOff','Sem conexão com o servidor','Nada foi autorizado. Verifique a internet do dispositivo e tente de novo.'],
};
function t03Op(){if(t2Stock())return TOPS[T.op.type].card();if(T.op?.type==='link'){const x=t5Pres(),p=t5Prod();return `<div class="t3-op" data-testid="t03.operation" data-operation-id="${esc(LOP.operationId)}" data-operation-type="${LOP.type}">
    <span class="tico sm">${ic('barcode',26)}</span><div><small>Operação</small><b data-testid="t03.operation-name">${esc(LOP.label)}</b><span><span class="mono">${esc(T5.code.value)}</span> → ${esc(p.name)} · ${esc(presName(x))}</span></div></div>`}
  return `<div class="t3-op" data-testid="t03.operation" data-operation-id="${esc(OP.operationId)}">
    <span class="tico sm">${ic('shield',26)}</span><div><small>Operação</small><b data-testid="t03.operation-name">${esc(OP.label)}</b><span>${esc(OP.description)}</span></div></div>`}
function t03HTML(){
  const e=t2Sel();
  if(!e){T.screen='t02';return t02HTML()}
  if(T3.state==='success')return `<section class="tscreen center" data-testid="t03.success" role="status">
      <span class="tico ok big">${ic('check',44)}</span><h1>Operação confirmada</h1>
      <p class="tlead"><b>${esc(OP.label)}</b> autorizada por <b>${esc(e.n)}</b>.</p>
      <div class="tacts"><button type="button" class="tbtn p" data-t="t3done" data-testid="t03.done">Concluir</button></div></section>`;
  const busy=T3.state==='confirming',n=busy?4:T3.pin.length,m=T3.msg?T3_MSG[T3.msg]:null;
  return `<section class="t3" data-testid="t03.screen" data-state="${busy?'confirming':T3.msg||'idle'}">
    <div class="t3-ctx">
      <h1>Confirmar com PIN</h1>
      ${t03Op()}
      <div class="t3-who" data-testid="t03.employee" data-id="${e.id}"><span class="av ${avc(e.id)}" aria-hidden="true">${ini(e.n)}</span><div><small>Funcionário</small><b>${esc(e.n)}</b></div></div>
      <p class="thelp">O PIN é pessoal. Não deixe outra pessoa digitá-lo por você.</p>
    </div>
    <div class="t3-pin pinbox">
      <p class="t3-lab" id="t3lab">Digite seu PIN de 4 dígitos</p>
      <div class="dots ${T3.shake?'bad':''}" data-testid="t03.pin-dots" data-filled="${n}" role="img" aria-label="PIN: ${n} de 4 dígitos digitados" aria-describedby="t3lab">${Array.from({length:4},(_,i)=>`<span class="${i<n?'f':''}"></span>`).join('')}</div>
      <div class="t3-msg" aria-live="assertive">${m?`<div class="talert ${m[0]}" role="alert" data-testid="t03.message" data-kind="${T3.msg}">${ic(m[1],22)}<div><b>${m[2]}</b><span>${m[3]}</span></div></div>`:''}</div>
      <div class="pad" role="group" aria-label="Teclado numérico">${[1,2,3,4,5,6,7,8,9].map(k=>`<button type="button" data-t="t3key:${k}" data-testid="t03.key" data-key="${k}" ${busy||n>=4?'disabled':''}>${k}</button>`).join('')}
        <span aria-hidden="true"></span><button type="button" data-t="t3key:0" data-testid="t03.key" data-key="0" ${busy||n>=4?'disabled':''}>0</button>
        <button type="button" data-t="t3del" data-testid="t03.backspace" aria-label="Apagar último dígito" ${busy||!n?'disabled':''}>${ic('del',28)}</button></div>
      <div class="t3-acts">
        <button type="button" class="tbtn s" data-t="t3cancel" data-testid="t03.cancel" ${busy?'disabled':''}>${ic('x',22)}Cancelar</button>
        ${busy?`<button type="button" class="tbtn p" data-testid="t03.confirm" disabled aria-busy="true">${ic('loader',22,'spin')}Confirmando…</button>`
          :`<button type="button" class="tbtn p" data-t="t3confirm" data-testid="t03.confirm" ${n===4?'':'disabled'}>${ic('check',22)}Confirmar</button>`}
      </div>
    </div>
    ${S.deps?`<div class="t3-deps">${t2Stock()?dep(TOPS[T.op.type].dep()):T.op?.type==='link'?dep('jg_catalog_link_barcode: recusa neutra; conflito identificado pela consulta do código'):`${dep('Nome e descrição da operação a definir (OQ-21)')}${dep('Backend exige 6 dígitos hoje (OQ-19)')}`}</div>`:''}
  </section>`;
}
/* comportamento */
function t3Reset(){T3.pin='';T3.state='idle';T3.msg=null;T3.shake=false}
function t3Key(k){if(T3.state!=='idle'||T3.pin.length>=4)return;T3.pin+=k;T3.msg=null;T3.shake=false;renderTerminal();
  tFocus(T3.pin.length===4?'[data-testid="t03.confirm"]':`[data-testid="t03.key"][data-key="${k}"]`)}
function t3Del(){if(T3.state!=='idle'||!T3.pin)return;T3.pin=T3.pin.slice(0,-1);T3.shake=false;renderTerminal();tFocus(T3.pin?'[data-testid="t03.backspace"]':'[data-testid="t03.key"][data-key="1"]')}
function t3Confirm(hold){
  if(T3.state!=='idle'||T3.pin.length!==4)return;
  const pin=T3.pin;T3.pin='';T3.state='confirming';T3.msg=null;renderTerminal();if(hold)return;
  /* Simulação do backend. Uma única chamada por toque em Confirmar; nenhuma nova tentativa automática. */
  setTimeout(()=>{
    const e=t2Sel();
    const pinOk=!!(e&&e.pin&&pin===FIXTURES.demo.terminalPinOk);
    const r=tFails()?'network':T.sim==='confirmDown'?'unavailable':t2Stock()?TOPS[T.op.type].outcome(e,pinOk):T.op?.type==='link'?t5Outcome(e,pinOk):pinOk?'ok':'denied';
    if(r==='ok'&&t2Stock()){t3Reset();Object.assign(T2,{sel:null,notice:null});TOPS[T.op.type].onOk(e);return}
    if(r==='ok'&&T.op?.type==='link'||r==='conflict'){t3Reset();T5.step=r==='ok'?'success':'conflict';T.screen='t05';renderTerminal();tFocus('.tscreen h1');return}
    if(r==='ok'){T3.state='success';renderTerminal();tFocus('.tscreen h1');return}
    T3.state='idle';T3.msg=r;T3.shake=r==='denied';renderTerminal();tFocus('[data-testid="t03.message"]');
  },900);
}
function t3Exit(){if(t2Stock()){t3Reset();Object.assign(T2,{sel:null,notice:null});TOPS[T.op.type].onExit();return}if(T.op?.type==='link'){t3Reset();Object.assign(T2,{sel:null,notice:null});T.op=null;T.screen='t05';T5.step='review';renderTerminal();tFocus('.t5 h1');return}
  t3Reset();T.screen='t02';Object.assign(T2,{sel:null,notice:null});renderTerminal();tFocus('.t2-head h1')}
function t3Click(k,v){
  if(k==='t3key'){t3Key(v);return true}
  if(k==='t3del'){t3Del();return true}
  if(k==='t3confirm'){t3Confirm();return true}
  if(k==='t3cancel'||k==='t3done'){t3Exit();return true}
  return false;
}
/* Teclado físico (computadores dos setores): dígitos, Backspace e Enter. */
document.addEventListener('keydown',e=>{
  if(document.body.dataset.view!=='terminal'||T.screen!=='t03'||T3.state==='success'||e.altKey||e.ctrlKey||e.metaKey)return;
  if(document.getElementById('layer'))return;
  if(/^[0-9]$/.test(e.key)){e.preventDefault();t3Key(e.key)}
  else if(e.key==='Backspace'){e.preventDefault();t3Del()}
  else if(e.key==='Enter'&&T3.pin.length===4&&!e.target.closest('button')){e.preventDefault();t3Confirm()}
});

/* Estados determinísticos para captura (JG.run('t03:<estado>')). */
function t03State(st){
  Object.assign(T,{activated:true,terminalKey:TA.terminalKey,screen:'t03',alert:null,op:null});
  Object.assign(T2,{q:'',sel:6,notice:null});t3Reset();
  const sim=v=>{T.sim=v;document.getElementById('tsimSel').value=v};sim('normal');
  const M={
    'default':()=>{},
    'typing':()=>{T3.pin='12'},
    'ready':()=>{T3.pin='1234'},
    'confirming':()=>{T3.pin='1234';t3Confirm(true)},
    'denied':()=>{T3.msg='denied'},
    'unavailable':()=>{T3.msg='unavailable'},
    'offline':()=>{sim('offline');T3.msg='network'},
    'success':()=>{T3.state='success'},
  };
  if(!M[st])throw new Error('JG: estado de T03 desconhecido '+st);
  M[st]();renderTerminal();
}
