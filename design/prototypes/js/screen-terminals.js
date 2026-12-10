/* ---------- Terminais: listagem (A07), cadastro e detalhe (A08) ---------- */
const TF={q:'',st:'todos'};
const EMPTYT=[];
const TDB=()=>S.sim==='empty'?EMPTYT:TRM;
const curT=()=>TDB().find(x=>x.k===S.trmId);
const TST={ativo:'Ativo',pendente:'Aguardando ativação',revogado:'Revogado'};
/* Código fictício e determinístico (ver data.js: rng com seed fixa). Formato real a confirmar no backend. */
const genCode=()=>Array.from({length:64},()=>'0123456789abcdef'[rng()*16|0]).join('');
/* QR Code (biblioteca qrcode-generator, MIT, em vendor/). Transporta exatamente o mesmo código da digitação manual. */
const qrSvg=code=>{try{const q=qrcode(0,'M');q.addData(code);q.make();return q.createSvgTag({cellSize:4,margin:0,scalable:true})}catch(_){return ''}};
const shortId=c=>`trm_${c.slice(0,4)}…${c.slice(-3)}`;
/* Local padrão do terminal (10/12/2026, OQ-M2-07): opcional, escolhido entre os locais ativos (A11). Usado pela consulta por local no Módulo 3. */
const locN=id=>{const l=(typeof LOCS!=='undefined'?LOCS:[]).find(x=>x.id===id);return l?l.name:null};
const locSel=(id,v,tid)=>`<select class="inp" id="${id}" data-testid="${tid}" aria-describedby="${id}M"><option value="">Nenhum</option>${(typeof LDB==='function'?LDB():[]).filter(l=>l.active||l.id===v).map(l=>`<option value="${l.id}" ${l.id===v?'selected':''}>${esc(l.name)} · ${STOR[l.storageType][0]}</option>`).join('')}</select>`;
function tFiltered(){const q=norm(TF.q.trim());return TDB().filter(t=>(!q||norm(t.n).includes(q))&&(TF.st==='todos'||t.st===TF.st)).sort((a,b)=>({pendente:0,ativo:1,revogado:2}[a.st]-{pendente:0,ativo:1,revogado:2}[b.st])||a.n.localeCompare(b.n,'pt-BR'))}
function trmListHTML(){
 const T=TDB();
 const head=`<div class="ph"><div><h1>Terminais</h1><p>Dispositivos compartilhados usados na cozinha e no estoque. ${dep('Listagem e detalhe ainda não expostos na API')}</p></div><div class="acts"><button type="button" class="btn pri" data-act="newTrm" data-testid="trm-list.new" ${noPerm()?'disabled':''}>${ic('plus',18)}Novo terminal</button></div></div>`;
 const permA=noPerm()?`<div class="alert al-info" data-testid="state.read-only">${ic('lock',20)}<div><b>Somente consulta</b>Seu perfil não permite cadastrar ou revogar terminais.</div></div>`:'';
 if(S.sim==='listError')return head+errCard('Não foi possível carregar os terminais');
 if(S.sim==='loadingPage')return head+skRows(4);
 if(!T.length)return head+permA+`<div class="card" data-testid="trm-list.empty"><div class="empty"><span class="ico-tile">${ic('tablet',26)}</span><h3>Nenhum terminal cadastrado</h3><p>Cadastre o tablet ou computador que fica na cozinha. Você recebe um código para ativá-lo no próprio dispositivo.</p><button type="button" class="btn pri" data-act="newTrm" ${noPerm()?'disabled':''}>${ic('plus',18)}Novo terminal</button></div></div>`;
 const tb=`<div class="toolbar t2" role="search" aria-label="Filtrar terminais"><div class="field q"><label for="tq">Buscar</label><div class="ctrl">${ic('search',18,'lead')}<input class="inp" id="tq" data-testid="trm-list.search" type="search" placeholder="Nome do terminal" value="${esc(TF.q)}" autocomplete="off"></div></div>${selF('tst','Status',TF.st,[['todos','Todos'],['ativo','Ativos'],['pendente','Aguardando ativação'],['revogado','Revogados']])}</div>`;
 return head+permA+tb+`<div id="trmRes" style="display:flex;flex-direction:column;gap:16px">${trmResHTML()}</div>`;
}
function trmResHTML(){
 const L=tFiltered(),tot=TDB().length,any=TF.q.trim()||TF.st!=='todos';
 const bar=`<div class="resbar"><span aria-live="polite" data-testid="trm-list.count">${any?`${pl(L.length,'resultado','resultados')} de ${tot}`:pl(tot,'terminal','terminais')}</span>${any?`<button type="button" class="btn ghost sm" data-act="tclear">${ic('x',14)}Limpar filtros</button>`:''}</div>`;
 if(!L.length)return bar+`<div class="card"><div class="empty"><span class="ico-tile">${ic('search',26)}</span><h3>Nenhum terminal encontrado</h3><p>Nenhum terminal corresponde à busca e aos filtros atuais.</p><button type="button" class="btn sec" data-act="tclear">Limpar filtros</button></div></div>`;
 const rt=t=>`<button type="button" class="btn ghost sm icon" data-rt="${t.k}" data-testid="trm-list.row-actions" aria-haspopup="menu" aria-expanded="false" aria-label="Ações para ${esc(t.n)}">${ic('more',16)}</button>`;
 const tile=t=>`<span class="ico-tile sm ${t.st==='revogado'?'off':''}">${ic('tablet',18)}</span>`;
 return bar+`<div class="tblwrap only-wide" data-testid="trm-list.table"><table class="tbl"><thead><tr><th>Nome</th><th>Status</th><th>Local padrão</th><th>Identificação</th><th><span class="sr">Ações</span></th></tr></thead><tbody>
  ${L.map(t=>`<tr class="${t.st==='revogado'?'off':''}" data-testid="trm-list.row" data-key="${t.k}" data-status="${t.st}"><td><span class="person">${tile(t)}<button type="button" class="nmbtn" data-trm="${t.k}">${esc(t.n)}</button></span></td><td>${tB(t.st)}</td><td data-testid="trm-list.location">${locN(t.loc)?esc(locN(t.loc)):'<span class="tx3">Não definido</span>'}</td><td><span class="mono" style="color:var(--text-2)">${t.id}</span></td><td style="text-align:right">${rt(t)}</td></tr>`).join('')}</tbody></table></div>
  <div class="mcards only-narrow" data-testid="trm-list.cards">${L.map(t=>`<div class="mcard" data-testid="trm-list.card" data-key="${t.k}"><div class="top"><span class="person">${tile(t)}<button type="button" class="nmbtn" data-trm="${t.k}">${esc(t.n)}</button></span>${rt(t)}</div><div class="meta">${tB(t.st)}${locN(t.loc)?`<span class="badge b-role">${ic('archive',13)}${esc(locN(t.loc))}</span>`:''}<span class="mono" style="color:var(--text-2);align-self:center">${t.id}</span></div></div>`).join('')}</div>`;
}
function refreshTRes(){const r=document.getElementById('trmRes');if(r)r.innerHTML=trmResHTML()}
function openRT(btn,k){
 const was=dev.querySelector('.rmenu');closeRM();if(was&&was.dataset.t==String(k))return;
 const t=TDB().find(x=>x.k===k),np=noPerm();if(!t)return;
 const m=document.createElement('div');m.className='rmenu';m.dataset.t=k;m.setAttribute('role','menu');m.setAttribute('aria-label',`Ações para ${t.n}`);
 m.innerHTML=`<button type="button" role="menuitem" data-testid="row-menu.details" data-trm="${k}">${ic('tablet',16)}Ver detalhes</button>
  ${t.st==='pendente'?`<button type="button" role="menuitem" data-testid="row-menu.activation" data-trm="${k}" data-sec="ativ">${ic('info',16)}Instruções de ativação</button>`:''}
  ${t.st!=='revogado'?`<hr><button type="button" role="menuitem" class="dz" data-testid="row-menu.revoke" data-act="revoke" data-k="${k}" ${np?'disabled':''}>${ic('xc',16)}Revogar</button>`:''}`;
 placeMenu(m,btn);
}
const steps=(arr)=>`<ol class="nsteps">${arr.map((s,i)=>`<li><span class="n">${i+1}</span><div>${s}</div></li>`).join('')}</ol>`;
function trmDetHTML(){
 const t=curT();
 if(S.sim==='loadingPage')return `<div class="dh"><div class="sk" style="width:56px;height:56px;border-radius:14px"></div><div style="flex:1;display:flex;flex-direction:column;gap:8px"><div class="sk" style="height:20px;width:220px"></div><div class="sk" style="height:14px;width:160px"></div></div></div><div class="g-det">${skRows(3)}${skRows(2)}</div>`;
 if(S.sim==='listError')return errCard('Não foi possível carregar o terminal');
 if(!t)return `<div class="card"><div class="empty"><h3>Terminal não encontrado</h3><button type="button" class="btn sec" data-nav="terminais">Voltar à lista</button></div></div>`;
 const np=noPerm(),nc=S.newCode&&S.newCode.k===t.k?S.newCode:null;
 let alerts='';
 if(t.st==='revogado')alerts+=`<div class="alert al-err" data-testid="trm-detail.revoked-alert">${ic('xc',20)}<div><b>Terminal revogado</b>Este dispositivo não pode mais ser usado. Para voltar a usá-lo, cadastre um novo terminal.</div>${np?'':`<div class="acts"><button type="button" class="btn sec sm" data-act="newTrm">${ic('plus',14)}Novo terminal</button></div>`}</div>`;
 if(np)alerts+=`<div class="alert al-info" data-testid="state.read-only">${ic('lock',20)}<div><b>Somente consulta</b>Seu perfil não permite revogar este terminal.</div></div>`;
 const codeCard=nc?`<div class="card codecard" id="codecard" data-testid="trm-detail.code-card"><div class="card-h"><div><h3>Código de ativação</h3><div class="sub2">Escaneie o QR Code com o dispositivo ou digite o código.</div></div><span class="badge b-warn">${ic('alert',13)}Exibido só agora</span></div>
  <div class="card-b"><div class="codewrap"><figure class="qr" data-testid="trm-detail.qr"><div role="img" aria-label="QR Code com o código de ativação">${qrSvg(nc.code)}</div><figcaption>Aponte a câmera do terminal</figcaption></figure><div class="codecol"><div class="codelab">Ou digite o código</div><div class="code" id="codeTxt" data-testid="trm-detail.code" aria-label="Código de ativação">${nc.code.match(/.{8}/g).map(g=>`<span>${g}</span>`).join('')}</div></div></div>
  <div class="alert al-warn" style="margin-top:16px">${ic('alert',20)}<div>Use agora ou copie o código. Por segurança, depois que você sair desta página o QR Code e o código não aparecem de novo.</div></div>
  <div class="row" style="margin-top:16px"><button type="button" class="btn pri" data-act="copyCode" data-testid="trm-detail.copy-code">${ic('check',18)}Copiar código</button><button type="button" class="btn sec" data-act="ackCode" data-testid="trm-detail.ack-code">Já anotei, ocultar código</button></div>
  ${S.deps?`<div style="margin-top:14px">${dep('Formato, validade e reemissão do código a confirmar (previsto: 64 caracteres)')}</div>`:''}</div></div>`:'';
 let ativ;
 if(t.st==='pendente')ativ=`<div class="card" id="ativ" data-testid="trm-detail.activation"><div class="card-h"><h3>Como ativar este terminal</h3>${tB('pendente')}</div><div class="card-b">
   ${steps(['No tablet ou computador da cozinha, abra o <b>Jeito Gostoso Terminal</b> no navegador.'+(S.deps?' '+dep('Endereço do terminal a definir'):''),nc?'Escaneie o QR Code mostrado acima com a câmera do dispositivo ou digite o código.':'Escaneie o QR Code ou digite o código de ativação gerado no cadastro.','Toque em <b>Ativar</b>. O status aqui muda para <b>Ativo</b>.'])}
   ${nc?'':`<div class="alert al-info" style="margin-top:16px">${ic('lock',20)}<div>O código completo só aparece no momento do cadastro. Final do código: <span class="mono">…${t.tail||(t.code?t.code.slice(-6):'')}</span></div></div>`}
   <div class="proto"><span>${ic('monitor',16)}Só no protótipo</span><button type="button" class="btn sec sm" data-act="simActivate" data-testid="proto.simulate-activation">Simular ativação no dispositivo</button></div></div></div>`;
 else if(t.st==='ativo')ativ=`<div class="card" id="ativ"><div class="card-h"><h3>Ativação</h3>${tB('ativo')}</div><div class="card-b"><div class="pinrow"><span class="ico-tile" style="background:var(--ok-bg);color:var(--ok)">${ic('check',22)}</span><p style="font-size:14px;color:var(--text-2)">Este terminal está liberado para uso. Os funcionários se identificam nele e confirmam operações com o próprio PIN.</p></div></div></div>`;
 else ativ=`<div class="card" id="ativ"><div class="card-h"><h3>Ativação</h3>${tB('revogado')}</div><div class="card-b"><p style="font-size:14px;color:var(--text-2)">O acesso deste dispositivo foi encerrado. Ele não pode ser reativado.</p></div></div>`;
 return `<button type="button" class="btn link back" data-nav="terminais">${ic('cl',16)}Terminais</button>
 <div class="dh"><span class="ico-tile lg ${t.st==='revogado'?'off':''}">${ic('tablet',26)}</span><div><h1 data-testid="trm-detail.name">${esc(t.n)}</h1><div class="meta" data-testid="trm-detail.badges">${tB(t.st)}<span class="mono" style="color:var(--text-2);align-self:center">${t.id}</span></div></div>
  <div class="acts">${t.st!=='revogado'?`<button type="button" class="btn dan-o" data-testid="trm-detail.revoke" data-act="revoke" data-k="${t.k}" ${np?'disabled':''}>${ic('xc',18)}Revogar terminal</button>`:''}</div></div>
 ${alerts}${codeCard}
 <div class="g-det">${ativ}
  <div class="card"><div class="card-h"><h3>Dados</h3></div><div class="card-b"><dl class="kv"><dt>Nome</dt><dd>${esc(t.n)}</dd><dt>Status</dt><dd>${TST[t.st]}</dd><dt>Local padrão</dt><dd data-testid="trm-detail.location">${locN(t.loc)?esc(locN(t.loc)):'<span class="tx3">Não definido</span>'}${t.st!=='revogado'&&!np?` <button type="button" class="btn link sm" data-act="trmLoc" data-testid="trm-detail.change-location">${locN(t.loc)?'Alterar':'Definir'}</button>`:''}</dd><dt>Identificação</dt><dd class="mono">${t.id}</dd></dl>${S.deps?`<div style="margin-top:14px">${dep('Exibição de datas de uso a definir')}</div>`:''}</div></div>
 </div>`;
}
function goTrm(k,sec){S.page='trmDet';S.trmId=k;if(!(S.newCode&&S.newCode.k===k))S.newCode=null;renderApp();const c=dev.querySelector('#content');if(c)c.scrollTop=0;if(sec)requestAnimationFrame(()=>dev.querySelector('#'+sec)?.scrollIntoView({block:'start'}));focusSel(sec?'#'+sec+' h3':'.dh h1')}
function newTrm(){
 const def='Use um nome que identifique o local, como “Balcão de produção”.';
 modal({icon:'tablet',tone:'info',title:'Novo terminal',text:'Cadastre o dispositivo compartilhado. Depois de criar, você recebe o código para ativá-lo.',ok:'Criar terminal',
  body:`<div class="field"><label for="tName">Nome do terminal <span class="req" aria-hidden="true">*</span></label><input class="inp" id="tName" data-testid="trm-new.name" autocomplete="off" aria-required="true" aria-describedby="tNameM"><div id="tNameM" class="hint">${def}</div></div><div class="field" style="margin-top:14px"><label for="tLoc">Local padrão <span class="tx3">(opcional)</span></label>${locSel('tLoc',null,'trm-new.location')}<div id="tLocM" class="hint">Onde o terminal fica. A consulta por local começa por ele (Módulo 3).</div></div>`,
  onSubmit:c=>{const i=document.getElementById('tName'),v=i.value.trim().replace(/\s+/g,' ');fieldMsg(i,'tNameM',v?'':'Informe o nome do terminal.',def);if(!v){i.focus();return}
   c.error('');c.busy(true);
   save(()=>{const code=genCode(),k=Math.max(0,...TRM.map(x=>x.k),...EMPTYT.map(x=>x.k))+1;TDB().push({k,n:v,id:shortId(code),st:'pendente',code,loc:+document.getElementById('tLoc').value||null});c.close();S.newCode={k,code};goTrm(k);focusSel('#codecard h3');toast('ok','Terminal criado','Agora ative o dispositivo com o código.')},
        ()=>{c.busy(false);c.error('Não foi possível criar o terminal. Verifique a conexão e tente de novo.');i.focus()})}});
}
function askTrmLoc(t){
 modal({icon:'archive',tone:'info',title:'Local padrão do terminal',text:`${esc(t.n)}: onde o dispositivo fica. A consulta por local começa por ele (Módulo 3).`,ok:'Salvar',
  body:`<div class="field"><label for="tLoc2">Local padrão</label>${locSel('tLoc2',t.loc,'trm-detail.location-select')}<div id="tLoc2M" class="hint">Cadastre locais em Produtos › Categorias, marcas e locais.</div></div>`,
  onSubmit:c=>{const v=+document.getElementById('tLoc2').value||null;c.error('');c.busy(true);save(()=>{t.loc=v;c.close();renderApp();toast('ok','Local padrão salvo',v?locN(v):'Nenhum')},()=>{c.busy(false);c.error('Não foi possível salvar. Tente de novo.')})}});
 document.querySelector('#layer .modal').dataset.testid='trm-detail.location-dialog';
}
function askRevoke(t){
 modal({icon:'alert',tone:'err',title:`Revogar o terminal “${esc(t.n)}”?`,text:'O dispositivo para de funcionar na hora e qualquer operação em andamento nele é interrompida. Esta ação não pode ser desfeita.',
  body:`<label class="chk"><input type="checkbox" id="ackRev" data-testid="revoke.ack"> Entendo que será preciso cadastrar um novo terminal para voltar a usar este dispositivo.</label>`,gate:'#ackRev',ok:'Revogar terminal',okCls:'dan',
  onSubmit:c=>{c.error('');c.busy(true);save(()=>{t.st='revogado';if(S.newCode&&S.newCode.k===t.k)S.newCode=null;c.close();renderApp();toast('ok','Terminal revogado',`${t.n} não tem mais acesso.`)},()=>{c.busy(false);c.error('Não foi possível revogar. O terminal continua ativo; tente de novo.')})}});
}
