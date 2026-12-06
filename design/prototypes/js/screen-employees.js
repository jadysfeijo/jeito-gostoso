/* ---------- Funcionários: listagem (A03) ---------- */
function filtered(){
 const q=norm(F.q.trim());
 return DB().filter(e=>(!q||norm(e.n).includes(q))&&(F.st==='todos'||(F.st==='ativos')===e.active)&&(F.role==='todos'||(F.role==='sem'?!e.roles.length:e.roles.includes(F.role)))&&(F.pin==='todos'||(F.pin==='com')===e.pin))
  .sort((a,b)=>F.asc?a.n.localeCompare(b.n,'pt-BR'):b.n.localeCompare(a.n,'pt-BR'));
}
const SEL_TID={fst:'emp-list.filter-status',frole:'emp-list.filter-role',fpin:'emp-list.filter-pin',tst:'trm-list.filter-status'};
const selF=(id,lab,val,opts)=>`<div class="field"><label for="${id}">${lab}</label><select class="inp" id="${id}" data-testid="${SEL_TID[id]||id}">${opts.map(([v,t])=>`<option value="${v}" ${v===val?'selected':''}>${t}</option>`).join('')}</select></div>`;
function listHTML(){
 const E=DB();
 const head=`<div class="ph"><div><h1>Funcionários</h1><p>Pessoas autorizadas a operar o sistema. ${dep('Listagem depende de API a confirmar')}</p></div><div class="acts"><button type="button" class="btn pri" data-act="newEmp" data-testid="emp-list.new" ${noPerm()?'disabled':''}>${ic('userPlus',18)}Novo funcionário</button></div></div>`;
 const permA=noPerm()?`<div class="alert al-info" data-testid="state.read-only">${ic('lock',20)}<div><b>Somente consulta</b>Seu perfil não permite alterar funcionários. Fale com um administrador.</div></div>`:'';
 if(S.sim==='listError')return head+errCard('Não foi possível carregar os funcionários');
 const tb=`<div class="toolbar" role="search" aria-label="Filtrar funcionários"><div class="field q"><label for="fq">Buscar</label><div class="ctrl">${ic('search',18,'lead')}<input class="inp" id="fq" data-testid="emp-list.search" type="search" placeholder="Nome do funcionário" value="${esc(F.q)}" autocomplete="off"></div></div>${selF('fst','Status',F.st,[['todos','Todos'],['ativos','Ativos'],['inativos','Inativos']])}${selF('frole','Perfil',F.role,[['todos','Todos'],...Object.entries(ROLES),['sem','Sem perfil']])}${selF('fpin','PIN',F.pin,[['todos','Todos'],['com','Configurado'],['sem','Sem PIN']])}</div>`;
 if(S.sim==='loadingPage')return head+skRows(6);
 if(!E.length)return head+permA+`<div class="card" data-testid="emp-list.empty"><div class="empty"><span class="ico-tile">${ic('users',26)}</span><h3>Nenhum funcionário cadastrado</h3><p>Cadastre quem vai operar o sistema. Depois você atribui perfis e configura o PIN.</p><button type="button" class="btn pri" data-act="newEmp" ${noPerm()?'disabled':''}>${ic('userPlus',18)}Novo funcionário</button></div></div>`;
 return head+permA+tb+`<div id="empRes" style="display:flex;flex-direction:column;gap:16px">${resHTML()}</div>`;
}
function resHTML(){
 const L=filtered(),tot=DB().length,pages=Math.max(1,Math.ceil(L.length/PER));if(F.pg>pages)F.pg=pages;
 const sl=L.slice((F.pg-1)*PER,F.pg*PER),any=F.q.trim()||F.st!=='todos'||F.role!=='todos'||F.pin!=='todos';
 const bar=`<div class="resbar"><span aria-live="polite" data-testid="emp-list.count">${any?`${pl(L.length,'resultado','resultados')} de ${tot}`:pl(tot,'funcionário','funcionários')}</span>${any?`<button type="button" class="btn ghost sm" data-act="clearF" data-testid="emp-list.clear-filters">${ic('x',14)}Limpar filtros</button>`:''}</div>`;
 if(!L.length)return bar+`<div class="card" data-testid="emp-list.no-results"><div class="empty"><span class="ico-tile">${ic('search',26)}</span><h3>Nenhum funcionário encontrado</h3><p>${F.q.trim()?`Nada corresponde a “${esc(F.q.trim())}” com os filtros atuais.`:'Nenhum funcionário com esses filtros.'}</p><button type="button" class="btn sec" data-act="clearF">Limpar filtros</button></div></div>`;
 const rmB=e=>`<button type="button" class="btn ghost sm icon" data-rm="${e.id}" data-testid="emp-list.row-actions" aria-haspopup="menu" aria-expanded="false" aria-label="Ações para ${esc(e.n)}">${ic('more',16)}</button>`;
 const rl=e=>e.roles.length?e.roles.map(roleB).join(''):'<span class="badge b-role nr">Sem perfil</span>';
 const you=e=>e.id===ME?'<span class="badge b-role">Você</span>':'';
 const table=`<div class="tblwrap only-wide" data-testid="emp-list.table"><table class="tbl"><thead><tr><th><button type="button" class="sort" data-act="sort" aria-label="Ordenar por nome, ordem ${F.asc?'crescente':'decrescente'}">Nome ${ic('sort',14)}</button></th><th>Status</th><th>Perfis</th><th>PIN</th><th><span class="sr">Ações</span></th></tr></thead><tbody>
  ${sl.map(e=>`<tr class="${e.active?'':'off'}" data-testid="emp-list.row" data-id="${e.id}"><td><span class="person"><span class="av ${avc(e.id)}">${ini(e.n)}</span><button type="button" class="nmbtn" data-emp="${e.id}">${esc(e.n)}</button>${you(e)}</span></td><td>${stB(e.active)}</td><td><div class="row" style="gap:6px">${rl(e)}</div></td><td>${pinB(e.pin)}</td><td style="text-align:right">${rmB(e)}</td></tr>`).join('')}</tbody></table></div>`;
 const cards=`<div class="mcards only-narrow" data-testid="emp-list.cards">${sl.map(e=>`<div class="mcard" data-testid="emp-list.card" data-id="${e.id}"><div class="top"><span class="person"><span class="av ${avc(e.id)}">${ini(e.n)}</span><button type="button" class="nmbtn" data-emp="${e.id}">${esc(e.n)}</button>${you(e)}</span>${rmB(e)}</div><div class="meta">${stB(e.active)}${pinB(e.pin)}${rl(e)}</div></div>`).join('')}</div>`;
 const pag=pages>1?`<div class="pg" data-testid="emp-list.pagination"><span>Mostrando ${(F.pg-1)*PER+1}–${Math.min(F.pg*PER,L.length)} de ${L.length}</span><nav aria-label="Paginação"><button type="button" data-p="${F.pg-1}" ${F.pg===1?'disabled':''} aria-label="Página anterior">${ic('cl',16)}</button>${Array.from({length:pages},(_,i)=>`<button type="button" data-p="${i+1}" ${i+1===F.pg?'aria-current="page"':''}>${i+1}</button>`).join('')}<button type="button" data-p="${F.pg+1}" ${F.pg===pages?'disabled':''} aria-label="Próxima página">${ic('cr',16)}</button></nav></div>`:'';
 return bar+table+cards+pag;
}
function refreshRes(){const r=document.getElementById('empRes');if(r)r.innerHTML=resHTML()}

