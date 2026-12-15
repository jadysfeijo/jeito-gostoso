/* ---------- Terminal operacional (T01–T03) ----------
   Visão #terminal do protótipo. Usa o mesmo viewport (#device) do app administrativo, mas renderiza a experiência
   do dispositivo compartilhado: tema escuro (.term, tokens "terminal"), alvos de 64px, uma tarefa por tela.
   Contratos reais (ver specifications/T01-ativacao.md):
   - Autenticação do terminal: sessão ANÔNIMA do Supabase vinculada ao terminal (RPC jg_terminal_id); GET terminal/me.
   - Ativação por código: NÃO existe endpoint nem RPC no repositório (OQ-18). O protótipo só simula o resultado.
   Nada é enviado a servidor; câmera também é simulada (o visualizador do protótipo não libera a câmera). */
const TA=FIXTURES.demo.terminalActivation;
const T={
  activated:false, terminalKey:null,
  screen:'start',            // start | camera | manual | activating | error | done | ready
  cam:'requesting',          // requesting | scanning | unavailable | denied
  code:'', codeErr:'', alert:null, origin:null, pendingCode:null,
  sim:'normal',              // normal | offline | cameraUnavailable | cameraDenied | activationDown | lookupDown | linkConflict
  op:null,                   // operação em andamento: null (conferência do Módulo 1) | {type:'link'} (T05) | {type:'receipt'|'withdrawal'|'transfer'|'correction'} (M3)
};
const tdev=()=>document.getElementById('device');
const tFails=()=>T.sim==='offline';
const tCode=s=>s.replace(/[\s-]+/g,'').toLowerCase();
const tTerm=()=>TRM.find(x=>x.k===T.terminalKey);
const T_ALERTS={
  invalid:['err','xc','Código não reconhecido','Confira se o código está completo e correto. Se continuar, peça ajuda ao administrador.'],
  expired:['err','clock','Código expirado','Este código não pode mais ser usado. Peça ao administrador um novo código de ativação.'],
  network:['warn','wifiOff','Sem conexão com o servidor','Verifique a internet do dispositivo e tente de novo.'],
  unavailable:['err','xc','Ativação indisponível no momento','O servidor não conseguiu concluir a ativação. Tente de novo em instantes.'],
};
const tAlert=(k,tid)=>{if(!k)return '';const [t,i,h,d]=T_ALERTS[k];return `<div class="talert ${t}" role="alert" data-testid="${tid}" data-kind="${k}">${ic(i,24)}<div><b>${h}</b><span>${d}</span></div></div>`};
const tProto=inner=>`<div class="tproto" data-testid="proto.box"><span>${ic('monitor',16)}Só no protótipo</span>${inner}</div>`;

function tTopbar(){
  const t=tTerm(),online=!tFails();
  return `<header class="ttop" data-testid="term.topbar">
    <span class="ttop-id">${mark(32,'#4CC79A','#0F1311')}<span>${T.activated&&t?`<small>Terminal</small><b data-testid="term.name">${esc(t.n)}</b>`:`<small>Jeito Gostoso</small><b>Terminal não ativado</b>`}</span></span>
    <span class="tconn ${online?'on':'off'}" data-testid="term.connection" data-online="${online}"><i aria-hidden="true"></i>${online?'Online':'Sem conexão'}</span>
  </header>`;
}

