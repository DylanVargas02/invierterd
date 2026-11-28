/* ---------- Mercado: solo datos reales (Fase 2 del portal) ----------
   Lee las vistas públicas de Supabase (mkt_obs, mkt_notas, mkt_subastas, mkt_fondos, mkt_estado).
   Nada se simula ni se estima: si un dato no está, no se muestra. Cada bloque dice su fuente y su fecha.
   Convenciones: las variaciones del dólar se muestran en gris (no son buenas ni malas); la del valor cuota
   de un fondo en verde o rojo para quien tiene cuotas. */
const MKF={c:'bcrd.usd_dop.compra.diaria',v:'bcrd.usd_dop.venta.diaria',cm:'bcrd.usd_dop.compra.prom_mensual',vm:'bcrd.usd_dop.venta.prom_mensual'};
const MKM={tpm:'bcrd.tpm',ipc:'bcrd.ipc.var_interanual',ipcm:'bcrd.ipc.var_mensual',ipca:'bcrd.ipc.var_acumulada',sub:'bcrd.ipc_sub.var_interanual'};
const MK_SRC={bcrd:'https://www.bancentral.gov.do/SectorExterno/HistoricoTasas',precios:'https://www.bancentral.gov.do/a/d/2534-precios',monetario:'https://www.bancentral.gov.do/a/d/2536-sector-monetario-y-financiero',notas:'https://www.bancentral.gov.do/a/d/2711-notas-del-banco-central',simv:'https://datos.gob.do/dataset/variacion-del-valor-cuota-de-los-instrumentos-de-renta-variable'};
let mk={seg:'moneda',inv:'banca',per:'1a',fcur:'',ftipo:'',fsort:'v12',fact:1,tb:'pasiva_dop',ep:'consumo',em:'DOP',nt:'',ntn:30,fa:'DOP',fas:'r365'};
try{Object.assign(mk,JSON.parse(localStorage.getItem(KEY+'.mk2')||'{}'))}catch(e){}
const mkKeep=()=>{try{localStorage.setItem(KEY+'.mk2',JSON.stringify(mk))}catch(e){}};
let mkt={fx:null,fxm:null,notas:null,fondos:null,fobs:null,estado:null,macro:null,tbm:null,ent:null,news:null,frend:null,pen:null,at:0,err:'',loading:false};
try{const c=JSON.parse(localStorage.getItem(KEY+'.mkt')||'null');if(c&&c.v===5)Object.assign(mkt,c.d,{at:c.at})}catch(e){}
const iso=d=>new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10);
const dIso=s=>new Date(s+'T12:00:00');
const dLong=new Intl.DateTimeFormat('es-DO',{day:'numeric',month:'short',year:'numeric'});
const dMon=new Intl.DateTimeFormat('es-DO',{month:'short',year:'numeric'});
const fD=s=>s?dLong.format(dIso(s)):'';
const fM=s=>s?dMon.format(dIso(s)):'';
const fx4=v=>'RD$'+(+v).toFixed(4);
const pct=(v,d=2)=>(v>0?'+':v<0?'−':'')+Math.abs(v).toFixed(d)+' %';
async function restAll(path){
  let out=[],off=0;
  for(let i=0;i<20;i++){
    const r=await fetch(SUPABASE_URL+'/rest/v1/'+path+(path.includes('?')?'&':'?')+'limit=1000&offset='+off,{headers:{apikey:SUPABASE_KEY,Authorization:'Bearer '+SUPABASE_KEY}});
    if(!r.ok)throw new Error('HTTP '+r.status);const j=await r.json();out=out.concat(j);if(j.length<1000)break;off+=1000;
  }
  return out;
}
const byDate=(rows,serie)=>rows.filter(o=>o.serie===serie).map(o=>({d:o.fecha_ref,v:+o.valor})).sort((a,b)=>a.d<b.d?-1:1);
async function loadMkt(force){
  if(mkt.loading||(!force&&mkt.fx&&Date.now()-mkt.at<30*60e3))return;
  if(!canCloud())return;mkt.loading=true;
  try{
    const t=new Date(),d5=new Date(t.getFullYear()-5,t.getMonth(),t.getDate()-10),d14=new Date(t.getFullYear(),t.getMonth()-14,1);
    const d3=new Date(t.getFullYear()-3,t.getMonth()-1,1),d10=new Date(t.getFullYear()-10,0,1);
    const [fx,fxm,notas,fondos,fobs,estado,macro,tbm,ent,news,frend,penO,penS]=await Promise.all([
      restAll(`mkt_obs?select=serie,fecha_ref,valor&serie=in.(${MKF.c},${MKF.v})&fecha_ref=gte.${iso(d5)}&order=fecha_ref`),
      restAll(`mkt_obs?select=serie,fecha_ref,valor&serie=in.(${MKF.cm},${MKF.vm})&order=fecha_ref`),
      restAll('mkt_notas?select=*&order=vencimiento'),
      restAll('mkt_fondos?select=*&order=nombre'),
      restAll(`mkt_obs?select=serie,fecha_ref,valor&serie=like.simv.vc.*&fecha_ref=gte.${iso(d14)}&order=fecha_ref`),
      restAll('mkt_estado?select=*'),
      restAll(`mkt_obs?select=serie,fecha_ref,valor&serie=in.(${Object.values(MKM).join(',')})&fecha_ref=gte.${iso(d10)}&order=fecha_ref`).catch(()=>[]),
      restAll(`mkt_obs?select=serie,fecha_ref,valor&serie=like.bcrd.tbm.*&fecha_ref=gte.${iso(d3)}&order=fecha_ref`).catch(()=>[]),
      restAll('mkt_tasas_entidad?select=producto,moneda,tipo_tasa,institucion,nombre,subtipo,serie,fecha,tasa,monto,fecha_anterior,tasa_anterior,en_revision').catch(()=>[]),
      restAll('mkt_noticias?select=id,categoria,titulo,resumen,url,fecha,temas&order=fecha.desc').catch(()=>[]),
      restAll('mkt_fondos_rend?select=*').catch(()=>[]),
      restAll('mkt_obs?select=serie,fecha_ref,valor&serie=like.sipen.*&order=fecha_ref').catch(()=>[]),
      restAll('mkt_series?select=codigo,nombre,institucion&fuente=eq.sipen').catch(()=>[])]);
    const pen={};penO.forEach(o=>{(pen[o.serie]=pen[o.serie]||[]).push({d:o.fecha_ref,v:+o.valor})});const penN={};penS.forEach(x=>penN[x.codigo]={n:x.nombre.split(':')[0],i:x.institucion});
    const M={};Object.entries(MKM).forEach(([k,c])=>M[k]=byDate(macro,c));
    const B={};tbm.forEach(o=>{(B[o.serie]=B[o.serie]||[]).push({d:o.fecha_ref,v:+o.valor})});Object.values(B).forEach(a=>a.sort((x,y)=>x.d<y.d?-1:1));
    Object.assign(mkt,{fx:{c:byDate(fx,MKF.c),v:byDate(fx,MKF.v)},fxm:{c:byDate(fxm,MKF.cm),v:byDate(fxm,MKF.vm)},notas,fondos,fobs,estado,macro:M,tbm:B,ent,news,frend,pen:{o:pen,n:penN},at:Date.now(),err:''});
    try{localStorage.setItem(KEY+'.mkt',JSON.stringify({v:5,at:mkt.at,d:{fx:mkt.fx,fxm:mkt.fxm,notas,fondos,fobs,estado,macro:M,tbm:B,ent,news,frend,pen:mkt.pen}}))}catch(e){}
    widgetSync();
    mkAlertEval(true);
  }catch(e){mkt.err=mkt.fx?'Sin conexión: se muestran los datos guardados el '+dtFmt.format(new Date(mkt.at))+'.':'No se pudieron cargar los datos del mercado. Revisa tu conexión.'}
  mkt.loading=false;if(view==='mercado')render();
}
/* Valor en o antes de una fecha (búsqueda binaria sobre una serie ordenada) */
function onOrBefore(arr,d){let lo=0,hi=arr.length-1,r=null;while(lo<=hi){const m=(lo+hi)>>1;if(arr[m].d<=d){r=arr[m];lo=m+1}else hi=m-1}return r}
const shiftIso=(s,{y=0,m=0,d=0})=>{const x=dIso(s);x.setFullYear(x.getFullYear()+y,x.getMonth()+m,x.getDate()+d);return iso(x)};
function fxStats(arr){
  if(!arr||arr.length<2)return null;
  const L=arr.at(-1),P=arr.at(-2),m1=onOrBefore(arr,shiftIso(L.d,{m:-1})),y1=onOrBefore(arr,shiftIso(L.d,{y:-1})),ye=onOrBefore(arr,(+L.d.slice(0,4)-1)+'-12-31');
  const ch=x=>x?{from:x,abs:L.v-x.v,rel:(L.v/x.v-1)*100}:null;
  return {last:L,prev:P,day:ch(P),mon:ch(m1),year:ch(y1),ytd:ch(ye),pesoYtd:ye?(ye.v/L.v-1)*100:null};
}
/* TPM: valor vigente y desde cuándo (la serie es mensual; un cambio se fecha en el mes en que aparece) */
function tpmInfo(){
  const a=(mkt.macro||{}).tpm||[];if(!a.length)return null;const L=a.at(-1);let i=a.length-1;while(i>0&&a[i-1].v===L.v)i--;
  const prev=i>0?a[i-1]:null,bp=prev?Math.round((L.v-prev.v)*100):0;
  return {v:L.v,d:L.d,desde:a[i].d,prev,bp,txt:prev?(bp>0?'subió ':'bajó ')+Math.abs(bp)+' pb en '+fM(a[i].d):'desde '+fM(a[i].d)};
}
const pb=v=>(v>0?'+':v<0?'−':'')+Math.abs(Math.round(v*100))+' pb';
/* ---------- Gráfico de líneas con fechas reales ---------- */
const mkCharts={};
function tChart(ser,id,fv){
  const all=ser.flatMap(s=>s.p);if(all.length<2)return '<p class="hint">No hay suficientes datos para graficar.</p>';
  const T=x=>dIso(x).getTime(),t0=T(all.reduce((a,b)=>a.d<b.d?a:b).d),t1=T(all.reduce((a,b)=>a.d>b.d?a:b).d),vs=all.map(p=>p.v),mn=Math.min(...vs),mx=Math.max(...vs),pad=(mx-mn)*.1||Math.abs(mx)*.01||1,lo=mn-pad,hi=mx+pad,W=320,H=160;
  const X=t=>((t-t0)/((t1-t0)||1)*W).toFixed(1),Y=v=>(H-(v-lo)/(hi-lo)*H).toFixed(1),span=(t1-t0)/864e5,lab=t=>(span>400?dMon:dLong).format(new Date(t));
  mkCharts[id]={ser,t0,t1,fv};
  return `<div class="lc mk2-lc" id="${id}"><div class="lc-y num"><span>${fv(hi)}</span><span>${fv((hi+lo)/2)}</span><span>${fv(lo)}</span></div>
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Evolución de ${esc(ser.map(s=>s.n).join(' y '))} del ${esc(lab(t0))} al ${esc(lab(t1))}">${[0,.5,1].map(f=>`<line x1="0" x2="${W}" y1="${f*H}" y2="${f*H}" class="lc-g"/>`).join('')}
      ${ser.map(s=>`<path d="M${s.p.map(p=>X(T(p.d))+' '+Y(p.v)).join(' L')}" fill="none" stroke="${s.c}" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>`).join('')}
      <line class="lc-cross" x1="0" x2="0" y1="0" y2="${H}" vector-effect="non-scaling-stroke" visibility="hidden"/></svg>
    <div class="lc-x"><span>${esc(lab(t0))}</span><span>${esc(lab((t0+t1)/2))}</span><span>${esc(lab(t1))}</span></div>
    <div class="dtip num lc-tip" hidden></div></div>`;
}
function bindT(id){
  const w=document.getElementById(id),C=mkCharts[id];if(!w||!C)return;const svg=w.querySelector('svg'),cr=w.querySelector('.lc-cross'),tip=w.querySelector('.lc-tip');
  const near=(p,t)=>{let lo=0,hi=p.length-1;while(hi-lo>1){const m=(lo+hi)>>1;if(dIso(p[m].d).getTime()<=t)lo=m;else hi=m}return Math.abs(dIso(p[lo].d).getTime()-t)<=Math.abs(dIso(p[hi].d).getTime()-t)?p[lo]:p[hi]};
  const at=x=>{const r=svg.getBoundingClientRect(),f0=Math.max(0,Math.min(1,(x-r.left)/r.width)),f=f0>.985?1:f0<.015?0:f0,t=C.t0+f*(C.t1-C.t0),pts=C.ser.map(s=>near(s.p,t)),fx=(dIso(pts[0].d).getTime()-C.t0)/((C.t1-C.t0)||1);
    cr.setAttribute('x1',fx*320);cr.setAttribute('x2',fx*320);cr.setAttribute('visibility','visible');
    tip.innerHTML=`<span class="dt-c">${esc(fD(pts[0].d))}</span>`+C.ser.map((s,k)=>`<span><i style="background:${s.c}"></i>${esc(s.n)} ${esc(C.fv(pts[k].v))}</span>`).join('');tip.hidden=false;
    const wr=w.getBoundingClientRect(),tw=tip.offsetWidth,px=r.left-wr.left+fx*r.width,lf=Math.max(0,Math.min(wr.width-tw,px-tw/2));tip.style.left=lf+'px';tip.style.setProperty('--ax',(px-lf)+'px')};
  svg.addEventListener('pointerdown',e=>{at(e.clientX);svg.setPointerCapture&&svg.setPointerCapture(e.pointerId)});svg.addEventListener('pointermove',e=>{if(e.buttons||e.pointerType==='mouse')at(e.clientX)});
  svg.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'){tip.hidden=true;cr.setAttribute('visibility','hidden')}});
}
/* ---------- Encabezado: indicadores y estado de actualización ---------- */
function mkIndHTML(){
  const S1=fxStats(mkt.fx&&mkt.fx.c),S2=fxStats(mkt.fx&&mkt.fx.v);
  const card=(lbl,s,k)=>s?`<button type="button" class="mk2-ind" data-mkgo="moneda" aria-label="${esc(lbl)}: ${esc(fx4(s.last.v))}"><span class="mk2-il">${esc(lbl)}</span><b class="num">${esc(fx4(s.last.v))}</b>
    <span class="mk2-ch num">${s.day.abs>=0?'▲':'▼'} ${esc(Math.abs(s.day.abs).toFixed(4))} · ${esc(pct(s.day.rel))} <small>frente al ${esc(fD(s.prev.d))}</small></span><small class="mk2-src">${esc(fD(s.last.d))} · BCRD</small></button>`:'';
  const M=mkt.macro||{},T=tpmInfo(),I=(M.ipc||[]).at(-1);
  const small=(go,lbl,val,sub)=>`<button type="button" class="mk2-ind sm" data-mkgo="${go}" aria-label="${esc(lbl)}: ${esc(val)}"><span class="mk2-il">${esc(lbl)}</span><b class="num">${esc(val)}</b><small class="mk2-src">${esc(sub)}</small></button>`;
  const extra=(T?small('banca','Tasa de política monetaria',T.v.toFixed(2)+' %',T.txt):'')+(I?small('moneda','Inflación interanual',I.v.toFixed(2)+' %',fM(I.d)+' · BCRD'):'');
  return S1?`<div class="mk2-inds">${card('Dólar, tasa de compra',S1)}${card('Dólar, tasa de venta',S2)}${extra}</div>`:'';
}
function mkStatusHTML(){
  const E=(mkt.estado||[]).filter(e=>e.ultima_observacion);if(!E.length)return '';
  const last=E.map(e=>e.ultima_consulta).filter(Boolean).sort().at(-1),bad=E.filter(e=>e.estado&&e.estado!=='al_dia').length;
  return `<p class="mk2-status"><span class="mk2-dot${bad?' warn':''}" aria-hidden="true"></span>${bad?`${bad} ${bad===1?'fuente pendiente':'fuentes pendientes'} de actualizar · `:''}${E.length} fuentes con datos · última carga ${esc(last?dtFmt.format(new Date(last)):'')}</p>`;
}
/* ---------- Moneda ---------- */
const MK_PER=[['1m','1 mes',{m:-1}],['3m','3 meses',{m:-3}],['6m','6 meses',{m:-6}],['1a','1 año',{y:-1}],['3a','3 años',{y:-3}],['5a','5 años',{y:-5}],['todo','Todo',null]];
function monedaHTML(){
  if(!mkt.fx||!mkt.fx.c.length)return '';
  const C=mkt.fx.c,V=mkt.fx.v,S=fxStats(C),Sv=fxStats(V),per=MK_PER.find(p=>p[0]===mk.per)||MK_PER[3],all=per[0]==='todo';
  const from=all?null:shiftIso(C.at(-1).d,per[2]),cut=a=>all?a:a.filter(p=>p.d>=from);
  const pc=all?mkt.fxm.c:cut(C),pv=all?mkt.fxm.v:cut(V),vs=pc.map(p=>p.v),mxp=pc.reduce((a,b)=>b.v>a.v?b:a,pc[0]),mnp=pc.reduce((a,b)=>b.v<a.v?b:a,pc[0]);
  const ser=[{n:'Compra',c:'var(--grow)',p:pc},{n:'Venta',c:'var(--brand)',p:pv}];
  const kpi=(l,c)=>c?`<div><span>${esc(l)}</span><b class="num">${esc(pct(c.rel))}</b><small>${c.abs>=0?'+':'−'}${esc(Math.abs(c.abs).toFixed(4))} desde el ${esc(fD(c.from.d))}</small></div>`:'';
  const peso=S.pesoYtd,dir=peso>=0?'se apreció':'se depreció';
  const why=`El dólar ${S.day.abs>=0?'subió':'bajó'} ${esc(Math.abs(S.day.abs).toFixed(4))} pesos (${esc(pct(S.day.rel))}) en la tasa de compra frente al ${esc(fD(S.prev.d))}. En lo que va de ${S.last.d.slice(0,4)}, el peso ${dir} ${esc(Math.abs(peso).toFixed(1))} % frente al dólar, medido como lo publica el BCRD (tasa de cierre del año anterior entre la de hoy). Son cálculos de Caoba sobre los datos del BCRD; no explican la causa del movimiento.`;
  return `<section class="panel mk2-fx"><div class="panel-h"><b>Dólar estadounidense</b><span class="panel-s">Tasa de referencia del mercado spot · pesos por US$1</span></div>
    <div class="per light" role="group" aria-label="Período">${MK_PER.map(([k,l])=>`<button type="button" data-mkper="${k}" aria-pressed="${k===per[0]}">${l}</button>`).join('')}</div>
    ${tChart(ser,'mkFx',v=>v.toFixed(2))}
    <div class="ch-leg"><span><i style="background:var(--grow)"></i>Compra</span><span><i style="background:var(--brand)"></i>Venta</span>${all?'<span>Promedios mensuales desde 1985</span>':''}</div>
    <div class="la-kpi mk2-kpi">${kpi('En el día',S.day)}${kpi('En un mes',S.mon)}${kpi('En un año',S.year)}<div><span>El peso en ${S.last.d.slice(0,4)}</span><b class="num">${peso>=0?'▲':'▼'} ${esc(Math.abs(peso).toFixed(1))} %</b><small>${peso>=0?'apreciación':'depreciación'} acumulada</small></div>
      <div><span>Máximo del período</span><b class="num">${esc(mxp.v.toFixed(4))}</b><small>${esc((all?fM:fD)(mxp.d))}</small></div><div><span>Mínimo del período</span><b class="num">${esc(mnp.v.toFixed(4))}</b><small>${esc((all?fM:fD)(mnp.d))}</small></div></div>
    <h4 class="menu-g">¿Qué significa este movimiento?</h4><p class="mk2-why">${why}</p>
    <button type="button" class="link-btn" data-mkalq='{"tipo":"dolar"}'>Avisarme si el dólar llega a un valor</button>
    <div class="mk2-tbl" role="table" aria-label="Últimos días"><div role="row" class="mk2-th"><span role="columnheader">Fecha</span><span role="columnheader">Compra</span><span role="columnheader">Venta</span><span role="columnheader">Diferencia</span></div>
      ${C.slice(-6).reverse().map((p,i)=>{const q=onOrBefore(V,p.d);return `<div role="row"><span role="cell">${esc(fD(p.d))}</span><span role="cell" class="num">${p.v.toFixed(4)}</span><span role="cell" class="num">${q?q.v.toFixed(4):''}</span><span role="cell" class="num">${q?(q.v-p.v).toFixed(4):''}</span></div>`}).join('')}</div>
    <p class="mk2-src-l">Fuente: <a href="${MK_SRC.bcrd}" target="_blank" rel="noopener">Banco Central de la República Dominicana</a> · datos al ${esc(fD(S.last.d))}. Diferencia = venta − compra.</p></section>
    ${inflHTML()}
    <section class="panel mk2-empty"><b>Tasas de bancos y casas de cambio</b><p>Todavía no hay una fuente verificable que publique estas tasas de forma que se puedan comprobar. Se mostrarán cuando cada tasa tenga su fuente y su fecha.</p></section>`;
}
/* ---------- Inflación (en Moneda: mide cuánto poder de compra pierde el peso) ---------- */
function inflHTML(){
  const M=mkt.macro||{},G=M.ipc||[],Sb=M.sub||[];if(G.length<13)return '';
  const L=G.at(-1),P=G.at(-2),Lm=(M.ipcm||[]).at(-1),La=(M.ipca||[]).at(-1),Ls=Sb.at(-1),from=shiftIso(L.d,{y:-5});
  const ser=[{n:'General',c:'var(--brand)',p:G.filter(p=>p.d>=from)},{n:'Subyacente',c:'var(--market)',p:Sb.filter(p=>p.d>=from)}].filter(s=>s.p.length>1);
  const pos=L.v>5?'por encima del rango meta':L.v<3?'por debajo del rango meta':'dentro del rango meta';
  const why=`Los precios al consumidor subieron ${esc(L.v.toFixed(2))} % en los 12 meses hasta ${esc(fM(L.d))}, ${pos} del BCRD (4 % ± 1 %). En ${esc(fM(P.d))} la tasa interanual fue ${esc(P.v.toFixed(2))} %, así que ${L.v>P.v?'aumentó':L.v<P.v?'bajó':'se mantuvo'}${L.v!==P.v?' '+esc(Math.abs(L.v-P.v).toFixed(2))+' puntos':''}. ${Ls?`La subyacente, que excluye los bienes de precios más volátiles, fue ${esc(Ls.v.toFixed(2))} %.`:''} Datos publicados por el BCRD; Caoba no estima la causa.`;
  return `<section class="panel mk2-infl"><div class="panel-h"><b>Inflación</b><span class="panel-s">Índice de precios al consumidor · variación en 12 meses</span></div>
    ${tChart(ser,'mkIpc',v=>v.toFixed(1)+' %')}
    <div class="ch-leg">${ser.map(s=>`<span><i style="background:${s.c}"></i>${esc(s.n)}</span>`).join('')}<span>Últimos 5 años · meta 4 % ± 1 %</span></div>
    <div class="la-kpi mk2-kpi"><div><span>Interanual</span><b class="num">${esc(L.v.toFixed(2))} %</b><small>${esc(fM(L.d))}</small></div>${Ls?`<div><span>Subyacente</span><b class="num">${esc(Ls.v.toFixed(2))} %</b><small>${esc(fM(Ls.d))}</small></div>`:''}
      ${Lm?`<div><span>En el mes</span><b class="num">${esc(pct(Lm.v))}</b><small>${esc(fM(Lm.d))}</small></div>`:''}${La?`<div><span>En lo que va de ${La.d.slice(0,4)}</span><b class="num">${esc(pct(La.v))}</b><small>desde diciembre</small></div>`:''}</div>
    <h4 class="menu-g">¿Qué significa este movimiento?</h4><p class="mk2-why">${why}</p>
    <p class="mk2-src-l">Fuente: <a href="${MK_SRC.precios}" target="_blank" rel="noopener">Banco Central, índice de precios al consumidor</a> (base oct 2019 – sep 2020 = 100).</p></section>`;
}
/* ---------- Tasas de la banca (promedio del sistema de bancos múltiples) ---------- */
const TB_TIPOS=[['pasiva_dop','Depósitos RD$'],['pasiva_usd','Depósitos US$'],['activa_dop','Préstamos RD$']];
const TB_FILAS={pasiva_dop:[['0_30','Hasta 30 días'],['31_60','31 a 60 días'],['61_90','61 a 90 días'],['91_180','91 a 180 días'],['181_360','181 a 360 días'],['361_720','1 a 2 años'],['2a_5a','2 a 5 años'],['mas_5a','Más de 5 años'],['ahorros','Cuentas de ahorro'],['interbancaria','Interbancaria']],
  activa_dop:[['comercio','Comerciales'],['consumo','Consumo y personales'],['hipotecario','Hipotecarios'],['0_90','Hasta 90 días'],['91_180','91 a 180 días'],['181_360','181 a 360 días'],['361_720','1 a 2 años'],['2a_5a','2 a 5 años'],['mas_5a','Más de 5 años']]};
