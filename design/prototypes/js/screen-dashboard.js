/* ---------- Painel ---------- */
function dashHTML(){
 const empty=S.sim==='empty';
 const E=DB(),T=TDB();
 const act=E.filter(e=>e.active),inact=E.length-act.length,noPin=act.filter(e=>!e.pin),noRole=act.filter(e=>!e.roles.length);
 const tA=T.filter(t=>t.st==='ativo').length,tP=T.filter(t=>t.st==='pendente'),tR=T.filter(t=>t.st==='revogado').length;
 const head=`<div class="ph"><div><h1>Painel</h1><p>${SESSION.greeting}, ${esc(SESSION.name.split(' ')[0])}. Gerencie quem acessa o sistema e os terminais do restaurante.</p></div>${E.length&&S.sim==='normal'?'<span class="fict">'+ic('info',14)+'Dados fictícios</span>':''}</div>`;
 if(S.sim==='loadingPage')return head+`<div class="g-top">${skCard()}${skCard()}</div><div class="g-mid">${skRows(3)}${skRows(4)}</div>`;
 if(S.sim==='listError')return head+errCard('Não foi possível carregar o painel');
 /* Região reservada: indicadores de estoque, validade e movimentações (módulos futuros).
    Entra aqui, entre o cabeçalho e os atalhos, só quando houver fonte de dados real. */
 const indicadores='';
 const empCard=`<div class="card int short" data-testid="dash.card-employees"><div class="hd"><span class="ico-tile">${ic('users',22)}</span><div><h2>Funcionários</h2><p>Pessoas autorizadas a operar o sistema, com perfis e PIN.</p></div></div>
   <div class="foot">${E.length?`<div class="row" style="gap:8px"><span class="badge b-ok"><span class="dot"></span>${pl(act.length,'ativo','ativos')}</span>${inact?`<span class="badge b-off"><span class="dot"></span>${pl(inact,'inativo','inativos')}</span>`:''}</div>`:`<p style="font-size:13.5px">Nenhum funcionário cadastrado ainda.</p>`}
   <div class="acts">${E.length?`<button type="button" class="btn sec sm" data-nav="funcionarios">Ver funcionários ${ic('arrow',16)}</button>`:''}<button type="button" class="btn ${E.length?'ghost':'pri'} sm" data-act="newEmp" ${noPerm()?'disabled':''}>${ic('userPlus',16)}Novo funcionário</button></div></div></div>`;
 const trmCard=`<div class="card int short" data-testid="dash.card-terminals"><div class="hd"><span class="ico-tile">${ic('tablet',22)}</span><div><h2>Terminais</h2><p>Dispositivos compartilhados usados na cozinha e no estoque.</p></div></div>
   <div class="foot">${T.length?`<div class="row" style="gap:8px"><span class="badge b-ok"><span class="dot"></span>${pl(tA,'ativo','ativos')}</span>${tR?`<span class="badge b-err">${ic('xc',13)}${pl(tR,'revogado','revogados')}</span>`:''}</div>`:`<p style="font-size:13.5px">Nenhum terminal cadastrado ainda.</p>`}
   <div class="acts">${T.length?`<button type="button" class="btn sec sm" data-nav="terminais">Ver terminais ${ic('arrow',16)}</button>`:''}<button type="button" class="btn ${T.length?'ghost':'pri'} sm" data-act="newTrm" ${noPerm()?'disabled':''}>${ic('plus',16)}Novo terminal</button></div></div></div>`;
 let pend;
 if(!E.length&&!T.length){
  pend=`<div class="card" data-testid="dash.first-steps"><div class="card-h"><h3>Primeiros passos</h3></div><ul class="pend">
   ${[['Cadastre os funcionários','Só o nome é obrigatório.','Novo funcionário','data-act="newEmp"'],['Atribua perfis e configure o PIN','Feito na página de cada funcionário.','',''],['Cadastre e ative um terminal','Use o código de ativação no dispositivo da cozinha.','Novo terminal','data-act="newTrm"']].map(([t,d,b,a],n)=>`<li><span class="pi info">${n+1}</span><div class="tx"><b>${t}</b><span>${d}</span></div>${b?`<button type="button" class="btn sec sm" ${a}>${b}</button>`:''}</li>`).join('')}</ul></div>`;
 }else{
  // cada item conta ocorrências (pessoas/terminais), não categorias
  const items=[];
  if(noPin.length)items.push({kind:'employee-without-pin',t:'warn',n:noPin.length,h:`${noPin.length===1?'Funcionário ativo':'Funcionários ativos'} sem PIN`,d:`${names(noPin)}. Sem PIN não é possível confirmar operações no terminal.`,b:'Configurar PIN',a:'data-filter="nopin"'});
  if(noRole.length)items.push({kind:'employee-without-role',t:'warn',n:noRole.length,h:`${noRole.length===1?'Funcionário ativo':'Funcionários ativos'} sem perfil`,d:`${names(noRole)} ainda não ${noRole.length===1?'tem':'têm'} papel atribuído.`,b:'Definir perfil',a:'data-filter="norole"'});
  if(tP.length)items.push({kind:'terminal-pending-activation',t:'info',n:tP.length,h:`${tP.length===1?'Terminal aguardando':'Terminais aguardando'} ativação`,d:`${tP.map(t=>'“'+t.n+'”').join(', ')}. Use o código de ativação no dispositivo.`,b:'Ver instruções',a:tP.length===1?`data-trm="${tP[0].k}" data-sec="ativ"`:'data-tfilter="pendente"'});
  const total=items.reduce((s,i)=>s+i.n,0);
  pend=`<div class="card" data-testid="dash.pending"><div class="card-h"><h3>Pendências de configuração</h3>${total?`<span class="badge b-warn" data-testid="dash.pending-total" data-value="${total}" aria-label="${pl(total,'ocorrência','ocorrências')} no total">${pl(total,'ocorrência','ocorrências')}</span>`:''}</div>
   ${items.length?`<ul class="pend">${items.map(i=>`<li data-testid="dash.pending-item" data-kind="${i.kind}" data-count="${i.n}"><span class="pi ${i.t}" aria-label="${pl(i.n,'ocorrência','ocorrências')}">${i.n}</span><div class="tx"><b>${i.h}</b><span>${esc(i.d)}</span></div><button type="button" class="btn sec sm" data-testid="dash.pending-action" ${i.a}>${i.b}</button></li>`).join('')}</ul>`
   :`<div class="empty" style="padding:28px 20px"><span class="ico-tile" style="background:var(--ok-bg);color:var(--ok)">${ic('check',24)}</span><h3>Nada pendente</h3><p>Todos os funcionários ativos têm perfil e PIN, e não há terminais aguardando ativação.</p></div>`}</div>`;
 }
 const tl=`<div class="card" data-testid="dash.terminal-status"><div class="card-h"><h3>Status dos terminais</h3>${T.length?`<button type="button" class="btn link" data-nav="terminais">Gerenciar</button>`:''}</div>${T.length?`<ul class="tlist">${T.map(t=>`<li><span class="nm"><button type="button" class="nmbtn" data-trm="${t.k}">${esc(t.n)}</button><small class="mono" style="color:var(--text-3)">${t.id}</small></span>${tB(t.st)}</li>`).join('')}</ul>`:`<div class="empty" style="padding:28px 16px"><p>Os terminais cadastrados aparecem aqui.</p></div>`}</div>`;
 return head+indicadores+`<div class="g-top">${empCard}${trmCard}</div><div class="g-mid">${pend}${tl}</div>`;
}