/* ---------- T01 · Ativação ---------- */
function t01Start(){
  return `<section class="tscreen" data-testid="t01.start">
    <span class="tico">${ic('tablet',34)}</span>
    <h1>Ativar este terminal</h1>
    <p class="tlead">Este dispositivo ainda não está ativado. Use o QR Code ou o código que aparece no painel do administrador, em <b>Terminais</b>, logo após cadastrar o terminal.</p>
    <div class="tacts">
      <button type="button" class="tbtn p" data-t="camera" data-testid="t01.scan">${ic('camera',24)}Ler QR Code</button>
      <button type="button" class="tbtn s" data-t="manual" data-testid="t01.type-code">${ic('keyboard',24)}Digitar código</button>
    </div>
    <p class="thelp">Precisa de ajuda? Fale com o administrador do restaurante.</p>
  </section>`;
}
function t01Camera(){
  const c=T.cam;
  if(c==='unavailable'||c==='denied'){
    const den=c==='denied';
    return `<section class="tscreen" data-testid="${den?'t01.camera-denied':'t01.camera-unavailable'}">
      <span class="tico warn">${ic(den?'lock':'cameraOff',34)}</span>
      <h1>${den?'Acesso à câmera bloqueado':'Câmera indisponível'}</h1>
      <p class="tlead">${den?'Para ler o QR Code, libere a câmera nas configurações do navegador para este endereço. Você também pode digitar o código.':'Não encontramos uma câmera disponível neste dispositivo, ou o navegador não permite usá-la aqui. Digite o código para continuar.'}</p>
      <div class="tacts">
        <button type="button" class="tbtn p" data-t="manual" data-testid="t01.type-code">${ic('keyboard',24)}Digitar código</button>
        <button type="button" class="tbtn s" data-t="camera" data-testid="t01.camera-retry">${ic('refresh',22)}Tentar de novo</button>
      </div>
      <button type="button" class="tlink" data-t="start" data-testid="t01.back">${ic('cl',20)}Voltar</button>
    </section>`;
  }
  const req=c==='requesting';
  return `<section class="tscreen wide" data-testid="t01.camera" data-state="${c}">
    <h1>Ler QR Code</h1>
    <p class="tlead">${req?'Permita o uso da câmera quando o navegador pedir.':'Aponte a câmera para o QR Code exibido no painel do administrador.'}</p>
    ${tAlert(T.origin==='camera'?T.alert:null,'t01.alert')}
    <div class="viewfinder ${req?'req':''}" data-testid="t01.viewfinder" role="img" aria-label="${req?'Aguardando permissão da câmera':'Imagem da câmera, procurando QR Code'}">
      ${req?`<span class="vf-wait">${ic('loader',34,'spin')}<span>Aguardando a câmera…</span></span>`:`<span class="vf-frame" aria-hidden="true"><i></i><i></i><i></i><i></i><b class="vf-line"></b></span><span class="vf-hint">Procurando QR Code…</span>`}
    </div>
    <div class="tacts row2">
      <button type="button" class="tbtn s" data-t="manual" data-testid="t01.type-code">${ic('keyboard',24)}Digitar código</button>
      <button type="button" class="tbtn s" data-t="start" data-testid="t01.back">${ic('cl',22)}Voltar</button>
    </div>
    ${req?'':tProto(`<span class="tproto-txt">Simular leitura do QR Code:</span><span class="tproto-row"><button type="button" class="btn sec sm" data-t="scan:valid" data-testid="proto.scan-valid">QR válido</button><button type="button" class="btn sec sm" data-t="scan:invalid" data-testid="proto.scan-invalid">QR inválido</button><button type="button" class="btn sec sm" data-t="scan:expired" data-testid="proto.scan-expired">QR expirado</button></span>`)}
  </section>`;
}
function t01Manual(){
  const n=tCode(T.code).length;
  return `<section class="tscreen" data-testid="t01.manual">
    <h1>Digitar código de ativação</h1>
    <p class="tlead">Digite o código exibido no painel do administrador. Espaços e hífens são ignorados.</p>
    ${tAlert(T.origin==='manual'?T.alert:null,'t01.alert')}
    <form class="tform" data-tform="activate" novalidate>
      <div class="tfield">
        <label for="tCode">Código de ativação</label>
        <textarea id="tCode" class="tinput mono" data-testid="t01.code" rows="3" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" inputmode="text" aria-describedby="tCodeM tCodeC" ${T.codeErr?'aria-invalid="true"':''}>${esc(T.code)}</textarea>
        <div class="tfield-foot">${T.codeErr?`<span class="terr" id="tCodeM">${ic('alert',18)}${T.codeErr}</span>`:`<span id="tCodeM" class="tmuted">Letras e números.</span>`}<span class="tcount" id="tCodeC" data-testid="t01.code-count" aria-live="polite">${n} de 64</span></div>
      </div>
      ${S.deps?`<div>${dep('Formato e validade do código a confirmar (OQ-09, OQ-18)')}</div>`:''}
      <div class="tacts">
        <button type="submit" class="tbtn p" data-testid="t01.activate">${ic('check',24)}Ativar terminal</button>
        <button type="button" class="tbtn s" data-t="camera" data-testid="t01.scan">${ic('camera',24)}Ler QR Code</button>
      </div>
    </form>
    <button type="button" class="tlink" data-t="start" data-testid="t01.back">${ic('cl',20)}Voltar</button>
    ${tProto(`<span class="tproto-txt">Preencher com um código:</span><span class="tproto-row"><button type="button" class="btn sec sm" data-t="fill:valid" data-testid="proto.fill-valid">Válido</button><button type="button" class="btn sec sm" data-t="fill:invalid" data-testid="proto.fill-invalid">Não reconhecido</button><button type="button" class="btn sec sm" data-t="fill:expired" data-testid="proto.fill-expired">Expirado</button></span>`)}
  </section>`;
}
const t01Activating=()=>`<section class="tscreen center" data-testid="t01.activating" aria-busy="true">
    <span class="tspin" aria-hidden="true">${ic('loader',56,'spin')}</span>
    <h1>Ativando terminal…</h1><p class="tlead">Aguarde alguns segundos. Não feche esta página.</p>
    <span class="sr" role="status">Ativando terminal</span></section>`;