TB_FILAS.pasiva_usd=TB_FILAS.pasiva_dop.filter(r=>r[0]!=='interbancaria');
function bancaHTML(){
  const B=mkt.tbm||{},k=TB_TIPOS.some(t=>t[0]===mk.tb)?mk.tb:'pasiva_dop',S=c=>B[`bcrd.tbm.${k}.${c}.men`]||[],Dd=c=>B[`bcrd.tbm.${k}.${c}.dia`]||[];
  const P=S('ponderado');if(P.length<2)return '<p class="hint center">Todavía no hay tasas de la banca cargadas.</p>';
  const L=P.at(-1),Pm=P.at(-2),y12=P.find(p=>p.d===shiftIso(L.d.slice(0,8)+'01',{y:-1,m:1,d:-1})),T=tpmInfo(),tp=((mkt.macro||{}).tpm||[]).filter(p=>p.d>=P[0].d&&p.d<=L.d);
  const ser=[{n:'Promedio ponderado',c:'var(--brand)',p:P}].concat(k!=='pasiva_usd'&&tp.length>1?[{n:'Tasa de política monetaria',c:'var(--ink-3)',p:tp}]:[]);
  const tpL=k!=='pasiva_usd'?onOrBefore((mkt.macro||{}).tpm||[],L.d):null,dd=Dd('ponderado').at(-1);
  const rows=TB_FILAS[k].map(([c,l])=>{const a=S(c),x=a.at(-1);if(!x||x.d!==L.d)return '';const pm=a.at(-2),py=a.find(p=>p.d===(y12&&y12.d));
    return `<div role="row"><span role="cell">${esc(l)}</span><span role="cell" class="num">${x.v.toFixed(2)} %</span><span role="cell" class="num">${pm?esc(pb(x.v-pm.v)):''}</span><span role="cell" class="num">${py?esc(pb(x.v-py.v)):''}</span></div>`}).join('');
  const lado=k.startsWith('pasiva')?'pagaron por los depósitos a plazo':'cobraron por los préstamos';
  const why=`En ${esc(fM(L.d))}, los bancos múltiples ${lado} ${esc(L.v.toFixed(2))} % en promedio ponderado${k==='pasiva_usd'?' (en dólares)':''}, ${esc(pb(L.v-Pm.v))} frente a ${esc(fM(Pm.d))}${y12?` y ${esc(pb(L.v-y12.v))} frente a un año antes`:''}.${tpL?` La tasa de política monetaria estaba en ${esc(tpL.v.toFixed(2))} %: el promedio quedó ${esc(Math.abs(Math.round((L.v-tpL.v)*100)))} pb ${L.v>=tpL.v?'por encima':'por debajo'}.`:''} Es el promedio de todo el sistema que calcula el BCRD; cada banco paga o cobra distinto según el monto, el plazo y el cliente. Cálculo de Caoba sobre los datos publicados; no indica la causa.`;
  return `<p class="mk2-lead">Tasas de interés promedio de los bancos múltiples, ponderadas por monto, que publica el Banco Central. Sirven para saber si una oferta está por encima o por debajo de lo que paga o cobra el sistema; no son la tasa de un banco en particular.</p>
    <div class="mk2-flt"><div class="seg tiny" role="group" aria-label="Tipo de tasa">${TB_TIPOS.map(([v,l])=>`<button type="button" data-mktb="${v}" aria-pressed="${k===v}">${l}</button>`).join('')}</div></div>
    <section class="panel"><div class="panel-h"><b>${esc(TB_TIPOS.find(t=>t[0]===k)[1])}: promedio ponderado</b><span class="panel-s">% nominal anual · meses cerrados</span></div>
    ${tChart(ser,'mkTb',v=>v.toFixed(2)+' %')}
    <div class="ch-leg">${ser.map(s=>`<span><i style="background:${s.c}"></i>${esc(s.n)}</span>`).join('')}</div>
    <div class="la-kpi mk2-kpi"><div><span>${esc(fM(L.d))}</span><b class="num">${L.v.toFixed(2)} %</b><small>${esc(pb(L.v-Pm.v))} en el mes</small></div><div><span>Hace un año</span><b class="num">${y12?y12.v.toFixed(2)+' %':'—'}</b><small>${y12?esc(pb(L.v-y12.v))+' desde entonces':''}</small></div>
      ${tpL?`<div><span>Tasa de política monetaria</span><b class="num">${tpL.v.toFixed(2)} %</b><small>${T?esc(T.txt):''}</small></div>`:''}${dd?`<div><span>Último dato diario</span><b class="num">${dd.v.toFixed(2)} %</b><small>${esc(fD(dd.d))} · preliminar</small></div>`:''}</div>
    <h4 class="menu-g">¿Qué significa este movimiento?</h4><p class="mk2-why">${why}</p>
    <div class="mk2-tbl" role="table" aria-label="Tasas por plazo"><div role="row" class="mk2-th"><span role="columnheader">${esc(fM(L.d))}</span><span role="columnheader">Tasa</span><span role="columnheader">En el mes</span><span role="columnheader">En 12 meses</span></div>${rows}</div>
    <p class="mk2-src-l">Fuente: <a href="${MK_SRC.monetario}" target="_blank" rel="noopener">Banco Central, tasas de interés de los bancos múltiples</a>. pb = puntos básicos (100 pb = 1 punto porcentual).</p></section>`;
}
/* ---------- Tasas por entidad (Superintendencia de Bancos, SIMBAD) ---------- */
const EP=[['consumo','Consumo','activa'],['gastos','Personales','activa'],['veh_nuevo','Vehículo nuevo','activa'],['veh_usado','Vehículo usado','activa'],['vivienda','Vivienda','activa'],['hipotecario','Hipotecarios','activa'],['comercial','Comerciales','activa'],['plazo','Depósitos a plazo','pasiva'],['ahorro','Cuentas de ahorro','pasiva']];
const EP_NOM={consumo:'préstamos de consumo',gastos:'préstamos personales para gastos',veh_nuevo:'préstamos para vehículo nuevo',veh_usado:'préstamos para vehículo usado',vivienda:'préstamos para comprar la vivienda propia',hipotecario:'préstamos hipotecarios',comercial:'préstamos comerciales',plazo:'depósitos a plazo',ahorro:'cuentas de ahorro'};
const MK_SB='https://simbad.sb.gob.do/superset/dashboard/tasas/';
function entData(prod,mon){
  const ep=EP.find(e=>e[0]===prod)||EP[0],lado=ep[2],R=(mkt.ent||[]).filter(r=>r.producto===`sb_${lado}_${ep[0]}`&&r.moneda===mon);
  const f=R.map(r=>r.fecha).sort().at(-1),L=R.filter(r=>r.fecha===f&&r.tasa!=null&&+r.monto>0).map(r=>({...r,tasa:+r.tasa,monto:+r.monto,ant:r.tasa_anterior!=null?+r.tasa_anterior:null}));
  const tot=L.reduce((a,r)=>a+r.monto,0),prom=tot?L.reduce((a,r)=>a+r.tasa*r.monto,0)/tot:null;
  L.forEach(r=>r.part=tot?r.monto/tot*100:0);
  const asc=lado==='activa';L.sort((a,b)=>asc?a.tasa-b.tasa:b.tasa-a.tasa);
  return {ep,lado,f,L,prom,asc,main:L.filter(r=>r.part>=1),poco:L.filter(r=>r.part<1)};
}
function entHTML(){
  loadMarket();
  const ep=EP.find(e=>e[0]===mk.ep)||EP[0],monOk=(mkt.ent||[]).some(r=>r.producto===`sb_${ep[2]}_${ep[0]}`&&r.moneda===mk.em);
  const D=entData(ep[0],monOk?mk.em:'DOP');
  const pick=`<div class="mk2-flt"><div class="seg tiny mk2-wrap" role="group" aria-label="Producto">${EP.map(([k,l])=>`<button type="button" data-mkep="${k}" aria-pressed="${ep[0]===k}">${l}</button>`).join('')}</div>
    <div class="seg tiny" role="group" aria-label="Moneda">${[['DOP','RD$'],['USD','US$']].map(([k,l])=>`<button type="button" data-mkem="${k}" aria-pressed="${(monOk?mk.em:'DOP')===k}">${l}</button>`).join('')}</div></div>`;
  if(!D.L.length)return pick+'<p class="hint center">No hay datos de la SB para este producto y moneda.</p>';
  const mon=D.L[0].moneda,row=(r,i)=>{const d=r.ant!=null?r.tasa-r.ant:null;return `<button type="button" class="mk2-row mk2-rk" data-mkent="${esc(r.serie)}"><span class="mk2-pos num">${i+1}</span>${inst(r.nombre,1)}<span class="mk2-rt"><b>${esc(r.nombre)}</b><small>${esc(r.subtipo||'Entidad financiera')} · ${r.part>=0.1?r.part.toFixed(1)+' %':'menos de 0.1 %'} del ${D.lado==='activa'?'monto prestado':'saldo'}</small></span>
    <span class="mk2-rv num"><b>${r.tasa.toFixed(2)} %</b><small>${d==null?'sin mes anterior':Math.abs(d)<0.005?'igual que el mes anterior':esc(pb(d))+' en el mes'}${r.en_revision?' · en revisión':''}</small></span></button>`};
  const lead=D.lado==='activa'?`Tasa promedio de los ${EP_NOM[D.ep[0]]} nuevos que cada entidad desembolsó en ${esc(fM(D.f))}, ponderada por monto. Ordenadas de la más baja a la más alta. Es un promedio: a cada persona le ofrecen según su perfil, el monto y el plazo.`
    :`Tasa promedio que cada entidad paga por el saldo de sus ${EP_NOM[D.ep[0]]} al cierre de ${esc(fM(D.f))}, ponderada por saldo. Ordenadas de la más alta a la más baja. Incluye depósitos abiertos hace tiempo: no es la tasa que ofrecen hoy a un cliente nuevo.`;
  const mine=D.lado==='pasiva'&&!S.example?S.savings.filter(x=>x.status!=='liquidada'&&x.rate>0&&x.cur===mon&&(D.ep[0]==='plazo'?x.type==='Certificado':x.type==='Cuenta de ahorro')):[];
  const cmp=mine.map(x=>{const n=D.main.filter(r=>r.tasa<x.rate).length;return `<div class="mkr-cmp-r"><span><b>${esc(x.name)}</b><small>Recibes ${x.rate.toFixed(2)} %</small></span><span class="num ${x.rate>=D.prom?'up':'eq'}">${x.rate>=D.prom?'Por encima':'Por debajo'} del promedio (${D.prom.toFixed(2)} %)<small>Más que ${n} de ${D.main.length} entidades</small></span></div>`}).join('');
  return `${pick}<p class="mk2-lead">${lead}</p>
    ${cmp?`<section class="panel mkr-cmp"><div class="panel-h"><b>Tus ${D.ep[0]==='plazo'?'certificados':'cuentas'} frente a las entidades</b><span class="panel-s">${mon==='USD'?'US$':'RD$'} · ${esc(fM(D.f))}</span></div>${cmp}</section>`:''}
    <div class="la-kpi mk2-kpi"><div><span>Promedio del sistema</span><b class="num">${D.prom.toFixed(2)} %</b><small>ponderado · ${esc(fM(D.f))}</small></div><div><span>${D.asc?'La más baja':'La más alta'}</span><b class="num">${D.main[0]?D.main[0].tasa.toFixed(2)+' %':'—'}</b><small>${D.main[0]?esc(D.main[0].nombre):''}</small></div></div>
    <div class="mk2-list">${D.main.map(row).join('')}</div>
    ${D.poco.length?`<details class="mk2-more"><summary>${D.poco.length} ${D.poco.length===1?'entidad':'entidades'} con menos del 1 % del ${D.lado==='activa'?'monto':'saldo'}</summary><p class="hint">Con tan poco volumen, su promedio puede salir de unas pocas operaciones.</p><div class="mk2-list">${D.poco.map((r,i)=>row(r,D.main.length+i)).join('')}</div></details>`:''}
    <button type="button" class="link-btn" data-mkalq='${esc(JSON.stringify(D.lado==='pasiva'?{tipo:'deposito',moneda:mon}:{tipo:'prestamo',prod:D.ep[0],moneda:mon}))}'>${D.lado==='pasiva'?'Avisarme si alguna entidad paga más':'Avisarme si alguna entidad cobra menos'}</button>
    <p class="mk2-src-l">Fuente: <a href="${MK_SB}" target="_blank" rel="noopener">Superintendencia de Bancos, SIMBAD</a> · cálculo de la SB por entidad; el promedio del sistema reproduce el que publica la SB. La SB no publica la tasa por plazo de cada entidad: para plazos, ver «Tasas de la banca».</p>
    ${(mkr.rows||[]).some(o=>o.status==='real')?`<h4 class="menu-g">Ofertas publicadas por las entidades</h4>${realHTML()}`:''}`;
}
async function openEntMk(serie){
  const x0=(mkt.ent||[]).find(x=>x.serie===serie);if(!x0)return;
  const D=entData(x0.producto.replace(/^sb_(activa|pasiva)_/,''),x0.moneda),r=D.L.find(x=>x.serie===serie);if(!r)return;
  sheet(`<h3>${esc(r.nombre)}</h3><p class="hint center" id="enLoad">Cargando historial…</p>`,'var(--market)');
  let O=[],Mo=[];try{[O,Mo]=await Promise.all([restAll(`mkt_obs?select=fecha_ref,valor&serie=eq.${encodeURIComponent(serie)}&order=fecha_ref`),restAll(`mkt_obs?select=fecha_ref,valor&serie=eq.${encodeURIComponent(serie.replace(/\.tasa$/,'.monto'))}&order=fecha_ref`)])}catch(e){$('#enLoad').textContent='No se pudo cargar el historial.';return}
  const P=O.map(o=>({d:o.fecha_ref,v:+o.valor})),pos=D.L.indexOf(r)+1,dif=r.tasa-D.prom,L=P.at(-1),y=P.find(p=>p.d===shiftIso(L.d.slice(0,8)+'01',{y:-1,m:1,d:-1}));
  const why=`En ${esc(fM(r.fecha))}, la tasa promedio de ${esc(r.nombre)} en ${EP_NOM[D.ep[0]]} ${r.moneda==='USD'?'en dólares':'en pesos'} fue ${r.tasa.toFixed(2)} %: ${esc(Math.abs(Math.round(dif*100))+' pb')} ${dif>=0?'por encima':'por debajo'} del promedio del sistema (${D.prom.toFixed(2)} %), en el puesto ${pos} de ${D.L.length} ${D.asc?'(de la más baja a la más alta)':'(de la más alta a la más baja)'}.${r.ant!=null?` Frente al mes anterior, ${Math.abs(r.tasa-r.ant)<0.005?'se mantuvo':(r.tasa>r.ant?'subió ':'bajó ')+esc(Math.abs(Math.round((r.tasa-r.ant)*100))+' pb')}.`:''}${r.part<1?' Su volumen es pequeño, así que el promedio puede depender de pocas operaciones.':''} Cálculo de Caoba sobre los datos de la SB; no indica la causa.`;
  $('.sheet').innerHTML=`<div class="grab"></div><h3>${esc(r.nombre)}</h3><p class="lead-s">${esc(EP_NOM[D.ep[0]].replace(/^./,c=>c.toUpperCase()))} · ${r.moneda==='USD'?'dólares':'pesos'} · ${esc(r.subtipo||'')}</p>
    <div class="la-kpi num"><div><span>${esc(fM(r.fecha))}</span><b>${r.tasa.toFixed(2)} %</b><small>puesto ${pos} de ${D.L.length}</small></div><div><span>Promedio del sistema</span><b>${D.prom.toFixed(2)} %</b><small>${esc(pb(dif))} de diferencia</small></div><div><span>Hace un año</span><b>${y?y.v.toFixed(2)+' %':'—'}</b><small>${y?esc(pb(L.v-y.v))+' desde entonces':''}</small></div><div><span>Participación</span><b>${r.part.toFixed(1)} %</b><small>del ${D.lado==='activa'?'monto prestado':'saldo'} del mes</small></div></div>
    ${P.length>1?tChart([{n:'Tasa',c:'var(--market)',p:P}],'mkEn',v=>v.toFixed(2)+' %'):''}
    <h4 class="menu-g">¿Qué significa este movimiento?</h4><p class="mk2-why">${why}</p>
    <p class="mk2-src-l">Fuente: <a href="${MK_SB}" target="_blank" rel="noopener">Superintendencia de Bancos, SIMBAD</a> · ${P.length} meses de datos.</p>`;
  bindT('mkEn');
}
/* ---------- Fondos abiertos (boletín de ADOSAFI) ---------- */
const MK_ADOSAFI='https://adosafi.org/boletines-informativos/';
const nM=v=>v==null?'—':'RD$'+(v/1e6).toLocaleString('en-US',{maximumFractionDigits:0})+' M';
function abiertosHTML(){
  const A=(mkt.frend||[]).filter(f=>f.tipo==='abierto');if(!A.length)return '<p class="hint center">Todavía no hay datos de fondos abiertos.</p>';
  const k=mk.fas==='r30'?'r30':'r365',f0=A.map(f=>f.fecha).sort().at(-1),L=A.filter(f=>f.moneda===mk.fa&&f.fecha===f0).sort((a,b)=>(b[k]??-1e9)-(a[k]??-1e9)),viejos=A.filter(f=>f.moneda===mk.fa&&f.fecha!==f0).length;
  const cv=v=>v==null?'—':esc((+v).toFixed(2)+' %');
  return `<p class="mk2-lead">Rendimiento de los fondos de inversión abiertos según el boletín mensual de ADOSAFI, la asociación de las administradoras. Un fondo abierto permite entrar y salir; su rendimiento cambia cada día y el pasado no garantiza el futuro. Los fondos en pesos y en dólares no se comparan entre sí.</p>
    <div class="mk2-flt"><div class="seg tiny" role="group" aria-label="Moneda">${[['DOP','RD$'],['USD','US$']].map(([v,l])=>`<button type="button" data-mkfa="${v}" aria-pressed="${mk.fa===v}">${l}</button>`).join('')}</div><div class="seg tiny" role="group" aria-label="Ordenar">${[['r365','Por último año'],['r30','Por 30 días']].map(([v,l])=>`<button type="button" data-mkfas="${v}" aria-pressed="${k===v}">${l}</button>`).join('')}</div></div>
    <div class="mk2-list">${L.map((f,i)=>`<button type="button" class="mk2-row mk2-rk" data-mkfab="${esc(f.codigo)}"><span class="mk2-pos num">${i+1}</span>${inst(f.administradora||f.nombre,1)}<span class="mk2-rt"><b>${esc(f.nombre)}</b><small>${esc(f.administradora||'Administradora no indicada')} · patrimonio ${esc(nM(+f.aum))}</small></span>
      <span class="mk2-rv num"><b>${cv(f[k])}</b><small>${k==='r365'?'30 días '+cv(f.r30):'último año '+cv(f.r365)}</small></span></button>`).join('')||'<p class="hint center">No hay fondos en esta moneda.</p>'}</div>
    <p class="mk2-src-l">Fuente: <a href="${MK_ADOSAFI}" target="_blank" rel="noopener">ADOSAFI, boletín de ${esc(fM(f0))}</a>. Fuente privada: Caoba muestra los rendimientos tal como se publican. «—» = sin historia suficiente.${viejos?` ${viejos} ${viejos===1?'fondo no aparece':'fondos no aparecen'} en el último boletín y no se muestra${viejos===1?'':'n'}.`:''}</p>`;
}
async function openAbierto(code){
  const f=(mkt.frend||[]).find(x=>x.codigo===code);if(!f)return;const b='adosafi.'+code.slice(8);
  sheet(`<h3>${esc(f.nombre)}</h3><p class="hint center" id="faLoad">Cargando historial…</p>`,'var(--market)');
  let O=[];try{O=await restAll(`mkt_obs?select=serie,fecha_ref,valor&serie=in.(${b}.r30,${b}.r365,${b}.aum)&order=fecha_ref`)}catch(e){$('#faLoad').textContent='No se pudo cargar el historial.';return}
  const S=suf=>O.filter(o=>o.serie===b+'.'+suf).map(o=>({d:o.fecha_ref,v:+o.valor})),r30=S('r30'),r365=S('r365'),ser=[{n:'Últimos 30 días',c:'var(--market)',p:r30},{n:'Último año',c:'var(--brand)',p:r365}].filter(x=>x.p.length>1);
  const D=(mkt.frend||[]).filter(x=>x.tipo==='abierto'&&x.moneda===f.moneda&&x.r365!=null).sort((a,b)=>b.r365-a.r365),pos=D.findIndex(x=>x.codigo===code)+1;
  const why=f.r365!=null?`En el último año, ${esc(f.nombre)} rindió ${(+f.r365).toFixed(2)} % según ADOSAFI, puesto ${pos} de ${D.length} fondos abiertos en ${f.moneda==='USD'?'dólares':'pesos'}. En los últimos 30 días, ${f.r30!=null?(+f.r30).toFixed(2)+' %':'sin dato'}. Un rendimiento de 30 días muy distinto al del año suele reflejar movimientos de precios de corto plazo. Cálculo de Caoba sobre lo publicado; no indica la causa.`:'Este fondo aún no tiene un año de historia en el boletín.';
  $('.sheet').innerHTML=`<div class="grab"></div><h3>${esc(f.nombre)}</h3><p class="lead-s">Fondo abierto · ${f.moneda==='USD'?'dólares':'pesos'} · ${esc(f.administradora||'')}</p>
    <div class="la-kpi num"><div><span>Último año</span><b>${f.r365!=null?(+f.r365).toFixed(2)+' %':'—'}</b><small>${esc(fM(f.fecha))}</small></div><div><span>30 días</span><b>${f.r30!=null?(+f.r30).toFixed(2)+' %':'—'}</b></div><div><span>180 días</span><b>${f.r180!=null?(+f.r180).toFixed(2)+' %':'—'}</b></div><div><span>Patrimonio</span><b>${esc(nM(+f.aum))}</b><small>en pesos</small></div></div>
    ${ser.length?tChart(ser,'mkFa',v=>v.toFixed(2)+' %')+`<div class="ch-leg">${ser.map(x=>`<span><i style="background:${x.c}"></i>${esc(x.n)}</span>`).join('')}</div>`:'<p class="hint">El historial se irá formando con cada boletín mensual.</p>'}
    <h4 class="menu-g">¿Qué significa este movimiento?</h4><p class="mk2-why">${why}</p>
    <p class="mk2-src-l">Fuente: <a href="${MK_ADOSAFI}" target="_blank" rel="noopener">ADOSAFI</a> · ${r30.length} ${r30.length===1?'boletín':'boletines'}.</p>`;
  bindT('mkFa');
}
/* ---------- Pensiones (SIPEN) ---------- */
const MK_SIPEN='https://sipen.gob.do/estadisticas/resumenes-estadisticos';
function penData(){
  const P=mkt.pen||{o:{},n:{}},R=Object.keys(P.o).filter(k=>k.startsWith('sipen.rentabilidad.')&&k!=='sipen.rentabilidad.sistema');
  const sis=P.o['sipen.rentabilidad.sistema']||[],L=sis.at(-1);if(!L)return null;
  const row=k=>{const a=P.o[k]||[],x=a.find(p=>p.d===L.d);if(!x)return null;const e=k.split('.').pop(),pa=(P.o['sipen.patrimonio.'+e]||[]).find(p=>p.d===L.d),af=(P.o['sipen.afiliados.'+e]||[]).find(p=>p.d===L.d),pv=a.filter(p=>p.d<L.d).at(-1);
    return {k,e,n:(P.n[k]||{}).n||e,afp:String((P.n[k]||{}).i||'').startsWith('afp_'),v:x.v,ant:pv?pv.v:null,pat:pa?pa.v:null,afil:af?af.v:null}};
  const all=R.map(row).filter(Boolean),afp=all.filter(r=>r.afp).sort((a,b)=>b.v-a.v),otros=all.filter(r=>!r.afp).sort((a,b)=>b.v-a.v);
  const patT=(P.o['sipen.patrimonio.sistema']||[]).find(p=>p.d===L.d),patA=afp.reduce((a,r)=>a+(r.pat||0),0);
  return {L,sis,afp,otros,patT,patA,afil:(P.o['sipen.afiliados.sistema']||[]).find(p=>p.d===L.d),cot:(P.o['sipen.cotizantes.sistema']||[]).find(p=>p.d===L.d)};
}
function pensionesHTML(){
  const D=penData();if(!D)return '<p class="hint center">Todavía no hay datos de pensiones.</p>';
  const ipc=onOrBefore((mkt.macro||{}).ipc||[],D.L.d),real=ipc&&ipc.d===D.L.d?((1+D.L.v/100)/(1+ipc.v/100)-1)*100:null;
  const ser=[{n:'Promedio del sistema',c:'var(--brand)',p:D.sis}].concat(ipc?[{n:'Inflación interanual',c:'var(--ink-3)',p:((mkt.macro||{}).ipc||[]).filter(p=>p.d>=D.sis[0].d&&p.d<=D.L.d)}]:[]).filter(x=>x.p.length>1);
  const row=(r,i)=>`<button type="button" class="mk2-row mk2-rk" data-mkpen="${esc(r.k)}"><span class="mk2-pos num">${r.afp?i+1:''}</span>${inst(r.n,1)}<span class="mk2-rt"><b>${esc(r.n)}</b><small>${r.pat!=null?'patrimonio '+esc(fmtBig(r.pat)):''}${r.afil!=null?' · '+esc((+r.afil).toLocaleString('en-US'))+' afiliados':''}</small></span>
    <span class="mk2-rv num"><b>${r.v.toFixed(2)} %</b><small>${r.ant!=null?(Math.abs(r.v-r.ant)<0.005?'igual que el mes anterior':esc(pb(r.v-r.ant))+' frente al mes anterior'):''}</small></span></button>`;
  const why=`En los 12 meses hasta ${esc(fM(D.L.d))}, los fondos de pensiones rindieron ${D.L.v.toFixed(2)} % en promedio (ponderado por patrimonio), según la SIPEN.${real!=null?` Con una inflación interanual de ${ipc.v.toFixed(2)} %, eso equivale a unos ${real.toFixed(2)} % por encima de la inflación (cálculo de Caoba).`:''}${D.sis.length>1?` El mes anterior el promedio era ${D.sis.at(-2).v.toFixed(2)} %.`:''} La rentabilidad de un año no indica la de los años siguientes; tu pensión depende de lo que aportes y del tiempo.`;
  return `<p class="mk2-lead">Rentabilidad nominal de los últimos 12 meses de los fondos de pensiones que administran las AFP, según el resumen mensual de la Superintendencia de Pensiones.</p>
    <div class="la-kpi mk2-kpi"><div><span>Promedio del sistema</span><b class="num">${D.L.v.toFixed(2)} %</b><small>${esc(fM(D.L.d))}</small></div>${real!=null?`<div><span>Por encima de la inflación</span><b class="num">${esc(pct(real))}</b><small>cálculo de Caoba</small></div>`:''}${D.patT?`<div><span>Patrimonio total</span><b class="num">${esc(fmtBig(D.patT.v))}</b><small>todos los fondos</small></div>`:''}${D.cot?`<div><span>Cotizantes</span><b class="num">${esc((+D.cot.v).toLocaleString('en-US'))}</b><small>de ${esc((+D.afil.v).toLocaleString('en-US'))} afiliados</small></div>`:''}</div>
    ${ser.length?tChart(ser,'mkPen',v=>v.toFixed(1)+' %')+`<div class="ch-leg">${ser.map(x=>`<span><i style="background:${x.c}"></i>${esc(x.n)}</span>`).join('')}</div>`:''}
    <h4 class="menu-g">¿Qué significa este movimiento?</h4><p class="mk2-why">${why}</p>
    <h4 class="menu-g">AFP · ${esc(fM(D.L.d))}</h4><div class="mk2-list">${D.afp.map(row).join('')}</div>
    ${D.otros.length?`<details class="mk2-more"><summary>Otros fondos de pensiones (reparto, INABIMA y solidaridad social)</summary><div class="mk2-list">${D.otros.map(row).join('')}</div></details>`:''}
    <p class="mk2-src-l">Fuente: <a href="${MK_SIPEN}" target="_blank" rel="noopener">SIPEN, resúmenes estadísticos</a>. Datos preliminares según la SIPEN.</p>`;
}
const fmtBig=v=>{v=+v;return v>=1e12?'RD$'+(v/1e12).toFixed(2)+' billones':v>=1e9?'RD$'+(v/1e9).toLocaleString('en-US',{maximumFractionDigits:1})+' mil M':'RD$'+(v/1e6).toLocaleString('en-US',{maximumFractionDigits:0})+' M'};
function openPen(k){
  const D=penData();if(!D)return;const r=D.afp.concat(D.otros).find(x=>x.k===k);if(!r)return;const P=mkt.pen.o,h=P[k]||[],pat=P['sipen.patrimonio.'+r.e]||[];
  const why=`${esc(r.n)} rindió ${r.v.toFixed(2)} % en los 12 meses hasta ${esc(fM(D.L.d))}: ${esc(Math.abs(Math.round((r.v-D.L.v)*100))+' pb')} ${r.v>=D.L.v?'por encima':'por debajo'} del promedio del sistema (${D.L.v.toFixed(2)} %).${r.ant!=null?` El mes anterior, ${r.ant.toFixed(2)} %.`:''} Cálculo de Caoba sobre los datos de la SIPEN; no indica la causa.`;
  sheet(`<h3>${esc(r.n)}</h3><p class="lead-s">Fondo de pensiones · rentabilidad nominal de 12 meses</p>
    <div class="la-kpi num"><div><span>${esc(fM(D.L.d))}</span><b>${r.v.toFixed(2)} %</b></div><div><span>Promedio del sistema</span><b>${D.L.v.toFixed(2)} %</b></div>${r.pat!=null?`<div><span>Patrimonio</span><b>${esc(fmtBig(r.pat))}</b><small>${D.patT?((r.pat/D.patT.v)*100).toFixed(1)+' % del total':''}</small></div>`:''}${r.afil!=null?`<div><span>Afiliados</span><b>${esc((+r.afil).toLocaleString('en-US'))}</b></div>`:''}</div>
    ${h.length>1?tChart([{n:r.n,c:'var(--market)',p:h},{n:'Promedio del sistema',c:'var(--ink-3)',p:D.sis}],'mkPn',v=>v.toFixed(2)+' %'):''}
    <h4 class="menu-g">¿Qué significa este movimiento?</h4><p class="mk2-why">${why}</p>
    <p class="mk2-src-l">Fuente: <a href="${MK_SIPEN}" target="_blank" rel="noopener">SIPEN</a> · ${h.length} meses de datos${pat.length?'':''}.</p>`,'var(--market)');
  bindT('mkPn');
}
/* ---------- Alertas de mercado (fase 6) ----------
   Reglas que la persona define. Se evalúan con código en el teléfono cada vez que se cargan los datos;
   no usan inteligencia artificial ni envían nada a ningún servidor (se guardan con el resto de sus datos). */
