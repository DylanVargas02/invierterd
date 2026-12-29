/* ---------- Tasas e inversiones: una lista por producto, con filtros ----------
   Junta lo que ya se carga (SB por entidad, promedios de la banca del BCRD, Notas, ADOSAFI, SIPEN y las ofertas
   verificadas de market_latest) en filas del mismo formato. Solo se comparan filas del mismo producto, moneda y tipo de tasa. */
const TZ_TABS=[['dep','Certificados y depósitos'],['ahorro','Cuentas de ahorro'],['prest','Préstamos'],['fondos','Fondos'],['notas','Notas del BCRD'],['pen','Pensiones'],['dolar','Dólar']];
const TZ_PLAZOS=[['','Todos los plazos'],['vista','A la vista'],['30','Hasta 30 días'],['90','31 a 90 días'],['180','91 a 180 días'],['360','181 a 360 días'],['mas1','Más de 1 año']];
const TZ_TIPOS=[['banco','Banco'],['asoc','Asociación'],['bolsa','Puesto de bolsa'],['afi','AFI'],['coop','Cooperativa'],['gov','Gobierno'],['corp','Corporación de crédito'],['afp','AFP']];
const TZ_ORD=[['mayor','Mayor tasa'],['menor','Menor tasa'],['reciente','Más reciente']];
const TZ_DIR={dep:1,ahorro:1,prest:-1,fondos:1,notas:1,pen:1,dolar:0};
const TZ_PREST=EP.filter(e=>e[2]==='activa');
const TZ_TBM_D={'0_30':30,'31_60':60,'61_90':90,'91_180':180,'181_360':360,'361_720':720,'2a_5a':1825,'mas_5a':2190,ahorros:0,'0_90':90};
const TZ_MKR_T={banco:'banco',asociacion:'asoc',puesto_bolsa:'bolsa',afi:'afi',gobierno:'gov',cooperativa:'coop'};
const TZ_MKR_P={dep:'certificado',ahorro:'cuenta_ahorro',prest:'prestamo',fondos:'fondo',dolar:'tasa_cambio'};
const TZ_TT={nominal:'Nominal',efectiva:'Efectiva',rendimiento:'Rendimiento',compra:'Compra',venta:'Venta',referencia:'Referencia'};
const tzAbiertos=new Set(),tzDet=k=>` data-keep="${k}"${tzAbiertos.has(k)?' open':''}`;
const tzF0=()=>({mon:'DOP',plazo:'',tipos:[],min:'',real:false,q:'',ord:''});
mk.tzf=Object.assign(tzF0(),mk.tzf||{});
if(!mk.tz)mk.tz={banca:'dep',entidades:(EP.find(e=>e[0]===mk.ep)||EP[0])[2]==='activa'?'prest':mk.ep==='ahorro'?'ahorro':'dep',notas:'notas',abiertos:'fondos',fondos:'fondos',pensiones:'pen'}[mk.inv]||'dep';
if(!mk.tzp)mk.tzp=TZ_PREST.some(e=>e[0]===mk.ep)?mk.ep:'consumo';
const tzBucket=d=>d==null?null:d===0?'vista':d<=30?'30':d<=90?'90':d<=180?'180':d<=365?'360':'mas1';
const tzPlazo=(d,r)=>r&&r.plz!=null?r.plz:d==null?'Todos los plazos':d===0?'A la vista':d<60?d+' días':d<=365?Math.round(d/30)+' meses':(d/365).toFixed(d%365?1:0).replace('.0','')+' años';
const sbTipo=s=>/Asociaciones/.test(s||'')?'asoc':/Corporaciones/.test(s||'')?'corp':/Públicas/.test(s||'')?'gov':'banco';
const tzTasa=r=>r.fx?'RD$'+r.tasa.toFixed(4):r.tasa.toFixed(2)+' %';
/* Filas de cada producto */
function tzRows(tab){
  const R=[],B=mkt.tbm||{},mon=mk.tzf.mon;
  const sb=(prod,nomP,d)=>{const D=entData(prod,mon);if(D.L[0]&&D.L[0].moneda!==mon)return null;D.L.forEach(r=>R.push({k:'ent:'+r.serie,ent:r.nombre,tipo:sbTipo(r.subtipo),prod:nomP,grp:prod,tasa:r.tasa,tt:'Nominal',d,mon,fecha:r.fecha,real:!r.en_revision,part:r.part,
    nota:(r.part>=0.1?r.part.toFixed(1)+' %':'menos de 0.1 %')+(D.lado==='activa'?' del monto prestado':' del saldo'),src:'sb',open:()=>openEntMk(r.serie)}));if(D.prom!=null)R.push({k:'sbprom:'+prod,ent:'Promedio del sistema',sis:1,tipo:'banco',prod:nomP+' · todas las entidades',grp:prod,tasa:D.prom,tt:'Nominal',d,mon,fecha:D.f,real:true,
    nota:'ponderado por '+(D.lado==='activa'?'monto':'saldo')+' · cálculo de la SB',src:'sb',open:()=>openEntMk(D.L[0].serie)});return D};
  const tbm=(k,codes,nomP,grp)=>{codes.forEach(([c,l])=>{const a=B[`bcrd.tbm.${k}.${c}.men`]||[],x=a.at(-1);if(!x)return;const pv=a.at(-2);
    R.push({k:'tbm:'+k+c,ent:'Promedio de la banca múltiple',sis:1,plz:c==='ahorros'?'A la vista':l,tipo:'banco',prod:nomP+' · '+l.toLowerCase(),grp,tasa:x.v,tt:'Nominal',d:TZ_TBM_D[c]??null,mon:k.endsWith('usd')?'USD':'DOP',fecha:x.d,real:true,
      nota:pv?pb(x.v-pv.v)+' en el mes':'',src:'bcrd',open:()=>openTbm(`bcrd.tbm.${k}.${c}.men`,nomP+' · '+l.toLowerCase())})})};
  const ofertas=p=>(mkr_rows()).filter(o=>o.product===p&&(tab==='dolar'||o.currency===mon)&&['real','por_verificar'].includes(o.status)).forEach(o=>R.push({k:'mkr:'+o.id,ent:o.institution,tipo:TZ_MKR_T[o.institution_type]||instInfo(o.institution)[1],
    prod:o.product_name||MKR_PROD[o.product]||o.product,grp:p,tasa:+o.rate,fx:p==='tasa_cambio',tt:TZ_TT[o.rate_type]||o.rate_type,d:o.term_days??null,mon:o.currency,fecha:String(o.observed_at||'').slice(0,10),real:o.status==='real',
    min:o.min_amount!=null?+o.min_amount:null,nota:o.min_amount?'desde '+fmt(+o.min_amount,o.currency,0):'',src:'mkr',url:o.source_url,fuente:o.source_name,open:()=>sheet(mkrRow(o),'var(--market)')}));
  if(tab==='dep'){sb('plazo','Depósitos a plazo',null);tbm(mon==='USD'?'pasiva_usd':'pasiva_dop',TB_FILAS.pasiva_dop.filter(r=>!['ahorros','interbancaria'].includes(r[0])),'Depósitos a plazo','plazo');ofertas('certificado')}
  else if(tab==='ahorro'){sb('ahorro','Cuenta de ahorro',0);tbm(mon==='USD'?'pasiva_usd':'pasiva_dop',[['ahorros','Cuentas de ahorro']],'Ahorro','ahorro');ofertas('cuenta_ahorro')}
  else if(tab==='prest'){const p=TZ_PREST.find(e=>e[0]===mk.tzp)||TZ_PREST[0];sb(p[0],EP_NOM[p[0]].replace(/^./,c=>c.toUpperCase()),null);
    const m={consumo:'consumo',hipotecario:'hipotecario',comercial:'comercio'}[p[0]];if(m&&mon==='DOP')tbm('activa_dop',[[m,TB_FILAS.activa_dop.find(r=>r[0]===m)[1]]],'Préstamos',p[0]);ofertas('prestamo')}
  else if(tab==='fondos'){const A=(mkt.frend||[]).filter(f=>f.moneda===mon),fu={};A.forEach(f=>{fu[f.tipo]=fu[f.tipo]>f.fecha?fu[f.tipo]:f.fecha});
    A.filter(f=>f.fecha===fu[f.tipo]&&(f.r365!=null||f.r30!=null)).forEach(f=>{const y=f.r365!=null;R.push({k:'fa:'+f.codigo,ent:f.administradora||f.nombre,tipo:'afi',prod:f.nombre+' · fondo '+f.tipo,grp:'fondo',tasa:+(y?f.r365:f.r30),
      tt:'Rendimiento',per:y?'último año':'30 días',aparte:y?'':'corto',plz:'',d:null,mon,fecha:f.fecha,real:true,nota:(y?'último año':'últimos 30 días, anualizado')+(f.aum?' · patrimonio '+nM(+f.aum):''),src:'adosafi',open:()=>openAbierto(f.codigo)})});ofertas('fondo')}
  else if(tab==='notas'){const hoy=iso(new Date());if(mon==='DOP')(mkt.notas||[]).filter(n=>n.estado==='vigente'&&n.vencimiento>=hoy&&n.ultimo_rendimiento!=null).forEach(n=>{const d=Math.round((dIso(n.vencimiento)-dIso(hoy))/864e5);
    R.push({k:'nota:'+n.isin,ent:'Banco Central',tit:'Nota '+n.isin,tipo:'gov',prod:'Banco Central · cupón '+(+n.cupon*100).toFixed(2)+' %',grp:'nota',tasa:+n.ultimo_rendimiento*100,tt:'Rendimiento',d,mon:'DOP',fecha:n.ultima_adjudicacion,real:!n.ultimo_en_revision,
      nota:'vence el '+fD(n.vencimiento)+' · subasta del '+fD(n.ultima_adjudicacion),src:'notas',open:()=>openNota(n.isin)})})}
  else if(tab==='pen'){const D=penData();if(D&&mon==='DOP')D.afp.forEach(r=>R.push({k:'pen:'+r.k,ent:r.n,tipo:'afp',prod:'Fondo de pensiones · 12 meses',grp:'pen',tasa:r.v,tt:'Nominal',plz:'',d:null,mon:'DOP',fecha:D.L.d,real:true,
      nota:r.pat!=null?'patrimonio '+fmtBig(r.pat):'',src:'sipen',open:()=>openPen(r.k)}))}
  else if(tab==='dolar'){const C=fxStats(mkt.fx&&mkt.fx.c),V=fxStats(mkt.fx&&mkt.fx.v);
    [['Compra',C],['Venta',V]].forEach(([l,s])=>{if(s)R.push({k:'fx:'+l,ent:'Banco Central',tipo:'gov',prod:'Tasa de referencia · '+l.toLowerCase(),grp:'fx'+l,tasa:s.last.v,fx:1,tt:l,d:null,mon:'USD',fecha:s.last.d,real:true,sis:0,
      nota:(s.day.abs>=0?'+':'−')+Math.abs(s.day.abs).toFixed(4)+' frente al '+fD(s.prev.d),src:'bcrd_fx',open:()=>{mk.seg='moneda';mkKeep();render();scrollTo(0,0)}})});ofertas('tasa_cambio')}
  return R;
}
const mkr_rows=()=>{if(typeof loadMarket==='function')loadMarket();return mkr.rows||[]};
function tzFiltrar(R,tab){
  const f=mk.tzf,q=entId(f.q),min=parseFloat(String(f.min).replace(/,/g,''));
  const L=R.filter(r=>(!f.plazo||tzBucket(r.d)===f.plazo)&&(!f.tipos.length||f.tipos.includes(r.tipo))&&(!(min>0)||r.min==null||r.min<=min)&&(!f.real||r.real)&&(!q||entId(r.ent+' '+r.prod).includes(q)));
  const dir=TZ_DIR[tab]||1,ord=f.ord||(dir<0?'menor':'mayor'),s=mk.tzs;
  const cmp=s&&s.c?(a,b)=>{const v=x=>s.c==='tasa'?x.tasa:s.c==='plazo'?(x.d??-1):s.c==='ent'?(x.tit||x.ent):String(x[s.c]||''),A=v(a),B=v(b);return (typeof A==='number'?A-B:String(A).localeCompare(String(B),'es',{sensitivity:'base'}))*(s.dir==='desc'?-1:1)}
    :ord==='reciente'?(a,b)=>(a.fecha<b.fecha?1:a.fecha>b.fecha?-1:(b.tasa-a.tasa)*dir):ord==='menor'?(a,b)=>a.tasa-b.tasa:(a,b)=>b.tasa-a.tasa;
  L.sort(cmp);
  /* La mejor tasa de cada grupo (mismo producto, plazo y tipo de tasa), sin promedios ni entidades con menos del 1 % del volumen */
  if(dir){const G={};L.forEach(r=>{if(r.sis||!r.real||(r.part!=null&&r.part<1))return;const g=r.grp+'|'+(tzBucket(r.d)||'*')+'|'+r.tt+'|'+(r.per||'');(G[g]=G[g]||[]).push(r)});
    Object.values(G).forEach(a=>{if(a.length<2)return;a.reduce((x,y)=>dir*y.tasa>dir*x.tasa?y:x).best=1})}
  return {L,ocultos:f.plazo?R.filter(r=>r.d==null).length:0};
}
function tzActivos(){const f=mk.tzf;return (f.plazo?1:0)+(f.tipos.length?1:0)+(parseFloat(f.min)>0?1:0)+(f.real?1:0)+(f.q?1:0)+(f.ord?1:0)}
function tzFiltrosHTML(tab,R,lugar){
  const f=mk.tzf,tipos=TZ_TIPOS.filter(t=>R.some(r=>r.tipo===t[0])),plz=tab!=='dolar'&&R.some(r=>r.d!=null),id=s=>'tz'+s+lugar;
  return `${tab!=='dolar'?`<div class="tz-fg"><span class="tz-fl" id="${id('MonL')}">Moneda</span><div class="seg tiny" role="group" aria-labelledby="${id('MonL')}">${[['DOP','RD$'],['USD','US$']].map(([k,l])=>`<button type="button" data-tzmon="${k}" aria-pressed="${f.mon===k}">${l}</button>`).join('')}</div></div>`:''}
    ${plz?`<label class="tz-fg"><span class="tz-fl">Plazo</span><select data-tzpl id="${id('Pl')}">${TZ_PLAZOS.map(([k,l])=>`<option value="${k}"${f.plazo===k?' selected':''}>${l}</option>`).join('')}</select></label>`:''}
    ${tipos.length>1?`<div class="tz-fg tz-fw"><span class="tz-fl" id="${id('TiL')}">Tipo de entidad</span><div class="tz-chips" role="group" aria-labelledby="${id('TiL')}">${tipos.map(([k,l])=>`<button type="button" class="tz-chip-b" data-tztipo="${k}" aria-pressed="${f.tipos.includes(k)}">${l}</button>`).join('')}</div></div>`:''}
    ${tab!=='dolar'&&tab!=='pen'?`<label class="tz-fg"><span class="tz-fl">Monto que tienes</span><input type="text" inputmode="decimal" data-tzmin id="${id('Min')}" value="${esc(f.min)}" placeholder="${f.mon==='USD'?'US$':'RD$'} 0" autocomplete="off"></label>`:''}
    <label class="tz-fg tz-fs"><span class="tz-fl">Buscar entidad</span><input type="search" data-tzq id="${id('Q')}" value="${esc(f.q)}" placeholder="Ej.: Popular" autocomplete="off"></label>
    <label class="tz-fg"><span class="tz-fl">Ordenar</span><select data-tzord id="${id('Ord')}">${TZ_ORD.map(([k,l])=>`<option value="${k}"${(f.ord||(TZ_DIR[tab]<0?'menor':'mayor'))===k?' selected':''}>${l}</option>`).join('')}</select></label>
    <div class="tz-fg"><span class="tz-fl" aria-hidden="true">&nbsp;</span><button type="button" class="tz-tog" data-tzreal aria-pressed="${f.real}"><i aria-hidden="true"></i>Solo datos reales</button></div>`;
}
function tzRowHTML(r,i,o=0){i+=o;
  const st=r.real?'<span class="tz-st ok"><i aria-hidden="true"></i>Dato real</span>':'<span class="tz-st ver"><i aria-hidden="true"></i>Por verificar</span>';
  return `<button type="button" class="tz-row${r.best?' best':''}${r.sis?' sis':''}" data-tzo="${i}">${r.sis?'<span class="inst sm tz-prom" aria-hidden="true">Prom.</span>':inst(r.ent,1,r.tipo)}
    <span class="tz-m"><b>${esc(r.tit||r.ent)}</b><small>${esc(r.prod)}</small><span class="tz-tags"><span class="tz-tt">${esc(r.tt)}</span>${r.fx||tzPlazo(r.d,r)?`<span>${esc(r.fx?'US$1':tzPlazo(r.d,r))}</span>`:''}${st}</span></span>
    <span class="tz-v num"><b>${esc(tzTasa(r))}</b>${r.best?'<small class="tz-best">Mejor tasa</small>':`<small>${esc(r.fecha?(r.src==='sb'||r.src==='bcrd'||r.src==='adosafi'||r.src==='sipen'?fM(r.fecha):fD(r.fecha)):'')}</small>`}</span></button>`;
}
function tzTablaHTML(L,o=0){
  const s=mk.tzs||{},th=(c,l,num)=>`<th scope="col"${num?' class="num"':''} aria-sort="${s.c===c?(s.dir==='desc'?'descending':'ascending'):'none'}"><button type="button" data-tzs="${c}">${l}<span aria-hidden="true">${s.c===c?(s.dir==='desc'?' ↓':' ↑'):''}</span></button></th>`;
  return `<div class="tz-tw"><table class="tz-tbl"><caption class="sr">Tasas: toca un encabezado para ordenar</caption><thead><tr>${th('ent','Entidad')}${th('prod','Producto')}${th('tasa','Tasa',1)}${th('tt','Tipo')}${th('plazo','Plazo')}${th('fecha','Fecha')}<th scope="col">Estado</th></tr></thead>
    <tbody>${L.map((r,i)=>`<tr class="${r.best?'best':''}${r.sis?' sis':''}" data-tzo="${i+o}"><td><button type="button" class="tz-tb" data-tzo="${i+o}">${r.sis?'<span class="inst sm tz-prom" aria-hidden="true">Prom.</span>':inst(r.ent,1,r.tipo)}<span>${esc(r.tit||r.ent)}</span></button></td>
      <td>${esc(r.prod)}${r.nota?`<small>${esc(r.nota)}</small>`:''}</td><td class="num"><b>${esc(tzTasa(r))}</b>${r.best?'<small class="tz-best">Mejor tasa</small>':''}</td><td>${esc(r.tt)}</td><td class="nw">${esc(r.fx?'—':tzPlazo(r.d,r)||'—')}</td>
      <td class="nw">${esc(r.src==='sb'||r.src==='bcrd'||r.src==='adosafi'||r.src==='sipen'?fM(r.fecha):fD(r.fecha))}</td><td>${r.real?'<span class="tz-st ok"><i aria-hidden="true"></i>Real</span>':'<span class="tz-st ver"><i aria-hidden="true"></i>Por verificar</span>'}</td></tr>`).join('')}</tbody></table></div>`;
}
const TZ_SRC={sb:`<a href="${MK_SB}" target="_blank" rel="noopener">Superintendencia de Bancos, SIMBAD</a> (promedio ponderado de cada entidad; no publica la tasa por plazo)`,
  bcrd:`<a href="${MK_SRC.monetario}" target="_blank" rel="noopener">Banco Central, tasas de los bancos múltiples</a> (promedio del sistema)`,notas:`<a href="${MK_SRC.notas}" target="_blank" rel="noopener">Banco Central, subastas de Notas</a>`,
  adosafi:`<a href="${MK_ADOSAFI}" target="_blank" rel="noopener">ADOSAFI, boletín mensual</a> (fuente privada)`,sipen:`<a href="${MK_SIPEN}" target="_blank" rel="noopener">SIPEN, resúmenes estadísticos</a>`,
  bcrd_fx:`<a href="${MK_SRC.bcrd}" target="_blank" rel="noopener">Banco Central, tasa de cambio de referencia</a>`,mkr:'ofertas publicadas por cada entidad (fuente y fecha en cada una)'};
