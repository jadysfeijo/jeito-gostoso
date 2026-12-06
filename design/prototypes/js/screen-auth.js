/* ---------- A01 · Login administrativo e recuperação de senha ----------
   Contratos reais (ver specifications/A01-login.md):
   - Autenticação: Supabase Auth no cliente (e-mail + senha). Não existe endpoint de login no NestJS.
   - Autorização: GET admin/me com Bearer JWT → 200 {id} | 401 | 403 (anônimo/sem perfil admin) | 503.
   - Recuperação: Supabase Auth (envio do link e atualização da senha na sessão de recuperação).
   Aqui tudo é simulado com FIXTURES.demo.login; nenhuma autenticação real acontece. */
const A={view:'login',email:'',pw:'',showPw:false,status:null,alert:null,errs:{},notice:null,
  fEmail:'',fStatus:null,fAlert:null,fErr:'',
  r1:'',r2:'',show1:false,show2:false,rStatus:null,rAlert:null,rErrs:{}};
const LOGIN=FIXTURES.demo.login;
const TOGGLE_TID={'auth.password':'auth.password-toggle','auth.new-password':'auth.new-password-toggle','auth.confirm-password':'auth.confirm-password-toggle'};
const EMAIL_RE=/^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const authFails=()=>S.sim==='offline'||S.sim==='saveFail';
const AUTH_ALERTS={
  invalid:['err','xc','E-mail ou senha incorretos.','Confira os dados e tente de novo.'],
  network:['err','wifiOff','Não foi possível conectar.','Verifique sua internet e tente de novo. Seus dados não foram enviados.'],
  unavailable:['err','xc','Não foi possível verificar seu acesso agora.','Tente de novo em instantes. Se continuar, avise o responsável pelo sistema.'],
  expired:['info','lock','Sua sessão expirou.','Entre novamente para continuar de onde parou.'],
  loggedOut:['info','logout','Você saiu da sua conta.',''],
  resetDone:['ok','ok','Senha alterada.','Entre com a nova senha.'],
};
const alertHTML=(k,tid='auth.alert')=>{if(!k)return '';const [t,i,h,d]=AUTH_ALERTS[k];return `<div class="alert al-${t}" role="${t==='err'?'alert':'status'}" data-testid="${tid}" data-kind="${k}">${ic(i,20)}<div><b>${h}</b>${d}</div></div>`};
const pwField=(id,tid,label,val,shown,{auto,err,hint,right=''}={})=>`<div class="field"><div class="lab-row"><label for="${id}">${label}</label>${right}</div>
  <div class="ctrl"><input class="inp has-act" id="${id}" data-testid="${tid}" type="${shown?'text':'password'}" autocomplete="${auto}" value="${esc(val)}" ${err?`aria-invalid="true"`:''} aria-describedby="${id}m" ${A.status==='loading'||A.rStatus==='loading'?'disabled':''}>
  <button type="button" class="act" data-auth="toggle:${id}" data-testid="${TOGGLE_TID[tid]}" aria-label="${shown?'Ocultar senha':'Mostrar senha'}" aria-pressed="${shown}">${ic(shown?'eyeOff':'eye',18)}</button></div>
  ${err?`<div class="errmsg" id="${id}m">${ic('alert',15)}${err}</div>`:`<div class="hint" id="${id}m">${hint||''}</div>`}</div>`;
const emailField=(id,tid,val,err,disabled)=>`<div class="field"><label for="${id}">E-mail</label>
  <input class="inp" id="${id}" data-testid="${tid}" type="email" inputmode="email" autocomplete="username" placeholder="nome@empresa.com" value="${esc(val)}" ${err?`aria-invalid="true"`:''} aria-describedby="${id}m" ${disabled?'disabled':''}>
  ${err?`<div class="errmsg" id="${id}m">${ic('alert',15)}${err}</div>`:`<div class="hint" id="${id}m"></div>`}</div>`;
const busyBtn=(tid,label,busyLabel,state,act)=>state==='loading'
  ?`<button type="submit" class="btn pri lg block" data-testid="${tid}" disabled aria-busy="true">${ic('loader',18,'spin')}${busyLabel}</button>`
  :state==='success'?`<button type="button" class="btn pri lg block is-success" data-testid="${tid}" disabled>${ic('check',18)}Acesso liberado</button>`
  :`<button type="submit" class="btn pri lg block" data-testid="${tid}" ${act||''}>${label}</button>`;
const protoBox=inner=>`<div class="proto auth-proto" data-testid="proto.box"><span>${ic('monitor',16)}Só no protótipo</span>${inner}</div>`;

