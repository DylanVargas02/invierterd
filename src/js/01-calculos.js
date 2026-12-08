/* ---------- Utilidades ---------- */
const $=s=>document.querySelector(s);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const nf={};
const SYM={DOP:'RD$',USD:'US$',EUR:'€'};
function fmt(v,cur,dec=2){const k='n'+dec;nf[k]=nf[k]||new Intl.NumberFormat('en-US',{minimumFractionDigits:dec,maximumFractionDigits:dec});const n=nf[k].format(Math.abs(v));return (v<0&&Math.abs(v)>=Math.pow(10,-dec)/2?'-':'')+(SYM[cur]||cur+' ')+n}
function conv(v,from,to){return v*S.rates[from]/S.rates[to]}
function split(v,cur,dec){const s=fmt(v,cur,dec);const i=s.search(/[.,]\d+$/);return i<0?esc(s):esc(s.slice(0,i))+'<span class="dec">'+esc(s.slice(i))+'</span>'}
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Lectura de montos tal como se escriben en RD: 1500 · 1,500 · 1,500.00 · RD$1,500 · 1.500 · 1 500 · 1.500,50 */
function money(v){
  let s=String(v==null?'':v).trim().replace(/[^\d.,-]/g,'');
  if(!/\d/.test(s))return NaN;
  const neg=s.charAt(0)==='-'; s=s.replace(/-/g,'');
  const c=s.lastIndexOf(','), d=s.lastIndexOf('.');
  if(c>-1&&d>-1){const dec=c>d?',':'.';s=s.split(dec===','?'.':',').join('').replace(dec,'.')}
  else if(c>-1){s=/^\d{1,3}(,\d{3})+$/.test(s)?s.replace(/,/g,''):s.replace(/,(?=[^,]*$)/,'.').replace(/,/g,'')}
  else if(d>-1){if(/^\d{1,3}(\.\d{3})+$/.test(s))s=s.replace(/\./g,'');else{const p=s.split('.');if(p.length>2)s=p.slice(0,-1).join('')+'.'+p[p.length-1]}}
  const n=parseFloat(s);return neg?-n:n;
}
/* Tasas y tipo de cambio: aceptan coma o punto decimal (9,25 = 9.25) */
function rate(v){return parseFloat(String(v==null?'':v).trim().replace(/[%\s]/g,'').replace(',','.'))}