const TZ_LEAD={dep:'Lo que paga cada entidad por los depósitos a plazo, y el promedio de la banca por plazo. La tasa de cada entidad es el promedio de todo su saldo: no es la que ofrece hoy a un cliente nuevo.',
  ahorro:'Lo que paga cada entidad por las cuentas de ahorro, según la SB, y el promedio de la banca múltiple.',
  prest:'Lo que cobró cada entidad, en promedio, por los préstamos nuevos del mes. A cada persona le ofrecen según su perfil, el monto y el plazo.',
  fondos:'Rendimiento de los fondos de inversión abiertos y cerrados según ADOSAFI. El rendimiento pasado no garantiza el futuro.',
  notas:'Rendimiento promedio ponderado de la última subasta adjudicada de cada Nota vigente. No es la tasa cupón ni una oferta disponible hoy; el plazo es lo que le falta para vencer.',
  pen:'Rentabilidad nominal de los últimos 12 meses de los fondos de pensiones de cada AFP.',dolar:'Tasa de referencia del dólar que publica el Banco Central cada día laborable.'};
function tzCompararHTML(tab,R){
  if(S.example||!['dep','ahorro','fondos'].includes(tab))return '';
  const tipo={dep:'Certificado',ahorro:'Cuenta de ahorro',fondos:'Fondo de inversión'}[tab],mon=mk.tzf.mon;
  const mine=S.savings.filter(s=>s.status!=='liquidada'&&s.type===tipo&&s.rate>0&&s.cur===mon);if(!mine.length)return '';
  const out=mine.map(s=>{const tt=tab==='fondos'?'Rendimiento':s.rateKind==='efectiva'?'Efectiva':'Nominal',L=R.filter(r=>r.tt===tt&&!r.sis&&r.real&&(r.part==null||r.part>=1));
    if(!L.length)return `<div class="mkr-cmp-r"><span><b>${esc(s.name)}</b><small>Recibes ${s.rate.toFixed(2)} % ${tt.toLowerCase()}</small></span><span class="num eq">Sin datos comparables<small>Aquí las tasas son ${esc([...new Set(R.map(r=>r.tt.toLowerCase()))].join(' y ')||'de otro tipo')}: no se comparan con una ${tt.toLowerCase()}.</small></span></div>`;
    const n=L.filter(r=>r.tasa<s.rate).length,best=L.reduce((a,b)=>b.tasa>a.tasa?b:a);
    return `<div class="mkr-cmp-r"><span><b>${esc(s.name)}</b><small>Recibes ${s.rate.toFixed(2)} % ${tt.toLowerCase()}</small></span><span class="num ${s.rate>=best.tasa-0.005?'up':'eq'}">Más que ${n} de ${L.length}<small>La más alta: ${esc(best.ent)}, ${best.tasa.toFixed(2)} % (${esc(best.src==='mkr'?fD(best.fecha):fM(best.fecha))})</small></span></div>`}).join('');
  return `<section class="panel mkr-cmp"><div class="panel-h"><b>Tus inversiones frente al mercado</b><span class="panel-s">${mon==='USD'?'US$':'RD$'} · mismo tipo de tasa</span></div>${out}<p class="hint">Solo se compara el mismo producto, moneda y tipo de tasa. Revisa plazo, monto mínimo y condiciones con la entidad antes de decidir.</p></section>`;
}
/* Próxima subasta de Notas (convocatoria del BCRD). Se muestra hasta el día de la subasta; nada se estima. */
const DIAS_SEM=['domingo','lunes','martes','miércoles','jueves','viernes','sábado'];
function convVigente(){const c=mkt.conv;return c&&c.fecha_subasta&&Array.isArray(c.emisiones)&&c.fecha_subasta>=iso(new Date())?c:null}
function convHTML(){
  const c=convVigente();if(!c)return '';
  const N=mkt.notas||[],mm=v=>'RD$'+Math.round(v).toLocaleString('en-US'),anios=d=>{const a=(d/365).toFixed(1).replace(/\.0$/,'');return a+(a==='1'?' año':' años')};
  const fs=dIso(c.fecha_subasta),dia=DIAS_SEM[fs.getDay()].replace(/^./,x=>x.toUpperCase())+' '+fD(c.fecha_subasta);
  const hor=String(c.horario||'').replace(/a\.m\.-\s*/,'a. m. a ').replace(/12:00 m\./,'12:00 m.');
  const fil=c.emisiones.map(e=>{const n=N.find(x=>x.isin===e.isin),ult=n&&n.ultimo_rendimiento!=null?(+n.ultimo_rendimiento*100).toFixed(2)+' %':null;
    return `<li><span class="nc-i"><b>Vence el ${esc(fD(e.vencimiento))}</b><small>${esc(e.isin)} · le quedan ${esc(anios(e.dias_al_vencimiento))}${n?'':' · <em class="nc-new">Nueva</em>'}</small></span>
      <span class="nc-v"><b class="num">${e.cupon.toFixed(2)} %</b><small>cupón</small></span>
      <span class="nc-v"><b class="num">${ult||'—'}</b><small>${ult?'último adjudicado':'sin subastas'}</small></span></li>`}).join('');
  return `<section class="nc" aria-label="Próxima subasta de Notas del Banco Central">
    <div class="nc-h"><b>Próxima subasta</b><span>${esc(dia)}${hor?' · '+esc(hor):''}</span></div>
    <p class="nc-s">${c.monto_total_millones?esc(mm(c.monto_total_millones))+' millones en ':''}${c.emisiones.length} ${c.emisiones.length===1?'Nota':'Notas'} · ${esc(String(c.metodologia||'').toLowerCase())} · mínimo ${esc(mm(c.monto_minimo||0))} · se participa a través de un puesto de bolsa · liquidación el ${esc(fD(c.fecha_valor))}</p>
    <ul class="nc-l">${fil}</ul>
    <p class="nc-f">Cupón: lo que paga la Nota cada año, en dos pagos. Último adjudicado: rendimiento promedio de su última subasta con adjudicación; el de esta puede ser otro. Fuente: <a href="${esc(c.url_origen||MK_SRC.notas)}" target="_blank" rel="noopener">Banco Central, convocatoria</a>.</p>
  </section>`;
}
function tasasHTML(){
  if(!TZ_TABS.some(t=>t[0]===mk.tz))mk.tz='dep';const tab=mk.tz,f=mk.tzf;
  if(tab==='notas'||tab==='pen')f.mon='DOP';
  const R=tzRows(tab),{L:L0,ocultos}=tzFiltrar(R,tab),ap=r=>r.aparte||(r.part<1?'poco':''),Lm=L0.filter(r=>!ap(r)),Lp=L0.filter(r=>ap(r)==='poco'),Lc=L0.filter(r=>ap(r)==='corto'),L=Lm.concat(Lp,Lc);mk._tzL=L;
  const n=tzActivos(),srcs=[...new Set(R.map(r=>r.src))];
  const tabs=`<div class="tz-tabs" role="group" aria-label="Producto">${TZ_TABS.map(([k,l])=>`<button type="button" data-tz="${k}" aria-pressed="${tab===k}">${l}</button>`).join('')}</div>`;
  const sub=tab==='prest'?`<div class="mk2-flt"><div class="seg tiny mk2-wrap" role="group" aria-label="Tipo de préstamo">${TZ_PREST.map(([k,l])=>`<button type="button" data-tzp="${k}" aria-pressed="${mk.tzp===k}">${l}</button>`).join('')}</div></div>`:'';
  const barra=`<div class="tz-fmob"><div class="seg tiny" role="group" aria-label="Moneda"${tab==='dolar'||tab==='notas'||tab==='pen'?' hidden':''}>${[['DOP','RD$'],['USD','US$']].map(([k,l])=>`<button type="button" data-tzmon="${k}" aria-pressed="${f.mon===k}">${l}</button>`).join('')}</div>
      <button type="button" class="tz-fbtn" id="tzFiltros" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>Filtros${n?` <b>${n}</b><span class="sr"> activos</span>`:''}</button></div>
    <div class="tz-fdesk">${tzFiltrosHTML(tab,R,'D')}${n?`<button type="button" class="link-btn tz-clr" data-tzclr>Quitar filtros (${n})</button>`:''}</div>`;
  const vacio=!R.length?`<p class="hint center">${tab==='notas'||tab==='pen'?'Solo hay datos en pesos.':'No hay datos de este producto en '+(f.mon==='USD'?'dólares':'pesos')+'.'}</p>`
    :!L.length?`<p class="hint center">Ningún dato con esos filtros. <button type="button" class="link-btn" data-tzclr>Quitar filtros</button></p>`:'';
  const ctx=tab==='dep'||tab==='prest'?((mk.tb=tab==='prest'?'activa_dop':f.mon==='USD'?'pasiva_usd':'pasiva_dop'),tab==='prest'&&f.mon==='USD'?'':`<details class="tz-ctx"${(mk.tzOpen&&tzAbiertos.add('ctx'+tab),tzDet('ctx'+tab))}><summary>Promedio de la banca en el tiempo y la tasa de política monetaria</summary>${bancaHTML(true)}</details>`)
    :tab==='pen'?`<details class="tz-ctx"${(mk.tzOpen&&tzAbiertos.add('ctx'+tab),tzDet('ctx'+tab))}><summary>Promedio del sistema frente a la inflación</summary>${pensionesHTML(true)}</details>`
    :tab==='fondos'?`<details class="tz-ctx"${tzDet('ctx'+tab)}><summary>Valor cuota de fondos cerrados y fideicomisos (SIMV)</summary>${fondosHTML()}</details>`
    :tab==='dolar'?`<button type="button" class="btn ghost tz-go" data-mkgo="moneda">Ver el gráfico del dólar y la inflación</button>`:'';
  mk.tzOpen=0;
  const alq=tab==='dep'||tab==='prest'?`<button type="button" class="link-btn" data-mkalq='${esc(JSON.stringify(tab==='dep'?{tipo:'deposito',moneda:f.mon}:{tipo:'prestamo',prod:mk.tzp,moneda:f.mon}))}'>${tab==='dep'?'Avisarme si alguna entidad paga más':'Avisarme si alguna entidad cobra menos'}</button>`:'';
  return `${tabs}${sub}<p class="mk2-lead">${esc(TZ_LEAD[tab])}</p>${tab==='notas'?convHTML():''}${barra}
    ${tzCompararHTML(tab,R)}
    ${vacio||`<p class="tz-cnt" aria-live="polite">${L.length} ${L.length===1?'resultado':'resultados'}${ocultos?` · ${ocultos} sin plazo definido no se muestran con este filtro`:''}</p>
      <div class="tz-list">${Lm.map((r,i)=>tzRowHTML(r,i)).join('')}</div>${Lm.length?tzTablaHTML(Lm):''}
      ${Lp.length?`<details class="mk2-more tz-poco"${tzDet('poco'+tab)}><summary>${Lp.length} ${Lp.length===1?'entidad':'entidades'} con menos del 1 % del ${tab==='prest'?'monto prestado':'saldo'} del sistema</summary><p class="hint">Con tan poco volumen, su promedio puede salir de unas pocas operaciones; por eso no compiten por la mejor tasa.</p>
        <div class="tz-list">${Lp.map((r,i)=>tzRowHTML(r,i,Lm.length)).join('')}</div>${tzTablaHTML(Lp,Lm.length)}</details>`:''}
      ${Lc.length?`<details class="mk2-more tz-poco"${tzDet('corto'+tab)}><summary>${Lc.length} ${Lc.length===1?'fondo':'fondos'} sin un año de historia</summary><p class="hint">Solo tienen el rendimiento de los últimos 30 días, anualizado: cambia mucho de un mes a otro y no se compara con el de un año.</p>
        <div class="tz-list">${Lc.map((r,i)=>tzRowHTML(r,i,Lm.length+Lp.length)).join('')}</div>${tzTablaHTML(Lc,Lm.length+Lp.length)}</details>`:''}`}
    ${alq}${ctx}
    <p class="mk2-src-l">Fuentes: ${srcs.map(s=>TZ_SRC[s]).join('; ')||'—'}. Las tasas nominales, efectivas y los rendimientos no se comparan entre sí.</p>`;
}
function openTbm(serie,lbl){
  const a=(mkt.tbm||{})[serie]||[],L=a.at(-1);if(!L)return;const pv=a.at(-2),y=a.find(p=>p.d===shiftIso(L.d.slice(0,8)+'01',{y:-1,m:1,d:-1}));
  sheet(`<h3>Promedio de la banca múltiple</h3><p class="lead-s">${esc(lbl.replace(/^./,c=>c.toUpperCase()))} · ${serie.includes('usd')?'dólares':'pesos'} · % nominal anual</p>
    <div class="la-kpi num"><div><span>${esc(fM(L.d))}</span><b>${L.v.toFixed(2)} %</b><small>${pv?esc(pb(L.v-pv.v))+' en el mes':''}</small></div><div><span>Hace un año</span><b>${y?y.v.toFixed(2)+' %':'—'}</b><small>${y?esc(pb(L.v-y.v))+' desde entonces':''}</small></div></div>
    ${tChart([{n:'Promedio ponderado',c:'var(--market)',p:a}],'mkTz',v=>v.toFixed(2)+' %')}
    <p class="mk2-src-l">Fuente: <a href="${MK_SRC.monetario}" target="_blank" rel="noopener">Banco Central, tasas de interés de los bancos múltiples</a>. Es el promedio del sistema ponderado por monto, no la tasa de un banco.</p>`,'var(--market)');
  bindT('mkTz');
}
function tzSet(fn){fn();mkKeep();const a=document.activeElement,id=a&&a.id,pos=a&&a.selectionStart,y=scrollY;render();scrollTo(0,y);
  if($('#tzSheet'))tzSheetPinta();
  if(id){const e=document.getElementById(id);if(e){e.focus({preventScroll:true});try{if(pos!=null)e.setSelectionRange(pos,pos)}catch(_){}}}}