/* menu de ações por linha */
function openRM(btn,id){
 const was=dev.querySelector('.rmenu');closeRM();if(was&&+was.dataset.id===id)return;
 const e=DB().find(x=>x.id===id),np=noPerm();if(!e)return;
 const m=document.createElement('div');m.className='rmenu';m.dataset.id=id;m.setAttribute('role','menu');m.setAttribute('aria-label',`Ações para ${e.n}`);
 m.innerHTML=`<button type="button" role="menuitem" data-testid="row-menu.details" data-emp="${id}">${ic('users',16)}Ver detalhes</button>
  <button type="button" role="menuitem" data-testid="row-menu.permissions" data-act="perm" data-id="${id}" ${np?'disabled':''}>${ic('shield',16)}Gerenciar perfis</button>
  <button type="button" role="menuitem" data-testid="row-menu.pin" data-act="pin" data-id="${id}" ${np?'disabled':''}>${ic('key',16)}${e.pin?'Substituir PIN':'Configurar PIN'}</button><hr>
  ${e.active?`<button type="button" role="menuitem" class="dz" data-testid="row-menu.deactivate" data-act="deact" data-id="${id}" ${np?'disabled':''}>${ic('userX',16)}Desativar</button>`:`<button type="button" role="menuitem" data-testid="row-menu.reactivate" data-act="react" data-id="${id}" ${np?'disabled':''}>${ic('refresh',16)}Reativar</button>`}`;
 placeMenu(m,btn);
}
function placeMenu(m,btn){
 dev.appendChild(m);
 const r=btn.getBoundingClientRect(),d=dev.getBoundingClientRect();
 let top=r.bottom-d.top-dev.clientTop+4;if(top+m.offsetHeight>dev.clientHeight-8)top=r.top-d.top-dev.clientTop-m.offsetHeight-4;
 m.style.top=Math.max(8,top)+'px';m.style.left=Math.max(8,r.right-d.left-dev.clientLeft-m.offsetWidth)+'px';
 btn.setAttribute('aria-expanded','true');m._from=btn;m.querySelector('button:not([disabled])')?.focus({preventScroll:true});
}
function closeRM(){dev.querySelectorAll('.rmenu').forEach(x=>x.remove());dev.querySelectorAll('[aria-expanded=true][data-rm],[aria-expanded=true][data-rt]').forEach(b=>b.setAttribute('aria-expanded','false'))}

