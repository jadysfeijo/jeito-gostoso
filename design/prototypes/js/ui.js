const ini=n=>n.split(' ').map(w=>w[0]).slice(0,2).join('');
const avc=i=>['','c2','c3','c4'][i%4];
const roleB=r=>`<span class="badge b-role ${r==='administrator'?'admin':''}">${ROLES[r]}</span>`;
const stB=a=>a?`<span class="badge b-ok"><span class="dot"></span>Ativo</span>`:`<span class="badge b-off"><span class="dot"></span>Inativo</span>`;
const pinB=p=>p?`<span class="badge b-info">${ic('key',13)}PIN configurado</span>`:`<span class="badge b-warn">${ic('alert',13)}Sem PIN</span>`;
const tB=s=>({ativo:`<span class="badge b-ok"><span class="dot"></span>Ativo</span>`,pendente:`<span class="badge b-info">${ic('clock',13)}Aguardando ativação</span>`,revogado:`<span class="badge b-err">${ic('xc',13)}Revogado</span>`})[s];

/* ---------- Toast & Modal (compartilhados) ---------- */
const host=()=>document.body.dataset.view==='app'?document.getElementById('device'):document.body;
function toast(type,title,msg){
  const box=document.body.dataset.view==='app'?document.querySelector('#device .toasts'):document.getElementById('toastsDS');
  if(!box)return;
  const icn={ok:'ok',err:'xc',warn:'alert',info:'info'}[type];
  const t=document.createElement('div');t.className='toast';t.dataset.testid='toast';t.dataset.type=type;
  t.innerHTML=`${ic(icn,20,'t-'+type)}<div><b>${esc(title)}</b>${msg?`<span>${esc(msg)}</span>`:''}</div><button type="button" aria-label="Fechar notificação">${ic('x',16)}</button>`;
  t.querySelector('button').onclick=()=>t.remove();
  box.appendChild(t);while(box.children.length>2)box.firstElementChild.remove();setTimeout(()=>t.remove(),type==='err'?8000:4500);
}
let lastFocus=null;
function modal({icon='info',tone='info',title,text,body='',ok='Confirmar',okCls='pri',cancel='Cancelar',dismiss=true,onOk,onSubmit,onOpen,gate}){
  closeModal();lastFocus=document.activeElement;
  const h=host(),inDev=h.id==='device',sheet=inDev&&h.dataset.bp==='m';
  const L=document.createElement('div');L.className='layer'+(inDev?' in-device':'')+(sheet?' sheet':'');L.id='layer';
  L.innerHTML=`<div class="scrim"></div><div class="modal" data-testid="modal" role="dialog" aria-modal="true" aria-labelledby="mT" aria-describedby="mD">
   <div class="modal-h"><span class="m-ico ${tone}">${ic(icon,20)}</span><div><h2 id="mT">${title}</h2><p id="mD">${text}</p></div></div>
   ${body?`<div class="modal-b">${body}</div>`:''}
   <div class="modal-b" id="mErr" style="padding-top:0"></div>
   <div class="modal-f">${cancel?`<button type="button" class="btn sec" data-testid="modal.cancel" data-x>${cancel}</button>`:''}<button type="button" class="btn ${okCls}" data-testid="modal.confirm" data-ok ${gate?'disabled':''}>${ok}</button></div></div>`;
  h.appendChild(L);
  const okB=L.querySelector('[data-ok]');
  if(gate){const g=L.querySelector(gate);g.onchange=()=>okB.disabled=!g.checked}
  if(dismiss){L.querySelector('.scrim').onclick=closeModal}
  L.querySelector('[data-x]')?.addEventListener('click',closeModal);
  okB.onclick=()=>{
    if(onSubmit){const ctl={L,close:closeModal,
      busy:b=>{okB.classList.toggle('loading',b);okB.disabled=b;L.querySelectorAll('input,[data-x],.act').forEach(x=>x.disabled=b);L.dataset.dismiss=b?'':(dismiss?'1':'')},
      error:m=>{L.querySelector('#mErr').innerHTML=m?`<div class="alert al-err" style="margin-top:16px" role="alert" data-testid="modal.error">${ic('xc',20)}<div>${m}</div></div>`:''}};
      onSubmit(ctl);return}
    if(onOk){okB.classList.add('loading');setTimeout(()=>{closeModal();onOk()},900)}else closeModal()};
  L.addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.matches('input:not([type=checkbox])')){e.preventDefault();okB.click()}});
  L.dataset.dismiss=dismiss?'1':'';
  onOpen?.(L);
  (L.querySelector('.modal-b input')||L.querySelector('[data-x]')||okB).focus();
}
function closeModal(){const L=document.getElementById('layer');if(L){L.remove();lastFocus?.focus?.()}}
