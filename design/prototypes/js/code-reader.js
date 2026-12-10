/* ---------- Componente: Leitor de código (DS · M2-R08) ----------
   Um campo só para leitor USB (digita rápido e termina com Enter), câmera e digitação.
   Não registra a forma de entrada. Detecta o tipo pelo formato; o dígito verificador
   só é conferido em EAN-8, EAN-13, UPC-A e GTIN-14. "Outro" aceita qualquer sequência.
   Reutilizado em A10 e, depois, nos terminais (T04, T05) e nos Módulos 3 a 7. */
const SYM={ean8:'EAN-8',ean13:'EAN-13',upca:'UPC-A',gtin14:'GTIN-14',other:'Outro'};
const SYM_LEN={8:'ean8',12:'upca',13:'ean13',14:'gtin14'};
const cleanCode=v=>String(v||'').trim();
const detectSym=v=>{const c=cleanCode(v);return /^\d+$/.test(c)&&SYM_LEN[c.length]||'other'};
function checkDigitOk(code){const d=cleanCode(code);if(!/^\d+$/.test(d))return false;let s=0;for(let i=d.length-2,w=3;i>=0;i--,w=w===3?1:3)s+=+d[i]*w;return (10-s%10)%10===+d[d.length-1]}
/* Avalia o código para o tipo marcado. Retorna {ok, kind, msg}. kind: empty | ok | other | length | digit */
function evalCode(code,sym){
 const c=cleanCode(code);
 if(!c)return {ok:false,kind:'empty',msg:'Leia ou digite o código.'};
 if(sym==='other')return {ok:true,kind:'other',msg:'Tipo Outro: o código é aceito como foi lido, sem conferência.'};
 const len={ean8:8,upca:12,ean13:13,gtin14:14}[sym];
 if(!/^\d+$/.test(c)||c.length!==len)return {ok:false,kind:'length',msg:`${SYM[sym]} tem ${len} números. Confira o código ou marque o tipo como Outro.`};
 if(!checkDigitOk(c))return {ok:false,kind:'digit',msg:'Dígito verificador inválido. Leia de novo ou confira a digitação.'};
 return {ok:true,kind:'ok',msg:`${SYM[sym]} · dígito verificador conferido.`};
}
/* Marcação. o = {id, value, sym, msg:{kind,text}|null, disabled, label, hint, autofocus} */
function codeReaderHTML(o={}){
 const id=o.id||'cr',v=o.value||'',sym=o.sym||(v?detectSym(v):'ean13'),m=o.msg;
 const bad=m&&['length','digit','dup','empty','fail'].includes(m.kind);
 const meta=m?`<div class="cr-msg ${bad?'errmsg':m.kind==='other'?'cr-info':'cr-ok'}" id="${id}M" data-testid="code-reader.message" data-kind="${m.kind}">${ic(bad?'alert':m.kind==='other'?'info':'ok',15)}<span>${m.text}</span></div>`
   :`<div class="hint" id="${id}M">${o.hint||'Leitor USB: clique no campo e leia. Também dá para digitar ou usar a câmera.'}</div>`;
 return `<div class="field creader" data-testid="code-reader" data-sym="${v?sym:''}">
  <label for="${id}">${o.label||'Código de barras'}</label>
  <div class="cr-row">
   <div class="ctrl">${ic('barcode',18,'lead')}<input class="inp mono has-act" id="${id}" data-testid="code-reader.input" value="${esc(v)}" placeholder="Leia ou digite o código" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" aria-describedby="${id}M" ${bad?'aria-invalid="true"':''} ${o.disabled?'disabled':''}><button type="button" class="act" data-cr-cam="${id}" data-testid="code-reader.camera" aria-label="Ler com a câmera" ${o.disabled?'disabled':''}>${ic('camera',18)}</button></div>
   <div class="cr-type"><label class="sr" for="${id}T">Tipo do código</label><select class="inp" id="${id}T" data-testid="code-reader.type" ${o.disabled?'disabled':''}>${Object.entries(SYM).map(([k,l])=>`<option value="${k}" ${k===sym?'selected':''}>${l}</option>`).join('')}</select></div>
  </div>
  ${meta}</div>`;
}
/* Liga o comportamento: digitar/ler atualiza o tipo detectado (se o usuário não escolheu outro); Enter envia. */
function bindCodeReader(scope,id,{onSubmit,onChange}={}){
 const inp=scope.querySelector('#'+id),sel=scope.querySelector('#'+id+'T');if(!inp)return;
 let manual=false;
 sel.addEventListener('change',()=>{manual=true;onChange?.()});
 inp.addEventListener('input',()=>{if(!manual)sel.value=inp.value.trim()?detectSym(inp.value):'ean13';inp.closest('.creader').dataset.sym=inp.value.trim()?sel.value:'';onChange?.()});
 inp.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();onSubmit?.()}});
 scope.querySelector(`[data-cr-cam="${id}"]`)?.addEventListener('click',()=>cameraRead(code=>{inp.value=code;manual=false;inp.dispatchEvent(new Event('input'));inp.focus();onSubmit?.()}));
}
/* Câmera no admin: visor simulado. No protótipo, "Simular leitura" devolve um código fictício. */
function cameraRead(done){
 const sample=FIXTURES.demo.catalog.newValidCode;
 const L=document.createElement('div');const h=host(),inDev=h.id==='device';
 L.className='layer'+(inDev?' in-device':'')+(inDev&&h.dataset.bp==='m'?' sheet':'');L.id='camLayer';
 L.innerHTML=`<div class="scrim"></div><div class="modal" role="dialog" aria-modal="true" aria-labelledby="camT" data-testid="code-reader.camera-dialog">
  <div class="modal-h"><span class="m-ico info">${ic('camera',20)}</span><div><h2 id="camT">Ler com a câmera</h2><p>Aponte para o código de barras. A leitura é automática.</p></div></div>
  <div class="modal-b"><div class="cr-view" aria-hidden="true"><i></i><i></i><i></i><i></i><span></span></div>
   <div class="proto" style="margin-top:12px"><span>Protótipo</span><button type="button" class="btn sec sm" data-testid="proto.camera-read" data-cam-ok>Simular leitura</button></div></div>
  <div class="modal-f"><button type="button" class="btn sec" data-cam-x>Cancelar</button></div></div>`;
 h.appendChild(L);
 const close=()=>L.remove();
 L.querySelector('[data-cam-x]').onclick=close;L.querySelector('.scrim').onclick=close;
 L.querySelector('[data-cam-ok]').onclick=()=>{close();done(sample)};
 L.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();close()}});
 L.querySelector('[data-cam-ok]').focus();
}
