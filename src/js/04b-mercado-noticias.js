/* ---------- Mercado: noticias en tarjetas e Historias de las últimas 24 horas ----------
   Las imágenes son las que publica el BCRD con cada noticia (el conector solo acepta sus dominios). Si una noticia
   no trae imagen, se muestra una portada generada con el color y el ícono de su tema: nunca fotos de terceros. */
const NT_COLOR={tasa_politica:'#3F4C9A',inflacion:'#8A3F1C',tipo_cambio:'#1F6B4E',crecimiento:'#2F5D8C',remesas:'#6F3C82',sistema_financiero:'#23505F',notas_bcrd:'#6B5418',fmi:'#3B4A5A',reservas:'#2C5E5A',turismo:'#2D6A8A',_:'#123B5C'};
const NT_NOM={tasa_politica:'Política monetaria',inflacion:'Inflación',tipo_cambio:'Dólar',crecimiento:'Crecimiento',remesas:'Remesas',sistema_financiero:'Banca y crédito',notas_bcrd:'Notas y subastas',fmi:'FMI',reservas:'Reservas',turismo:'Turismo',_:'Banco Central'};
/* Íconos genéricos dibujados con trazos simples (no son logos) */
const NT_ICO={tasa_politica:'<circle cx="8" cy="8" r="2.5"/><circle cx="16" cy="16" r="2.5"/><path d="M18 6 6 18"/>',
  inflacion:'<path d="M4 18 10 12l4 4 6-8"/><path d="M15 8h5v5"/>',tipo_cambio:'<path d="M12 3v18"/><path d="M16.5 7.5c0-1.7-2-3-4.5-3s-4.5 1.2-4.5 3 1.8 2.6 4.5 3.2 4.5 1.5 4.5 3.3-2 3-4.5 3-4.5-1.3-4.5-3"/>',
  crecimiento:'<path d="M5 19V12"/><path d="M10 19V8"/><path d="M15 19v-5"/><path d="M20 19V5"/>',remesas:'<path d="M4 8h13l-3-3"/><path d="M20 16H7l3 3"/>',
  sistema_financiero:'<path d="M3 10 12 4l9 6"/><path d="M5 10v8M9.5 10v8M14.5 10v8M19 10v8"/><path d="M3 20h18"/>',notas_bcrd:'<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4"/><path d="M10 12h5M10 16h5"/>',
  fmi:'<circle cx="12" cy="12" r="8"/><path d="M4 12h16"/><path d="M12 4c2.5 2.5 2.5 13.5 0 16M12 4c-2.5 2.5-2.5 13.5 0 16"/>',reservas:'<path d="M4 9h16v10H4z"/><path d="M8 9V6h8v3"/><circle cx="12" cy="14" r="2"/>',
  turismo:'<path d="M3 15 21 8l-4 9-5-2-3 4-1-5z"/>',_:'<path d="M5 5h14v14H5z"/><path d="M8 9h8M8 12h8M8 15h5"/>'};
const ntTema=n=>n.categoria==='politica_monetaria'?'tasa_politica':(NT_TEMAS.map(t=>t[0]).find(t=>t&&(n.temas||[]).includes(t))||(n.temas||[])[0]||'_');
const ntRel=f=>{const s=(Date.now()-new Date(f))/1e3;if(s<60)return 'hace un momento';if(s<3600)return 'hace '+Math.floor(s/60)+' min';if(s<86400)return 'hace '+Math.floor(s/3600)+' h';
  const d=Math.floor(s/86400);return d===1?'ayer':d<7?'hace '+d+' días':dLong.format(new Date(f))};