function t01Error(){
  const [t,i,h,d]=T_ALERTS[T.alert],retry=T.alert==='network'||T.alert==='unavailable';
  return `<section class="tscreen center" data-testid="t01.error" data-kind="${T.alert}" role="alert">
    <span class="tico ${t}">${ic(i,34)}</span><h1>${h}</h1><p class="tlead">${d}</p>
    <div class="tacts">
      ${retry?`<button type="button" class="tbtn p" data-t="retry" data-testid="t01.retry">${ic('refresh',22)}Tentar de novo</button>`:`<button type="button" class="tbtn p" data-t="camera" data-testid="t01.scan">${ic('camera',24)}Ler outro QR Code</button>`}
      <button type="button" class="tbtn s" data-t="manual" data-testid="t01.type-code">${ic('keyboard',24)}Digitar código</button>
    </div>
    <button type="button" class="tlink" data-t="start" data-testid="t01.back">${ic('cl',20)}Voltar ao início</button>
  </section>`;
}
function t01Done(){
  const t=tTerm();
  return `<section class="tscreen center" data-testid="t01.done" role="status">
    <span class="tico ok big">${ic('check',44)}</span>
    <h1>Terminal ativado</h1>
    <p class="tlead">Este dispositivo agora é o terminal <b data-testid="t01.done-name">${esc(t?t.n:'')}</b>. Ele continua ativado mesmo depois de fechar o navegador, até ser revogado no painel.</p>
    <div class="tacts"><button type="button" class="tbtn p" data-t="ready" data-testid="t01.continue">Começar a usar${ic('arrow',22)}</button></div>
  </section>`;
}
function renderTerminal(){
  const d=tdev();if(!d)return;
  if(T.activated&&!['done','t02','t03','t04','t05','t06','t07','t08','t09','t10','t11'].includes(T.screen))T.screen='t04';
  const body=({start:t01Start,camera:t01Camera,manual:t01Manual,activating:t01Activating,error:t01Error,done:t01Done,t02:t02HTML,t03:t03HTML,t04:t04HTML,t05:t05HTML,t06:opHTML,t07:opHTML,t08:opHTML,t10:opHTML,t09:t09HTML,t11:t11HTML}[T.screen]||t01Start)();
  const bottom=T.screen==='t02'?t02Bottom():['t06','t07','t08','t10'].includes(T.screen)?opBottom():'';
  root.innerHTML=`<div class="term tapp" data-testid="term.app" data-screen="${T.screen}">${tTopbar()}<main class="tmain ${T.screen==='t02'||['t06','t07','t08','t10','t09'].includes(T.screen)||(T.screen==='t05'&&['search','pres'].includes(T5.step))?'top':''}">${body}</main>${bottom}</div>`;
  root.dataset.page='terminal';
}
const tFocus=sel=>requestAnimationFrame(()=>tdev().querySelector(sel)?.focus({preventScroll:false}));

