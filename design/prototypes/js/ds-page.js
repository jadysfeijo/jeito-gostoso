document.getElementById('logoHero').innerHTML=mark(40,'#fff','#135441');
document.getElementById('logoA').innerHTML=wordmark(false);
document.getElementById('logoB').innerHTML=wordmark(true);
document.getElementById('logoC').innerHTML=mark(56);

/* ---------- Cores ---------- */
const ramp=(el,pfx,keys,names,light)=>{document.getElementById(el).innerHTML=keys.map((k,i)=>{const v=getComputedStyle(document.documentElement).getPropertyValue(`--${pfx}${k}`).trim();const dk=i>=light;return `<div style="background:${v};color:${dk?'#fff':'#1A1917'}"><b>${names?names[i]:pfx+k}</b><span>${v}</span></div>`}).join('')};
ramp('rampG','g',[50,100,200,300,400,500,600,700,800,900],null,5);
ramp('rampN','n',[0,25,50,100,200,300,400,500,600,700],null,7);
ramp('rampA','a',[50,100,400,500,700],null,4);
const sem=[['ok','Sucesso','Ação concluída, Ativo','ok'],['warn','Atenção','Sem PIN, pendências','alert'],['err','Erro / destrutivo','Revogar, desativar, falhas','xc'],['info','Informação','Ajuda, estados neutros','info']];
document.getElementById('semBox').innerHTML=sem.map(([k,t,u,i])=>`<div style="background:var(--${k}-bg);border-color:var(--${k}-bd);color:var(--${k})">${ic(i,20)}<span><b>${t}</b><span>--${k} · ${u}</span></span></div>`).join('');
const al=[['--bg','n50','Fundo da aplicação'],['--surface','n0','Cards, tabelas, modais'],['--surface-2','n25','Menu lateral, cabeçalho de tabela'],['--border','n200','Divisórias e contornos'],['--text','n900','Texto principal (17,4:1)'],['--text-2','n600','Texto secundário (7,4:1)'],['--text-3','n500','Legendas e placeholders (4,9:1)'],['--primary','g600','Botão primário, links, seleção (6,7:1)'],['--primary-soft','g50','Item de menu ativo, papel concedido']];
document.getElementById('aliasBody').innerHTML=al.map(([t,r,u])=>`<tr><td class="mono">${t}</td><td><span class="sw" style="background:var(--${r})"></span><span class="mono">${r}</span></td><td>${u}</td></tr>`).join('');
document.getElementById('spaceBox').innerHTML=[4,8,12,16,20,24,32,40,48,64].map((v,i)=>`<div><span>space-${i+1} · ${v}px</span><i style="width:${v*2.5}px"></i></div>`).join('');
document.getElementById('iconGrid').innerHTML=['layout','users','tablet','package','archive','calendar','chart','key','shield','lock','search','plus','edit','filter','more','check','alert','info','ok','xc','clock','wifiOff','refresh','logout','eye','eyeOff','userPlus','userX','del','qr'].map(n=>`<div>${ic(n,24)}${n}</div>`).join('');