function ntPortada(t,cls){const c=NT_COLOR[t]||NT_COLOR._;return `<span class="nw-cover ${cls||''}" style="--nc:${c}" aria-hidden="true"><svg viewBox="0 0 24 24">${NT_ICO[t]||NT_ICO._}</svg></span>`}
function ntImg(n,cls){const t=ntTema(n);return n.imagen?`<span class="nw-img ${cls||''}" style="--nc:${NT_COLOR[t]||NT_COLOR._}"><img src="${esc(n.imagen)}" alt="${esc(n.imagen_alt||'Foto publicada por el Banco Central con la noticia')}" loading="lazy" decoding="async" width="640" height="360" onerror="this.parentNode.classList.add('err');this.remove()"><svg class="nw-fb" viewBox="0 0 24 24" aria-hidden="true">${NT_ICO[t]||NT_ICO._}</svg></span>`:ntPortada(t,cls)}
function ntFiltro(N){return N.filter(n=>!mk.nt||(mk.nt==='tasa_politica'?(n.categoria==='politica_monetaria'||(n.temas||[]).includes('tasa_politica')):(n.temas||[]).includes(mk.nt)))}
function noticiasHTML(){
  const N=mkt.news||[];if(!N.length)return '<p class="hint center">Todavía no hay noticias cargadas.</p>';
  const L=ntFiltro(N),V=L.slice(0,mk.ntn),D=V[0],R=V.slice(1);
  const meta=n=>`<span class="nw-meta">${n.categoria==='politica_monetaria'?'BCRD · comunicado':'BCRD'} · <time datetime="${esc(n.fecha)}">${esc(ntRel(n.fecha))}</time></span>`;
  const chip=n=>{const t=ntTema(n);return `<span class="nw-chip" style="--nc:${NT_COLOR[t]||NT_COLOR._}">${esc(NT_NOM[t]||NT_NOM._)}</span>`};
  return `<div class="mk2-flt"><div class="seg tiny mk2-wrap" role="group" aria-label="Tema">${NT_TEMAS.map(([k,l])=>`<button type="button" data-mknt="${k}" aria-pressed="${mk.nt===k}">${l}</button>`).join('')}</div></div>
    ${D?`<button type="button" class="nw-card nw-dest" data-mknw="${esc(D.id)}">${ntImg(D,'big')}<span class="nw-b">${chip(D)}<b class="nw-t">${esc(D.titulo)}</b>${meta(D)}</span></button>`:'<p class="hint center">No hay noticias con ese tema.</p>'}
    ${R.length?`<div class="nw-grid">${R.map(n=>`<button type="button" class="nw-card" data-mknw="${esc(n.id)}">${ntImg(n)}<span class="nw-b">${chip(n)}<b class="nw-t">${esc(n.titulo)}</b>${meta(n)}</span></button>`).join('')}</div>`:''}
    ${L.length>V.length?`<button type="button" class="btn ghost mk2-moreb" data-mkntmore>Ver más noticias (${L.length-V.length})</button>`:''}
    <p class="mk2-src-l">Fuente: <a href="https://www.bancentral.gov.do/a/d/2686-noticias" target="_blank" rel="noopener">Banco Central, sala de prensa</a>. Fotos del BCRD; las portadas de color son de Caoba. Los temas se asignan por palabras clave.</p>`;
}
function openNoticia(id){
  const n=(mkt.news||[]).find(x=>x.id===id);if(!n)return;const t=ntTema(n),go=(n.temas||[]).concat(n.categoria==='politica_monetaria'?['tasa_politica']:[]).map(x=>NT_IR[x]).find(Boolean);
  sheet(`${ntImg(n,'big')}<span class="nw-chip" style="--nc:${NT_COLOR[t]||NT_COLOR._}">${esc(NT_NOM[t]||NT_NOM._)}</span><h3 class="nw-h">${esc(n.titulo)}</h3>
    <p class="lead-s">${n.categoria==='politica_monetaria'?'Comunicado de política monetaria':'Noticia'} del Banco Central · ${esc(dtFmt.format(new Date(n.fecha)))}</p>
    ${n.resumen?`<p class="nw-res">${esc(n.resumen)}</p><p class="hint">Primer párrafo publicado por el BCRD.</p>`:''}
    <div class="nw-acc"><a class="btn primary" href="${esc(n.url)}" target="_blank" rel="noopener">Leer en el Banco Central</a>${go?`<button type="button" class="btn ghost" id="nwGo">${go[1]}</button>`:''}</div>`,'var(--market)');
  const g=$('#nwGo');if(g)g.onclick=()=>{close();if(go[0]==='moneda')mk.seg='moneda';else{mk.seg='inversion';mk.tz=go[0]}mkKeep();render();scrollTo(0,0)};
  track('noticia_abierta');
}
/* ---------- Historias: novedades de las últimas 24 horas ---------- */
const HIST_VISTO=KEY+'.historias';
let histVis={};try{histVis=JSON.parse(localStorage.getItem(HIST_VISTO)||'{}')}catch(e){}
const histGuardar=()=>{try{const lim=Date.now()-7*864e5;Object.keys(histVis).forEach(k=>{if(histVis[k]<lim)delete histVis[k]});localStorage.setItem(HIST_VISTO,JSON.stringify(histVis))}catch(e){}};
const H24=t=>t&&Date.now()-new Date(t).getTime()<864e5&&new Date(t).getTime()<=Date.now()+6e4;
const nov=doc=>((mkt.salud||{})[doc]||{}).ultima_novedad;
/* Cada historia tiene marcos; cada marco: tipo (k), dato principal, variación, fuente, hora y a dónde lleva «Ver detalle» */
const dl=(v,txt)=>({dir:v>0?1:v<0?-1:0,txt});
function historias(){
  const H=[];
  const N=(mkt.news||[]).filter(n=>H24(n.fecha));
  if(N.length)H.push({id:'noticias',lbl:'Noticias',prev:N.length===1?'1 nueva':N.length+' nuevas',img:(N.find(n=>n.imagen)||{}).imagen,color:NT_COLOR.tasa_politica,ico:NT_ICO._,
    marcos:N.map(n=>({k:'news',id:'nw:'+n.id,tit:NT_NOM[ntTema(n)]||'Noticia',dato:n.titulo,txt:n.resumen?n.resumen.slice(0,240)+(n.resumen.length>240?'…':''):'',fuente:'Banco Central',hora:n.fecha,img:n.imagen,ir:{noticia:n.id}}))});
  const S=fxStats(mkt.fx&&mkt.fx.v),Sc=fxStats(mkt.fx&&mkt.fx.c);
  if(S&&Sc&&H24(nov('bcrd_tipo_cambio')))H.push({id:'dolar',lbl:'Dólar',prev:S.last.v.toFixed(2),color:NT_COLOR.tipo_cambio,ico:NT_ICO.tipo_cambio,marcos:[{k:'fx',id:'fx:'+S.last.d,tit:'Dólar de referencia del BCRD',
    compra:Sc.last.v,venta:S.last.v,delta:dl(S.day.abs,(S.day.abs>=0?'+':'−')+Math.abs(S.day.abs).toFixed(4)+' · '+pct(S.day.rel)),dvs:'venta frente al '+fD(S.prev.d),
    spark:mkt.fx.v.slice(-66),dato:'Venta '+fx4(S.last.v)+' · compra '+fx4(Sc.last.v),corto:fx4(S.last.v),fuente:'Banco Central · tasa del '+fD(S.last.d),hora:nov('bcrd_tipo_cambio'),ir:{seg:'moneda'}}]});
  const T=tpmInfo(),pm=(mkt.news||[]).find(n=>n.categoria==='politica_monetaria'&&H24(n.fecha));
  if(T&&(pm||(H24(nov('bcrd_tpm'))&&T.prev&&T.desde===T.d)))H.push({id:'tpm',lbl:'TPM',prev:T.v.toFixed(2)+' %',color:NT_COLOR.tasa_politica,ico:NT_ICO.tasa_politica,marcos:[{k:'rate',id:'tpm:'+(pm?pm.id:T.d),tit:'Tasa de política monetaria',
    v:T.v.toFixed(2)+' %',delta:dl(T.desde===T.d?T.bp:0,T.desde===T.d&&T.prev?(T.bp>0?'+':'−')+Math.abs(T.bp)+' pb':'sin cambio'),dvs:T.desde===T.d?'en '+fM(T.d):'desde '+fM(T.desde),
    spark:((mkt.macro||{}).tpm||[]).slice(-24),dato:T.v.toFixed(2)+' %',txt:pm?pm.titulo:'',fuente:'Banco Central',hora:pm?pm.fecha:nov('bcrd_tpm'),ir:pm?{noticia:pm.id}:{tz:'dep'}}]});
  const ns=(mkt.notas||[]).map(n=>n.ultima_subasta).filter(Boolean).sort().at(-1);
  if(ns&&H24(nov('bcrd_notas'))){const A=(mkt.notas||[]).filter(n=>n.ultima_adjudicacion===ns&&n.ultimo_rendimiento!=null);
    H.push({id:'notas',lbl:'Notas',prev:A.length?(+A[0].ultimo_rendimiento*100).toFixed(2)+' %':'Subasta',color:NT_COLOR.notas_bcrd,ico:NT_ICO.notas_bcrd,marcos:[{k:'list',id:'notas:'+ns,tit:'Subasta de Notas del '+fD(ns),
      items:A.map(n=>({l:n.isin,s:'vence el '+fD(n.vencimiento),v:(+n.ultimo_rendimiento*100).toFixed(2)+' %'})),dato:A.length?A.map(n=>(+n.ultimo_rendimiento*100).toFixed(2)+' %').join(' · '):'Sin adjudicación',
      txt:A.length?'Rendimiento promedio ponderado de '+(A.length===1?'la Nota adjudicada':'las '+A.length+' Notas adjudicadas')+'.':'No se adjudicó ninguna Nota.',fuente:'Banco Central',hora:nov('bcrd_notas'),ir:{tz:'notas'}}]})}
  /* Convocatoria nueva de subasta de Notas */
  const cv=typeof convVigente==='function'&&convVigente();
  if(cv&&H24(cv.fecha_captura))H.push({id:'subasta',lbl:'Subasta',prev:fD(cv.fecha_subasta).split(' ').slice(0,2).join(' '),color:NT_COLOR.notas_bcrd,ico:NT_ICO.notas_bcrd,marcos:[{k:'list',id:'conv:'+cv.fecha_subasta,
    tit:'Próxima subasta de Notas · '+fD(cv.fecha_subasta),items:cv.emisiones.map(e=>({l:'Vence el '+fD(e.vencimiento),s:e.isin+((mkt.notas||[]).some(n=>n.isin===e.isin)?'':' · nueva'),v:e.cupon.toFixed(2)+' % cupón'})),
    dato:cv.emisiones.length+' Notas','txt':(cv.monto_total_millones?'RD$'+Math.round(cv.monto_total_millones).toLocaleString('en-US')+' millones. ':'')+'Se participa a través de un puesto de bolsa; monto mínimo RD$'+Math.round(cv.monto_minimo||0).toLocaleString('en-US')+'.',
    fuente:'Banco Central',hora:cv.fecha_captura,ir:{tz:'notas'}}]});
  if(H24(nov('sb_simbad'))){const tot={};(mkt.ent||[]).forEach(r=>{if(r.tasa!=null&&+r.monto>0){const g=r.producto+r.moneda+r.fecha;tot[g]=(tot[g]||0)+(+r.monto)}});
    /* Solo entidades con 1 % o más del volumen del producto: en las pequeñas, un cambio grande puede salir de pocas operaciones */
    const C=(mkt.ent||[]).filter(r=>r.tasa!=null&&r.tasa_anterior!=null&&Math.abs(r.tasa-r.tasa_anterior)>=0.25&&+r.monto>0&&(+r.monto)/tot[r.producto+r.moneda+r.fecha]>=0.01)
      .sort((a,b)=>Math.abs(b.tasa-b.tasa_anterior)-Math.abs(a.tasa-a.tasa_anterior)).slice(0,5);
    if(C.length)H.push({id:'entidades',lbl:'Tasas',prev:C.length===1?'1 cambio':C.length+' cambios',ent:C[0].nombre,color:NT_COLOR.sistema_financiero,ico:NT_ICO.sistema_financiero,marcos:C.map(r=>{const p=r.producto.replace(/^sb_(activa|pasiva)_/,'');return {k:'ent',id:'ent:'+r.serie+':'+r.fecha,
      tit:r.nombre,ent:r.nombre,tipo:sbTipo(r.subtipo),prod:(EP_NOM[p]||p).replace(/^./,c=>c.toUpperCase())+' · '+(r.moneda==='USD'?'US$':'RD$'),v:(+r.tasa).toFixed(2)+' %',delta:dl(r.tasa-r.tasa_anterior,pb(r.tasa-r.tasa_anterior)),dvs:'frente a '+fM(r.fecha_anterior),
      dato:(+r.tasa).toFixed(2)+' %',corto:r.nombre+': '+(+r.tasa).toFixed(2)+' %',fuente:'Superintendencia de Bancos · '+fM(r.fecha),hora:nov('sb_simbad'),ir:{tz:r.tipo_tasa==='activa'?'prest':p==='ahorro'?'ahorro':'dep',tzp:p,mon:r.moneda}}})})}
  const A=(S_alertas()).filter(a=>a.evento&&H24(a.evento.fecha));
  if(A.length)H.push({id:'alertas',lbl:'Alertas',prev:A.length===1?'1 cumplida':A.length+' cumplidas',color:'#7A2E3A',ico:'<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',marcos:A.map(a=>({k:'alert',id:'al:'+a.id+':'+a.evento.fecha,tit:'Se cumplió tu alerta',dato:alTexto(a),txt:a.evento.msg,fuente:'Caoba',hora:a.evento.fecha,ir:{alertas:1}}))});
  H.forEach(h=>h.visto=h.marcos.every(m=>histVis[m.id]));
  return H.sort((a,b)=>a.visto-b.visto);
}
/* Línea de tendencia del visor (blanca, con área suave) */
function hvSpark(a,fmtV){if(!a||a.length<2)return '';const v=a.map(p=>p.v),mn=Math.min(...v),mx=Math.max(...v),W=300,H=84,X=k=>(k/(a.length-1)*W).toFixed(1),Y=x=>(H-6-(x-mn)/((mx-mn)||1)*(H-12)).toFixed(1);
  const pts=a.map((p,k)=>X(k)+','+Y(p.v)).join(' ');
  return `<figure class="hv-spk"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="hvG" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
    <polygon points="0,${H} ${pts} ${W},${H}" fill="url(#hvG)"/><polyline points="${pts}" fill="none" stroke="#fff" stroke-width="2.2" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${X(a.length-1)}" cy="${Y(a.at(-1).v)}" r="4" fill="#fff"/></svg>
    <figcaption><span>${esc(fD(a[0].d))}</span><span>mín. ${esc(fmtV(mn))} · máx. ${esc(fmtV(mx))}</span><span>${esc(fD(a.at(-1).d))}</span></figcaption></figure>`}