/* ---------- Funcionário: detalhe, permissões e PIN (A04–A06) ---------- */
function detailHTML(){
 const e=cur();
 if(S.sim==='loadingPage')return `<div class="dh"><div class="sk" style="width:56px;height:56px;border-radius:50%"></div><div style="flex:1;display:flex;flex-direction:column;gap:8px"><div class="sk" style="height:20px;width:220px"></div><div class="sk" style="height:14px;width:160px"></div></div></div><div class="g-det">${skRows(3)}${skRows(2)}</div>`;
 if(S.sim==='listError')return errCard('Não foi possível carregar o funcionário');
 if(!e)return `<div class="card"><div class="empty"><h3>Funcionário não encontrado</h3><button type="button" class="btn sec" data-nav="funcionarios">Voltar à lista</button></div></div>`;
 const np=noPerm();
 let alerts='';
 if(S.created===e.id){const r=e.roles.length>0,p=e.pin,done=r&&p;
  alerts+=`<div class="alert ${done?'al-ok':'al-info'}" role="status">${ic(done?'ok':'info',20)}<div><b>${done?'Cadastro completo':'Funcionário criado. Faltam dois passos'}</b><ul class="steps" data-testid="emp-detail.checklist">${[['Cadastro',1],['Perfil atribuído',r],['PIN configurado',p]].map(([t,ok])=>`<li class="${ok?'ok':''}">${ok?ic('check',16):'<span class="ring" aria-hidden="true"></span>'}${t}<span class="sr">${ok?' (feito)':' (pendente)'}</span></li>`).join('')}</ul></div>${done?`<div class="acts"><button type="button" class="btn sec sm" data-nav="funcionarios">Voltar à lista</button></div>`:''}</div>`}
 if(!e.active)alerts+=`<div class="alert al-warn" data-testid="emp-detail.inactive-alert">${ic('alert',20)}<div><b>Funcionário inativo</b>Não consegue operar os terminais até ser reativado.</div></div>`;
 if(np)alerts+=`<div class="alert al-info" data-testid="state.read-only">${ic('lock',20)}<div><b>Somente consulta</b>Seu perfil não permite alterar este funcionário.</div></div>`;
 const roles=Object.keys(ROLES).map(r=>{const busy=S.busyRole===r,on=busy?S.pendVal:e.roles.includes(r),err=S.errRole===r;
  return `<div class="role ${on?'on':''}"><div><h4>${ROLES[r]} <span class="mono" style="font-size:11.5px;color:var(--text-3);font-weight:500">${r}</span></h4><p>${RDESC[r]}</p>${err?`<div class="errmsg" id="re-${r}" style="margin-top:6px">${ic('alert',15)}Não foi possível salvar. Tente de novo.</div>`:''}</div><span class="st">${busy?'Salvando…':on?'Concedido':'Não concedido'}</span><label class="sw ${busy?'busy':''}"><input type="checkbox" role="switch" data-role="${r}" data-testid="emp-detail.role.${r}" ${on?'checked':''} ${busy||np?'disabled':''} aria-label="${ROLES[r]}" ${err?`aria-describedby="re-${r}"`:''}></label></div>`}).join('');
 return `<button type="button" class="btn link back" data-nav="funcionarios">${ic('cl',16)}Funcionários</button>
 <div class="dh"><span class="av ${avc(e.id)}">${ini(e.n)}</span><div><h1 data-testid="emp-detail.name">${esc(e.n)}</h1><div class="meta" data-testid="emp-detail.badges">${stB(e.active)}${pinB(e.pin)}${e.id===ME?'<span class="badge b-role">Você</span>':''}</div></div>
  <div class="acts">${e.active?`<button type="button" class="btn dan-o" data-testid="emp-detail.deactivate" data-act="deact" data-id="${e.id}" ${np?'disabled':''}>${ic('userX',18)}Desativar</button>`:`<button type="button" class="btn sec ${S.busyAct===e.id?'loading':''}" data-act="react" data-testid="emp-detail.reactivate" data-id="${e.id}" ${np?'disabled':''}>${ic('refresh',18)}Reativar</button>`}</div></div>
 ${alerts}
 <div class="g-det">
  <div class="card" id="perm" data-testid="emp-detail.permissions"><div class="card-h"><div><h3>Permissões</h3><div class="sub2">Conceda ou revogue cada perfil. A alteração é salva na hora.</div></div></div><div class="card-b">${roles}${S.deps?`<div style="margin-top:14px">${dep('Funções de cada perfil e acumulação a validar')}</div>`:''}</div></div>
  <div class="vstack">
   <div class="card" data-testid="emp-detail.pin-card"><div class="card-h"><h3>PIN</h3>${pinB(e.pin)}</div><div class="card-b"><div class="pinrow"><span class="ico-tile">${ic('key',22)}</span><p style="font-size:14px;color:var(--text-2)">${e.pin?'Já existe um PIN configurado. Por segurança, ele nunca é exibido; você pode substituí-lo.':'Sem PIN, este funcionário não consegue confirmar operações no terminal.'}</p></div>
    <button type="button" class="btn ${e.pin?'sec':'pri'}" style="margin-top:16px;width:100%" data-testid="emp-detail.pin-action" data-act="pin" data-id="${e.id}" ${np?'disabled':''}>${ic('key',18)}${e.pin?'Substituir PIN':'Configurar PIN'}</button>
    ${S.deps?`<div style="margin-top:12px">${dep('Tamanho, tentativas e bloqueio a definir')}</div>`:''}</div></div>
   <div class="card"><div class="card-h"><h3>Dados</h3><button type="button" class="btn ghost sm" data-testid="emp-detail.edit-name" disabled title="Edição ainda não disponível">${ic('edit',16)}Editar nome</button></div><div class="card-b"><dl class="kv"><dt>Nome</dt><dd>${esc(e.n)}</dd><dt>Status</dt><dd>${e.active?'Ativo':'Inativo'}</dd><dt>Identificador</dt><dd class="mono">emp_${String(e.id).padStart(4,'0')}</dd></dl>${S.deps?`<div style="margin-top:14px">${dep('Edição de nome depende de endpoint')}</div>`:''}</div></div>
  </div>
 </div>`;
}

