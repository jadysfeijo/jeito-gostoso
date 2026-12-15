function renderApp(){
 closeRM();
 const bp=dev.dataset.bp;
 if(S.sim==='loadingSession'){root.innerHTML=`<div class="splash" data-testid="state.session-loading"><div>${mark(56)}<p>${ic('loader',18,'spin')} Verificando sua sessão…</p></div></div>`;return}
 if(!S.auth){root.innerHTML=authHTML();root.dataset.page='auth';return}
 if(S.sim==='denied'){root.innerHTML=`<div class="full" data-testid="state.access-denied"><div class="card"><span class="m-ico err" style="width:56px;height:56px;margin:0 auto">${ic('lock',26)}</span><h1>Acesso não autorizado</h1><p>A conta <b>${esc(FIXTURES.deniedAccount.email)}</b> entrou, mas não tem perfil de Administrador. Peça acesso a um administrador ou entre com outra conta.</p><div style="margin-top:22px;display:flex;flex-direction:column;gap:8px"><button type="button" class="btn pri lg" data-act="relogin">${ic('logout',18)}Sair e entrar com outra conta</button></div></div></div>`;return}
 if(S.page==='funcDet'&&!cur()&&S.sim!=='loadingPage'&&S.sim!=='listError')S.page='funcionarios';
 const rail=bp==='t'||(bp==='d'&&S.collapsed);
 if(S.page==='trmDet'&&!curT()&&S.sim!=='loadingPage'&&S.sim!=='listError')S.page='terminais';
 if(S.page==='prodDet'&&!curP()&&S.sim!=='loadingPage'&&S.sim!=='listError')S.page='produtos';
 if(S.page==='prodForm'&&!PS.form)S.page='produtos';
 const body={painel:dashHTML,funcionarios:listHTML,funcDet:detailHTML,terminais:trmListHTML,trmDet:trmDetHTML,produtos:prodListHTML,prodDet:prodDetHTML,prodForm:prodFormHTML,catalogo:refsHTML,estoque:stockListHTML,estDet:stockDetHTML,movimentacoes:movListHTML}[S.page]();
 const keep=dev.querySelector('#content')?.scrollTop||0,samePage=root.dataset.page===S.page+':'+S.empId+':'+S.trmId+':'+PS.prodId;
 root.innerHTML=`<div class="shell">${bp==='m'?'':sbHTML(rail)}<div class="main">${hdrHTML()}
  ${S.sim==='offline'?`<div class="banner" role="alert" data-testid="shell.offline-banner">${ic('wifiOff',20)}<span><b>Sem conexão com o servidor.</b> As informações podem estar desatualizadas e as alterações não serão salvas.</span><button type="button" class="btn sec sm" data-act="retry">${ic('refresh',14)}Tentar de novo</button></div>`:''}
  <div class="content" id="content"><div class="wrap">${body}</div></div></div></div>
  ${S.drawer&&bp!=='d'?`<div class="drawer-l"><div class="scrim" data-act="closeDrawer"></div><div class="drawer">${sbHTML(false)}</div></div>`:''}`;
 root.dataset.page=S.page+':'+S.empId+':'+S.trmId+':'+PS.prodId;
 catAfter();
 if(samePage)dev.querySelector('#content').scrollTop=keep;
 if(S.drawer)dev.querySelector('.drawer .nv')?.focus();
}
dev.addEventListener('click',e=>{
 const t=e.target;
 if(t.closest('.layer'))return;
 if(S.newCode&&!S.newCode.ack&&!t.closest('#codecard')){const nav=t.closest('[data-nav],[data-emp],[data-trm],[data-filter],[data-tfilter],[data-act=logout],[data-act=newTrm],.nv');
  if(nav&&!(nav.dataset.trm&&+nav.dataset.trm===S.newCode.k&&S.page==='trmDet')){e.stopPropagation();modal({icon:'alert',tone:'warn',title:'Sair sem anotar o código?',text:'O código de ativação deste terminal não será exibido de novo. Sem ele, o dispositivo não pode ser ativado.',ok:'Sair mesmo assim',cancel:'Voltar ao código',onSubmit:c=>{c.close();S.newCode=null;nav.click()}});return}}
 if(!t.closest('[data-rm],[data-rt]'))closeRM();
 if(stkClick(t))return;
 if(catClick(t))return;
 const rm=t.closest('[data-rm]');if(rm){openRM(rm,+rm.dataset.rm);return}
 const rtb=t.closest('[data-rt]');if(rtb){openRT(rtb,+rtb.dataset.rt);return}
 const tk=t.closest('[data-trm]');if(tk){S.menu=false;S.drawer=false;goTrm(+tk.dataset.trm,tk.dataset.sec);return}
 const tfl=t.closest('[data-tfilter]');if(tfl){TF.q='';TF.st=tfl.dataset.tfilter;S.page='terminais';renderApp();return}
 const op=t.closest('[data-emp]');if(op){S.menu=false;S.drawer=false;goEmp(+op.dataset.emp);return}
 const fl=t.closest('[data-filter]');if(fl){Object.assign(F,{q:'',st:'ativos',role:'todos',pin:'todos',pg:1});if(fl.dataset.filter==='nopin')F.pin='sem';else F.role='sem';S.page='funcionarios';renderApp();return}
 const pg=t.closest('#empRes [data-p]');if(pg){if(!pg.disabled){F.pg=+pg.dataset.p;refreshRes();dev.querySelector('#content').scrollTop=0}return}
 const n=t.closest('[data-nav]');if(n){S.page=n.dataset.nav;S.drawer=false;S.menu=false;S.created=null;renderApp();const c=dev.querySelector('#content');if(c)c.scrollTop=0;return}
 const st=t.closest('[data-stub]');if(st){toast('info',`${st.dataset.stub}: próxima etapa`,'Faz parte das telas de Terminais.');return}
 if(t.closest('.nv[aria-disabled=true]')){toast('info','Módulo em breve','Ainda não está disponível nesta fase.');return}
 const a=t.closest('[data-act]');
 if(!a){if(S.menu&&!t.closest('.usr')){S.menu=false;renderApp()}return}
 const k=a.dataset.act,emp=a.dataset.id?DB().find(x=>x.id===+a.dataset.id):cur();
 if(k==='collapse'){S.collapsed=!S.collapsed;renderApp()}
 else if(k==='drawer'){S.drawer=true;renderApp()}
 else if(k==='closeDrawer'){S.drawer=false;renderApp()}
 else if(k==='user'){S.menu=!S.menu;renderApp();if(S.menu)dev.querySelector('.menu button')?.focus()}
 else if(k==='logout'){signOut('loggedOut')}
 else if(k==='retry'){S.sim='loadingPage';sync();renderApp();setTimeout(()=>{S.sim='normal';sync();renderApp();toast('ok','Dados atualizados','A conexão voltou.')},1100)}
 else if(k==='relogin'){S.sim='normal';sync();signOut(null)}
 else if(k==='newEmp')newEmp();
 else if(k==='sort'){F.asc=!F.asc;refreshRes();focusSel('[data-act=sort]')}
 else if(k==='clearF'){Object.assign(F,{q:'',st:'todos',role:'todos',pin:'todos',pg:1});renderApp();focusSel('#fq')}
 else if(k==='perm'&&emp)goEmp(emp.id,'perm');
 else if(k==='pin'&&emp)pinModal(emp);
 else if(k==='deact'&&emp)askDeact(emp);
 else if(k==='react'&&emp)react(emp);
 else if(k==='newTrm')newTrm();
 else if(k==='trmLoc'){const tr=curT();if(tr)askTrmLoc(tr)}
 else if(k==='tclear'){TF.q='';TF.st='todos';renderApp();focusSel('#tq')}
 else if(k==='revoke'){const tr=TDB().find(x=>x.k===+a.dataset.k);if(tr)askRevoke(tr)}
 else if(k==='simActivate'){const tr=curT();if(tr){tr.st='ativo';if(S.newCode&&S.newCode.k===tr.k)S.newCode=null;renderApp();toast('ok','Terminal ativado',`${tr.n} está pronto para uso.`)}}
 else if(k==='copyCode'){const code=S.newCode?.code||'';try{navigator.clipboard.writeText(code).then(()=>{S.newCode.copied=true;toast('ok','Código copiado','Cole no dispositivo para ativar.')},()=>toast('warn','Não foi possível copiar','Selecione o código e copie manualmente.'))}catch(_){toast('warn','Não foi possível copiar','Selecione o código e copie manualmente.')}}
 else if(k==='ackCode'){if(S.newCode){S.newCode=null;renderApp();focusSel('#ativ h3');toast('info','Código ocultado','Ele não será exibido de novo.')}}
});
dev.addEventListener('change',e=>{const t=e.target;
 if(t.matches('[data-role]'))return roleChange(t);
 if(stkChange(t))return;
 if(catChange(t))return;
 if(t.id==='tst'){TF.st=t.value;refreshTRes();return}
 const key={fst:'st',frole:'role',fpin:'pin'}[t.id];if(key){F[key]=t.value;F.pg=1;refreshRes()}
});
dev.addEventListener('input',e=>{if(stkInput(e.target))return;if(catInput(e.target))return;if(e.target.id==='fq'){F.q=e.target.value;F.pg=1;refreshRes()}if(e.target.id==='tq'){TF.q=e.target.value;refreshTRes()}});
dev.addEventListener('scroll',closeRM,true);
const simSel=document.getElementById('simSel');
const sync=()=>{simSel.value=S.sim};
simSel.onchange=()=>{if(simSel.value==='loggedOut'){S.sim='normal';S.next=S.page==='painel'?null:S.page;closeModal();signOut(null,true);return}S.sim=simSel.value;if(S.sim==='empty'||S.sim==='denied')S.newCode=null;S.menu=false;S.busyRole=null;S.errRole=null;closeModal();renderApp();
 if(S.sim==='expired')setTimeout(()=>mExp(()=>{S.sim='normal';sync();S.next=S.page;signOut('expired',true)}),60);
 if(S.sim==='loadingSession')setTimeout(()=>{if(S.sim==='loadingSession'){S.sim='normal';sync();renderApp()}},2200);
};
document.getElementById('soonChk').onchange=e=>{S.soon=e.target.checked;renderApp()};
document.getElementById('depChk').onchange=e=>{S.deps=e.target.checked;renderApp()};
document.querySelectorAll('[data-vp]').forEach(b=>b.onclick=()=>{S.vp=b.dataset.vp;document.querySelectorAll('[data-vp]').forEach(x=>x.setAttribute('aria-pressed',x===b));dev.className='device '+(S.vp==='desktop'?'':S.vp);closeModal();closeRM()});