/* Logos de los puestos de bolsa (versión reducida para íconos); el resto usa distintivos propios: siglas + forma/color del sector */
const INST={
  'Banco Popular':['BP','banco'],'Banreservas':['BR','banco'],'Banco BHD':['BHD','banco'],'Scotiabank':['SB','banco'],
  'Banco Santa Cruz':['SC','banco'],'Banco Caribe':['CA','banco'],'Banco Ademi':['AD','banco'],'Banco Promerica':['PR','banco'],
  'Banco Vimenca':['VI','banco'],'Banco López de Haro':['LH','banco'],'Citibank':['CI','banco'],'Banesco':['BN','banco'],
  'APAP':['AP','asoc'],'Asociación Cibao':['AC','asoc'],'Asociación La Nacional':['LN','asoc'],
  'AFI Universal':['AU','afi'],'AFI Popular':['AFP','afi'],'AFI Reservas':['AFR','afi'],'JMMB Funds':['JM','afi'],
  'Ministerio de Hacienda':['MH','gov'],'Banco Central':['BCR','gov'],
  'Banco BDI':['BDI','banco'],'Banco Lafise':['LF','banco'],'Banco Activo':['AC','banco'],'ALAVER':['AL','asoc'],'Asociación Duarte':['AD','asoc'],
  'Inversiones Popular':['IP','bolsa'],'Inversiones & Reservas':['IR','bolsa'],'Parallax Valores (Parval)':['PV','bolsa'],'United Capital':['UC','bolsa'],'JMMB Puesto de Bolsa':['JM','bolsa'],
  'Alpha Inversiones':['AL','bolsa'],'Excel Puesto de Bolsa':['EX','bolsa'],'CCI Puesto de Bolsa':['CCI','bolsa'],'Inversiones Santa Cruz':['IS','bolsa'],'Citinversiones':['CT','bolsa'],'Interval Puesto de Bolsa':['IN','bolsa'],'Primma Valores':['PM','bolsa'],'Vertex Valores':['VX','bolsa'],'BHD Puesto de Bolsa':['BHD','bolsa'],'Capitalia':['CP','bolsa']
};
const SECTOR={banco:'Banco',asoc:'Asociación de ahorros',bolsa:'Puesto de bolsa',afi:'Fondo / AFI',gov:'Emisor público',coop:'Cooperativa',corp:'Corporación de crédito',afp:'AFP'};
function instInfo(name){
  if(INST[name])return INST[name];
  const n=(name||'?').trim(), low=n.toLowerCase();
  const type=/asociaci|apap/.test(low)?'asoc':/afi|fondo|funds|sociedad administradora/.test(low)?'afi':/ministerio|hacienda|central|gobierno/.test(low)?'gov':/valores|bolsa|inversiones|capital|parval/.test(low)?'bolsa':'banco';
  const words=n.replace(/^(banco|asociaci[oó]n|afi)\s+/i,'').split(/\s+/).filter(w=>w.length>2||/^[A-Z]/.test(w));
  const W=words.map(w=>w.replace(/[^\p{L}\p{N}]/gu,'')).filter(Boolean),ab=((W.length>1?W[0][0]+W[1][0]:(W[0]||n.replace(/[^\p{L}\p{N}]/gu,'')).slice(0,2))||'?').toUpperCase();
  return [ab,type];
}
/* Logos de las entidades: icons/entidades/<id>.svg|png|webp (los arma tools/logos_entidades.py y los incrusta tools/assemble.py).
   Sin logo, un monograma con las iniciales sobre el color del tipo de entidad. */
const LOGOS_OF=/*@LOGOS*/{},LOGO_DATA=/*@LOGODATA*/{};
/* Foco inicial de un formulario, con retardo para que la animación termine. No lo roba si la persona ya está escribiendo en otro campo:
   antes, si tocaba el monto antes de 60 ms, lo que escribía terminaba en el campo enfocado por el retardo. */
const escribiendo=()=>{const a=document.activeElement;return !!(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))};
const focoInicial=el=>{if(el&&el.isConnected&&!escribiendo())el.focus()};
const entId=n=>String(n||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/&/g,' y ').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
function instMono(name,sm,tipo){const [ab,t0]=instInfo(name),t=tipo||t0;return `<span class="inst ${t}${sm?' sm':''}" title="${esc(name)} · ${SECTOR[t]||''}" aria-hidden="true">${esc(ab)}</span>`}
function inst(name,sm,tipo){const f=LOGOS_OF[entId(name)];if(f&&LOGO_DATA[f[0]])return `<span class="inst logo${sm?' sm':''}${f[1]?' tile':''}" title="${esc(name)}" aria-hidden="true"><img src="${LOGO_DATA[f[0]]}" alt="" decoding="async"></span>`;return instMono(name,sm,tipo)}
function instLegend(){return `<div class="inst-legend">${Object.entries(SECTOR).map(([k,v])=>`<span><span class="inst ${k}"></span>${v}</span>`).join('')}</div>`}

/* Ahorro: interés simple con retención ISR opcional y renovación automática al vencer (práctica común en certificados RD) */
/* Tasa que se aplica en los cálculos. Si la persona la escribió como efectiva anual (TEA), se convierte a la nominal
   equivalente para el período en que se pagan o capitalizan los intereses. */