function hvCuerpo(m){
  const chip=d=>d?`<span class="hv-chip ${d.dir>0?'up':d.dir<0?'dn':''}">${d.dir>0?'▲':d.dir<0?'▼':'='} ${esc(d.txt)}</span>`:'';
  if(m.k==='news')return `${m.img?`<div class="hv-img"><img src="${esc(m.img)}" alt="" decoding="async" onerror="this.parentNode.remove()"></div>`:''}<p class="hv-kick">${esc(m.tit)}</p><p class="hv-title">${esc(m.dato)}</p>${m.txt?`<p class="hv-txt">${esc(m.txt)}</p>`:''}`;
  if(m.k==='fx')return `<p class="hv-kick">${esc(m.tit)}</p><div class="hv-pair"><div><small>Compra · RD$</small><b>${esc(m.compra.toFixed(4))}</b></div><div><small>Venta · RD$</small><b>${esc(m.venta.toFixed(4))}</b></div></div>
    <p class="hv-dl">${chip(m.delta)}<span>${esc(m.dvs)}</span></p>${hvSpark(m.spark,x=>x.toFixed(2))}`;
  if(m.k==='rate')return `<p class="hv-kick">${esc(m.tit)}</p><p class="hv-big">${esc(m.v)}</p><p class="hv-dl">${chip(m.delta)}<span>${esc(m.dvs)}</span></p>${hvSpark(m.spark,x=>x.toFixed(2)+' %')}${m.txt?`<p class="hv-txt">${esc(m.txt)}</p>`:''}`;
  if(m.k==='list')return `<p class="hv-kick">${esc(m.tit)}</p><ul class="hv-list">${(m.items||[]).map(x=>`<li><span><b>${esc(x.l)}</b><small>${esc(x.s)}</small></span><b>${esc(x.v)}</b></li>`).join('')}</ul><p class="hv-txt">${esc(m.txt)}</p>`;
  if(m.k==='ent')return `<div class="hv-ent">${inst(m.ent,0,m.tipo)}<span><b>${esc(m.ent)}</b><small>${esc(m.prod)}</small></span></div><p class="hv-big">${esc(m.v)}</p><p class="hv-dl">${chip(m.delta)}<span>${esc(m.dvs)}</span></p>`;
  return `<p class="hv-kick">${esc(m.tit)}</p><p class="hv-title">${esc(m.dato)}</p>${m.txt?`<p class="hv-txt">${esc(m.txt)}</p>`:''}`;
}
const S_alertas=()=>(typeof S!=='undefined'&&S.alertasMk)||[];
function histCirc(h){
  if(h.img)return `<span class="hist-c img" style="--hc:${h.color}"><img src="${esc(h.img)}" alt="" decoding="async" onerror="this.remove()"></span>`;
  if(h.ent&&LOGOS_OF[entId(h.ent)])return `<span class="hist-c ent" style="--hc:${h.color}">${inst(h.ent)}</span>`;
  return `<span class="hist-c" style="--hc:${h.color}"><svg viewBox="0 0 24 24" aria-hidden="true">${h.ico}</svg></span>`;
}
function historiasHTML(){
  const H=historias();if(!H.length)return '';
  return `<section class="hist" aria-label="Novedades de las últimas 24 horas"><div class="hist-row" role="list">${H.map((h,i)=>`<button type="button" role="listitem" class="hist-b${h.visto?' visto':''}" data-hist="${i}" aria-label="${esc(h.lbl)}: ${esc(h.prev)}${h.visto?', vista':', sin ver'}">
      <span class="hist-ring" style="--hc:${h.color}">${histCirc(h)}</span><span class="hist-l">${esc(h.lbl)}</span><span class="hist-p num">${esc(h.prev)}</span></button>`).join('')}</div>
    <div class="hist-strip" role="list">${H.map((h,i)=>{const m=h.marcos[0];return `<button type="button" role="listitem" class="hist-card${h.visto?' visto':''}" data-hist="${i}" style="--hc:${h.color}">
      <span class="hist-ch">${histCirc(h)}<span><b>${esc(h.lbl)}</b><small>${esc(ntRel(m.hora))}${h.marcos.length>1?' · '+h.marcos.length+' novedades':''}</small></span>${h.visto?'':'<i class="hist-dot" aria-hidden="true"></i>'}</span>
      <span class="hist-cv">${esc(m.k==='news'?m.dato:m.corto||m.v||m.dato)}</span>${m.delta?`<span class="hist-cd ${m.delta.dir>0?'up':m.delta.dir<0?'dn':''}">${m.delta.dir>0?'▲':m.delta.dir<0?'▼':'='} ${esc(m.delta.txt)}</span>`:''}</button>`}).join('')}</div></section>`;
}
/* Visor a pantalla completa: avanza cada 5 s, tocar a la derecha o izquierda cambia, mantener presionado pausa, deslizar hacia abajo cierra */
function openHistoria(i){
  const H=historias(),red=matchMedia('(prefers-reduced-motion: reduce)').matches,DUR=5000;if(!H[i])return;
  let hi=i,mi=0,t0=0,acum=0,pausa=red,raf=0,y0=null,pressT=0,prevFoco=document.activeElement;
  const el=document.createElement('div');el.className='hv';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','Novedades');
  document.body.appendChild(el);document.body.classList.add('hv-open');
  const pinta=()=>{const h=H[hi],m=h.marcos[mi];histVis[m.id]=Date.now();histGuardar();
    el.innerHTML=`<div class="hv-in${m.img?' con-img':''}" style="--hc:${h.color}${m.img?`;--bgi:url('${esc(m.img)}')`:''}"><div class="hv-bars" aria-hidden="true">${h.marcos.map((_,k)=>`<span><i style="width:${k<mi?100:0}%"></i></span>`).join('')}</div>
      <div class="hv-top">${histCirc(h).replace('class="hist-c','class="hist-c sm')}<span class="hv-who"><b>${esc(h.lbl)}</b><small>${esc(ntRel(m.hora))}</small></span>
        <button type="button" class="hv-pp" aria-label="${pausa?'Reanudar':'Pausar'}">${pausa?'▶':'❚❚'}</button><button type="button" class="hv-x" aria-label="Cerrar">✕</button></div>
      <div class="hv-body hv-${m.k}" aria-live="polite">${hvCuerpo(m)}</div>
      <p class="hv-f">Fuente: ${esc(m.fuente)} · ${esc(dtFmt.format(new Date(m.hora)))}</p>
      <div class="hv-foot"><button type="button" class="btn primary hv-det">Ver detalle</button><span class="hv-pos">${mi+1} de ${h.marcos.length}</span></div>
      <button type="button" class="hv-prev" aria-label="Anterior"></button><button type="button" class="hv-next" aria-label="Siguiente"></button></div>`;
    el.querySelector('.hv-x').onclick=cerrar;el.querySelector('.hv-pp').onclick=()=>{pausa=!pausa;if(!pausa)t0=performance.now()-acum;pinta()};
    el.querySelector('.hv-det').onclick=()=>{const ir=m.ir;cerrar();if(ir.noticia){mk.seg='noticias';mkKeep();render();openNoticia(ir.noticia)}else if(ir.alertas)openAlertas();else{if(ir.seg)mk.seg=ir.seg;else{mk.seg='inversion';mk.tz=ir.tz;if(ir.tz==='prest')mk.tzp=ir.tzp;if(ir.mon)mk.tzf.mon=ir.mon}mkKeep();render();scrollTo(0,0)}};
    const zona=(sel,f)=>{const b=el.querySelector(sel);b.onpointerdown=()=>{pressT=performance.now();pausaTmp(true)};b.onpointerup=()=>{const largo=performance.now()-pressT>350;pausaTmp(false);if(!largo)f()}};
    zona('.hv-prev',atras);zona('.hv-next',adelante);
    el.querySelector('.hv-det').focus({preventScroll:true});};
  let pausaPrev=false;const pausaTmp=on=>{if(on){pausaPrev=pausa;pausa=true}else{pausa=pausaPrev;if(!pausa)t0=performance.now()-acum}};
  const adelante=()=>{acum=0;t0=performance.now();if(mi<H[hi].marcos.length-1)mi++;else if(hi<H.length-1){hi++;mi=0}else return cerrar();pinta()};
  const atras=()=>{acum=0;t0=performance.now();if(mi>0)mi--;else if(hi>0){hi--;mi=H[hi].marcos.length-1}pinta()};
  const tick=now=>{if(!el.isConnected)return;if(!pausa){acum=now-t0;const b=el.querySelectorAll('.hv-bars i')[mi];if(b)b.style.width=Math.min(100,acum/DUR*100)+'%';if(acum>=DUR)adelante()}raf=requestAnimationFrame(tick)};
  const tecla=e=>{if(e.key==='Escape')cerrar();else if(e.key==='ArrowRight')adelante();else if(e.key==='ArrowLeft')atras();else if(e.key===' '&&e.target===document.body){e.preventDefault();el.querySelector('.hv-pp').click()}};
  function cerrar(){cancelAnimationFrame(raf);document.removeEventListener('keydown',tecla);el.remove();document.body.classList.remove('hv-open');if(view==='mercado'){const y=scrollY;render();scrollTo(0,y)}if(prevFoco&&prevFoco.focus)try{prevFoco.focus({preventScroll:true})}catch(e){}}
  el.addEventListener('touchstart',e=>{y0=e.touches[0].clientY},{passive:true});
  el.addEventListener('touchend',e=>{if(y0!=null&&e.changedTouches[0].clientY-y0>90)cerrar();y0=null},{passive:true});
  document.addEventListener('keydown',tecla);
  t0=performance.now();pinta();raf=requestAnimationFrame(tick);track('historias_abiertas');
}