/* ---------- Catálogo de componentes ---------- */
const C=document.getElementById('dsComps');
C.innerHTML=`
<section class="sec" id="s-btn"><h2>Botões</h2><p class="lead">Um primário por área. O destrutivo aparece só dentro de confirmações, e a lista usa a versão contornada. Alvo mínimo de 40 px no admin e 64 px no terminal.</p>
 <div class="panel"><div class="bmatrix">
  <span></span><span>Padrão</span><span>Hover</span><span>Foco</span><span>Desabilitado</span><span>Carregando</span>
  <span>Primário</span><button class="btn pri">Salvar</button><button class="btn pri is-hover">Salvar</button><button class="btn pri is-focus">Salvar</button><button class="btn pri" disabled>Salvar</button><button class="btn pri loading" aria-label="Salvando">Salvar</button>
  <span>Secundário</span><button class="btn sec">Cancelar</button><button class="btn sec is-hover">Cancelar</button><button class="btn sec is-focus">Cancelar</button><button class="btn sec" disabled>Cancelar</button><button class="btn sec loading" aria-label="Carregando">Cancelar</button>
  <span>Destrutivo</span><button class="btn dan">Revogar</button><button class="btn dan is-hover">Revogar</button><button class="btn dan is-focus">Revogar</button><button class="btn dan" disabled>Revogar</button><button class="btn dan loading" aria-label="Revogando">Revogar</button>
  <span>Contorno destr.</span><button class="btn dan-o">${ic('userX',16)}Desativar</button><span></span><span></span><button class="btn dan-o" disabled>Desativar</button><span></span>
  <span>Fantasma</span><button class="btn ghost">${ic('filter',16)}Filtros</button><span></span><span></span><button class="btn ghost" disabled>Filtros</button><span></span>
 </div>
 <div class="sub">Tamanhos, ícone e link</div>
 <div class="row"><button class="btn pri sm">${ic('plus',16)}Pequeno 32</button><button class="btn pri">${ic('plus',18)}Médio 40</button><button class="btn pri lg">${ic('plus',20)}Grande 48</button><button class="btn sec icon" aria-label="Mais ações">${ic('more',18)}</button><button class="btn link">Ver funcionários ${ic('arrow',16)}</button><button class="btn pri" id="demoLoad">${ic('refresh',18)}Clique para simular envio</button></div>
 </div></section>

<section class="sec" id="s-form"><h2>Campos</h2><p class="lead">Rótulo sempre visível acima do campo, erro logo abaixo com ícone e texto, e validação ao sair do campo e ao enviar. Campos sensíveis (senha, PIN) nunca mostram o valor salvo.</p>
 <div class="panel"><form class="fgrid" id="demoForm" novalidate>
  <div class="field"><label for="fEmail">E-mail <span class="req" aria-hidden="true">*</span></label><div class="ctrl"><input class="inp" id="fEmail" type="email" placeholder="nome@empresa.com" autocomplete="off" aria-describedby="fEmailM"></div><div id="fEmailM" class="hint">Saia do campo para validar.</div></div>
  <div class="field"><label for="fPass">Senha</label><div class="ctrl"><input class="inp has-act" id="fPass" type="password" value="cozinha2026"><button type="button" class="act" id="fPassT" aria-label="Mostrar senha" aria-pressed="false">${ic('eye',18)}</button></div></div>
  <div class="field"><label for="fName">Nome do funcionário <span class="req" aria-hidden="true">*</span></label><div class="ctrl"><input class="inp" id="fName" aria-invalid="true" aria-describedby="fNameE"></div><div class="errmsg" id="fNameE">${ic('alert',15)}Informe o nome do funcionário.</div></div>
  <div class="field"><label for="fSearch">Busca</label><div class="ctrl">${ic('search',18,'lead')}<input class="inp" id="fSearch" type="search" placeholder="Buscar por nome"></div></div>
  <div class="field"><label for="fSel">Status</label><select class="inp" id="fSel"><option>Todos</option><option>Ativos</option><option>Inativos</option></select></div>
  <div class="field"><label for="fDis">Identificação do terminal</label><input class="inp mono" id="fDis" value="trm_8f2a…c41" disabled><div class="hint">Somente leitura.</div></div>
  <div class="field"><label for="fPin">Novo PIN</label><div class="ctrl"><input class="inp mono has-act" id="fPin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="4" placeholder="••••" aria-describedby="fPinH"><button type="button" class="act" aria-label="Mostrar PIN" data-tg="fPin">${ic('eye',18)}</button></div><div class="hint" id="fPinH">Exatamente 4 números.</div></div>
  <div class="field"><label for="fPin2">Confirmar PIN</label><input class="inp mono" id="fPin2" type="password" inputmode="numeric" maxlength="4" placeholder="••••"></div>
  <div class="field" style="justify-content:flex-end"><button class="btn pri" type="submit">Validar formulário</button></div>
 </form></div></section>

<section class="sec" id="s-sel"><h2>Seleção</h2><p class="lead">Proposta para as permissões (A05): uma linha por papel com interruptor, e efeito imediato com estado “salvando”. A linha não presume hierarquia nem exclusividade entre papéis (ponto aberto no briefing).</p>
 <div class="cols" style="grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
  <div class="panel" id="roleDemo"></div>
  <div class="panel" style="display:flex;flex-direction:column;gap:14px">
   <label class="chk"><input type="checkbox" checked> Mostrar apenas ativos</label>
   <label class="chk"><input type="checkbox"> Sem PIN configurado</label>
   <label class="chk"><input type="checkbox" disabled> Opção indisponível</label>
   <label class="sw" style="gap:12px"><input type="checkbox" role="switch" checked><span style="font-size:14px">Interruptor ligado</span></label>
   <label class="sw" style="gap:12px"><input type="checkbox" role="switch" disabled><span style="font-size:14px;color:var(--text-3)">Interruptor desabilitado (sem permissão)</span></label>
  </div>
 </div></section>

<section class="sec" id="s-badge"><h2>Badges de status</h2><p class="lead">Cada estado combina cor, ícone ou ponto e texto, sem depender só da cor. Os papéis usam um badge neutro retangular, para não serem confundidos com status.</p>
 <div class="panel"><div class="row">${stB(1)}${stB(0)}${pinB(1)}${pinB(0)}${tB('ativo')}${tB('pendente')}${tB('revogado')}<span class="badge b-soon">Em breve</span></div>
 <div class="row" style="margin-top:14px">${roleB('administrator')}${roleB('stock_manager')}${roleB('operator')}<span class="badge b-role" style="border-style:dashed;color:var(--text-3)">Sem perfil</span></div>
 <div class="row" style="margin-top:14px"><span class="dep">${ic('info',13)}Edição de nome depende de endpoint</span><span style="font-size:13px;color:var(--text-2)">Marcação de pendência técnica: aponta regras e APIs ainda não confirmadas no briefing. Existe só no protótipo e pode ser ocultada na barra do topo.</span></div></div></section>

<section class="sec" id="s-card"><h2>Cards</h2><p class="lead">Contêiner padrão com cabeçalho, corpo e rodapé opcionais. A variante interativa ganha contorno verde no hover e é usada nos atalhos.</p>
 <div class="cols" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr))">
  <div class="card"><div class="card-h"><h3>Card padrão</h3><button class="btn ghost sm icon" aria-label="Mais ações">${ic('more',16)}</button></div><div class="card-b" style="color:var(--text-2);font-size:14px">Corpo com 20 px de respiro. Use para agrupar informações relacionadas.</div><div class="card-f"><button class="btn sec sm">Cancelar</button><button class="btn pri sm">Salvar</button></div></div>
  <div class="card int short"><div class="hd"><span class="ico-tile">${ic('users',22)}</span><div><h2>Card de atalho</h2><p>Leva a uma área do sistema.</p></div></div><div class="acts"><button class="btn link">Abrir ${ic('arrow',16)}</button></div></div>
  <div class="soon"><div class="hd">${ic('package',22)}<span class="badge b-soon">Em breve</span></div><b>Card “Em breve”</b><span>Tracejado e sem ação. Indica um módulo futuro sem prometer prazo.</span></div>
 </div></section>

<section class="sec" id="s-tbl"><h2>Tabela e paginação</h2><p class="lead">Cabeçalho ordenável e ações por linha no menu “⋯”. Abaixo de 640 px a mesma lista vira cards empilhados, sem perder nenhuma ação.</p>
 <div class="tblwrap"><table class="tbl"><thead><tr><th><button class="sort" id="sortBtn">Nome ${ic('sort',14)}</button></th><th>Status</th><th>Perfis</th><th>PIN</th><th><span class="sr">Ações</span></th></tr></thead><tbody id="tblBody"></tbody></table></div>
 <div class="pg" style="margin-top:12px" id="pgDemo"></div>
 <div class="sub">Mesma lista em mobile</div>
 <div style="max-width:390px" class="mcards" id="mcards"></div></section>

<section class="sec" id="s-fb"><h2>Feedback</h2><p class="lead">Alertas inline para o contexto da tela, toasts para o resultado de ações, skeleton enquanto carrega e estado vazio com próxima ação clara.</p>
 <div style="display:flex;flex-direction:column;gap:10px">
  <div class="alert al-info">${ic('info',20)}<div><b>Listagem depende do backend</b>A API de listagem de funcionários ainda precisa ser confirmada.</div></div>
  <div class="alert al-ok">${ic('ok',20)}<div><b>PIN salvo</b>Juliana Prado já pode confirmar operações no terminal.</div></div>
  <div class="alert al-warn">${ic('alert',20)}<div><b>3 funcionários ativos sem PIN</b>Eles não conseguem confirmar operações sensíveis.</div><div class="acts"><button class="btn sec sm">Ver quem</button></div></div>
  <div class="alert al-err">${ic('xc',20)}<div><b>Não foi possível salvar</b>Verifique a conexão e tente de novo.</div><div class="acts"><button class="btn sec sm">${ic('refresh',14)}Tentar de novo</button></div></div>
 </div>
 <div class="sub">Toasts (clique para disparar)</div>
 <div class="row"><button class="btn sec" data-toast="ok">Sucesso</button><button class="btn sec" data-toast="err">Erro</button><button class="btn sec" data-toast="warn">Atenção</button><button class="btn sec" data-toast="info">Informação</button></div>
 <div class="cols" style="margin-top:20px;grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
  <div class="card card-b"><div class="row" style="flex-wrap:nowrap"><div class="sk" style="width:44px;height:44px;border-radius:10px;flex:none"></div><div style="flex:1;display:flex;flex-direction:column;gap:8px"><div class="sk" style="height:14px;width:60%"></div><div class="sk" style="height:12px;width:90%"></div></div></div><div class="sk" style="height:12px;width:80%;margin-top:18px"></div><div class="sk" style="height:12px;width:50%;margin-top:8px"></div><div class="sr">Carregando…</div></div>
  <div class="card"><div class="empty"><span class="ico-tile">${ic('users',26)}</span><h3>Nenhum funcionário cadastrado</h3><p>Cadastre quem vai operar o sistema para atribuir perfis e PIN.</p><button class="btn pri">${ic('plus',18)}Novo funcionário</button></div></div>
  <div class="card"><div class="empty"><span class="ico-tile">${ic('search',26)}</span><h3>Nenhum resultado para “Joana”</h3><p>Confira a grafia ou limpe os filtros.</p><button class="btn sec">Limpar busca</button></div></div>
 </div></section>

<section class="sec" id="s-modal"><h2>Modais de confirmação</h2><p class="lead">Ações destrutivas explicam a consequência e usam um verbo específico no botão (“Revogar terminal”, nunca “OK”). Esc e o fundo fecham o modal, exceto quando a sessão expira. No mobile o modal vira bottom sheet com botões de largura total.</p>
 <div class="row"><button class="btn sec" id="mDeact">Desativar funcionário</button><button class="btn sec" id="mRevoke">Revogar terminal (com confirmação explícita)</button><button class="btn sec" id="mExp">Sessão expirada</button></div>
 <div class="note"><b>Decisão de UX.</b> A revogação de terminal pede que o usuário marque “Entendo que…” antes de liberar o botão. É irreversível e para um dispositivo em uso na cozinha, então merece uma fricção a mais. A desativação de funcionário pode ser desfeita e usa só a confirmação simples.</div></section>

<section class="sec" id="s-term"><h2>Experiência do terminal</h2><p class="lead">O terminal é outro produto: compartilhado, usado em pé, às vezes com luvas. Por isso tem tema próprio, alvos de 64 px, texto base de 18 px e nada de login por e-mail. Abaixo estão os componentes-base; as telas completas (T01–T03) entram na Etapa 2.</p>
 <div class="cmp">
  <div><h3>Admin</h3><ul><li>Tema claro, denso, com mouse e teclado</li><li>Alvos de 40 px, texto de 15 px</li><li>Menu lateral, tabelas e filtros</li></ul></div>
  <div class="dk"><h3>Terminal</h3><ul><li>Tema escuro de alto contraste (cozinha clara ou escura)</li><li>Alvos de 64 px, texto de 18 px ou mais, teclado numérico próprio</li><li>Uma tarefa por tela, sem menus</li></ul></div>
 </div>
 <div class="term"><div class="tbar"><span>Terminal <b>Balcão de produção</b></span><span class="online"><i></i>Online</span></div>
  <div class="term-grid">
   <div><h3>Quem está operando?</h3><div class="emps" id="emps"></div></div>
   <div class="pinbox"><div class="sum" id="pinSum">Ação: <b>Retirada de estoque (exemplo)</b><br>Selecione um funcionário.</div>
    <div class="dots" id="dots" aria-hidden="true"></div><div class="pmsg" id="pmsg" role="status" aria-live="polite"></div>
    <div class="pad" id="pad"></div>
    <div class="tacts"><button type="button" class="tbtn s" id="pCancel">Cancelar</button><button type="button" class="tbtn p" id="pOk" disabled>${ic('check',22)}Confirmar</button></div>
   </div>
  </div>
 </div>
 <div class="note"><b>Demonstração.</b> Escolha um funcionário e digite <span class="mono">1234</span> para ver o sucesso; qualquer outro PIN mostra o erro. Depois de um erro o PIN é apagado e o sistema não tenta de novo sozinho, como pede o T03. Funcionários sem PIN aparecem bloqueados. O PIN tem exatamente 4 dígitos (decisão de produto de 06/12).</div>
</section>`;
document.getElementById('dsMain').append(...C.children);
/* Leitor de código (Módulo 2) */
{const sec=document.createElement('section');sec.className='sec';sec.id='s-code';
 const ex=[['Vazio','dsCr1','',null],['EAN-13 conferido','dsCr2',FIXTURES.demo.catalog.newValidCode,{kind:'ok',text:'EAN-13 · dígito verificador conferido.'}],['Dígito verificador inválido','dsCr3',FIXTURES.demo.catalog.invalidCheckDigitCode,{kind:'digit',text:'Dígito verificador inválido. Leia de novo ou confira a digitação.'}],['Tipo Outro','dsCr4',FIXTURES.demo.catalog.otherCode,{kind:'other',text:'Tipo Outro: o código é aceito como foi lido, sem conferência.'}]];
 sec.innerHTML=`<h2>Leitor de código</h2><p class="lead">Um campo só para as três formas de entrada: leitor USB (que digita rápido e termina com Enter), câmera e digitação. O sistema não registra qual foi usada. O tipo é detectado pelo formato e pode ser trocado; o dígito verificador só é conferido em EAN-8, EAN-13, UPC-A e GTIN-14. Reutilizado em A10, T04, T05 e nos Módulos 3 a 7.</p>
 <div class="panel"><div class="crcap">Experimente: leia ou digite um código e tecle Enter</div><div style="max-width:560px" id="crLive">${codeReaderHTML({id:'dsCrL'})}</div></div>
 <div class="crgrid">${ex.map(([t,id,v,m])=>`<div class="panel"><div class="crcap">${t}</div>${codeReaderHTML({id,value:v,sym:id==='dsCr4'?'other':undefined,msg:m})}</div>`).join('')}</div>
 <div class="note"><b>Regras.</b> Tipos: EAN-8 (8 números), UPC-A (12), EAN-13 (13), GTIN-14 (14) e Outro (qualquer sequência). Enter envia. A câmera abre um visor e preenche o campo ao ler. Erros ficam abaixo do campo, com ícone e texto. No terminal, o mesmo componente usa alvos de 64 px.</div>`;
 document.getElementById('s-sel').before(sec);
 const live=document.getElementById('crLive');
 const run=()=>{const v=live.querySelector('#dsCrL').value,s=live.querySelector('#dsCrLT').value,r=evalCode(v,s);live.innerHTML=codeReaderHTML({id:'dsCrL',value:v,sym:s,msg:{kind:r.kind,text:r.msg}});bind();live.querySelector('#dsCrL').focus()};
 const bind=()=>bindCodeReader(live,'dsCrL',{onSubmit:run});bind();}