const AL_TIPOS={dolar:'Dólar',tpm:'Tasa de política monetaria',inflacion:'Inflación',noticia:'Noticias',deposito:'Depósitos a plazo',prestamo:'Préstamos'};
function alUlt(){const N=mkt.news||[];return N.length?N.map(n=>n.fecha).sort().at(-1):null}
function alTexto(a){const m=a.moneda==='USD'?'US$':'RD$';return a.tipo==='dolar'?`Dólar (${a.lado}) ${a.op==='>='?'sube a':'baja a'} RD$${(+a.valor).toFixed(2)} o ${a.op==='>='?'más':'menos'}`
  :a.tipo==='tpm'?'La tasa de política monetaria cambia':a.tipo==='inflacion'?`La inflación interanual ${a.op==='>='?'llega a':'baja a'} ${(+a.valor).toFixed(2)} % o ${a.op==='>='?'más':'menos'}`
  :a.tipo==='noticia'?`Noticia nueva del BCRD${a.tema?' sobre «'+((NT_TEMAS.find(t=>t[0]===a.tema)||[0,a.tema])[1])+'»':''}`
  :a.tipo==='deposito'?`Una entidad paga ${(+a.valor).toFixed(2)} % o más en depósitos a plazo en ${m}`
  :`Una entidad presta ${EP_NOM[a.prod]||'préstamos'} en ${m} a ${(+a.valor).toFixed(2)} % o menos`}
