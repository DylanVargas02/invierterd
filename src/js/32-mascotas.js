/* ---------- Mascotas de Caoba: un compañero que la persona elige ----------
   Cinco personajes originales (dibujos propios, SVG en línea, sin imágenes externas):
   león rojo, tigre azul, águila amarilla, elefante verde y toro naranja.
   S.mascota guarda la elección ('leon', 'tigre', 'aguila', 'elefante', 'toro' o 'no' si la persona no quiere ninguna).
   La mascota habla con globos de texto en el inicio, en el saludo del Resumen y al terminar la guía. */
var MASCOTAS=[
  {k:'leon',n:'León',col:'rojo',c:'#E5493B',l:'#FFD6C6',d:'#B8322A',lema:'Valiente con tus metas',hola:'¡Hola! Soy León. Te ayudo a ser valiente con tus metas de ahorro.'},
  {k:'tigre',n:'Tigre',col:'azul',c:'#3B7DDD',l:'#D6E6FB',d:'#24539B',lema:'Ágil con tus gastos',hola:'¡Hola! Soy Tigre. Juntos vamos a tener tus gastos bajo control.'},
  {k:'aguila',n:'Águila',col:'amarilla',c:'#F4C430',l:'#FFF4C9',d:'#D9A514',lema:'Ve las oportunidades desde lejos',hola:'¡Hola! Soy Águila. Desde arriba te muestro las mejores tasas del mercado.'},
  {k:'elefante',n:'Elefante',col:'verde',c:'#4FAE6C',l:'#CFEBD8',d:'#2F8A4C',lema:'Nunca olvida una fecha de pago',hola:'¡Hola! Soy Elefante. Nunca olvido una fecha de pago, y tú tampoco lo harás.'},
  {k:'toro',n:'Toro',col:'naranja',c:'#F28A26',l:'#FFDDB8',d:'#C9661A',lema:'Firme para invertir',hola:'¡Hola! Soy Toro. Con paso firme, tus inversiones van hacia arriba.'}
];
var MZ_O='#23202B';
function mascotaInfo(k){return MASCOTAS.find(m=>m.k===k)||null}
/* La mascota activa (null si no eligió o si eligió no tener) */
function mascotaActual(){return S&&!S.example?mascotaInfo(S.mascota):null}