hydrate(document);

/* demos: botões/form */
document.getElementById('demoLoad').onclick=e=>{const b=e.currentTarget;b.classList.add('loading');setTimeout(()=>{b.classList.remove('loading');toast('ok','Envio simulado','Nada foi enviado de verdade.')},1400)};
document.getElementById('fPassT').onclick=e=>{const b=e.currentTarget,i=document.getElementById('fPass'),s=i.type==='password';i.type=s?'text':'password';b.setAttribute('aria-pressed',s);b.setAttribute('aria-label',s?'Ocultar senha':'Mostrar senha');b.innerHTML=ic(s?'eyeOff':'eye',18)};
document.querySelector('[data-tg=fPin]').onclick=e=>{const b=e.currentTarget,i=document.getElementById('fPin'),s=i.type==='password';i.type=s?'text':'password';b.innerHTML=ic(s?'eyeOff':'eye',18);b.setAttribute('aria-label',s?'Ocultar PIN':'Mostrar PIN')};
const fE=document.getElementById('fEmail'),fEM=document.getElementById('fEmailM');
const vEmail=()=>{const v=fE.value.trim();let m='';if(!v)m='Informe o e-mail.';else if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v))m='Digite um e-mail válido, como nome@empresa.com.';fE.setAttribute('aria-invalid',!!m);fEM.className=m?'errmsg':'hint';fEM.innerHTML=m?ic('alert',15)+m:(v?'Formato válido.':'Saia do campo para validar.');return !m};
fE.onblur=vEmail;
['fPin','fPin2'].forEach(id=>document.getElementById(id).addEventListener('input',e=>e.target.value=e.target.value.replace(/\D/g,'')));
document.getElementById('demoForm').onsubmit=e=>{e.preventDefault();const a=vEmail();const p1=document.getElementById('fPin'),p2=document.getElementById('fPin2');let ok=a;if(p1.value&&p1.value!==p2.value){p2.setAttribute('aria-invalid','true');ok=false;toast('err','Os PINs não conferem','Digite o mesmo PIN nos dois campos.')}else p2.removeAttribute('aria-invalid');if(ok)toast('ok','Formulário válido','Simulação local: nada foi salvo.');else if(!a)fE.focus()};