/* Devuelve {ok, ref, msg}: ok = la condición se cumple con un dato que aún no se había avisado */
function alCheck(a){
  if(a.tipo==='dolar'){const L=mkt.fx&&(a.lado==='compra'?mkt.fx.c:mkt.fx.v).at(-1);if(!L)return null;const ok=a.op==='>='?L.v>=+a.valor:L.v<=+a.valor;return {cumple:ok,ref:L.d,msg:`El dólar (${a.lado}) está en RD$${L.v.toFixed(4)} el ${fD(L.d)}.`}}
  if(a.tipo==='tpm'){const T=tpmInfo();if(!T)return null;if(a.base==null){a.base=T.v;return {cumple:false,ref:T.d}}return {cumple:T.v!==+a.base,ref:T.d+':'+T.v,msg:`La tasa de política monetaria pasó de ${(+a.base).toFixed(2)} % a ${T.v.toFixed(2)} % (${fM(T.d)}).`,rebase:T.v}}
  if(a.tipo==='inflacion'){const I=((mkt.macro||{}).ipc||[]).at(-1);if(!I)return null;const ok=a.op==='>='?I.v>=+a.valor:I.v<=+a.valor;return {cumple:ok,ref:I.d,msg:`La inflación interanual fue ${I.v.toFixed(2)} % en ${fM(I.d)}.`}}
  if(a.tipo==='noticia'){const u=alUlt();if(!u)return null;if(!a.desde){a.desde=u;return {cumple:false,ref:u}}
    const N=(mkt.news||[]).filter(n=>n.fecha>a.desde&&(!a.tema||(a.tema==='tasa_politica'?(n.categoria==='politica_monetaria'||(n.temas||[]).includes('tasa_politica')):(n.temas||[]).includes(a.tema)))).sort((x,y)=>x.fecha<y.fecha?1:-1);
    return {cumple:N.length>0,ref:N[0]?N[0].fecha:a.desde,msg:N.length?`${N.length===1?'Noticia nueva':N.length+' noticias nuevas'}: «${N[0].titulo}».`:'',desde:N[0]?N[0].fecha:null,url:N[0]&&N[0].url}}
  if(a.tipo==='deposito'||a.tipo==='prestamo'){const D=entData(a.tipo==='deposito'?'plazo':a.prod,a.moneda||'DOP');if(!D.L.length)return null;
    const H=D.main.filter(r=>a.tipo==='deposito'?r.tasa>=+a.valor:r.tasa<=+a.valor);
    return {cumple:H.length>0,ref:D.f+':'+H.map(r=>r.institucion).sort().join(','),msg:H.length?`${H.slice(0,3).map(r=>r.nombre+' ('+r.tasa.toFixed(2)+' %)').join(', ')}${H.length>3?' y '+(H.length-3)+' más':''} en ${fM(D.f)}, según la SB.`:''}}
  return null;
}
function mkAlertEval(avisar){
  const A=S.alertasMk||[];if(!A.length||!mkt.fx)return;let nuevas=[],cambio=false;
  A.forEach(a=>{if(a.pausada)return;const r=alCheck(a);if(!r)return;
    if(r.cumple&&r.ref!==a.ref){a.ref=r.ref;a.evento={msg:r.msg,fecha:new Date().toISOString(),visto:false,url:r.url||null};if(r.rebase!=null)a.base=r.rebase;if(r.desde)a.desde=r.desde;nuevas.push(a);cambio=true}
    else if(!r.cumple&&a.ref&&a.tipo!=='noticia'&&a.tipo!=='tpm'){a.ref=null;cambio=true} /* se rearma cuando la condición deja de cumplirse */
    if(a.base!=null&&a._b!==a.base||a.desde&&a._d!==a.desde){a._b=a.base;a._d=a.desde;cambio=true}});
  if(cambio)save();
  if(avisar&&nuevas.length){toast(nuevas.length===1?'Se cumplió tu alerta: '+alTexto(nuevas[0]):'Se cumplieron '+nuevas.length+' alertas de mercado');if(typeof renderTabs==='function')renderTabs()}
}
function mkAlertNuevas(){return (S.alertasMk||[]).filter(a=>a.evento&&!a.evento.visto).length}
function openAlertas(pre){
  const A=S.alertasMk||[];A.forEach(a=>{if(a.evento)a.evento.visto=true});save();renderTabs();
  const row=a=>`<div class="al-r${a.pausada?' off':''}"><div><b>${esc(alTexto(a))}</b>${a.evento?`<small class="al-ev">${a.evento.url?`<a href="${esc(a.evento.url)}" target="_blank" rel="noopener">${esc(a.evento.msg)}</a>`:esc(a.evento.msg)} · avisado el ${esc(dtFmt.format(new Date(a.evento.fecha)))}</small>`:'<small>Aún no se ha cumplido.</small>'}</div>
    <span class="al-a"><button type="button" class="link-btn" data-alp="${a.id}">${a.pausada?'Reanudar':'Pausar'}</button><button type="button" class="link-btn" data-ald="${a.id}">Borrar</button></span></div>`;
  const opt=(v,l,sel)=>`<option value="${v}"${sel===v?' selected':''}>${esc(l)}</option>`,t=pre&&pre.tipo||'dolar',fxL=mkt.fx&&mkt.fx.v.at(-1);
  sheet(`<h3>Alertas de mercado</h3><p class="lead-s">Caoba revisa tus alertas cada vez que se actualizan los datos y te avisa aquí. Se guardan con el resto de tus datos.</p>
    ${A.length?`<div class="al-list">${A.map(row).join('')}</div>`:'<p class="hint">Todavía no tienes alertas.</p>'}
    <h4 class="menu-g">Nueva alerta</h4>
    <form id="alForm" class="al-f"><label>Avisarme cuando<select name="tipo" id="alTipo">${Object.entries(AL_TIPOS).map(([k,l])=>opt(k,l,t)).join('')}</select></label><div id="alCampos"></div>
      <button type="submit" class="btn primary">Crear alerta</button></form>`,'var(--market)');
  const campos=tp=>{const p=pre&&pre.tipo===tp?pre:{};const mon=`<label>Moneda<select name="moneda">${opt('DOP','RD$',p.moneda||'DOP')}${opt('USD','US$',p.moneda)}</select></label>`;
    $('#alCampos').innerHTML=tp==='dolar'?`<label>Tasa<select name="lado">${opt('venta','Venta','venta')}${opt('compra','Compra')}</select></label><label>Condición<select name="op">${opt('>=','Sube a',p.op||'>=')}${opt('<=','Baja a',p.op)}</select></label><label>RD$<input name="valor" type="number" step="0.01" min="1" required value="${p.valor||(fxL?(fxL.v+0.5).toFixed(2):'')}"></label>`
      :tp==='inflacion'?`<label>Condición<select name="op">${opt('>=','Llega a','>=')}${opt('<=','Baja a')}</select></label><label>Inflación interanual (%)<input name="valor" type="number" step="0.01" required value="5"></label>`
      :tp==='noticia'?`<label>Tema<select name="tema">${NT_TEMAS.map(([k,l])=>opt(k,k?l:'Cualquier tema',p.tema||'')).join('')}</select></label>`
      :tp==='deposito'?`${mon}<label>Tasa mínima (%)<input name="valor" type="number" step="0.01" min="0" required value="${p.valor||''}"></label>`
      :tp==='prestamo'?`<label>Producto<select name="prod">${EP.filter(e=>e[2]==='activa').map(([k,l])=>opt(k,l,p.prod||'consumo')).join('')}</select></label>${mon}<label>Tasa máxima (%)<input name="valor" type="number" step="0.01" min="0" required value="${p.valor||''}"></label>`
      :'<p class="hint">Te avisamos cuando el Banco Central suba o baje la tasa.</p>'};
  campos(t);$('#alTipo').onchange=e=>campos(e.target.value);
  $('#alForm').onsubmit=e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.target));const a={id:'al'+Date.now().toString(36),creada:new Date().toISOString(),...f};
    if(a.valor!=null)a.valor=+a.valor;S.alertasMk=(S.alertasMk||[]).concat(a);alCheck(a);save();mkAlertEval(false);track('alerta_mercado_'+a.tipo);openAlertas();toast('Alerta creada')};
  document.querySelectorAll('[data-ald]').forEach(b=>b.onclick=()=>{S.alertasMk=S.alertasMk.filter(a=>a.id!==b.dataset.ald);save();openAlertas()});
  document.querySelectorAll('[data-alp]').forEach(b=>b.onclick=()=>{const a=S.alertasMk.find(x=>x.id===b.dataset.alp);a.pausada=!a.pausada;save();openAlertas()});
}
/* ---------- Noticias oficiales ---------- */
const NT_TEMAS=[['','Todas'],['tasa_politica','Política monetaria'],['inflacion','Inflación'],['tipo_cambio','Dólar'],['crecimiento','Crecimiento'],['remesas','Remesas'],['sistema_financiero','Banca y crédito'],['notas_bcrd','Notas y subastas'],['fmi','FMI']];
const NT_IR={inflacion:['moneda','Ver inflación'],tipo_cambio:['moneda','Ver el dólar'],tasa_politica:['banca','Ver tasas de la banca'],notas_bcrd:['notas','Ver Notas del BCRD'],sistema_financiero:['entidades','Ver tasas por entidad']};
const dNews=new Intl.DateTimeFormat('es-DO',{day:'numeric',month:'long',year:'numeric'});
function noticiasHTML(){
  const N=mkt.news||[];if(!N.length)return '<p class="hint center">Todavía no hay noticias cargadas.</p>';
  const L=N.filter(n=>!mk.nt||(mk.nt==='tasa_politica'?(n.categoria==='politica_monetaria'||(n.temas||[]).includes('tasa_politica')):(n.temas||[]).includes(mk.nt))),V=L.slice(0,mk.ntn);
  return `<p class="mk2-lead">Noticias y comunicados de política monetaria publicados por el Banco Central. Cada resumen es el primer párrafo que publicó el BCRD; el enlace abre la nota completa.</p>
    <div class="mk2-flt"><div class="seg tiny mk2-wrap" role="group" aria-label="Tema">${NT_TEMAS.map(([k,l])=>`<button type="button" data-mknt="${k}" aria-pressed="${mk.nt===k}">${l}</button>`).join('')}</div></div>
    <div class="mk2-news">${V.map(n=>{const go=(n.temas||[]).map(t=>NT_IR[t]).find(Boolean);return `<article class="mk2-nw"><p class="mk2-nwm">${esc(dNews.format(new Date(n.fecha)))} · ${n.categoria==='politica_monetaria'?'Comunicado de política monetaria':'Banco Central'}</p>
      <h4><a href="${esc(n.url)}" target="_blank" rel="noopener">${esc(n.titulo)}</a></h4>${n.resumen?`<p>${esc(n.resumen)}</p>`:''}
      ${go?`<button type="button" class="link-btn" data-mknwgo="${go[0]}">${go[1]}</button>`:''}</article>`}).join('')||'<p class="hint center">No hay noticias con ese tema.</p>'}</div>
    ${L.length>V.length?`<button type="button" class="btn ghost mk2-moreb" data-mkntmore>Ver más noticias (${L.length-V.length})</button>`:''}
    <p class="mk2-src-l">Fuente: <a href="https://www.bancentral.gov.do/a/d/2686-noticias" target="_blank" rel="noopener">Banco Central, sala de prensa</a>. Los temas se asignan por palabras clave.</p>`;
}
/* ---------- Notas del Banco Central ---------- */
const yrs=(a,b)=>(dIso(b)-dIso(a))/(365.25*864e5);
const plazoRest=(a,b)=>{const d=Math.round((dIso(b)-dIso(a))/864e5);return d<=0?'vence hoy':d<60?d+(d===1?' día':' días'):d<365?Math.round(d/30.44)+' meses':yrs(a,b).toFixed(1)+' años'};
function notasHTML(){
  const hoy=iso(new Date()),L=(mkt.notas||[]).filter(n=>n.estado==='vigente'&&n.vencimiento>=hoy);if(!L.length)return '<p class="hint center">No hay Notas vigentes cargadas.</p>';
  const T=[['Hasta 1 año',0,1],['De 1 a 3 años',1,3],['De 3 a 5 años',3,5],['Más de 5 años',5,99]];
  const row=n=>{const r=n.ultimo_rendimiento!=null?+n.ultimo_rendimiento*100:null;return `<button type="button" class="mk2-row" data-nota="${esc(n.isin)}"><span class="mk2-rt"><b>${esc(n.isin)}</b><small>Cupón ${(+n.cupon*100).toFixed(2)} % · vence el ${esc(fD(n.vencimiento))} · ${esc(plazoRest(hoy,n.vencimiento))}</small></span>
    <span class="mk2-rv num">${r!=null?`<b>${r.toFixed(2)} %</b><small>${n.ultimo_en_revision?'dato en revisión · ':''}subasta del ${esc(fD(n.ultima_adjudicacion))}</small>`:'<small>Sin adjudicación</small>'}</span></button>`};
  return `<p class="mk2-lead">Notas vigentes del BCRD y el rendimiento promedio ponderado de su última subasta adjudicada. Ese rendimiento es lo que obtuvo quien compró en esa subasta; no es la tasa cupón ni una oferta disponible hoy. Se agrupan por plazo restante porque plazos distintos no se comparan.</p>
    ${T.map(([lbl,a,b])=>{const G=L.filter(n=>{const y=yrs(hoy,n.vencimiento);return y>=a&&y<b});return G.length?`<h4 class="menu-g">${esc(lbl)}</h4><div class="mk2-list">${G.map(row).join('')}</div>`:''}).join('')}
    <p class="mk2-src-l">Fuente: <a href="${MK_SRC.notas}" target="_blank" rel="noopener">Banco Central, histórico de subastas de Notas</a> · ${L.length} Notas vigentes · última subasta ${esc(fD((mkt.notas||[]).map(n=>n.ultima_subasta).filter(Boolean).sort().at(-1)))}.</p>`;
}
async function openNota(isin){
  const n=(mkt.notas||[]).find(x=>x.isin===isin);if(!n)return;
  sheet(`<h3>${esc(isin)}</h3><p class="lead-s">Nota del Banco Central · cupón ${(+n.cupon*100).toFixed(2)} % · vence el ${esc(fD(n.vencimiento))}</p><p class="hint center" id="ntLoad">Cargando subastas…</p>`,'var(--market)');
  let S=[];try{S=await restAll(`mkt_subastas?select=*&isin=eq.${encodeURIComponent(isin)}&order=fecha_subasta`)}catch(e){$('#ntLoad').textContent='No se pudieron cargar las subastas.';return}
  const A=S.filter(s=>s.estado==='adjudicada'&&s.rendimiento_prom!=null&&!s.en_revision),p=A.map(s=>({d:s.fecha_subasta,v:+s.rendimiento_prom*100}));
  const a=A.at(-1),b=A.at(-2),bp=a&&b?Math.round((a.rendimiento_prom-b.rendimiento_prom)*1e4):null;
  const why=a&&b&&bp===0?`El rendimiento promedio ponderado se mantuvo en ${(+a.rendimiento_prom*100).toFixed(2)} % entre las subastas del ${esc(fD(b.fecha_subasta))} y del ${esc(fD(a.fecha_subasta))} (menos de medio punto básico de diferencia). Cálculo de Caoba sobre los resultados publicados.`:a&&b?`El rendimiento promedio ponderado pasó de ${(+b.rendimiento_prom*100).toFixed(2)} % en la subasta del ${esc(fD(b.fecha_subasta))} a ${(+a.rendimiento_prom*100).toFixed(2)} % en la del ${esc(fD(a.fecha_subasta))}: ${bp>0?'+':bp<0?'−':''}${Math.abs(bp)} ${Math.abs(bp)===1?'punto básico':'puntos básicos'} (${((a.rendimiento_prom-b.rendimiento_prom)*100).toFixed(2)} puntos porcentuales). Cálculo de Caoba sobre los resultados publicados; no indica la causa.`:'Solo hay una subasta adjudicada válida para esta Nota.';
  const money=v=>v==null?'':'RD$'+(v/1e6).toLocaleString('en-US',{maximumFractionDigits:1})+' M';
  $('.sheet').innerHTML=`<div class="grab"></div><h3>${esc(isin)}</h3><p class="lead-s">Nota del Banco Central · cupón ${(+n.cupon*100).toFixed(2)} % · vence el ${esc(fD(n.vencimiento))}</p>
    <div class="la-kpi num"><div><span>Último rendimiento</span><b>${a?(+a.rendimiento_prom*100).toFixed(2)+' %':'—'}</b><small>${a?esc(fD(a.fecha_subasta)):''}</small></div><div><span>Precio promedio</span><b>${a&&a.adjudicado_precio_prom!=null?(+a.adjudicado_precio_prom*100).toFixed(2)+' %':'—'}</b><small>del valor nominal</small></div><div><span>Subastas</span><b>${S.length}</b><small>desde ${esc(fD(S[0]&&S[0].fecha_subasta))}</small></div><div><span>Plazo restante</span><b>${esc(plazoRest(iso(new Date()),n.vencimiento))}</b></div></div>
    ${p.length>1?tChart([{n:'Rendimiento',c:'var(--market)',p}],'mkNt',v=>v.toFixed(2)+' %'):''}
    <h4 class="menu-g">¿Qué significa este movimiento?</h4><p class="mk2-why">${why}</p>
    <div class="mk2-tbl five" role="table" aria-label="Subastas"><div role="row" class="mk2-th"><span role="columnheader">Subasta</span><span role="columnheader">Recibido</span><span role="columnheader">Adjudicado</span><span role="columnheader">Rendimiento</span><span role="columnheader">Estado</span></div>
      ${[...S].reverse().map(s=>`<div role="row"${s.en_revision?' class="rev"':''}><span role="cell">${esc(fD(s.fecha_subasta))}</span><span role="cell" class="num">${esc(money(s.recibido_vn))}</span><span role="cell" class="num">${esc(money(s.adjudicado_vn))}</span><span role="cell" class="num">${s.rendimiento_prom!=null?(+s.rendimiento_prom*100).toFixed(2)+' %':''}</span><span role="cell">${s.estado==='adjudicada'?'Adjudicada':s.estado==='desierta'?'Desierta':'Sin adjudicación'}${s.en_revision?' · en revisión':''}</span></div>`).join('')}</div>
    <p class="mk2-src-l">Las filas «en revisión» tienen datos dudosos en el archivo oficial y no se usan en el gráfico. Fuente: <a href="${MK_SRC.notas}" target="_blank" rel="noopener">Banco Central</a>.</p>`;
  bindT('mkNt');
}
/* ---------- Fondos cerrados y fideicomisos ---------- */
function fondosData(){
  const by={};(mkt.fobs||[]).forEach(o=>{(by[o.serie]=by[o.serie]||[]).push({d:o.fecha_ref,v:+o.valor})});
  const ult=Object.values(by).map(a=>a.at(-1).d).sort().at(-1);
  return (mkt.fondos||[]).filter(f=>!String(f.codigo).startsWith('adosafi_')).map(f=>{const a=(by[f.serie]||[]).sort((x,y)=>x.d<y.d?-1:1),L=a.at(-1);if(!L)return f.ultima_fecha?{...f,last:{d:f.ultima_fecha,v:null},v1:null,v12:null,al:false}:null;
    const m1=a.find(p=>p.d===shiftIso(L.d.slice(0,8)+'01',{d:-1})),y12=a.find(p=>p.d.slice(0,7)===shiftIso(L.d.slice(0,8)+'01',{y:-1}).slice(0,7));
    return {...f,last:L,v1:m1?(L.v/m1.v-1)*100:null,v12:y12?(L.v/y12.v-1)*100:null,al:L.d===ult}}).filter(Boolean);
}
function fondosHTML(){
  let F=fondosData();if(!F.length)return '<p class="hint center">No hay fondos cargados.</p>';
  const ult=F.filter(f=>f.last.v!=null).map(f=>f.last.d).sort().at(-1);
  F=F.filter(f=>(!mk.fact||f.al)&&(!mk.fcur||f.moneda===mk.fcur)&&(!mk.ftipo||f.tipo===mk.ftipo));
  F.sort((a,b)=>mk.fsort==='nom'?a.nombre.localeCompare(b.nombre):((b.v12??-1e9)-(a.v12??-1e9)));
  const seg=(k,opts)=>`<div class="seg tiny" role="group">${opts.map(([v,l])=>`<button type="button" data-mkf="${k}:${v}" aria-pressed="${String(mk[k])===String(v)}">${l}</button>`).join('')}</div>`;
  const cv=v=>v==null?'—':`<span class="${v>0?'up':v<0?'dn':''}">${esc(pct(v,1))}</span>`;
  return `<p class="mk2-lead">Valor cuota mensual de fondos de inversión cerrados y fideicomisos de oferta pública. La variación del valor cuota no incluye los beneficios que el fondo reparte, así que no es la rentabilidad total. Los fondos en pesos y en dólares no se comparan entre sí.</p>
    <div class="mk2-flt">${seg('fcur',[['','Todas'],['DOP','RD$'],['USD','US$']])}${seg('ftipo',[['','Todos'],['cerrado','Fondos cerrados'],['fideicomiso','Fideicomisos']])}${seg('fsort',[['v12','Por 12 meses'],['nom','Por nombre']])}${seg('fact',[[1,'Con dato de '+esc(fM(ult))],[0,'Todos']])}</div>
    <div class="mk2-list">${F.map(f=>`<button type="button" class="mk2-row" data-fondo="${esc(f.codigo)}"><span class="mk2-rt"><b>${esc(f.nombre)}</b><small>${f.tipo==='fideicomiso'?'Fideicomiso':'Fondo cerrado'} · ${f.moneda==='USD'?'US$':'RD$'}${f.last.v==null?' · sin datos recientes':' · '+esc(fM(f.last.d))}</small></span>
      <span class="mk2-rv num">${f.last.v==null?`<small>Último dato: ${esc(fM(f.last.d))}</small>`:`<b>${esc(fmt(f.last.v,f.moneda,2))}</b><small>mes ${cv(f.v1)} · 12 meses ${cv(f.v12)}</small>`}</span></button>`).join('')||'<p class="hint center">Ningún fondo con esos filtros.</p>'}</div>
    <p class="mk2-src-l">Fuente: <a href="${MK_SRC.simv}" target="_blank" rel="noopener">SIMV en datos.gob.do</a>, con datos de la BVRD que la SIMV indica que no están auditados por ella · datos a ${esc(fM(ult))}.</p>`;
}
async function openFondo(code){
  const f=(mkt.fondos||[]).find(x=>x.codigo===code);if(!f)return;
  sheet(`<h3>${esc(f.nombre)}</h3><p class="hint center" id="fdLoad">Cargando historial…</p>`,'var(--market)');
  let O=[];try{O=(await restAll(`mkt_obs?select=fecha_ref,valor&serie=eq.${encodeURIComponent(f.serie)}&order=fecha_ref`)).map(o=>({d:o.fecha_ref,v:+o.valor}))}catch(e){$('#fdLoad').textContent='No se pudo cargar el historial.';return}
  if(!O.length){$('#fdLoad').textContent='Sin datos.';return}
  const L=O.at(-1),F0=O[0],P=O.at(-2),y12=O.find(p=>p.d.slice(0,7)===shiftIso(L.d.slice(0,8)+'01',{y:-1}).slice(0,7)),yrsN=yrs(F0.d,L.d);
  const cagr=yrsN>=1?(Math.pow(L.v/F0.v,1/yrsN)-1)*100:null,mx=O.reduce((a,b)=>b.v>a.v?b:a),mn=O.reduce((a,b)=>b.v<a.v?b:a);
  const why=P?`El valor cuota ${L.v>=P.v?'subió':'bajó'} ${esc(pct((L.v/P.v-1)*100))} entre ${esc(fM(P.d))} y ${esc(fM(L.d))}. Es la variación del valor de cada cuota; si el fondo repartió beneficios en ese período, no están incluidos. Cálculo de Caoba sobre los datos publicados; no indica la causa.`:'';
  $('.sheet').innerHTML=`<div class="grab"></div><h3>${esc(f.nombre)}</h3><p class="lead-s">${f.tipo==='fideicomiso'?'Fideicomiso de oferta pública':'Fondo de inversión cerrado'} · ${f.moneda==='USD'?'dólares':'pesos'} · ${O.length} meses de datos</p>
    <div class="la-kpi num"><div><span>Valor cuota</span><b>${esc(fmt(L.v,f.moneda,2))}</b><small>${esc(fM(L.d))}</small></div><div><span>En 12 meses</span><b class="${y12?(L.v>=y12.v?'up':'dn'):''}">${y12?esc(pct((L.v/y12.v-1)*100,1)):'—'}</b><small>variación del valor cuota</small></div>
      <div><span>Anualizada desde el inicio</span><b>${cagr!=null?esc(pct(cagr,1)):'—'}</b><small>desde ${esc(fM(F0.d))}</small></div><div><span>Máximo y mínimo</span><b>${esc(fmt(mx.v,f.moneda,0))} · ${esc(fmt(mn.v,f.moneda,0))}</b><small>${esc(fM(mx.d))} · ${esc(fM(mn.d))}</small></div></div>
    ${tChart([{n:'Valor cuota',c:'var(--market)',p:O}],'mkFd',v=>fmt(v,f.moneda,0))}
    <h4 class="menu-g">¿Qué significa este movimiento?</h4><p class="mk2-why">${why}</p>
    <p class="mk2-src-l">Fuente: <a href="${MK_SRC.simv}" target="_blank" rel="noopener">SIMV en datos.gob.do</a>, datos de la BVRD no auditados por la SIMV.</p>`;
  bindT('mkFd');
}
/* ---------- Vista ---------- */
function vMercado(){
  if(!['noticias','moneda','inversion'].includes(mk.seg))mk.seg='moneda';
  if(!['banca','entidades','notas','abiertos','fondos','pensiones'].includes(mk.inv))mk.inv='banca';
  loadMkt();
  const seg=`<div class="seg seg-top mk-types" role="group" aria-label="Sección">${[['noticias','Noticias'],['moneda','Moneda'],['inversion','Tasas e inversiones']].map(([k,l])=>`<button type="button" data-mks="${k}" aria-pressed="${mk.seg===k}">${l}</button>`).join('')}</div>`;
  let body;
  if(!mkt.fx&&!mkt.err)body='<p class="hint center" style="margin:28px 0">Cargando datos del mercado…</p>';
  else if(!mkt.fx)body=`<p class="mk-note warn">${esc(mkt.err)}</p>`;
  else if(mk.seg==='moneda')body=monedaHTML();
  else if(mk.seg==='noticias')body=noticiasHTML();
  else body=`<div class="mk-types mk2-sub" role="group" aria-label="Instrumento">${[['banca','Tasas de la banca'],['entidades','Tasas por entidad'],['notas','Notas del BCRD'],['abiertos','Fondos abiertos'],['fondos','Fondos cerrados'],['pensiones','Pensiones']].map(([k,l])=>`<button type="button" data-mkinv="${k}" aria-pressed="${mk.inv===k}">${l}</button>`).join('')}</div>`+(mk.inv==='banca'?bancaHTML():mk.inv==='notas'?notasHTML():mk.inv==='fondos'?fondosHTML():mk.inv==='abiertos'?abiertosHTML():mk.inv==='pensiones'?pensionesHTML():entHTML());
  const nAl=mkAlertNuevas(),tAl=(S.alertasMk||[]).length;
  const bell=`<button type="button" class="mk2-bell" id="mkAl" aria-label="Alertas de mercado${nAl?', '+nAl+' nuevas':''}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>${nAl?`<b>${nAl}</b>`:''}<span>${tAl?'Alertas':'Crear alerta'}</span></button>`;
  $('#view').innerHTML=`<div class="mk2">${mkIndHTML()}<div class="mk2-bar">${mkStatusHTML()}${mkt.fx?bell:''}</div>${mkt.err&&mkt.fx?`<p class="mk-note warn">${esc(mkt.err)}</p>`:''}${seg}${body}</div>${promoHTML('mercado')}`;
  document.querySelectorAll('[data-mks]').forEach(b=>b.onclick=()=>{mk.seg=b.dataset.mks;mkKeep();render();track('mercado_'+mk.seg)});
  document.querySelectorAll('[data-mkgo]').forEach(b=>b.onclick=()=>{const g=b.dataset.mkgo;if(g==='banca'){mk.seg='inversion';mk.inv='banca'}else mk.seg='moneda';mkKeep();render()});
  const keep=f=>{mkKeep();const y=scrollY;render();scrollTo(0,y)};
  const al=$('#mkAl');if(al)al.onclick=()=>openAlertas();
  document.querySelectorAll('[data-mkalq]').forEach(b=>b.onclick=()=>openAlertas(JSON.parse(b.dataset.mkalq)));
  document.querySelectorAll('[data-mkfa]').forEach(b=>b.onclick=()=>{mk.fa=b.dataset.mkfa;keep()});
  document.querySelectorAll('[data-mkfas]').forEach(b=>b.onclick=()=>{mk.fas=b.dataset.mkfas;keep()});
  document.querySelectorAll('[data-mkfab]').forEach(b=>b.onclick=()=>openAbierto(b.dataset.mkfab));
  document.querySelectorAll('[data-mkpen]').forEach(b=>b.onclick=()=>openPen(b.dataset.mkpen));
  document.querySelectorAll('[data-mkep]').forEach(b=>b.onclick=()=>{mk.ep=b.dataset.mkep;keep()});
  document.querySelectorAll('[data-mkem]').forEach(b=>b.onclick=()=>{mk.em=b.dataset.mkem;keep()});
  document.querySelectorAll('[data-mkent]').forEach(b=>b.onclick=()=>openEntMk(b.dataset.mkent));
  document.querySelectorAll('[data-mknt]').forEach(b=>b.onclick=()=>{mk.nt=b.dataset.mknt;mk.ntn=30;keep()});
  document.querySelectorAll('[data-mkntmore]').forEach(b=>b.onclick=()=>{mk.ntn+=30;keep()});
  document.querySelectorAll('[data-mknwgo]').forEach(b=>b.onclick=()=>{const g=b.dataset.mknwgo;if(g==='moneda')mk.seg='moneda';else{mk.seg='inversion';mk.inv=g}mkKeep();render();scrollTo(0,0)});
  document.querySelectorAll('[data-mktb]').forEach(b=>b.onclick=()=>{mk.tb=b.dataset.mktb;mkKeep();const y=scrollY;render();scrollTo(0,y)});
  document.querySelectorAll('[data-mkinv]').forEach(b=>b.onclick=()=>{mk.inv=b.dataset.mkinv;mkKeep();render();track('mercado_'+mk.inv)});
  document.querySelectorAll('[data-mkper]').forEach(b=>b.onclick=()=>{mk.per=b.dataset.mkper;mkKeep();const y=scrollY;render();scrollTo(0,y)});
  document.querySelectorAll('[data-mkf]').forEach(b=>b.onclick=()=>{const [k,v]=b.dataset.mkf.split(':');mk[k]=k==='fact'?+v:v;mkKeep();const y=scrollY;render();scrollTo(0,y)});
  document.querySelectorAll('[data-nota]').forEach(b=>b.onclick=()=>openNota(b.dataset.nota));
  document.querySelectorAll('[data-fondo]').forEach(b=>b.onclick=()=>openFondo(b.dataset.fondo));
  document.querySelectorAll('[data-mkr]').forEach(b=>b.onclick=()=>{mkr.prod=b.dataset.mkr;render()});
  bindT('mkFx');bindT('mkIpc');bindT('mkTb');bindT('mkPen');
}