/* Dibujo de una mascota. pose: 'normal' (brazos abajo), 'hola' (saluda) o 'feliz' (brazos arriba y ojos felices). */
function mascotaSVG(k,pose,cls,label){
  const m=mascotaInfo(k)||MASCOTAS[0],O=MZ_O,feliz=pose==='feliz',st=`stroke="${O}" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"`;
  const espejo=s=>s+`<g transform="matrix(-1 0 0 1 200 0)">${s}</g>`;
  const ala=m.k==='aguila',armF=ala?m.d:m.c,arx=ala?11:9,ary=ala?21:17;
  const brazo=(cx,cy,r)=>`<ellipse cx="${cx}" cy="${cy}" rx="${arx}" ry="${ary}" transform="rotate(${r} ${cx} ${cy})" fill="${armF}" ${st}/>`;
  const brazos=feliz?brazo(60,130,-35)+brazo(140,130,35):pose==='hola'?brazo(66,166,18)+brazo(142,130,35):brazo(66,166,18)+brazo(134,166,-18);
  const cola={
    leon:`<path d="M126 194C150 198 164 184 160 166" fill="none" ${st}/><circle cx="160" cy="160" r="9" fill="${m.d}" ${st}/>`,
    tigre:`<path d="M126 194C154 198 170 178 164 154" fill="none" stroke="${O}" stroke-width="17" stroke-linecap="round"/><path d="M126 194C154 198 170 178 164 154" fill="none" stroke="${m.c}" stroke-width="8" stroke-linecap="round"/><path d="M130 195C154 197 168 178 164 156" fill="none" stroke="${O}" stroke-width="8" stroke-dasharray="5 9"/>`,
    aguila:'',
    elefante:`<path d="M128 192C142 194 150 188 152 178" fill="none" ${st}/><path d="M148 180l8-8 2 10z" fill="${O}" ${st}/>`,
    toro:`<path d="M126 194C150 198 160 186 158 170" fill="none" ${st}/><path d="M152 172c2-10 10-10 12-2-2 6-8 6-12 2z" fill="${m.d}" ${st}/>`
  }[m.k];
  const cuerpo=`<ellipse cx="100" cy="209" rx="46" ry="6.5" fill="${O}" opacity=".1"/>${cola}<path d="M66 204C60 168 68 136 100 134C132 136 140 168 134 204Z" fill="${m.c}" ${st}/><path d="M100 188V204" fill="none" ${st}/><ellipse cx="100" cy="172" rx="20" ry="18" fill="${m.l}"/>`
    +(ala?`<ellipse cx="86" cy="206" rx="11" ry="5" fill="#F08C1E" ${st}/><ellipse cx="114" cy="206" rx="11" ry="5" fill="#F08C1E" ${st}/>`:'');
  /* Detrás de la cabeza: melena, orejas, cuernos, cresta */
  let tras='',cabeza=`<ellipse cx="100" cy="86" rx="54" ry="48" fill="${m.c}" ${st}/>`,cara='',boca='',ojosY=84;
  if(m.k==='leon'){
    let mel='';for(let i=0;i<14;i++){const a=i/14*Math.PI*2;mel+=`<circle cx="${(100+52*Math.cos(a)).toFixed(1)}" cy="${(86+48*Math.sin(a)).toFixed(1)}" r="17" fill="${m.d}" ${st}/>`}
    tras=mel+`<ellipse cx="100" cy="86" rx="56" ry="52" fill="${m.d}"/>`+espejo(`<circle cx="66" cy="48" r="12" fill="${m.c}" ${st}/><circle cx="66" cy="48" r="5.5" fill="${m.l}"/>`);
    cabeza=`<ellipse cx="100" cy="88" rx="44" ry="40" fill="${m.c}" ${st}/>`;ojosY=82;
    cara=`<ellipse cx="100" cy="103" rx="17" ry="12" fill="${m.l}"/><path d="M94.5 95h11l-5.5 6z" fill="${O}" ${st} stroke-width="3"/>`;
  }else if(m.k==='tigre'){
    tras=espejo(`<circle cx="62" cy="47" r="15" fill="${m.c}" ${st}/><circle cx="62" cy="48" r="7" fill="${m.l}"/>`);
    cara=`<path d="M93 39Q100 56 107 39Z" fill="${O}"/>`+espejo(`<path d="M77 44Q85 55 86 42Z" fill="${O}"/><path d="M47 80L62 85L47 89Z" fill="${O}"/><path d="M50 96L63 97L53 104Z" fill="${O}"/>`)
      +`<ellipse cx="100" cy="103" rx="19" ry="13" fill="${m.l}"/><path d="M94.5 95h11l-5.5 6z" fill="${O}" ${st} stroke-width="3"/>`;
  }else if(m.k==='aguila'){
    tras=espejo(`<path d="M52 100C36 100 26 92 22 80C34 84 42 84 50 80Z" fill="${m.d}" ${st}/><path d="M50 84C34 80 28 70 28 58C38 66 46 68 54 66Z" fill="${m.d}" ${st}/>`)+`<path d="M86 44C88 30 96 24 104 22C102 30 104 36 110 42Z" fill="${m.d}" ${st}/>`;
    cara=`<ellipse cx="100" cy="88" rx="40" ry="30" fill="${m.l}"/>`+espejo(`<path d="M64 64L92 74" fill="none" ${st} stroke-width="6.5"/>`);
    boca=`<path d="M84 98Q100 86 116 96Q118 110 106 122Q105 112 98 108Q88 104 84 98Z" fill="#F08C1E" ${st} stroke-width="4"/><path d="M88 101Q100 98 112 102" fill="none" stroke="${O}" stroke-width="2.5" stroke-linecap="round" opacity=".5"/>`+(feliz?`<path d="M90 106Q98 114 104 112" fill="none" stroke="${O}" stroke-width="3" stroke-linecap="round"/>`:'');
  }else if(m.k==='elefante'){
    tras=espejo(`<ellipse cx="50" cy="88" rx="30" ry="37" transform="rotate(-10 50 88)" fill="${m.c}" ${st}/><ellipse cx="52" cy="90" rx="18" ry="25" transform="rotate(-10 52 90)" fill="#9AD4AC"/>`);
    cabeza=`<ellipse cx="100" cy="86" rx="48" ry="45" fill="${m.c}" ${st}/>`;ojosY=80;
    boca=`<path d="M100 94C98 114 96 128 104 135C111 140 118 133 113 126" fill="none" stroke="${O}" stroke-width="24" stroke-linecap="round"/><path d="M100 94C98 114 96 128 104 135C111 140 118 133 113 126" fill="none" stroke="${m.c}" stroke-width="14" stroke-linecap="round"/><path d="M95 112h9M95 121h8" stroke="${O}" stroke-width="2.5" stroke-linecap="round" opacity=".45"/>`;
  }else if(m.k==='toro'){
    tras=espejo(`<path d="M64 56C44 54 33 40 36 22C46 35 58 39 74 44Z" fill="#FFF5E1" ${st}/><ellipse cx="44" cy="80" rx="17" ry="8.5" transform="rotate(20 44 80)" fill="${m.c}" ${st}/><ellipse cx="45" cy="80" rx="9" ry="4" transform="rotate(20 45 80)" fill="${m.l}"/>`);
    ojosY=78;
    cara=`<path d="M90 44Q94 32 101 40Q107 30 112 42" fill="none" stroke="${m.d}" stroke-width="7" stroke-linecap="round"/><ellipse cx="100" cy="106" rx="27" ry="17" fill="${m.l}" ${st} stroke-width="4"/><ellipse cx="90" cy="104" rx="3.6" ry="5.2" fill="${O}"/><ellipse cx="110" cy="104" rx="3.6" ry="5.2" fill="${O}"/>`;
    boca=feliz?`<path d="M91 113Q100 121 109 113" fill="none" ${st} stroke-width="3.5"/>`:`<path d="M94 114Q100 118 106 114" fill="none" ${st} stroke-width="3.5"/>`;
  }
  if(!boca&&(m.k==='leon'||m.k==='tigre'))boca=feliz?`<path d="M91 105Q100 121 109 105Z" fill="${O}" ${st} stroke-width="3"/><ellipse cx="100" cy="112" rx="5" ry="3" fill="#FF7A8A"/>`:`<path d="M100 101V104M92 104Q96 109 100 104Q104 109 108 104" fill="none" ${st} stroke-width="3.5"/>`;
  const y=ojosY,ojos=feliz?espejo(`<path d="M70 ${y+2}Q80 ${y-10} 90 ${y+2}" fill="none" ${st}/>`)
    :espejo(`<circle cx="80" cy="${y}" r="12.5" fill="#fff" ${st} stroke-width="4"/><circle cx="81.5" cy="${y+2}" r="7.6" fill="${O}"/><circle cx="78.6" cy="${y-1}" r="2.7" fill="#fff"/>`);
  const mejillas=m.k==='aguila'?'':espejo(`<ellipse cx="68" cy="${y+16}" rx="7" ry="4" fill="#FF7A8A" opacity=".45"/>`);
  const t=label?`<title>${esc(label)}</title>`:'';
  return `<svg class="mz-svg ${cls||''}" viewBox="0 0 200 220" ${label?`role="img" aria-label="${esc(label)}"`:'aria-hidden="true"'} focusable="false">${t}${cuerpo}${tras}${cabeza}${cara}${mejillas}${ojos}${boca}${brazos}</svg>`;
}
/* Mascota con globo de texto. forma: 'big' (globo arriba, mascota grande, como en el inicio) o 'row' (mascota pequeña a la izquierda). */
function mascotaHabla(k,txt,pose,forma,extra){
  const m=mascotaInfo(k);if(!m)return '';
  return `<div class="mz mz-${forma||'row'}" style="--mz:${m.c};--mz-l:${m.l}" data-mz="${m.k}"><p class="mz-say">${txt}</p><div class="mz-pet">${mascotaSVG(m.k,pose||'hola','',m.n+' '+m.col)}</div>${extra||''}</div>`;
}