function nomRate(s){const r=(s.rate||0)/100;if(s.rateKind!=='efectiva'||!r)return r;const T=termMs(s)/YEAR;return T>0?(Math.pow(1+r,T)-1)/T:r}
function effRate(s){return nomRate(s)*(s.isr?0.9:1)}
/* Estado de una inversión: vigente, renovada, vencida (pasó la fecha y no se renueva) o liquidada (ya no cuenta en tu patrimonio) */
function invStatus(s,t=Date.now()){if(s.status==='liquidada')return 'liquidada';if(s.open||!s.due&&!s.months)return 'vigente';if(s.renew===false&&t>=s.start+termMs(s))return 'vencida';return s.status==='renovada'||(s.renew!==false&&t>=s.start+termMs(s))?'renovada':'vigente'}
const activeSav=()=>S.savings.filter(s=>s.status!=='liquidada');
/* Cuentas que pagan intereses: saldo registrado + intereses estimados desde el último abono del banco.
   Se calcula por tramos si la tasa cambió (historial), con la capitalización que indicó la persona.
   Los intereses que el banco acredita se suman al saldo y reinician la estimación: nunca se cuentan dos veces. */
function acctAccrued(s,t){
  const from=s.accrFrom||s.start;if(!(s.rate>0)||t<=from)return 0;
  const segs=(s.rateHist||[]).map(h=>({r:h.rate,k:h.kind,m:h.cap||12,a:h.from,b:h.to})).concat({r:s.rate,k:s.rateKind,m:s.cap||12,a:s.rateFrom||s.start,b:Infinity});
  let f=1;segs.forEach(g=>{const a=Math.max(g.a,from),b=Math.min(g.b,t);if(b<=a)return;let r=g.r/100;if(g.k==='efectiva')r=g.m*(Math.pow(1+r,1/g.m)-1);r*=s.isr?0.9:1;f*=Math.pow(1+r/g.m,g.m*(b-a)/YEAR)});
  return s.principal*(f-1);
}
function savValue(s,t){
  if(s.type==='Bono'&&s.bond)return bondValue(s,t);
  if(ACCT_TYPES.includes(s.type))return s.principal+acctAccrued(s,t);
  const r=effRate(s), term=termMs(s);let el=Math.max(0,t-s.start);if(s.renew===false&&!s.open)el=Math.min(el,term);
  const n=Math.floor(el/term), rem=el-n*term;
  return s.principal*Math.pow(1+r*term/YEAR,n)*(1+r*rem/YEAR);
}
function perSec(s,t){if(s.type==='Bono'&&s.bond)return bondPerSec(s,t);if(s.status==='liquidada'||(s.renew===false&&!s.open&&t>=s.start+termMs(s)))return 0;return savValue(s,t)*effRate(s)/(YEAR/1000)}
function totals(t){return totalsOf(activeSav(),t)}
function totalsOf(L,t){
  let v=0,p=0,ps=0;
  L.forEach(s=>{v+=conv(savValue(s,t),s.cur,S.base);p+=conv(s.principal,s.cur,S.base);ps+=conv(perSec(s,t),s.cur,S.base)});
  return {v,p,ps};
}
/* Préstamos: sistema francés (cuota fija) */
/* ---------- Préstamos: sistema francés con pagos y abonos registrados ----------
   l = {principal, rate (% anual), months (plazo original), start (desembolso), paid0 (cuotas pagadas antes de registrarlo),
        auto (las cuotas se pagan solas en su fecha), pays:[{id,date,amt,k:'cuota'|'abono',ab:'plazo'|'cuota',via}]} */