/* papéis */
const roleRows=[['administrator','Acessa o painel administrativo e gerencia funcionários e terminais.',false],['stock_manager','Gerencia o estoque (módulo futuro).',true],['operator','Opera o terminal e confirma ações com PIN.',true]];
const rd=document.getElementById('roleDemo');
rd.innerHTML=`<div style="font-size:13px;font-weight:600;color:var(--text-2);margin-bottom:10px">Perfis de Carlos Menezes</div>`+roleRows.map(([k,d,on])=>`<div class="role ${on?'on':''}"><div><h4>${ROLES[k]} <span class="mono" style="font-size:11.5px;color:var(--text-3);font-weight:500">${k}</span></h4><p>${d}</p></div><span class="st">${on?'Concedido':'Não concedido'}</span><label class="sw"><input type="checkbox" role="switch" ${on?'checked':''} aria-label="${ROLES[k]}"></label></div>`).join('');
rd.querySelectorAll('.sw input').forEach(inp=>inp.onchange=()=>{const row=inp.closest('.role'),st=row.querySelector('.st'),lab=inp.closest('.sw');lab.classList.add('busy');inp.disabled=true;st.textContent='Salvando…';setTimeout(()=>{lab.classList.remove('busy');inp.disabled=false;row.classList.toggle('on',inp.checked);st.textContent=inp.checked?'Concedido':'Não concedido';toast('ok',inp.checked?'Perfil concedido':'Perfil revogado',`${inp.getAttribute('aria-label')} · Carlos Menezes`)},800)});