/* ---------- Pantalla «Elige tu compañero» ----------
   op.flujo==='inicio': paso 1 de 2 del inicio rápido (después viene el nombre).
   op.flujo==='ajustes': se abre desde Ajustes o desde la tarjeta del Resumen. */
let mzSel=null;
function openMascotPick(op){
  op=op||{};endTour();close();document.documentElement.classList.add('onb-open');
  mzSel=mascotaInfo(S.mascota)?S.mascota:(mzSel||'leon');
  const ini=op.flujo==='inicio';
  const pinta=()=>{const m=mascotaInfo(mzSel);
    $('#onbLayer').innerHTML=`<div class="onb onb2 mzp" role="dialog" aria-modal="true" aria-labelledby="mzT"><div class="qs-in mzp-in">
      <div class="o-top mz-top"><button type="button" class="o-back" id="mzBack" aria-label="Atrás">${oic('back')}</button>${ini?`<div class="mz-prog" role="progressbar" aria-valuemin="1" aria-valuemax="2" aria-valuenow="1" aria-label="Paso 1 de 2"><i class="on"></i><i></i></div>`:'<span></span>'}</div>
      <h2 id="mzT" class="sr" tabindex="-1">Elige tu compañero</h2>
      <div class="mz-stage" aria-live="polite">${mascotaHabla(m.k,esc(m.hola),'hola','big')}</div>
      <fieldset class="mz-pick"><legend>Elige a tu compañero en Caoba</legend><div class="mz-opts" role="radiogroup">${MASCOTAS.map(x=>`<label class="mz-opt" style="--mz:${x.c};--mz-l:${x.l}"><input type="radio" name="mzK" value="${x.k}" ${x.k===mzSel?'checked':''}><span class="mz-opt-pet">${mascotaSVG(x.k,'normal','mz-mini')}</span><b>${x.n}</b><small>${x.col}</small></label>`).join('')}</div></fieldset>
      <p class="mz-lema"><b>${m.n} ${m.col}</b> · ${esc(m.lema)}</p>
      <div class="o-foot mz-foot"><button class="btn o-next" type="button" id="mzOk">${ini?'Continuar':'Elegir a '+m.n}</button>${ini?'':`<button class="o-link o-skip" type="button" id="mzNo">${S.mascota==='no'?'Seguir sin mascota':'Prefiero no tener mascota'}</button>`}</div>
    </div></div>`;
    document.querySelectorAll('[name=mzK]').forEach(r=>r.onchange=()=>{mzSel=r.value;pinta();const s=document.querySelector(`[name=mzK][value="${mzSel}"]`);if(s)s.focus({preventScroll:true});const p=$('.mz-stage .mz');if(p)p.classList.add('mz-pop')});
    $('#mzBack').onclick=()=>{cerrar();if(ini){if(!S.onboarded&&!hasRealData())openWelcome();else render()}else render()};
    $('#mzOk').onclick=()=>{const prev=S.mascota;S.mascota=mzSel;save();track('mascota_elegida',{m:mzSel,origen:ini?'inicio':'ajustes',cambio:!!prev&&prev!==mzSel});
      if(ini){openQuickStart(true);return}
      cerrar();render();toast(`${m.n} ${m.col} te acompaña desde ahora.`)};
    const no=$('#mzNo');if(no)no.onclick=()=>{S.mascota='no';save();track('mascota_elegida',{m:'no',origen:'ajustes'});cerrar();render();toast('Listo, sin mascota. Puedes elegir una cuando quieras en Ajustes.')};
  };
  const cerrar=()=>{$('#onbLayer').innerHTML='';document.documentElement.classList.remove('onb-open')};
  pinta();setTimeout(()=>{const s=document.querySelector('[name=mzK]:checked');if(s)focoInicial(s)},60);
}