/* ---------- comportamento T01 ---------- */
function tGo(screen){
  T.screen=screen;
  if(screen!=='error'&&screen!=='manual'&&screen!=='camera'){T.alert=null}
  if(screen==='manual'){T.codeErr='';if(T.origin!=='manual')T.alert=null}
  if(screen==='camera'){T.cam='requesting';if(T.origin!=='camera')T.alert=null}
  renderTerminal();
  if(screen==='camera')tCameraStart();
  tFocus(screen==='manual'?'#tCode':'.tscreen h1');
}
function tCameraStart(hold){
  if(hold)return;
  setTimeout(()=>{if(T.screen!=='camera'||T.cam!=='requesting')return;
    T.cam=T.sim==='cameraUnavailable'?'unavailable':T.sim==='cameraDenied'?'denied':'scanning';renderTerminal();tFocus('.tscreen h1')},700);
}
/* Envia o código (lido do QR ou digitado). O resultado vem do backend; aqui, de fixtures. */
function tActivate(code,origin,hold){
  T.origin=origin;T.pendingCode=code;T.alert=null;T.screen='activating';renderTerminal();if(hold)return;
  setTimeout(()=>{
    let r=tFails()?'network':T.sim==='activationDown'?'unavailable':code===TA.validCode?'ok':code===TA.expiredCode?'expired':'invalid';
    if(r==='ok'){T.activated=true;T.terminalKey=TA.terminalKey;const t=tTerm();if(t)t.st='ativo';T.screen='done';T.code='';T.pendingCode=null;renderTerminal();tFocus('.tscreen h1');return}
    T.alert=r;
    if(origin==='manual'&&(r==='invalid'||r==='expired'||r==='network')){T.screen='manual';renderTerminal();tFocus('#tCode');return}
    T.screen='error';renderTerminal();tFocus('.tscreen h1');
  },1200);
}
function tSubmitManual(hold){
  const c=tCode(T.code);T.alert=null;
  T.codeErr=!c?'Digite o código de ativação.':c.length<64?`O código tem 64 caracteres. Faltam ${64-c.length}.`:c.length>64?`O código tem 64 caracteres. Há ${c.length-64} a mais.`:'';
  if(T.codeErr){renderTerminal();tFocus('#tCode');return}
  tActivate(c,'manual',hold);
}
function terminalClick(e){
  const b=e.target.closest('[data-t]');if(!b||!tdev().querySelector('.tapp')?.contains(b))return;
  const [k,v]=b.dataset.t.split(':');
  if(t2Click(k,v)||t3Click(k,v)||t4Click(k,v)||t5Click(k,v)||opClick(k,v)||t9Click(k,v)||t11Click(k,v))return;
  if(['start','camera','manual'].includes(k)){tGo(k)}
  else if(k==='scan'){tActivate(v==='valid'?TA.validCode:v==='expired'?TA.expiredCode:TA.invalidCode,'camera')}
  else if(k==='fill'){T.code=(v==='valid'?TA.validCode:v==='expired'?TA.expiredCode:TA.invalidCode).match(/.{1,8}/g).join(' ');T.codeErr='';renderTerminal();tFocus('[data-testid="t01.activate"]')}
  else if(k==='retry'){tActivate(T.pendingCode,T.origin)}
  else if(k==='ready'){T.screen='t04';T.op=null;t4Reset('home');renderTerminal();tFocus('.t4 h1')}
  else if(k==='reset'){Object.assign(T,{activated:false,terminalKey:null,screen:'start',alert:null,code:'',codeErr:'',origin:null});Object.assign(T2,{q:'',sel:null,notice:null});t3Reset();t4Reset();T.op=null;const t=TRM.find(x=>x.k===TA.terminalKey);if(t)t.st='pendente';renderTerminal();tFocus('.tscreen h1')}
}
document.getElementById('device').addEventListener('click',e=>{if(document.body.dataset.view==='terminal')terminalClick(e)});
document.getElementById('device').addEventListener('input',e=>{if(document.body.dataset.view!=='terminal')return;
  if(e.target.id==='tCode'){T.code=e.target.value;const c=document.getElementById('tCodeC');if(c)c.textContent=`${tCode(T.code).length} de 64`}});
