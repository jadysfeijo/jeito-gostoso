/* ================= MÓDULO 3 · ESTOQUE (dados do protótipo) =================
   Regras: docs/modules/module3-stock-decisions.md (M3-R01…R18). Fonte: specifications/fixtures.json → stock.
   Saldo = soma dos lotes (BULK) + embalagens em estoque (PACKAGE), sempre inteiro na unidade-base (M3-R01). */
const STF=FIXTURES.stock;
const LOTS=STF.lots.map(x=>({...x})),PKGS=STF.packages.map(x=>({...x})),DESTS=STF.destinations.map(x=>({...x})),MOVS=STF.movements.map(x=>({...x,items:x.items.map(i=>({...i}))}));
let NEXT_PKG=STF.nextPackageNumber;
const PKG_ST={in_stock:'Em estoque',withdrawn:'Retirada',discarded:'Descartada',adjusted_out:'Baixada por ajuste'};
const MOV_K={receipt:['Entrada','in'],withdrawal:['Retirada','out'],transfer:['Transferência','move'],discard:['Descarte','out'],adjust_in:['Ajuste (+)','in'],adjust_out:['Ajuste (−)','out']};
const DISCARD_R={expired:'Vencido',spoiled:'Estragado',damaged:'Avaria',other:'Outro'};
const LDBx=()=>typeof LDB==='function'?LDB():[];
const locById=id=>LDBx().find(l=>l.id===id)||(typeof LOCS!=='undefined'?LOCS.find(l=>l.id===id):null);
const destN=id=>DESTS.find(d=>d.id===id)?.name||'—';
const stockAt=(pid,loc)=>LOTS.filter(l=>l.productId===pid&&(loc==null||l.locationId===loc)).reduce((a,l)=>a+l.quantity,0)+PKGS.filter(k=>k.productId===pid&&k.status==='in_stock'&&(loc==null||k.locationId===loc)).reduce((a,k)=>a+k.quantity,0);
const stockTotal=pid=>stockAt(pid,null);
const pkgsOf=(pid,loc)=>PKGS.filter(k=>k.productId===pid&&k.status==='in_stock'&&(loc==null||k.locationId===loc));
const lotsOf=(pid,loc)=>LOTS.filter(l=>l.productId===pid&&l.quantity>0&&(loc==null||l.locationId===loc)).sort(lotOrder);
/* M3-R03: primeiro os que vencem antes, depois os sem validade pela ordem de entrada */
function lotOrder(a,b){if(a.expiry&&b.expiry)return a.expiry.localeCompare(b.expiry);if(a.expiry)return -1;if(b.expiry)return 1;return a.receivedAt.localeCompare(b.receivedAt)}
function stockByLoc(pid){const m=new Map();LOTS.filter(l=>l.productId===pid&&l.quantity>0).forEach(l=>m.set(l.locationId,(m.get(l.locationId)||0)+l.quantity));pkgsOf(pid).forEach(k=>m.set(k.locationId,(m.get(k.locationId)||0)+k.quantity));return [...m.entries()].map(([loc,q])=>({loc,q})).sort((a,b)=>b.q-a.q)}
/* situação para A12 */
function stockSit(p){const t=stockTotal(p.id);if(t<=0)return 'none';if(p.minStock!=null&&t<p.minStock)return 'low';return 'ok'}
const SIT={ok:['Suficiente','b-ok'],low:['Abaixo do mínimo','b-warn'],none:['Sem estoque','b-err']};
const sitB=s=>`<span class="badge ${SIT[s][1]}" data-sit="${s}"><span class="dot"></span>${SIT[s][0]}</span>`;
const fmtDT=s=>{const [d,t]=s.split('T');return `${d.split('-').reverse().join('/')}${t?` às ${t}`:''}`};
const fmtDate=s=>s?s.split('T')[0].split('-').reverse().join('/'):'';
const brl=c=>(c/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const empN=id=>EMP.find(e=>e.id===id)?.n||'—';
const trmN=k=>TRM.find(t=>t.k===k)?.n||'—';
/* aplica uma movimentação ao estado (protótipo do motor DB-STOCK-ENGINE): devolve itens com pedida/aplicada/diferença */
function applyBulkOut(pid,loc,qty){let rest=qty;for(const l of lotsOf(pid,loc)){if(!rest)break;const take=Math.min(l.quantity,rest);l.quantity-=take;rest-=take}return {applied:qty-rest,shortfall:rest}}
function addLot(pid,loc,qty,exp,at){const l=LOTS.find(x=>x.productId===pid&&x.locationId===loc&&(x.expiry||null)===(exp||null));if(l)l.quantity+=qty;else LOTS.push({id:Date.now()+Math.random(),productId:pid,locationId:loc,expiry:exp||null,quantity:qty,receivedAt:at})}
