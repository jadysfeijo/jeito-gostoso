/* ---------- T02 · Identificação do funcionário ----------
   Contratos (ver specifications/T02-identificacao.md):
   - Não existe endpoint para o terminal listar funcionários (OQ-20). O protótipo usa FIXTURES.
   - Só quem tem o perfil "operator" pode autorizar (terminal-confirmation.service: roles.includes('operator')).
   - A seleção NÃO autoriza nada: a autorização acontece só na T03, com PIN validado pelo backend.
   Elegíveis exibidos: funcionários ATIVOS com perfil Operador. Inativos nunca aparecem no terminal. */
const T2={q:'',sel:null,notice:null};
/* Vínculo de código (T05): lista quem pode usar o terminal; a autorização (gestor ou admin) é do backend. */
const t2Link=()=>T.op?.type==='link';
/* Operações de estoque (Módulo 3): mesma lista do vínculo; quem pode autorizar é decidido pelo backend (OQ-M3-01). */
const t2Stock=()=>!!(T.op&&typeof TOPS!=='undefined'&&TOPS[T.op.type]);
const t2Eligible=()=>EMP.filter(e=>e.active&&(t2Link()||t2Stock()?e.roles.some(r=>['operator','stock_manager','administrator'].includes(r)):e.roles.includes('operator'))).sort((a,b)=>a.n.localeCompare(b.n,'pt-BR'));
const t2Status=()=>T.sim==='loadingList'?'loading':T.sim==='offline'?'network':T.sim==='listError'?'error':T.sim==='noEmployees'?'empty':'ok';
const t2Sel=()=>t2Eligible().find(e=>e.id===T2.sel)||null;