function loginHTML(){
  const busy=A.status==='loading'||A.status==='success';
  return `<h1>Entrar no painel</h1><p class="sub">Use seu e-mail e senha de administrador.</p>
  <form class="auth-form" data-form="login" novalidate>
    ${alertHTML(A.alert||A.notice)}
    ${emailField('aEmail','auth.email',A.email,A.errs.email,busy)}
    ${pwField('aPw','auth.password','Senha',A.pw,A.showPw,{auto:'current-password',err:A.errs.pw,right:`<button type="button" class="btn link sm" data-auth="go:forgot" data-testid="auth.forgot-link">Esqueci minha senha</button>`})}
    ${busyBtn('auth.submit','Entrar','Entrando…',A.status)}
  </form>
  <p class="auth-foot">Acesso restrito a administradores. Funcionários usam os terminais da cozinha.</p>
  ${protoBox(`<dl class="proto-txt"><dt>Admin</dt><dd class="mono">${esc(SESSION.email)}</dd><dt>Sem permissão</dt><dd class="mono">${esc(FIXTURES.deniedAccount.email)}</dd><dt>Senha</dt><dd class="mono">${esc(LOGIN.password)}</dd></dl><button type="button" class="btn sec sm" data-auth="demo" data-testid="proto.fill-admin">Preencher como admin</button>`)}`;
}
function forgotHTML(){
  const busy=A.fStatus==='loading';
  return `<button type="button" class="btn link back" data-auth="go:login" data-testid="auth.back-to-login">${ic('cl',16)}Voltar para o login</button>
  <h1>Recuperar senha</h1><p class="sub">Informe o e-mail da sua conta de administrador. Enviaremos um link para você criar uma nova senha.</p>
  <form class="auth-form" data-form="forgot" novalidate>
    ${alertHTML(A.fAlert,'auth.forgot-alert')}
    ${emailField('aFEmail','auth.forgot-email',A.fEmail,A.fErr,busy)}
    ${busy?`<button type="submit" class="btn pri lg block" data-testid="auth.forgot-submit" disabled aria-busy="true">${ic('loader',18,'spin')}Enviando…</button>`:`<button type="submit" class="btn pri lg block" data-testid="auth.forgot-submit">Enviar link</button>`}
  </form>`;
}
function sentHTML(){
  return `<div class="auth-status" data-testid="auth.forgot-sent"><span class="ico-tile lg">${ic('mail',26)}</span>
  <h1>Verifique seu e-mail</h1>
  <p class="sub">Se existir uma conta de administrador com <b>${esc(A.fEmail)}</b>, enviamos um link para criar uma nova senha.</p>
  <p class="small">O link vale por tempo limitado e só pode ser usado uma vez. Não recebeu? Confira a caixa de spam ou envie de novo.</p>
  ${S.deps?`<div>${dep('Validade do link e intervalo de reenvio a definir (Supabase)')}</div>`:''}
  <div class="auth-acts"><button type="button" class="btn pri lg block" data-auth="go:login" data-testid="auth.back-to-login">Voltar para o login</button>
  <button type="button" class="btn sec lg block ${A.fStatus==='loading'?'loading':''}" data-auth="resend" data-testid="auth.resend">Enviar de novo</button></div>
  ${protoBox(`<p class="proto-txt">Simular o clique no link do e-mail:</p><div class="row" style="gap:8px"><button type="button" class="btn sec sm" data-auth="link:valid" data-testid="proto.open-reset-link">Link válido</button><button type="button" class="btn sec sm" data-auth="link:invalid" data-testid="proto.open-expired-link">Link expirado</button></div>`)}</div>`;
}
function resetHTML(){
  const busy=A.rStatus==='loading';
  return `<h1>Criar nova senha</h1><p class="sub">Escolha uma nova senha para a sua conta de administrador.</p>
  <form class="auth-form" data-form="reset" novalidate>
    ${alertHTML(A.rAlert,'auth.reset-alert')}
    ${pwField('rPw1','auth.new-password','Nova senha',A.r1,A.show1,{auto:'new-password',err:A.rErrs.p1,hint:'Mínimo de 8 caracteres.'})}
    ${pwField('rPw2','auth.confirm-password','Confirmar nova senha',A.r2,A.show2,{auto:'new-password',err:A.rErrs.p2,hint:'Digite a mesma senha.'})}
    ${S.deps?`<div>${dep('Política de senha a definir (mínimo provisório: 8)')}</div>`:''}
    ${busy?`<button type="submit" class="btn pri lg block" data-testid="auth.reset-submit" disabled aria-busy="true">${ic('loader',18,'spin')}Salvando…</button>`:`<button type="submit" class="btn pri lg block" data-testid="auth.reset-submit">Salvar nova senha</button>`}
  </form>`;
}
const invalidHTML=()=>`<div class="auth-status" data-testid="auth.reset-invalid"><span class="ico-tile lg err">${ic('xc',26)}</span>
  <h1>Link inválido ou expirado</h1><p class="sub">Este link de recuperação já foi usado ou passou do prazo. Solicite um novo para criar sua senha.</p>
  <div class="auth-acts"><button type="button" class="btn pri lg block" data-auth="go:forgot" data-testid="auth.request-new-link">Solicitar novo link</button>
  <button type="button" class="btn sec lg block" data-auth="go:login" data-testid="auth.back-to-login">Voltar para o login</button></div></div>`;