/* ---------- Saludo de la mascota en el Resumen ----------
   Solo dice cosas que salen de tus propios datos (gastos del mes frente a tu presupuesto, cobros por confirmar)
   o invitaciones a registrar; no inventa cifras. */
function mascotaFrase(){
  const h=new Date().getHours(),nm=(S.name||'').trim(),sal=(h<12?'Buenos días':h<19?'Buenas tardes':'Buenas noches')+(nm?', '+esc(nm):'')+'.';
  const n=new Date(),hoy=S.expenses.some(x=>{const d=new Date(x.date);return d.getDate()===n.getDate()&&d.getMonth()===n.getMonth()&&d.getFullYear()===n.getFullYear()});
  const pres=Object.values(S.catBudget||{}).reduce((a,v)=>a+(+v||0),0),gasto=pres>0?snapFixed().spent:0,pct=pres>0?Math.round(gasto/pres*100):0;
  let txt,pose='hola';
  if(typeof pendingPays==='function'&&pendingPays().length)txt='Tienes un cobro por confirmar. Lo ves justo aquí abajo.';
  else if(pres>0&&pct>=100){txt=`Este mes ya usaste el ${pct} % de tu presupuesto. Revisemos tus gastos.`;pose='normal'}
  else if(pres>0&&pct>=80)txt=`Llevas el ${pct} % de tu presupuesto del mes. Vamos con calma.`;
  else if(!hoy)txt='¿Anotamos los gastos de hoy? Toma un momento.';
  else {txt='Ya registraste tus gastos de hoy. ¡Así se hace!';pose='feliz'}
  return {txt:`<b>${sal}</b> ${txt}`,pose};
}
function mascotaResumenHTML(){
  if(S.example)return '';
  const m=mascotaActual();
  if(m){const f=mascotaFrase();return `<section class="mz-res" aria-label="Mensaje de ${m.n}">${mascotaHabla(m.k,f.txt,f.pose,'row')}</section>`}
  if(S.mascota==='no'||S.mascotaNo||!S.onboarded)return '';
  return `<section class="mz-new"><div class="mz-new-pets" aria-hidden="true">${MASCOTAS.map(x=>mascotaSVG(x.k,'normal','mz-tiny')).join('')}</div>
    <div class="mz-new-t"><b>Nuevo: elige tu compañero</b><small>León, Tigre, Águila, Elefante o Toro te acompañan en Caoba.</small></div>
    <div class="mz-new-a"><button type="button" class="btn" id="mzNewGo">Elegir</button><button type="button" class="o-link" id="mzNewNo">Ahora no</button></div></section>`;
}
function bindMascotaResumen(){
  const g=$('#mzNewGo');if(g)g.onclick=()=>openMascotPick({flujo:'ajustes'});
  const n=$('#mzNewNo');if(n)n.onclick=()=>{S.mascotaNo=true;save();render()};
  const p=$('.mz-res .mz-pet');if(p){p.onclick=()=>{const m=mascotaActual();if(!m)return;p.innerHTML=mascotaSVG(m.k,'feliz','',m.n+' '+m.col);p.classList.remove('mz-pop');void p.offsetWidth;p.classList.add('mz-pop')}}
}
/* Selector compacto dentro de Ajustes */
function mascotaAjustesHTML(){
  const v=mascotaInfo(S.mascota)?S.mascota:'no';
  return `<div class="set-f"><span class="set-l" id="lMz">Tu mascota</span><div class="mz-set" role="radiogroup" aria-labelledby="lMz">${MASCOTAS.map(x=>`<label class="mz-opt sm" style="--mz:${x.c};--mz-l:${x.l}"><input type="radio" name="aMz" value="${x.k}" ${v===x.k?'checked':''}><span class="mz-opt-pet">${mascotaSVG(x.k,'normal','mz-mini')}</span><b>${x.n}</b><small>${x.col}</small></label>`).join('')}<label class="mz-opt sm none"><input type="radio" name="aMz" value="no" ${v==='no'?'checked':''}><span class="mz-opt-pet" aria-hidden="true">—</span><b>Ninguna</b><small>&nbsp;</small></label></div></div>`;
}
function bindMascotaAjustes(){
  document.querySelectorAll('[name=aMz]').forEach(r=>r.onchange=()=>{S.mascota=r.value;save();render();track('mascota_elegida',{m:r.value,origen:'ajustes'});
    const m=mascotaInfo(r.value);toast(m?`${m.n} ${m.col} te acompaña desde ahora.`:'Sin mascota. Puedes elegir una cuando quieras.')});
}