function t02HTML(){
  const st=t2Status();
  const head=`<div class="t2-head"><button type="button" class="tlink" data-t="t2back" data-testid="t02.back">${ic('cl',20)}Voltar</button>${t2Stock()?`<h1>${TOPS[T.op.type].title()}</h1><p class="tlead">${TOPS[T.op.type].lead()}</p>`:t2Link()?'<h1>Quem vai autorizar?</h1><p class="tlead">Só gestor de estoque ou administrador pode vincular código. O PIN será pedido na próxima etapa.</p>':'<h1>Quem vai operar?</h1><p class="tlead">Toque no seu nome. O PIN será pedido na próxima etapa.</p>'}</div>`;
  if(st==='loading')return `<section class="t2-wrap" data-testid="t02.screen" data-state="loading">${head}
    <div class="t2-grid" data-testid="t02.loading" aria-busy="true">${Array.from({length:8},()=>'<div class="temp tskel" aria-hidden="true"><span class="sk-c"></span><span class="sk-l"></span></div>').join('')}</div><span class="sr" role="status">Carregando funcionários…</span></section>`;
  if(st==='network'||st==='error'){const net=st==='network';
    return `<section class="t2-wrap" data-testid="t02.screen" data-state="${st}">${head}
    <div class="talert ${net?'warn':'err'}" role="alert" data-testid="t02.error" data-kind="${net?'network':'unavailable'}">${ic(net?'wifiOff':'xc',24)}<div><b>${net?'Sem conexão com o servidor':'Não foi possível carregar os funcionários'}</b><span>${net?'Verifique a internet do dispositivo e tente de novo.':'Tente de novo em instantes. Se continuar, avise o administrador.'}</span></div></div>
    <div class="tacts narrow"><button type="button" class="tbtn p" data-t="t2retry" data-testid="t02.retry">${ic('refresh',22)}Tentar de novo</button></div></section>`}
  if(st==='empty')return `<section class="t2-wrap center" data-testid="t02.screen" data-state="empty"><div class="tempty" data-testid="t02.empty">
    <span class="tico">${ic('users',34)}</span><h1>Nenhum funcionário disponível</h1>
    <p class="tlead">Ainda não há funcionários ativos com perfil Operador para este terminal. Peça ao administrador para cadastrar ou ativar quem vai operar.</p></div>${t2Proto()}</section>`;
  const all=t2Eligible(),q=norm(T2.q.trim()),list=q?all.filter(e=>norm(e.n).includes(q)):all,showSearch=all.length>6;
  const notice=T2.notice?all.find(e=>e.id===T2.notice):null;
  return `<section class="t2-wrap" data-testid="t02.screen" data-state="ok">${head}
    ${showSearch?`<div class="tsearch" role="search"><label for="t2q" class="sr">Buscar funcionário pelo nome</label>${ic('search',22,'lead')}
      <input id="t2q" type="search" data-testid="t02.search" placeholder="Buscar pelo nome" autocomplete="off" autocapitalize="off" spellcheck="false" value="${esc(T2.q)}">
      ${T2.q?`<button type="button" class="tclear" data-t="t2clear" data-testid="t02.clear-search" aria-label="Limpar busca">${ic('x',22)}</button>`:''}</div>`:''}
    ${notice?`<div class="talert warn" role="alert" data-testid="t02.notice" data-id="${notice.id}">${ic('lock',24)}<div><b>${esc(notice.n)} ainda não tem PIN</b><span>Sem PIN não é possível confirmar operações. Fale com o administrador.</span></div></div>`:''}
    ${list.length?`<div class="t2-grid" data-testid="t02.list" role="group" aria-label="Funcionários">${list.map(e=>t2Tile(e)).join('')}</div>`
      :`<div class="tempty small" data-testid="t02.no-results"><p class="tlead">Ninguém encontrado com “${esc(T2.q.trim())}”.</p><p class="thelp">Se você não aparece na lista, peça ao administrador para verificar seu cadastro.</p><button type="button" class="tbtn s" data-t="t2clear" data-testid="t02.clear-search">Limpar busca</button></div>`}
    ${t2Proto()}
  </section>`;
}
function t2Tile(e){
  const sel=T2.sel===e.id,noPin=!e.pin;
  return `<button type="button" class="temp ${sel?'on':''}" data-t="t2pick:${e.id}" data-testid="t02.employee" data-id="${e.id}" data-pin="${e.pin}" aria-pressed="${sel}" ${noPin?'aria-disabled="true" aria-describedby="t2np'+e.id+'"':''}>
    <span class="av ${avc(e.id)}" aria-hidden="true">${ini(e.n)}</span><b>${esc(e.n)}</b>
    ${noPin?`<small id="t2np${e.id}">${ic('lock',16)}Sem PIN</small>`:sel?`<small class="ok">${ic('check',16)}Selecionado</small>`:'<small>&nbsp;</small>'}
    ${sel?`<span class="tchk" aria-hidden="true">${ic('check',18)}</span>`:''}</button>`;
}
const t2Proto=()=>tProto(`<span class="tproto-txt">Este dispositivo já está ativado como <b>${esc(tTerm()?.n||'')}</b>.</span><span class="tproto-row"><button type="button" class="btn sec sm" data-t="reset" data-testid="proto.reset-terminal">Desativar (simulado)</button></span>`);
function t02Bottom(){
  if(t2Status()!=='ok')return '';
  const e=t2Sel();
  return `<div class="tbottom" data-testid="t02.selected-bar">
    <div class="who" aria-live="polite">${e?`<span class="av ${avc(e.id)}" aria-hidden="true">${ini(e.n)}</span><span><small>${t2Stock()?TOPS[T.op.type].bar():t2Link()?'Vai autorizar':'Vai operar'}</small><b data-testid="t02.selected-name">${esc(e.n)}</b></span>`:`<span class="tmuted">Nenhum funcionário selecionado</span>`}</div>
    <button type="button" class="tbtn p" data-t="t2continue" data-testid="t02.continue" ${e?'':'disabled'}>Continuar${ic('arrow',22)}</button>
  </div>`;
}
/* comportamento */
function t2Click(k,v){
  if(k==='t2pick'){const e=t2Eligible().find(x=>x.id===+v);if(!e)return true;
    if(!e.pin){T2.notice=e.id;T2.sel=null;renderTerminal();tFocus('[data-testid="t02.notice"]');return true}
    T2.notice=null;T2.sel=T2.sel===e.id?null:e.id;renderTerminal();tFocus(`[data-testid="t02.employee"][data-id="${e.id}"]`);return true}
  if(k==='t2back'){Object.assign(T2,{q:'',sel:null,notice:null});if(t2Stock()){TOPS[T.op.type].onExit();return true}if(t2Link()){T.op=null;T.screen='t05';T5.step='review';renderTerminal();tFocus('.t5 h1')}else{T.screen='t04';t4Reset('home');renderTerminal();tFocus('.t4 h1')}return true}
  if(k==='t2clear'){T2.q='';renderTerminal();tFocus('#t2q');return true}
  if(k==='t2retry'){T.sim='loadingList';renderTerminal();setTimeout(()=>{T.sim='normal';document.getElementById('tsimSel').value='normal';renderTerminal();tFocus('.t2-head h1')},900);return true}
  if(k==='t2continue'){if(!t2Sel())return true;t3Reset();T.screen='t03';renderTerminal();tFocus('.t3 h1');return true}
  return false;
}
document.getElementById('device').addEventListener('input',e=>{if(document.body.dataset.view!=='terminal'||e.target.id!=='t2q')return;
  T2.q=e.target.value;const pos=e.target.selectionStart;renderTerminal();const i=document.getElementById('t2q');if(i){i.focus();i.setSelectionRange(pos,pos)}});

/* Estados determinísticos para captura (JG.run('t02:<estado>')). */
function t02State(st){
  Object.assign(T,{activated:true,terminalKey:TA.terminalKey,screen:'t02',alert:null,op:null});
  Object.assign(T2,{q:'',sel:null,notice:null});
  const sim=v=>{T.sim=v;document.getElementById('tsimSel').value=v};
  const M={
    'default':()=>sim('normal'),
    'selected':()=>{sim('normal');T2.sel=6},
    'no-pin-notice':()=>{sim('normal');T2.notice=3},
    'search':()=>{sim('normal');T2.q='ma';T2.sel=6},
    'search-empty':()=>{sim('normal');T2.q='Joana'},
    'loading':()=>sim('loadingList'),
    'load-error':()=>sim('listError'),
    'offline':()=>sim('offline'),
    'empty':()=>sim('noEmployees'),
  };
  if(!M[st])throw new Error('JG: estado de T02 desconhecido '+st);
  M[st]();renderTerminal();
}