function cuota(P,rate,n){const i=rate/1200;if(!(n>0))return P;return i?P*i/(1-Math.pow(1+i,-n)):P/n}
function nper(B,rate,C){const i=rate/1200;if(B<=0.005)return 0;if(!i)return Math.ceil(B/C-1e-9);const x=1-B*i/C;if(x<=0)return Infinity;return Math.ceil(-Math.log(x)/Math.log(1+i)-1e-6)}
const loanAuto=l=>l.auto!==false;
function loanState(l,until,extra){
  const now=until||(()=>{const d=new Date();d.setHours(23,59,59,999);return +d})(),i=l.rate/1200,P=l.principal;let B=P,C=cuota(P,l.rate,l.months),n=0,rem=l.months,ip=0,cp=0,tot=0;const hist=[];
  const p0=Math.min(l.months,Math.max(0,l.paid0||0));
  const cuotaPay=(amt,date,src)=>{const it=B*i,pay=Math.min(amt,B+it),cap=Math.max(0,pay-it);B=Math.max(0,B-cap);n++;ip+=Math.min(it,pay);cp+=cap;tot+=pay;
    rem=B<=0.005?0:Math.max(0,nper(B,l.rate,C));if(src)hist.push({...src,it:Math.min(it,pay),cap,bal:B})};
  for(let k=0;k<p0;k++)cuotaPay(C,null,null);
  const ev=[];
  if(loanAuto(l))for(let k=p0+1;k<=l.months+240;k++){const d=+addM(l.start,k);if(d>now)break;ev.push({date:d,k:'cuota',amt:null,auto:true})}
  (l.pays||[]).concat(extra?[extra]:[]).forEach(p=>{if(p.date<=now||p===extra)ev.push(p)});
  ev.sort((a,b)=>a.date-b.date||(a.k==='cuota'?-1:1));
  let autoN=0;
  for(const e of ev){if(B<=0.005)break;
    if(e.k==='cuota'){if(e.auto){autoN++;if(n>=p0+autoN)continue;cuotaPay(C,e.date,{date:e.date,k:'cuota',amt:Math.min(C,B*(1+i)),auto:true})}
      else cuotaPay(e.amt,e.date,e)}
    else{const a=Math.min(e.amt,B);B=Math.max(0,B-a);cp+=a;tot+=a;
      if(B>0.005){if(e.ab==='cuota')C=cuota(B,l.rate,Math.max(1,rem));else rem=nper(B,l.rate,C)}else rem=0;
      hist.push({...e,it:0,cap:a,bal:B})}}
  const left=B<=0.005?0:B,next=left?addM(l.start,n+1):null,today0=new Date().setHours(0,0,0,0);
  const futInt=left?Math.max(0,C*rem-left):0;
  return {B:left,left,cuota:left?Math.min(C,left*(1+i)):0,n,rem:left?rem:0,ip,cp,tot,next,hist:hist.reverse(),futInt,late:!!(next&&+next<today0)};
}
function paid(l){return loanState(l).n}
function nextPay(l){return loanState(l).next||new Date()}
function loanBal(l){return loanState(l).left}
/* Pagos de préstamos: cuota o abono a capital */
function openLoanActions(id){
  const l=S.loans.find(x=>x.id===id);if(!l)return;const st=loanState(l),total=st.n+st.rem,pp=l.principal?(1-st.left/l.principal)*100:100;
  sheet(`<div class="la-h">${inst(l.entity)}<div><h3>${esc(l.name)}</h3><p class="lead-s">${esc(l.entity)} · ${l.rate.toFixed(2)} % anual · ${esc(l.cur)}</p></div></div>
    <div class="la-kpi num">
      <div><span>Te falta pagar</span><b>${esc(fmt(st.left,l.cur,2))}</b><small>de capital</small></div>
      <div><span>Tu cuota</span><b>${st.left?esc(fmt(st.cuota,l.cur,2)):'—'}</b><small>${st.left?(st.next?(st.late?'<em class="late">Atrasada desde '+dateFmt.format(st.next)+'</em>':'Próxima: '+dateFmt.format(st.next)):''):'Préstamo saldado'}</small></div>
      <div><span>Cuotas</span><b>${st.n} de ${total||st.n}</b><small>${st.rem?'faltan '+st.rem:'completo'}</small></div>
      <div><span>Intereses por pagar</span><b>${esc(fmt(st.futInt,l.cur,0))}</b><small>si pagas cada cuota</small></div>
    </div>
    <div class="bar la-bar" aria-label="Pagado ${Math.round(pp)} %"><i style="width:${pp.toFixed(1)}%;--fill:var(--debt)"></i></div>
    <p class="hint la-auto">${loanAuto(l)?'Débito automático: cada cuota se marca pagada en su fecha. Registra aquí solo los abonos o pagos distintos.':'Registra cada cuota cuando la pagues.'}</p>
    ${st.left?`<div class="la-act"><button class="btn" type="button" id="lpC" style="--accent:var(--debt)">${loanAuto(l)?'Registrar un pago extra de cuota':'Registrar pago de cuota'}</button><button class="btn ghost" type="button" id="lpA">Hacer un abono a capital</button></div>`:''}
    ${st.hist.length?`<h4 class="la-t">Historial de pagos</h4><div class="la-list">${st.hist.slice(0,24).map(p=>`<div class="la-r"><span class="la-d">${dateFmt.format(new Date(p.date))}</span><span class="la-k"><b>${p.k==='abono'?'Abono a capital':'Cuota'}${p.auto?' · automática':''}</b><small>${p.k==='abono'?(p.ab==='cuota'?'Bajó la cuota':'Bajó el plazo'):'Interés '+esc(fmt(p.it,l.cur,0))+' · capital '+esc(fmt(p.cap,l.cur,0))}</small></span><span class="la-v num">${esc(fmt(p.amt||p.cap+p.it,l.cur,0))}<small>queda ${esc(fmt(p.bal,l.cur,0))}</small></span>${p.id?`<button type="button" class="x" data-lpdel="${p.id}" aria-label="Quitar este pago"><svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg></button>`:''}</div>`).join('')}</div>`:''}
    <div class="la-foot"><button class="btn ghost" type="button" id="lpEdit">Editar datos del préstamo</button><button type="button" class="link-btn danger" id="lpDel">Eliminar préstamo</button></div>`,'var(--debt)');
  const c=$('#lpC');if(c)c.onclick=()=>openLoanPay(id,'cuota');const a=$('#lpA');if(a)a.onclick=()=>openLoanPay(id,'abono');
  $('#lpEdit').onclick=()=>openLoan(id);
  $('#lpDel').onclick=()=>holdConfirm({title:'¿Eliminar «'+esc(l.name)+'»?',detail:'Se borran el préstamo y sus '+(l.pays||[]).length+' pagos registrados. Tus cuentas no cambian.',list:[],ms:3000,confirm:'Sí, eliminar préstamo',
    onConfirm:()=>{const i=S.loans.indexOf(l);S.loans.splice(i,1);save();render();undoToast('Préstamo eliminado',()=>{S.loans.splice(i,0,l);save();render()})}});
  document.querySelectorAll('[data-lpdel]').forEach(b=>b.onclick=()=>{const p=(l.pays||[]).find(x=>x.id===b.dataset.lpdel);if(!p)return;
    confirmDel(p.k==='abono'?'Abono de '+fmt(p.amt,l.cur,0):'Cuota de '+fmt(p.amt,l.cur,0),'Se recalcula el préstamo'+(p.via?' y el dinero vuelve a '+viaName(p.via):'')+'.',()=>{l.pays=l.pays.filter(x=>x!==p);if(p.via)applyVia({via:p.via,amt:p.amt,cur:l.cur},-1,'e');save();render();openLoanActions(id);toast('Pago quitado')})});
}
function openLoanPay(id,kind){
  const l=S.loans.find(x=>x.id===id);if(!l)return;const st=loanState(l),ab=kind==='abono',A=accts(),lv=(S.lastVia||{}).l;
  const via0=lv!==undefined&&(lv===''||viaObj(lv))?lv:(A[0]?'a:'+A[0].id:'');
  sheet(`<h3>${ab?'Abono a capital':'Pago de cuota'}</h3><p class="lead-s">${esc(l.name)} · debes ${esc(fmt(st.left,l.cur,2))}</p><form class="form" id="f" novalidate>
    <div class="amt-box"><label for="lpAmt">${ab?'¿Cuánto abonas?':'¿Cuánto pagaste?'}</label><div class="amt-row"><span class="amt-cur">${curSym[l.cur]||l.cur}</span><input id="lpAmt" inputmode="decimal" value="${ab?'':st.cuota.toFixed(2)}" placeholder="0.00"></div></div>
    ${ab?`<fieldset class="field"><legend>¿Qué quieres que baje?</legend><div class="lp-ab">
      <label class="lp-o"><input type="radio" name="lpAb" value="plazo" checked><span><b>El plazo</b><small>Sigues pagando la misma cuota y terminas antes. Ahorras más intereses.</small></span></label>
      <label class="lp-o"><input type="radio" name="lpAb" value="cuota"><span><b>La cuota</b><small>Terminas en la misma fecha y pagas menos cada mes.</small></span></label></div></fieldset>`:''}
    <div class="lp-prev num" id="lpPrev" aria-live="polite"></div>
    <div class="two"><div class="field"><label for="lpDate">Fecha</label><input type="date" id="lpDate" value="${today()}" max="${today()}"></div>
      <div class="field"><label for="lpVia">¿Desde qué cuenta?</label><select id="lpVia">${A.map(s=>`<option value="a:${s.id}" ${'a:'+s.id===via0?'selected':''}>${esc(s.name)}</option>`).join('')}<option value="" ${via0===''?'selected':''}>Efectivo / otra</option></select></div></div>
    <p class="err" id="err" role="alert"></p><button class="btn" type="submit" id="lpOk" style="--accent:var(--debt)">Guardar</button></form>`,'var(--debt)');
  const read=()=>({amt:money($('#lpAmt').value),date:parseDate($('#lpDate').value||today()),ab:ab?(document.querySelector('[name=lpAb]:checked')||{}).value:undefined});
  const upd=()=>{const r=read(),pv=$('#lpPrev');if(!(r.amt>0)){pv.innerHTML='';return}
    if(r.amt>st.left*(1+l.rate/1200)+0.01&&!ab||ab&&r.amt>st.left+0.005){pv.innerHTML=`<p class="bad">Es más de lo que debes (${esc(fmt(st.left,l.cur,2))}).</p>`;return}
    const ns=loanState(l,Date.now()+DAY,{id:'_',date:r.date,amt:r.amt,k:kind,ab:r.ab});
    if(ab)pv.innerHTML=ns.left<=0.005?`<p><b>Con este abono saldas el préstamo.</b></p>`:`<div><span>Debes después</span><b>${esc(fmt(ns.left,l.cur,2))}</b></div>${r.ab==='cuota'?`<div><span>Nueva cuota</span><b>${esc(fmt(ns.cuota,l.cur,2))}</b></div><div><span>Antes</span><b>${esc(fmt(st.cuota,l.cur,2))}</b></div>`:`<div><span>Cuotas que faltan</span><b>${ns.rem}</b></div><div><span>Antes</span><b>${st.rem}</b></div>`}<div class="tot"><span>Ahorras en intereses</span><b>${esc(fmt(Math.max(0,st.futInt-ns.futInt),l.cur,0))}</b></div>`;
    else{const it=st.left*l.rate/1200;pv.innerHTML=`<div><span>Va a intereses</span><b>${esc(fmt(Math.min(it,r.amt),l.cur,2))}</b></div><div><span>Va a capital</span><b>${esc(fmt(Math.max(0,r.amt-it),l.cur,2))}</b></div><div class="tot"><span>Debes después</span><b>${esc(fmt(ns.left,l.cur,2))}</b></div>${r.amt<it?'<p class="bad">El pago no cubre los intereses del mes.</p>':''}`}};
  $('#lpAmt').oninput=upd;document.querySelectorAll('[name=lpAb]').forEach(r=>r.onchange=upd);$('#lpDate').onchange=upd;upd();setTimeout(()=>focoInicial($('#lpAmt')),60);
  $('#f').onsubmit=e=>{e.preventDefault();const r=read(),v=$('#lpVia').value;
    if(!(r.amt>0)){$('#lpAmt').focus();return $('#err').textContent='Escribe el monto en números.'}
    if(ab&&r.amt>st.left+0.005||!ab&&r.amt>st.left*(1+l.rate/1200)+0.01)return $('#err').textContent='Es más de lo que debes.';
    if(!ab&&r.amt<st.left*l.rate/1200-0.005)return $('#err').textContent='El pago debe cubrir al menos los intereses del mes ('+fmt(st.left*l.rate/1200,l.cur,2)+').';
    const p={id:uid(),date:r.date,amt:r.amt,k:kind,ab:r.ab,via:v};(l.pays=l.pays||[]).push(p);if(v)applyVia({via:v,amt:r.amt,cur:l.cur},1,'e');
    S.lastVia=Object.assign({},S.lastVia||{},{l:v});save();render();openLoanActions(id);toast(ab?'Abono registrado':'Pago registrado')};
}
/* Formulario de préstamo: claro, con la cuota calculada en vivo */
function openLoan(id){
  const ed=id?S.loans.find(x=>x.id===id):null,l=ed||{name:'',entity:'',type:'Vehículo',cur:'DOP',principal:'',rate:'',months:'',start:Date.now(),paid0:0,auto:true};
  const types=LOAN_T.includes(l.type)?LOAN_T:LOAN_T.concat(l.type);
  sheet(`<h3>${ed?'Editar préstamo':'Registrar un préstamo'}</h3><form class="form" id="f" novalidate>
    <fieldset class="field"><legend>Tipo</legend><div class="o-chips">${types.map(t=>pill('lType',t,t,t===l.type)).join('')}</div>${otroBox('lOtro','Ej. Préstamo de la cooperativa',false)}</fieldset>
    <div class="field"><label for="lEnt">¿Quién te prestó?</label>${entPick('lEnt',l.entity)}</div>
    <div class="two"><div class="field"><label for="lAmt">¿Cuánto te prestaron?</label><input id="lAmt" data-money="lCur" inputmode="decimal" value="${l.principal||''}" placeholder="0.00"><small class="fhelp">El monto original, no lo que debes hoy.</small></div><div class="field"><label for="lCur">Moneda</label>${curSel('lCur',l.cur)}</div></div>
    <div class="two"><div class="field"><label for="lRate">Tasa de interés anual %</label><input id="lRate" inputmode="decimal" value="${l.rate===''?'':l.rate}" placeholder="12.50"><small class="fhelp">Aparece en tu contrato.</small></div><div class="field"><label for="lMon">Plazo en meses</label><input id="lMon" inputmode="numeric" value="${l.months||''}" placeholder="60"><small class="fhelp">5 años = 60 meses.</small></div></div>
    <div class="two"><div class="field"><label for="lStart">¿Cuándo te lo dieron?</label><input type="date" id="lStart" value="${isoLocal(new Date(l.start))}" max="${today()}"></div><div class="field"><label for="lP0">Cuotas pagadas antes de hoy</label><input id="lP0" inputmode="numeric" value="${l.paid0||0}"><small class="fhelp" id="lP0h"></small></div></div>
    <label class="check"><input type="checkbox" id="lAuto" ${loanAuto(l)?'checked':''}><span><b>Débito automático.</b> Cada cuota se marca pagada sola en su fecha. Si lo desmarcas, registras tú cada pago.</span></label>
    <div class="lp-prev num" id="lPrev" aria-live="polite"></div>
    <div class="field"><label for="lName">Nombre <span class="opt">opcional</span></label><input id="lName" value="${esc(l.name)}" placeholder="Ej. Préstamo del carro" maxlength="50"></div>
    <div class="err" id="err" role="alert"></div><button class="btn" type="submit" style="--accent:var(--debt)">${ed?'Guardar cambios':'Guardar préstamo'}</button></form>`,'var(--debt)');
  wireEnt($('#layer'));wireMoney($('#layer'));
  const elapsed=()=>{const a=new Date(parseDate($('#lStart').value||today())),b=new Date();let k=(b.getFullYear()-a.getFullYear())*12+(b.getMonth()-a.getMonth());if(b.getDate()<a.getDate())k--;return Math.max(0,k)};
  const auto=$('#lAuto');
  const draft=()=>({principal:money($('#lAmt').value),rate:rate($('#lRate').value),months:parseInt($('#lMon').value,10),start:parseDate($('#lStart').value||today()),paid0:auto.checked?0:Math.max(0,parseInt($('#lP0').value,10)||0),auto:auto.checked,pays:ed?ed.pays:[]});
  const upd=()=>{const d=draft(),pv=$('#lPrev'),el=elapsed();$('#lP0').disabled=auto.checked;$('#lP0h').textContent=auto.checked?'Con débito automático se cuentan solas: '+Math.min(el,d.months||el)+'.':'Desde esa fecha han pasado '+el+' meses.';
    if(auto.checked)$('#lP0').value=Math.min(el,d.months||el);
    if(!(d.principal>0&&d.months>0&&d.rate>=0)){pv.innerHTML='<p class="hint">Completa monto, tasa y plazo y te mostramos tu cuota.</p>';return}
    const s=loanState(d),c0=cuota(d.principal,d.rate,d.months);
    pv.innerHTML=`<div><span>Tu cuota mensual</span><b>${esc(fmt(c0,$('#lCur').value,2))}</b></div><div><span>Cuotas pagadas</span><b>${s.n} de ${d.months}</b></div><div class="tot"><span>Debes hoy</span><b>${esc(fmt(s.left,$('#lCur').value,2))}</b></div><div><span>Intereses totales del préstamo</span><b>${esc(fmt(c0*d.months-d.principal,$('#lCur').value,0))}</b></div>`};
  ['#lAmt','#lRate','#lMon','#lP0'].forEach(s=>$(s).oninput=upd);['#lStart','#lCur'].forEach(s=>$(s).onchange=upd);auto.onchange=upd;
  document.querySelectorAll('[name=lType]').forEach(r=>r.onchange=()=>{$('#lOtro').hidden=r.value!=='Otro'});upd();
  $('#f').onsubmit=e=>{e.preventDefault();const d=draft();let type=(document.querySelector('[name=lType]:checked')||{}).value||'Personal';
    if(!(d.principal>0))return $('#err').textContent='Escribe cuánto te prestaron, en números.';if(!(d.rate>=0&&d.rate<100))return $('#err').textContent='La tasa debe estar entre 0 y 100 %.';if(!(d.months>0))return $('#err').textContent='El plazo debe ser de al menos 1 mes.';
    if(d.paid0>d.months)return $('#err').textContent='Las cuotas pagadas no pueden ser más que el plazo.';
    if(type==='Otro'){const o=otroVal('lOtro');if(o.n){type=o.n;if(o.keep)addCustomList('customLoanTypes',o.n)}}
    const ent=readEnt('lEnt')||'Sin entidad',o={name:$('#lName').value.trim()||('Préstamo '+type.toLowerCase()+(ent!=='Sin entidad'?' · '+ent:'')),entity:ent,type,cur:$('#lCur').value,principal:d.principal,rate:d.rate,months:d.months,start:d.start,paid0:d.paid0,auto:d.auto};
    if(ed)Object.assign(ed,o);else S.loans.push({id:uid(),pays:[],...o});save();close();render();toast(ed?'Préstamo actualizado':'Préstamo guardado')};
}
/* Formulario de préstamo: claro, con la cuota calculada en vivo */

const dateFmt=new Intl.DateTimeFormat('es-DO',{day:'numeric',month:'short'});
const monthFmt=new Intl.DateTimeFormat('es-DO',{month:'long',year:'numeric'});
const dayFmt=new Intl.DateTimeFormat('es-DO',{weekday:'long',day:'numeric',month:'short'});