/* tabela + paginação */
let asc=true,pg=1;const per=5;
function drawTbl(){const list=[...EMP].sort((a,b)=>asc?a.n.localeCompare(b.n):b.n.localeCompare(a.n));const pages=Math.ceil(list.length/per);const sl=list.slice((pg-1)*per,pg*per);
 document.getElementById('tblBody').innerHTML=sl.map(e=>`<tr><td><span class="person"><span class="av ${avc(e.id)}">${ini(e.n)}</span>${esc(e.n)}</span></td><td>${stB(e.active)}</td><td><div class="row" style="gap:6px">${e.roles.length?e.roles.map(roleB).join(''):'<span class="badge b-role" style="border-style:dashed;color:var(--text-3)">Sem perfil</span>'}</div></td><td>${pinB(e.pin)}</td><td style="text-align:right"><button class="btn ghost sm icon" aria-label="Ações para ${esc(e.n)}">${ic('more',16)}</button></td></tr>`).join('');
 document.getElementById('pgDemo').innerHTML=`<span>Mostrando ${(pg-1)*per+1}–${Math.min(pg*per,list.length)} de ${list.length}</span><nav aria-label="Paginação"><button type="button" data-p="${pg-1}" ${pg===1?'disabled':''} aria-label="Página anterior">${ic('cl',16)}</button>${Array.from({length:pages},(_,i)=>`<button type="button" data-p="${i+1}" ${i+1===pg?'aria-current="page"':''}>${i+1}</button>`).join('')}<button type="button" data-p="${pg+1}" ${pg===pages?'disabled':''} aria-label="Próxima página">${ic('cr',16)}</button></nav>`;
 document.getElementById('mcards').innerHTML=sl.slice(0,3).map(e=>`<div class="mcard"><div class="top"><span class="person"><span class="av ${avc(e.id)}">${ini(e.n)}</span>${esc(e.n)}</span><button class="btn ghost sm icon" aria-label="Ações para ${esc(e.n)}">${ic('more',16)}</button></div><div class="meta">${stB(e.active)}${pinB(e.pin)}${e.roles.map(roleB).join('')}</div></div>`).join('');
 document.getElementById('sortBtn').setAttribute('aria-label',`Nome, ordem ${asc?'crescente':'decrescente'}`);}