document.getElementById('device').addEventListener('submit',e=>{if(document.body.dataset.view!=='terminal')return;
  if(e.target.closest('[data-tform=activate]')){e.preventDefault();tSubmitManual()}});
document.getElementById('device').addEventListener('keydown',e=>{if(document.body.dataset.view!=='terminal')return;
  if(e.key==='Enter'&&e.target.id==='tCode'){e.preventDefault();tSubmitManual()}});

/* Estados determinísticos para captura (JG.run('t01:<estado>')). */
function t01State(st){
  const fillValid=()=>{T.code=TA.validCode.match(/.{1,8}/g).join(' ')};
  Object.assign(T,{activated:false,terminalKey:null,alert:null,code:'',codeErr:'',origin:null});
  const M={
    'start':()=>{T.screen='start'},
    'camera-requesting':()=>{T.screen='camera';T.cam='requesting'},
    'camera-scanning':()=>{T.screen='camera';T.cam='scanning'},
    'camera-unavailable':()=>{T.screen='camera';T.cam='unavailable'},
    'camera-denied':()=>{T.screen='camera';T.cam='denied'},
    'manual':()=>{T.screen='manual'},
    'manual-incomplete':()=>{T.screen='manual';T.code=TA.validCode.slice(0,40).match(/.{1,8}/g).join(' ');tSubmitManual()},
    'manual-filled':()=>{T.screen='manual';fillValid()},
    'activating':()=>{T.screen='manual';fillValid();tSubmitManual(true)},
    'manual-invalid':()=>{T.screen='manual';T.code=TA.invalidCode.match(/.{1,8}/g).join(' ');T.origin='manual';T.alert='invalid'},
    'manual-network-error':()=>{T.screen='manual';fillValid();T.origin='manual';T.alert='network'},
    'qr-expired':()=>{T.screen='error';T.origin='camera';T.alert='expired';T.pendingCode=TA.expiredCode},
    'qr-invalid':()=>{T.screen='error';T.origin='camera';T.alert='invalid';T.pendingCode=TA.invalidCode},
    'unavailable':()=>{T.screen='error';T.origin='camera';T.alert='unavailable';T.pendingCode=TA.validCode},
    'done':()=>{T.activated=true;T.terminalKey=TA.terminalKey;T.screen='done'},
  };
  if(!M[st])throw new Error('JG: estado de T01 desconhecido '+st);
  M[st]();renderTerminal();
}
/* Atalho "Ir para" da barra do protótipo (visão Terminal): pula direto para uma tela, já com o terminal ativado. */
document.getElementById('tgoSel').addEventListener('change',e=>{const v=e.target.value;if(!v)return;const [s,st]=v.split(':');({t01:t01State,t02:t02State,t04:t04State,t05:t05State})[s](st);e.target.value='';tFocus('h1')});
/* Seletor "Simular" da barra do protótipo (visão Terminal). */
document.getElementById('tsimSel').addEventListener('change',e=>{T.sim=e.target.value;if(document.body.dataset.view==='terminal')renderTerminal()});
