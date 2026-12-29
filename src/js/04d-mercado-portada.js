/* ---------- Mercado: portada ----------
   La entrada de la app: cinta de indicadores, noticia principal, lo más reciente, noticias por tema y datos del día.
   Solo muestra lo que ya publican las fuentes conectadas; un bloque sin datos no aparece. */
const PT_TEMAS=[['Economía',['crecimiento','inflacion','turismo']],['Tasas y banca',['tasa_politica','sistema_financiero','notas_bcrd']],['Sector externo',['tipo_cambio','remesas','fmi','reservas']]];
/* Qué va en cada lugar, sin repetir una noticia. La principal es la más reciente de un tema económico (en los 21 días previos a
   la última publicada); si no hay, la más reciente. Así un acto protocolar no abre la portada. */
function ptNoticias(N){
  if(!N.length)return null;
  const t0=new Date(N[0].fecha).getTime(),eco=N.filter(n=>ntTema(n)!=='_'&&t0-new Date(n.fecha).getTime()<21*864e5);
  const lead=eco[0]||N[0],sub=eco.filter(n=>n!==lead).slice(0,2),us=new Set([lead,...sub]);
  const rec=N.filter(n=>!us.has(n)).slice(0,6);rec.forEach(n=>us.add(n));
  const temas=PT_TEMAS.map(([t,ks])=>[t,N.filter(n=>!us.has(n)&&ks.includes(ntTema(n))).slice(0,3)]).filter(x=>x[1].length);
  return {lead,sub,rec,temas};
}
const ptMeta=n=>`<span class="nw-meta">${n.categoria==='politica_monetaria'?'BCRD · comunicado':'BCRD'} · <time datetime="${esc(n.fecha)}">${esc(ntRel(n.fecha))}</time></span>`;
/* Cinta: cada indicador con su valor, su cambio, su tendencia y la fecha del dato */
function ptCinta(){
  const Sc=fxStats(mkt.fx&&mkt.fx.c),Sv=fxStats(mkt.fx&&mkt.fx.v),M=mkt.macro||{},B=mkt.tbm||{},T=tpmInfo(),I=[];
  const it=(l,go,v,dir,ch,vs,f,a,fv)=>I.push(`<button type="button" class="pt-i" data-mkgo="${go}" aria-label="${esc(`${l}: ${v}. ${ch} ${vs}. Dato de ${f}, Banco Central`)}"><span class="pt-l">${esc(l)}</span>
    <span class="pt-m"><b class="num">${esc(v)}</b>${spark(a,`Tendencia: de ${fv(a[0].v)} a ${fv(a.at(-1).v)}`)}</span><span class="pt-c num">${dir>0?'▲':dir<0?'▼':'='} ${esc(ch)}</span><small>${esc(f)} · BCRD</small></button>`);
  [['Dólar · compra',Sc,'c'],['Dólar · venta',Sv,'v']].forEach(([l,s,k])=>{if(s)it(l,'moneda',fx4(s.last.v),s.day.abs,Math.abs(s.day.abs).toFixed(4)+' ('+pct(s.day.rel)+')','frente al '+fD(s.prev.d),fD(s.last.d),mkt.fx[k].filter(p=>p.d>=shiftIso(s.last.d,{m:-3})),fx4)});
  const p2=v=>v.toFixed(2)+' %';
  if(T)it('Política monetaria','banca',p2(T.v),T.bp,T.prev?Math.abs(T.bp)+' pb en '+fM(T.desde):'sin cambio','',fM(T.d),M.tpm.slice(-24),p2);
  const men=(l,go,a,pp)=>{if(!a||a.length<2)return;const x=a.at(-1),y=a.at(-2),d=Math.round((x.v-y.v)*100);it(l,go,p2(x.v),d,d?(pp?(Math.abs(d)/100).toFixed(2)+' pp':Math.abs(d)+' pb')+' en el mes':'igual que el mes anterior','frente a '+fM(y.d),fM(x.d),a.slice(-24),p2)};
  men('Inflación interanual','moneda',M.ipc,1);
  men('Depósitos a plazo','tz:dep',B['bcrd.tbm.pasiva_dop.ponderado.men']);
  men('Préstamos','tz:prest',B['bcrd.tbm.activa_dop.ponderado.men']);
  men('Interbancaria','banca',B['bcrd.tbm.pasiva_dop.interbancaria.men']);
  return I.length?`<div class="pt-cinta" role="group" aria-label="Indicadores del Banco Central" tabindex="0">${I.join('')}</div>`:'';
}
function ptDolar(){
  const f=mkt.fx;if(!f||!f.v||f.v.length<2)return '';const d=shiftIso(f.v.at(-1).d,{m:-3}),S=fxStats(f.v);
  return `<section class="pt-box"><button type="button" class="pt-h" data-mkgo="moneda">Dólar en 3 meses</button>
    ${tChart([{n:'Compra',c:'var(--grow)',p:f.c.filter(p=>p.d>=d)},{n:'Venta',c:'var(--brand)',p:f.v.filter(p=>p.d>=d)}],'mkPt',v=>v.toFixed(2))}
    <div class="ch-leg"><span><i style="background:var(--grow)"></i>Compra</span><span><i style="background:var(--brand)"></i>Venta</span></div>
    <p class="pt-n">Venta: ${esc(pct(S.mon?S.mon.rel:0))} en un mes${S.year?' y '+esc(pct(S.year.rel))+' en un año':''}. Tasa de referencia del BCRD al ${esc(fD(S.last.d))}.</p></section>`;
}
function ptDepositos(){
  const D=entData('plazo','DOP'),L=D.main.filter(r=>!r.en_revision).slice(0,5);if(L.length<2)return '';
  return `<section class="pt-box"><button type="button" class="pt-h" data-mkgo="tz:dep">Quién paga más por depósitos a plazo</button>
    <ol class="pt-r">${L.map(r=>`<li><button type="button" data-mkent="${esc(r.serie)}">${inst(r.nombre,1,sbTipo(r.subtipo))}<span>${esc(r.nombre)}</span><b class="num">${r.tasa.toFixed(2)} %</b></button></li>`).join('')}</ol>
    <p class="pt-n">Promedio en pesos de cada entidad en ${esc(fM(D.f))}; no es una oferta. Promedio del sistema: ${D.prom.toFixed(2)} %. Solo entidades con 1 % o más del saldo. Fuente: Superintendencia de Bancos.</p></section>`;
}
function ptNotas(){
  const c=convVigente(),N=mkt.notas||[],h=t=>`<button type="button" class="pt-h" data-mkgo="tz:notas">${t}</button>`;
  const li=(isin,v,s)=>{const t=`<span>Vence el ${esc(fD(v))}</span><b class="num">${esc(s)}</b>`;return `<li>${N.some(n=>n.isin===isin)?`<button type="button" data-nota="${esc(isin)}">${t}</button>`:`<span class="pt-ri">${t}</span>`}</li>`};
  if(c)return `<section class="pt-box">${h('Próxima subasta de Notas')}<ul class="pt-r">${c.emisiones.map(e=>li(e.isin,e.vencimiento,e.cupon.toFixed(2)+' %')).join('')}</ul>
    <p class="pt-n">${esc(fD(c.fecha_subasta))}. Se muestra el cupón de cada Nota. Fuente: Banco Central.</p></section>`;
  const u=N.map(n=>n.ultima_adjudicacion).filter(Boolean).sort().at(-1),A=N.filter(n=>n.ultima_adjudicacion===u&&n.ultimo_rendimiento!=null&&!n.ultimo_en_revision);if(!u||!A.length)return '';
  return `<section class="pt-box">${h('Última subasta de Notas')}<ul class="pt-r">${A.map(n=>li(n.isin,n.vencimiento,(+n.ultimo_rendimiento*100).toFixed(2)+' %')).join('')}</ul>
    <p class="pt-n">Rendimiento promedio adjudicado el ${esc(fD(u))}. Fuente: Banco Central.</p></section>`;
}
function portadaHTML(){
  const P=ptNoticias(mkt.news||[]),datos=ptDolar()+ptDepositos()+ptNotas();
  const lin=n=>`<li><button type="button" class="pt-t" data-mknw="${esc(n.id)}"><b>${esc(n.titulo)}</b>${ptMeta(n)}</button></li>`;
  return `<div class="pt${P?'':' sin-nw'}">
    ${P?`<section class="pt-lead" aria-label="Noticia principal"><button type="button" class="pt-lb" data-mknw="${esc(P.lead.id)}">${ntImg(P.lead,'big')}<span class="pt-lt"><b>${esc(P.lead.titulo)}</b>${ptMeta(P.lead)}</span></button>
      ${P.sub.length?`<ul class="pt-sub">${P.sub.map(n=>`<li><button type="button" class="pt-t" data-mknw="${esc(n.id)}"><b>${esc(n.titulo)}</b></button></li>`).join('')}</ul>`:''}</section>
    <section class="pt-rec"><button type="button" class="pt-h" data-mks="noticias">Lo más reciente</button><ul>${P.rec.map(lin).join('')}</ul></section>`:''}
    ${datos?`<aside class="pt-datos" aria-label="Datos del mercado">${datos}</aside>`:''}
    ${P&&P.temas.length?`<div class="pt-temas">${P.temas.map(([t,L])=>`<section><h2 class="pt-h">${esc(t)}</h2><button type="button" class="pt-t pt-f" data-mknw="${esc(L[0].id)}">${ntImg(L[0])}<b>${esc(L[0].titulo)}</b>${ptMeta(L[0])}</button>${L.length>1?`<ul>${L.slice(1).map(lin).join('')}</ul>`:''}</section>`).join('')}</div>`:''}
  </div>${P?`<p class="mk2-src-l">Noticias y fotos: <a href="https://www.bancentral.gov.do/a/d/2686-noticias" target="_blank" rel="noopener">Banco Central, sala de prensa</a>. Las portadas de color son de Caoba, y los temas se asignan por palabras clave.</p>`:''}`;
}
/* Mientras llegan los datos por primera vez se ve la forma de la página, no un espacio vacío */
const ptCarga=()=>`<div class="pt-sk" aria-hidden="true"><div class="pt-sk-c">${'<i></i>'.repeat(6)}</div><div class="pt-sk-g"><i></i><i></i><i></i></div></div><p class="hint center" role="status">Cargando datos del mercado…</p>`;