document.getElementById('pgDemo').onclick=e=>{const b=e.target.closest('button[data-p]');if(b&&!b.disabled){pg=+b.dataset.p;drawTbl()}};
document.getElementById('sortBtn').onclick=()=>{asc=!asc;drawTbl()};
drawTbl();

/* toasts / modais demo */
const TT={ok:['Funcionário criado','Bruno Alves foi adicionado.'],err:['Não foi possível revogar','O servidor não respondeu. Tente de novo.'],warn:['Funcionário sem PIN','Configure um PIN para liberar o terminal.'],info:['Login na Etapa 2','Esta ação será prototipada depois.']};
document.querySelectorAll('[data-toast]').forEach(b=>b.onclick=()=>toast(b.dataset.toast,...TT[b.dataset.toast]));
const mDeact=()=>modal({icon:'userX',tone:'warn',title:'Desativar Juliana Prado?',text:'Ela deixa de operar os terminais na hora. Você pode reativá-la quando quiser.',ok:'Desativar funcionário',okCls:'dan',onOk:()=>toast('ok','Funcionário desativado','Juliana Prado está inativa.')});
const mRevoke=(name='Tablet antigo')=>modal({icon:'alert',tone:'err',title:`Revogar o terminal “${esc(name)}”?`,text:'O dispositivo para de funcionar na hora e qualquer operação em andamento é interrompida. Esta ação não pode ser desfeita.',body:`<label class="chk"><input type="checkbox" id="ackRev"> Entendo que será preciso cadastrar um novo terminal para voltar a usar este dispositivo.</label>`,gate:'#ackRev',ok:'Revogar terminal',okCls:'dan',onOk:()=>toast('ok','Terminal revogado',`${name} não tem mais acesso.`)});
const mExp=(after)=>modal({icon:'lock',tone:'info',title:'Sua sessão expirou',text:'Por segurança, entre novamente para continuar. O que não foi salvo pode se perder.',ok:'Entrar novamente',cancel:'',dismiss:false,onOk:after||(()=>toast('info','Login na Etapa 2','A tela de login (A01) será prototipada a seguir.'))});
document.getElementById('mDeact').onclick=mDeact;document.getElementById('mRevoke').onclick=()=>mRevoke();document.getElementById('mExp').onclick=()=>mExp();