function tzBind(root){
  root=root||document;
  root.querySelectorAll('[data-tz]').forEach(b=>b.onclick=()=>{mk.tz=b.dataset.tz;mk.tzs=null;tzSet(()=>{});track('tasas_'+mk.tz)});
  root.querySelectorAll('[data-tzp]').forEach(b=>b.onclick=()=>tzSet(()=>{mk.tzp=b.dataset.tzp}));
  root.querySelectorAll('[data-tzmon]').forEach(b=>b.onclick=()=>tzSet(()=>{mk.tzf.mon=b.dataset.tzmon}));
  root.querySelectorAll('[data-tzpl]').forEach(b=>b.onchange=()=>tzSet(()=>{mk.tzf.plazo=b.value}));
  root.querySelectorAll('[data-tzord]').forEach(b=>b.onchange=()=>tzSet(()=>{mk.tzf.ord=b.value;mk.tzs=null}));
  root.querySelectorAll('[data-tztipo]').forEach(b=>b.onclick=()=>tzSet(()=>{const k=b.dataset.tztipo,T=mk.tzf.tipos;mk.tzf.tipos=T.includes(k)?T.filter(x=>x!==k):T.concat(k)}));
  root.querySelectorAll('[data-tzreal]').forEach(b=>b.onclick=()=>tzSet(()=>{mk.tzf.real=!mk.tzf.real}));
  let tq;root.querySelectorAll('[data-tzq],[data-tzmin]').forEach(b=>b.oninput=()=>{clearTimeout(tq);tq=setTimeout(()=>tzSet(()=>{mk.tzf[b.hasAttribute('data-tzq')?'q':'min']=b.value}),250)});
  root.querySelectorAll('[data-tzclr]').forEach(b=>b.onclick=()=>tzSet(()=>{const m=mk.tzf.mon;mk.tzf=Object.assign(tzF0(),{mon:m});mk.tzs=null}));
  root.querySelectorAll('[data-tzs]').forEach(b=>b.onclick=()=>tzSet(()=>{const c=b.dataset.tzs,s=mk.tzs||{};mk.tzs={c,dir:s.c===c&&s.dir==='asc'?'desc':s.c===c?'asc':c==='tasa'||c==='fecha'?'desc':'asc'}}));
  root.querySelectorAll('.tz-row[data-tzo],.tz-tb[data-tzo]').forEach(b=>b.onclick=e=>{e.stopPropagation();const r=(mk._tzL||[])[+b.dataset.tzo];if(r)r.open()});
  root.querySelectorAll('tr[data-tzo]').forEach(b=>b.onclick=()=>{const r=(mk._tzL||[])[+b.dataset.tzo];if(r)r.open()});
  root.querySelectorAll('details[data-keep]').forEach(d=>d.ontoggle=()=>{d.open?tzAbiertos.add(d.dataset.keep):tzAbiertos.delete(d.dataset.keep)});
  const hd=root===document&&$('header.top'),nv=$('nav.tabs');if(hd)document.documentElement.style.setProperty('--tz-top',(getComputedStyle(hd).position==='sticky'?hd.getBoundingClientRect().height:matchMedia('(min-width:1000px)').matches?nv.getBoundingClientRect().height:0)+'px');
  const fb=$('#tzFiltros');if(fb&&root===document)fb.onclick=tzSheet;
  const tt=root===document&&$('.tz-tabs'),ta=tt&&tt.querySelector('[aria-pressed="true"]');if(ta){const a=ta.offsetLeft-tt.offsetLeft,z=a+ta.offsetWidth;if(a<tt.scrollLeft||z>tt.scrollLeft+tt.clientWidth)tt.scrollLeft=Math.max(0,a-16)}
}
/* Filtros en una hoja inferior (celular) */
function tzSheet(){sheet(`<div id="tzSheet"></div>`,'var(--market)');tzSheetPinta();const h=$('#tzSheet h3');if(h){$('.sheet').setAttribute('aria-labelledby',h.id='tzSheetT')}}
function tzSheetPinta(){
  const el=$('#tzSheet');if(!el)return;const R=tzRows(mk.tz),{L}=tzFiltrar(R,mk.tz),n=tzActivos();
  el.innerHTML=`<h3>Filtros</h3><div class="tz-fsh">${tzFiltrosHTML(mk.tz,R,'S')}</div>
    <div class="tz-fpie"><button type="button" class="btn ghost" data-tzclr${n?'':' disabled'}>Quitar filtros</button><button type="button" class="btn primary" id="tzVer">Ver ${L.length} ${L.length===1?'resultado':'resultados'}</button></div>`;
  tzBind(el);$('#tzVer').onclick=()=>{close()};
}
