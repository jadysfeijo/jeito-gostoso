/* Adaptador: converte FIXTURES (specifications/fixtures.json) para as estruturas usadas pelo protótipo.
   Cada carregamento da página parte dos mesmos dados; alterações vivem só na memória da sessão. */
const ROLES=Object.fromEntries(Object.entries(FIXTURES.roles).map(([k,v])=>[k,v.label]));
const RDESC=Object.fromEntries(Object.entries(FIXTURES.roles).map(([k,v])=>[k,v.description]));
const SESSION=FIXTURES.session;
const ME=SESSION.employeeId;
const EMP=FIXTURES.employees.map(e=>({id:e.id,n:e.name,roles:[...e.roles],active:e.active,pin:e.hasPin}));
const TSTATUS={active:'ativo',pending:'pendente',revoked:'revogado'};
const TRM=FIXTURES.terminals.map(t=>({k:t.key,n:t.name,id:t.shortId,st:TSTATUS[t.status],tail:t.activationCodeTail||null,loc:t.defaultLocationId??null}));
/* Gerador determinístico (mulberry32) para códigos de ativação: mesma sequência a cada carregamento. */
const rng=(a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296})(FIXTURES.seed);