/* terminal demo */
const TE=[EMP[2],EMP[1],EMP[5],EMP[3]];let sel=null,pin='';
const emps=document.getElementById('emps');
emps.innerHTML=TE.map((e,i)=>`<button type="button" class="emp ${e.pin?'':'nopin'}" data-i="${i}" aria-pressed="false" ${e.pin?'':'aria-disabled="true"'}><span class="av ${avc(e.id)}">${ini(e.n)}</span><span>${esc(e.n)}<small>${e.pin?ic('key',14)+'PIN ativo':ic('lock',14)+'Sem PIN. Fale com o gestor'}</small></span></button>`).join('');
const dots=document.getElementById('dots'),pmsg=document.getElementById('pmsg'),pOk=document.getElementById('pOk');
const drawDots=()=>{dots.innerHTML=Array.from({length:4},(_,i)=>`<span class="${i<pin.length?'f':''}"></span>`).join('');pOk.disabled=!(sel&&pin.length===4)};
emps.onclick=e=>{const b=e.target.closest('.emp');if(!b)return;const em=TE[b.dataset.i];if(!em.pin){pmsg.className='pmsg err';pmsg.innerHTML=ic('lock',18)+'Este funcionário não tem PIN configurado.';return}
 emps.querySelectorAll('.emp').forEach(x=>x.setAttribute('aria-pressed',x===b));sel=em;pin='';pmsg.textContent='';pmsg.className='pmsg';document.getElementById('pinSum').innerHTML=`Ação: <b>Retirada de estoque (exemplo)</b><br>Funcionário: <b>${esc(em.n)}</b>. Digite seu PIN.`;drawDots()};