const doneHTML=()=>`<div class="auth-status" data-testid="auth.reset-done"><span class="ico-tile lg ok">${ic('check',26)}</span>
  <h1>Senha alterada</h1><p class="sub">Sua senha foi atualizada. Entre com a nova senha para acessar o painel.</p>
  <div class="auth-acts"><button type="button" class="btn pri lg block" data-auth="login-after-reset" data-testid="auth.go-to-login">Ir para o login</button></div></div>`;

function authHTML(){
  const body={login:loginHTML,forgot:forgotHTML,sent:sentHTML,reset:resetHTML,invalid:invalidHTML,done:doneHTML}[A.view]();
  return `<div class="auth" data-testid="auth.screen" data-view="${A.view}">
   <aside class="auth-brand" aria-hidden="true">
    <svg class="shelves" width="420" height="300" viewBox="0 0 360 260"><g fill="none" stroke="#fff" stroke-width="10"><path d="M10 80h340M10 170h340M10 250h340"/></g><g fill="#fff"><rect x="40" y="20" width="60" height="55" rx="8"/><rect x="115" y="35" width="45" height="40" rx="8"/><rect x="175" y="10" width="70" height="65" rx="8"/><rect x="60" y="110" width="80" height="55" rx="8"/><rect x="160" y="125" width="40" height="40" rx="8"/><rect x="215" y="100" width="65" height="65" rx="8"/><rect x="30" y="200" width="55" height="45" rx="8"/><rect x="100" y="190" width="90" height="55" rx="8"/></g></svg>
    <div class="auth-logo">${mark(40,'#fff','#135441')}<span>Jeito Gostoso<small>Estoque · Admin</small></span></div>
    <div><h2>Cozinha organizada, estoque sob controle.</h2><p>Painel administrativo para gerenciar funcionários e terminais do restaurante.</p></div>
   </aside>
   <main class="auth-main"><div class="auth-top">${mark(36)}<span>Jeito Gostoso<small>Estoque · Admin</small></span></div>
    <div class="auth-card">${body}</div></main></div>`;
}