/* ---------- Ações ---------- */
const fieldMsg=(inp,id,msg,def)=>{inp.setAttribute('aria-invalid',!!msg);const el=document.getElementById(id);el.className=msg?'errmsg':'hint';el.innerHTML=msg?ic('alert',15)+esc(msg):def};
const focusSel=s=>requestAnimationFrame(()=>dev.querySelector(s)?.focus());
function goEmp(id,sec){S.page='funcDet';S.empId=id;S.errRole=null;if(S.created!==id)S.created=null;renderApp();const c=dev.querySelector('#content');if(c)c.scrollTop=0;if(sec)requestAnimationFrame(()=>dev.querySelector('#'+sec)?.scrollIntoView({block:'start'}));focusSel(sec?'[data-role]:not([disabled])':'.dh h1')}
function newEmp(){
 const def='Como vai aparecer no terminal.';
 modal({icon:'userPlus',tone:'info',title:'Novo funcionário',text:'Só o nome é necessário agora. Perfis e PIN vêm na tela seguinte.',ok:'Criar funcionário',
  body:`<div class="field"><label for="nName">Nome <span class="req" aria-hidden="true">*</span></label><input class="inp" id="nName" data-testid="emp-new.name" autocomplete="off" aria-required="true" aria-describedby="nNameM"><div id="nNameM" class="hint">${def}</div></div>${S.deps?`<div style="margin-top:12px">${dep('Outros campos e status inicial a definir')}</div>`:''}`,
  onSubmit:c=>{const i=document.getElementById('nName'),v=i.value.trim().replace(/\s+/g,' ');fieldMsg(i,'nNameM',v?'':'Informe o nome do funcionário.',def);if(!v){i.focus();return}
   c.error('');c.busy(true);
   save(()=>{const id=Math.max(0,...EMP.map(x=>x.id),...EMPTY.map(x=>x.id))+1;DB().push({id,n:v,roles:[],active:true,pin:false});c.close();S.created=id;goEmp(id);toast('ok','Funcionário criado',`${v} foi cadastrado.`)},
        ()=>{c.busy(false);c.error('Não foi possível criar o funcionário. Verifique a conexão e tente de novo.');i.focus()})}});
}
function pinModal(e){
 const rep=e.pin,d1='De 4 a 6 números.',d2='Digite o mesmo PIN.';
 const fld=(id,lab,h)=>`<div class="field" style="margin-top:${id==='p2'?14:0}px"><label for="${id}">${lab} <span class="req" aria-hidden="true">*</span></label><div class="ctrl"><input class="inp mono has-act" id="${id}" data-testid="${id==='p1'?'pin.new':'pin.confirm'}" type="password" inputmode="numeric" autocomplete="new-password" maxlength="6" aria-required="true" aria-describedby="${id}m"><button type="button" class="act" data-show="${id}" aria-label="Mostrar PIN">${ic('eye',18)}</button></div><div class="hint" id="${id}m">${h}</div></div>`;
 modal({icon:'key',tone:'info',title:`${rep?'Substituir':'Configurar'} PIN de ${esc(e.n)}`,text:rep?'O PIN atual deixa de valer assim que o novo for salvo.':'O PIN confirma operações sensíveis no terminal.',ok:'Salvar PIN',
  body:fld('p1','Novo PIN',d1)+fld('p2','Confirmar PIN',d2)+(S.deps?`<div style="margin-top:12px">${dep('Tamanho do PIN provisório (4 a 6)')}</div>`:''),
  onOpen:L=>{L.querySelectorAll('[data-show]').forEach(b=>b.onclick=()=>{const i=L.querySelector('#'+b.dataset.show),s=i.type==='password';i.type=s?'text':'password';b.innerHTML=ic(s?'eyeOff':'eye',18);b.setAttribute('aria-label',s?'Ocultar PIN':'Mostrar PIN')});
   L.querySelectorAll('.inp').forEach(i=>i.addEventListener('input',()=>{i.value=i.value.replace(/\D/g,'').slice(0,6)}))},
  onSubmit:c=>{const p1=document.getElementById('p1'),p2=document.getElementById('p2'),v1=p1.value,v2=p2.value;let m1='',m2='';
   if(!v1)m1='Informe o novo PIN.';else if(v1.length<4)m1='O PIN precisa ter de 4 a 6 números.';
   if(!v2)m2='Confirme o PIN.';else if(!m1&&v1!==v2)m2='Os PINs não conferem. Digite o mesmo PIN nos dois campos.';
   fieldMsg(p1,'p1m',m1,d1);fieldMsg(p2,'p2m',m2,d2);if(m1||m2){(m1?p1:p2).focus();return}
   c.error('');c.busy(true);
   save(()=>{e.pin=true;c.close();renderApp();toast('ok',rep?'PIN substituído':'PIN configurado',e.active?`${e.n} já pode confirmar operações no terminal.`:`${e.n} está inativo e só poderá usar o PIN depois de reativado.`)},
        ()=>{c.busy(false);p1.value='';p2.value='';c.error('Não foi possível salvar o PIN. Nada foi alterado; digite-o de novo.');p1.focus()})}});
}
function askDeact(e){
 const self=e.id===ME;
 modal({icon:'userX',tone:'warn',title:`Desativar ${esc(e.n)}?`,text:self?'Esta é a sua conta. Ela deixa de operar os terminais na hora. Dá para reativar depois.':'Essa pessoa deixa de operar os terminais na hora. Dá para reativar quando quiser.',ok:'Desativar funcionário',okCls:'dan',
  onSubmit:c=>{c.error('');c.busy(true);save(()=>{e.active=false;c.close();renderApp();toast('ok','Funcionário desativado',`${e.n} agora está inativo.`)},()=>{c.busy(false);c.error('Não foi possível desativar. Verifique a conexão e tente de novo.')})}});
}
function react(e){S.busyAct=e.id;renderApp();
 save(()=>{e.active=true;S.busyAct=null;renderApp();toast('ok','Funcionário reativado',`${e.n} pode voltar a operar os terminais.`)},()=>{S.busyAct=null;renderApp();toast('err','Não foi possível reativar',`${e.n} continua inativo. Tente de novo.`)});
}
function roleChange(inp){
 const e=cur(),role=inp.dataset.role,val=inp.checked,sel=`[data-role="${role}"]`;
 const run=()=>{S.busyRole=role;S.pendVal=val;S.errRole=null;renderApp();
  save(()=>{e.roles=val?[...e.roles,role]:e.roles.filter(r=>r!==role);S.busyRole=null;renderApp();focusSel(sel);toast('ok',val?'Perfil concedido':'Perfil revogado',`${ROLES[role]} · ${e.n}`)},
       ()=>{S.busyRole=null;S.errRole=role;renderApp();focusSel(sel);toast('err','Não foi possível salvar o perfil','Nada foi alterado. Tente de novo.')})};
 if(!val&&role==='administrator'){inp.checked=true;const self=e.id===ME;
  modal({icon:'shield',tone:'warn',title:self?'Remover seu perfil de Administrador?':`Remover o perfil de Administrador de ${esc(e.n)}?`,text:self?'Você perde o acesso ao painel administrativo assim que a alteração for salva.':'Essa pessoa perde o acesso ao painel administrativo.',ok:'Remover perfil',okCls:'dan',onSubmit:c=>{c.close();run()}});return}
 run();
}