document.getElementById('pad').innerHTML=[1,2,3,4,5,6,7,8,9,'',0,'del'].map(k=>k===''?'<span></span>':k==='del'?`<button type="button" data-k="del" aria-label="Apagar">${ic('del',26)}</button>`:`<button type="button" data-k="${k}">${k}</button>`).join('');
document.getElementById('pad').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(!sel){pmsg.className='pmsg err';pmsg.textContent='Selecione um funcionário primeiro.';return}dots.classList.remove('bad');if(b.dataset.k==='del')pin=pin.slice(0,-1);else if(pin.length<4)pin+=b.dataset.k;if(pmsg.classList.contains('err')){pmsg.textContent='';pmsg.className='pmsg'}drawDots()};
pOk.onclick=()=>{pOk.disabled=true;pmsg.className='pmsg';pmsg.innerHTML=ic('loader',18,'spin')+'Verificando…';setTimeout(()=>{if(pin==='1234'){pmsg.className='pmsg ok';pmsg.innerHTML=ic('ok',20)+'Operação confirmada';pin='';drawDots();pOk.disabled=true}else{pmsg.className='pmsg err';pmsg.innerHTML=ic('xc',20)+'PIN incorreto. Digite de novo.';dots.classList.add('bad');pin='';drawDots()}},700)};
document.getElementById('pCancel').onclick=()=>{sel=null;pin='';emps.querySelectorAll('.emp').forEach(x=>x.setAttribute('aria-pressed','false'));pmsg.textContent='';pmsg.className='pmsg';document.getElementById('pinSum').innerHTML='Ação: <b>Retirada de estoque (exemplo)</b><br>Selecione um funcionário.';drawDots()};
drawDots();

/* índice do DS */
const toc=[...document.querySelectorAll('.toc button')];
toc.forEach(b=>b.onclick=()=>document.getElementById(b.dataset.go).scrollIntoView({behavior:'smooth',block:'start'}));
const io=new IntersectionObserver(es=>{es.forEach(en=>{if(en.isIntersecting){toc.forEach(b=>b.classList.toggle('on',b.dataset.go===en.target.id))}})},{rootMargin:'-30% 0px -60% 0px'});
document.querySelectorAll('#dsMain .sec').forEach(s=>io.observe(s));