/* ---------- comportamento ---------- */
const focusAuth=sel=>requestAnimationFrame(()=>dev.querySelector(sel)?.focus());
function authGo(view,keep){
  A.view=view;
  if(view==='forgot'){A.fStatus=null;A.fAlert=null;A.fErr='';if(!keep)A.fEmail=A.fEmail||A.email.trim()}
  if(view==='login'){A.status=null;A.alert=null;A.errs={};}
  if(view==='reset'){A.r1='';A.r2='';A.rErrs={};A.rAlert=null;A.rStatus=null;A.show1=A.show2=false}
  renderApp();focusAuth(view==='login'?'#aEmail':view==='forgot'?'#aFEmail':view==='reset'?'#rPw1':'.auth-card h1');
}
function submitLogin(hold){
  const email=A.email.trim();A.errs={};A.alert=null;A.notice=A.notice==='expired'?'expired':null;
  if(!email)A.errs.email='Informe seu e-mail.';else if(!EMAIL_RE.test(email))A.errs.email='Digite um e-mail válido, como nome@empresa.com.';
  if(!A.pw)A.errs.pw='Informe sua senha.';
  if(A.errs.email||A.errs.pw){renderApp();focusAuth(A.errs.email?'#aEmail':'#aPw');return}
  A.status='loading';A.notice=null;renderApp();if(hold)return;
  setTimeout(()=>{
    if(authFails()){A.status=null;A.alert='network';renderApp();focusAuth('[data-testid="auth.submit"]');return}
    if(S.sim==='authDown'){A.status=null;A.alert='unavailable';renderApp();return}
    const ok=A.pw===LOGIN.password,low=email.toLowerCase();
    if(!ok||(low!==SESSION.email&&low!==FIXTURES.deniedAccount.email)){A.status=null;A.alert='invalid';A.pw='';renderApp();focusAuth('#aPw');return}
    if(low===FIXTURES.deniedAccount.email){A.status=null;A.pw='';S.auth=true;S.sim='denied';sync();renderApp();return}
    A.status='success';renderApp();
    setTimeout(()=>{S.auth=true;S.page=S.next||'painel';S.next=null;A.status=null;A.pw='';A.showPw=false;renderApp();const c=dev.querySelector('#content');if(c)c.scrollTop=0;toast('ok',`Olá, ${SESSION.name.split(' ')[0]}`,'Você entrou no painel.')},600);
  },850);
}
function submitForgot(hold){
  const email=A.fEmail.trim();A.fAlert=null;
  A.fErr=!email?'Informe seu e-mail.':!EMAIL_RE.test(email)?'Digite um e-mail válido, como nome@empresa.com.':'';
  if(A.fErr){renderApp();focusAuth('#aFEmail');return}
  A.fStatus='loading';renderApp();if(hold)return;
  setTimeout(()=>{A.fStatus=null;if(authFails()){A.fAlert='network';renderApp();return}A.view='sent';renderApp();focusAuth('.auth-card h1')},850);
}
function submitReset(hold){
  A.rErrs={};A.rAlert=null;
  if(!A.r1)A.rErrs.p1='Informe a nova senha.';else if(A.r1.length<8)A.rErrs.p1='A senha precisa ter pelo menos 8 caracteres.';
  if(!A.r2)A.rErrs.p2='Confirme a nova senha.';else if(!A.rErrs.p1&&A.r1!==A.r2)A.rErrs.p2='As senhas não conferem. Digite a mesma senha nos dois campos.';
  if(A.rErrs.p1||A.rErrs.p2){renderApp();focusAuth(A.rErrs.p1?'#rPw1':'#rPw2');return}
  A.rStatus='loading';renderApp();if(hold)return;
  setTimeout(()=>{A.rStatus=null;if(authFails()){A.rAlert='network';renderApp();return}A.r1=A.r2='';A.view='done';renderApp();focusAuth('.auth-card h1')},850);
}
/* Encerra a sessão (logout, sessão expirada, conta sem permissão) e volta ao login. */
function signOut(notice,keepNext){
  if(!keepNext)S.next=null;S.auth=false;S.menu=false;S.drawer=false;S.newCode=null;closeModal();closeRM();
  Object.assign(A,{view:'login',pw:'',showPw:false,status:null,alert:null,errs:{},notice});
  if(notice!=='expired')A.email='';
  renderApp();focusAuth('#aEmail');
}
dev.addEventListener('click',e=>{
  const b=e.target.closest('[data-auth]');if(!b||!dev.querySelector('.auth')?.contains(b))return;
  const [k,v]=b.dataset.auth.split(':');
  if(k==='go'){if(v==='forgot')A.fEmail=A.email.trim()||A.fEmail;authGo(v)}
  else if(k==='toggle'){if(v==='aPw')A.showPw=!A.showPw;if(v==='rPw1')A.show1=!A.show1;if(v==='rPw2')A.show2=!A.show2;renderApp();focusAuth(`[data-auth="toggle:${v}"]`)}
  else if(k==='demo'){A.email=SESSION.email;A.pw=LOGIN.password;A.errs={};renderApp();focusAuth('[data-testid="auth.submit"]')}
  else if(k==='resend'){A.fStatus='loading';renderApp();setTimeout(()=>{A.fStatus=null;renderApp();if(authFails())toast('err','Não foi possível enviar','Verifique sua internet e tente de novo.');else toast('info','Pedido enviado','Se o e-mail estiver cadastrado, um novo link chega em instantes.')},850)}
  else if(k==='link'){authGo(v==='valid'?'reset':'invalid')}
  else if(k==='login-after-reset'){A.email='';A.notice='resetDone';authGo('login');A.notice='resetDone';renderApp();focusAuth('#aEmail')}
});
dev.addEventListener('input',e=>{const t=e.target;if(!dev.querySelector('.auth')?.contains(t))return;
  if(t.id==='aEmail')A.email=t.value;if(t.id==='aPw')A.pw=t.value;if(t.id==='aFEmail')A.fEmail=t.value;if(t.id==='rPw1')A.r1=t.value;if(t.id==='rPw2')A.r2=t.value});
dev.addEventListener('submit',e=>{const f=e.target.closest('[data-form]');if(!f)return;e.preventDefault();
  ({login:submitLogin,forgot:submitForgot,reset:submitReset})[f.dataset.form]()});
