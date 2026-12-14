/* ---------- A11 · Categorias, marcas e locais ----------
   Três listas simples (locais de armazenamento desde 10/12/2026, com tipo seco/refrigerado/congelado): cadastrar na própria lista, renomear, desativar e reativar.
   Nome único entre os ativos, sem diferenciar maiúsculas e acentos. Nada é apagado (M2-R13).
   Módulo 3 (1.2.0): quarta lista, Destinos de retirada (withdrawal_destinations): para onde vão os itens retirados nos terminais (T07). */
const RS={add:{cat:'',brand:'',loc:''},addType:'',err:{cat:null,brand:null,loc:null},ren:null,busy:null};
const LOCS=(CATF.locations||[]).map(x=>({...x}));const LDB=()=>S.sim==='empty'?E0:LOCS;
const REF={
 cat:{g:'a',Cap:'Categoria',list:()=>CDB(),one:'categoria',title:'Categorias',newL:'Nova categoria',ph:'Ex.: Laticínios',ex:'Exemplos: Laticínios, Mercearia, Carnes.',
  dup:'Já existe uma categoria ativa com esse nome.',use:x=>PDB().filter(p=>p.categoryId===x.id).length,useL:n=>pl(n,'produto','produtos'),
  t:{box:'cat-refs.categories',input:'cat-refs.category-input',add:'cat-refs.category-add',item:'cat-refs.category',rename:'cat-refs.category-rename',renInput:'cat-refs.category-rename-input',renSave:'cat-refs.category-rename-save',toggle:'cat-refs.category-toggle',err:'cat-refs.category-error'}},
 brand:{g:'a',Cap:'Marca',list:()=>BDB(),one:'marca',title:'Marcas',newL:'Nova marca',ph:'Ex.: Vale Bom',ex:'Opcional nos produtos, como em hortifrúti.',
  dup:'Já existe uma marca ativa com esse nome.',use:x=>PRES.filter(k=>k.brandId===x.id&&k.active).length,useL:n=>pl(n,'apresentação','apresentações'),
  t:{box:'cat-refs.brands',input:'cat-refs.brand-input',add:'cat-refs.brand-add',item:'cat-refs.brand',rename:'cat-refs.brand-rename',renInput:'cat-refs.brand-rename-input',renSave:'cat-refs.brand-rename-save',toggle:'cat-refs.brand-toggle',err:'cat-refs.brand-error'}},
 loc:{g:'o',Cap:'Local',typed:true,list:()=>LDB(),one:'local',title:'Locais de armazenamento',newL:'Novo local',ph:'Ex.: Freezer 1',ex:'Onde os produtos ficam: freezer, câmara, prateleira.',
  dup:'Já existe um local ativo com esse nome.',use:x=>TRM.filter(t=>t.loc===x.id&&t.st!=='revogado').length,useL:n=>`padrão de ${pl(n,'terminal','terminais')}`,
  t:{box:'cat-refs.locations',input:'cat-refs.location-input',add:'cat-refs.location-add',item:'cat-refs.location',rename:'cat-refs.location-rename',renInput:'cat-refs.location-rename-input',renSave:'cat-refs.location-rename-save',toggle:'cat-refs.location-toggle',err:'cat-refs.location-error',type:'cat-refs.location-type',renType:'cat-refs.location-rename-type'}},
dest:{g:'o',Cap:'Destino',list:()=>S.sim==='empty'?E0:DESTS,one:'destino',title:'Destinos de retirada',newL:'Novo destino',ph:'Ex.: Cozinha',ex:'Para onde vão os itens retirados: cozinha, produção, buffet.',
  dup:'Já existe um destino ativo com esse nome.',use:x=>MOVS.filter(m=>m.destinationId===x.id).length,useL:n=>pl(n,'retirada','retiradas'),
  hint:'Nome único entre os destinos ativos. Aparece para escolher na retirada, no terminal.',deact:'Ele deixa de aparecer na retirada dos terminais. As retiradas já registradas continuam com este destino.',
  t:{box:'cat-refs.destinations',input:'cat-refs.destination-input',add:'cat-refs.destination-add',item:'cat-refs.destination',rename:'cat-refs.destination-rename',renInput:'cat-refs.destination-rename-input',renSave:'cat-refs.destination-rename-save',toggle:'cat-refs.destination-toggle',err:'cat-refs.destination-error'}},
};
const locTypeSel=(id,tid,v,dis)=>`<label class="sr" for="${id}">Tipo de armazenamento</label><select class="inp loctype" id="${id}" data-testid="${tid}" ${dis?'disabled':''}><option value="">Tipo…</option>${Object.entries(STOR).map(([k,[l]])=>`<option value="${k}" ${k===v?'selected':''}>${l}</option>`).join('')}</select>`;
const refDup=(k,name,self)=>REF[k].list().some(x=>x.active&&x.id!==self&&norm(x.name)===norm(name));
function refsHTML(){
 const head=`<button type="button" class="btn link back" data-nav="produtos">${ic('cl',16)}Produtos</button><div class="ph"><div><h1>Categorias, marcas e locais</h1><p>Organizam o cadastro de produtos, dos terminais e das retiradas. ${dep('Depende da API do catálogo (backlog); destinos: API-STOCK-DESTINATIONS')}</p></div></div>`;
 if(S.sim==='listError')return head+errCard('Não foi possível carregar categorias, marcas e locais');
 if(S.sim==='loadingPage')return head+`<div class="g-three">${skRows(4)}${skRows(4)}${skRows(4)}</div><div class="g-three ref-row2">${skRows(3)}</div>`;
 return head+roAlert('Seu perfil não permite alterar categorias, marcas e locais.')+`<div class="g-three">${refCard('cat')}${refCard('brand')}${refCard('loc')}</div><div class="g-three ref-row2">${refCard('dest')}</div>`;
}
function refCard(k){
 const R=REF[k],T=R.t,np=noPerm(),L=[...R.list()].sort((a,b)=>(b.active-a.active)||a.name.localeCompare(b.name,'pt-BR')),act=L.filter(x=>x.active).length,err=RS.err[k],busy=RS.busy===k;
 const row=x=>{const ren=RS.ren&&RS.ren.k===k&&RS.ren.id===x.id,n=R.use(x);
  if(ren)return `<li class="ref ren" data-testid="${T.item}" data-id="${x.id}"><form class="refrow" data-refren="${k}" novalidate><label class="sr" for="ren-${k}">Novo nome para ${esc(x.name)}</label><input class="inp" id="ren-${k}" data-testid="${T.renInput}" value="${esc(RS.ren.value)}" autocomplete="off" ${RS.ren.err?'aria-invalid="true"':''} aria-describedby="renm-${k}">${R.typed?locTypeSel('rent-'+k,T.renType,RS.ren.type):''}<button type="submit" class="btn pri sm ${RS.ren.busy?'loading':''}" data-testid="${T.renSave}" ${RS.ren.busy?'disabled':''}>Salvar</button><button type="button" class="btn ghost sm" data-ref-cancel>Cancelar</button></form>${RS.ren.err?`<div class="errmsg" id="renm-${k}" data-testid="${T.err}">${ic('alert',15)}${RS.ren.err}</div>`:''}</li>`;
  return `<li class="ref ${x.active?'':'off'}" data-testid="${T.item}" data-id="${x.id}"><div class="ref-n"><b>${esc(x.name)}</b><span>${R.typed?`${storT(x.storageType)} · `:''}${n?R.useL(n):'Sem uso'}</span></div>${x.active?'':`<span class="badge b-off"><span class="dot"></span>Inativ${R.g}</span>`}
   ${np?'':`<div class="ref-a"><button type="button" class="btn ghost sm icon" data-ref-ren="${k}" data-id="${x.id}" data-testid="${T.rename}" aria-label="${R.typed?'Editar':'Renomear'} ${esc(x.name)}">${ic('edit',16)}</button><button type="button" class="btn ghost sm" data-ref-toggle="${k}" data-id="${x.id}" data-testid="${T.toggle}">${x.active?'Desativar':'Reativar'}</button></div>`}</li>`};
 return `<section class="card refcard" data-testid="${T.box}" aria-labelledby="rh-${k}"><div class="card-h"><div><h3 id="rh-${k}">${R.title}</h3><p class="sub2">${L.length?pl(act,'ativ'+R.g,'ativ'+R.g+'s'):R.ex}</p></div></div>
  ${np?'':`<form class="card-b refadd" data-refadd="${k}" novalidate><label for="add-${k}">${R.newL}</label><div class="refrow"><input class="inp" id="add-${k}" data-testid="${T.input}" value="${esc(RS.add[k])}" placeholder="${R.ph}" autocomplete="off" ${err?'aria-invalid="true"':''} aria-describedby="addm-${k}" ${busy?'disabled':''}>${R.typed?locTypeSel('addt-'+k,T.type,RS.addType,busy):''}<button type="submit" class="btn pri ${busy?'loading':''}" data-testid="${T.add}" ${busy?'disabled':''}>${ic('plus',16)}Adicionar</button></div>${err?`<div class="errmsg" id="addm-${k}" data-testid="${T.err}">${ic('alert',15)}${err}</div>`:`<div class="hint" id="addm-${k}">${R.hint?R.hint:R.typed?'Nome único entre os locais ativos. O tipo ajuda a conferir os produtos no Módulo 3.':`O nome precisa ser único entre ${R.one==='marca'?'as marcas':'as categorias'} ativas.`}</div>`}</form>`}
  ${L.length?`<ul class="reflist">${L.map(row).join('')}</ul>`:`<div class="card-b"><p class="tx3" data-testid="cat-refs.empty">${R.g==='a'?'Nenhuma':'Nenhum'} ${R.one} ainda. ${R.ex}</p></div>`}
 </section>`;
}
function refAdd(k,hold){
 const R=REF[k],i=dev.querySelector('#add-'+k);RS.add[k]=i.value;const v=i.value.trim().replace(/\s+/g,' ');
 const ty=R.typed?dev.querySelector('#addt-'+k).value:null;if(R.typed)RS.addType=ty;
 RS.err[k]=!v?`Informe o nome d${R.g} ${R.one}.`:refDup(k,v)?R.dup:R.typed&&!ty?'Escolha o tipo de armazenamento.':null;
 if(RS.err[k]){renderApp();focusSel('#add-'+k);return}
 RS.busy=k;renderApp();if(hold)return;
 save(()=>{const arr=k==='cat'?CATS:k==='brand'?BRANDS:k==='dest'?DESTS:LOCS;arr.push({id:Math.max(0,...arr.map(x=>x.id))+1,name:v,active:true,...(R.typed?{storageType:ty}:{})});RS.busy=null;RS.add[k]='';if(R.typed)RS.addType='';renderApp();focusSel('#add-'+k);toast('ok',`${R.Cap} adicionad${R.g}`,v)},
  ()=>{RS.busy=null;RS.err[k]='Não foi possível salvar. Verifique a conexão e tente de novo.';renderApp()});
}
function refRename(hold){
 const r=RS.ren,R=REF[r.k],i=dev.querySelector('#ren-'+r.k);r.value=i.value;const v=i.value.trim().replace(/\s+/g,' ');
 if(R.typed)r.type=dev.querySelector('#rent-'+r.k).value;
 r.err=!v?`Informe o nome d${R.g} ${R.one}.`:refDup(r.k,v,r.id)?R.dup:R.typed&&!r.type?'Escolha o tipo de armazenamento.':null;
 if(r.err){renderApp();focusSel('#ren-'+r.k);return}
 r.busy=true;renderApp();if(hold)return;
 save(()=>{const x=R.list().find(z=>z.id===r.id);x.name=v;if(R.typed)x.storageType=r.type;RS.ren=null;renderApp();toast('ok',R.typed?'Local atualizado':'Nome atualizado',v)},()=>{r.busy=false;r.err='Não foi possível salvar. Verifique a conexão e tente de novo.';renderApp()});
}
function refToggle(k,id){
 const R=REF[k],x=R.list().find(z=>z.id===id),n=R.use(x);
 if(!x.active){if(refDup(k,x.name,x.id)){toast('warn','Não foi possível reativar',`${R.dup} Renomeie antes de reativar.`);return}
  save(()=>{x.active=true;renderApp();toast('ok',`${R.Cap} reativad${R.g}`,x.name)},()=>toast('err','Não foi possível reativar','Verifique a conexão e tente de novo.'));return}
 modal({icon:'alert',tone:'warn',title:`Desativar ${R.g} ${R.one} “${esc(x.name)}”?`,text:R.deact?R.deact:R.typed?'Ele deixa de aparecer como opção de local padrão dos terminais. Você pode reativá-lo quando quiser.':`Ela deixa de aparecer no cadastro de produtos. Você pode reativá-la quando quiser.`,ok:`Desativar ${R.one}`,okCls:'dan',
  body:n&&!R.deact?`<div class="alert al-info">${ic('info',20)}<div><b>${R.typed?`${pl(n,'terminal usa','terminais usam')} este local como padrão.`:`${R.useL(n)} ${n===1?'usa':'usam'} esta ${R.one}.`}</b>${n===1?'Ele continua':'Eles continuam'} como ${n===1?'está':'estão'}.</div></div>`:'',
  onSubmit:m=>{m.error('');m.busy(true);save(()=>{x.active=false;m.close();renderApp();toast('ok',`${R.Cap} desativad${R.g}`,x.name)},()=>{m.busy(false);m.error('Não foi possível desativar. Tente de novo.')})}});
}
function refClick(t){
 const rn=t.closest('[data-ref-ren]');if(rn){const k=rn.dataset.refRen,x=REF[k].list().find(z=>z.id===+rn.dataset.id);RS.ren={k,id:x.id,value:x.name,type:x.storageType||'',err:null,busy:false};renderApp();focusSel('#ren-'+k);return true}
 if(t.closest('[data-ref-cancel]')){const k=RS.ren?.k;RS.ren=null;renderApp();return true}
 const tg=t.closest('[data-ref-toggle]');if(tg){refToggle(tg.dataset.refToggle,+tg.dataset.id);return true}
 return false;
}
function refInput(t){const m=t.id.match(/^add-(cat|brand|loc)$/);if(m){RS.add[m[1]]=t.value;return true}return false}
function refAfter(){
 dev.querySelectorAll('[data-refadd]').forEach(f=>f.onsubmit=e=>{e.preventDefault();refAdd(f.dataset.refadd)});
 dev.querySelectorAll('[data-refren]').forEach(f=>f.onsubmit=e=>{e.preventDefault();refRename()});
}
