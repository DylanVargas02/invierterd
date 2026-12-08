/* ---------- Actualización automática ----------
   Web (GitHub Pages y app instalada desde el navegador): compara la versión de esta página (CAOBA_BUILD, la escribe
   tools/build.py) con version.json del sitio al abrir, al volver a la app, al recuperar la conexión y cada 30 minutos.
   Si hay una nueva: recarga sola al abrir o cuando la app pasa a segundo plano; si la persona está usando la app, avisa
   con «Actualizar» y recarga la próxima vez que salga. Nunca recarga con un formulario o una ventana abierta.
   Los datos ya están guardados en el teléfono y en la nube, así que recargar no pierde nada.
   App Android: el código de la app viene dentro del APK. Compara su código de versión (CAOBA_APK) con el del APK publicado
   en GitHub (cada 6 horas como mucho) y, si hay uno nuevo, ofrece descargarlo. */
const UPD_EVERY=30*60e3,UPD_APK_EVERY=6*3600e3,UPD_T0=Date.now();
/* Desde la versión firmada con la llave estable, los APK se publican en la etiqueta «android». La etiqueta anterior
   («android-prueba», firma de depuración distinta en cada APK) ya no se actualiza: así las instalaciones viejas no ven un
   aviso de «instalar encima» que Android rechazaría. Ese paso único se hace con la reinstalación guiada. */
const UPD_REL='https://api.github.com/repos/DylanVargas02/invierterd/releases/tags/android';
const UPD_APK='https://github.com/DylanVargas02/invierterd/releases/download/android/caoba.apk';
let updPend=null;
const updBuild=()=>String(window.CAOBA_BUILD||'');
/* Se puede recargar sin molestar: la app está oculta, o no hay nada abierto ni se está escribiendo */
function updSeguro(){
  if(document.hidden)return true;
  /* La bienvenida se puede recargar; el registro a medio llenar, no */
  const L=$('#layer'),onb=document.documentElement.classList.contains('onb-open')&&!$('#wStart');
  if((L&&L.firstChild)||$('#tour')||onb)return false;
  const a=document.activeElement;return !(a&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName));
}
function updRecargar(v){
  /* Evita un ciclo si el sitio todavía entrega la versión anterior: un intento por versión cada 10 minutos */
  try{const k=KEY+'.updIntento',t=JSON.parse(sessionStorage.getItem(k)||'null');if(t&&t.v===v&&Date.now()-t.t<10*60e3)return false;sessionStorage.setItem(k,JSON.stringify({v,t:Date.now()}))}catch(e){}
  try{track('app_actualizada',{de:updBuild().slice(0,8),a:String(v).slice(0,8)});anFlush()}catch(e){}
  location.reload();return true;
}
function updPedir(v){
  if((document.hidden||Date.now()-UPD_T0<20e3)&&updSeguro()&&updRecargar(v))return;
  if(updPend===v)return;updPend=v;
  undoToast('Hay una versión nueva de Caoba',()=>updRecargar(v),'Actualizar');
}
async function updWeb(){
  if(!updBuild()||!/^https?:$/.test(location.protocol))return null;
  const r=await fetch('version.json?t='+Date.now(),{cache:'no-store'}).catch(()=>null);
  if(!r||!r.ok)return null;
  const j=await r.json().catch(()=>null);if(!j||!j.v)return null;
  if(j.v===updBuild())return 'al-dia';
  try{const g=navigator.serviceWorker&&await navigator.serviceWorker.getRegistration();if(g)g.update()}catch(e){}
  updPedir(j.v);return 'nueva';
}
async function updApk(force){
  const mine=+window.CAOBA_APK||0;if(!mine)return null;
  const K=KEY+'.updApk';let st={};try{st=JSON.parse(localStorage.getItem(K)||'{}')}catch(e){}
  if(!force&&Date.now()-(st.t||0)<UPD_APK_EVERY){if(st.code>mine&&!(st.luego>Date.now()))updApkAviso(st.code);return st.code>mine?'nueva':null}
  const r=await fetch(UPD_REL,{headers:{Accept:'application/vnd.github+json'},cache:'no-store'}).catch(()=>null);if(!r||!r.ok)return null;
  const j=await r.json().catch(()=>null),m=/c[oó]digo de versi[oó]n:\s*(\d+)/i.exec((j&&j.body)||'');if(!m)return null;
  st.t=Date.now();st.code=+m[1];try{localStorage.setItem(K,JSON.stringify(st))}catch(e){}
  if(st.code>mine){if(force||!(st.luego>Date.now()))updApkAviso(st.code);return 'nueva'}
  return 'al-dia';
}
function updApkAviso(code){
  if($('.upd-bar'))return;
  const el=document.createElement('div');el.className='upd-bar';el.setAttribute('role','status');
  el.innerHTML=`<span><b>Hay una versión nueva de la app</b><small>Descárgala e instálala encima de la que tienes: tus datos se quedan. Si Android no deja instalarla, no desinstales la app: primero exporta tu respaldo.</small></span>
    <a class="btn" id="updDl" href="${UPD_APK}">Descargar</a><button type="button" class="upd-x" id="updX" aria-label="Recordar mañana">×</button>`;
  document.body.appendChild(el);track('apk_nueva_aviso',{code});
  $('#updDl').onclick=()=>{track('apk_nueva_descarga',{code});setTimeout(()=>el.remove(),500)};
  $('#updX').onclick=()=>{el.remove();try{const K=KEY+'.updApk',st=JSON.parse(localStorage.getItem(K)||'{}');st.luego=Date.now()+864e5;localStorage.setItem(K,JSON.stringify(st))}catch(e){}};
}
/* Botón «Buscar actualizaciones» de Ajustes */
async function updRevisar(){
  const r=isNative()?await updApk(true):await updWeb();
  if(r==='al-dia')toast('Ya tienes la última versión');
  else if(r==='nueva'){if(!isNative()&&updPend)updRecargar(updPend)}
  else toast('No se pudo revisar ahora. Prueba con conexión.');
}
(function updBoot(){
  const run=()=>{(isNative()?updApk(false):updWeb()).catch(()=>{})};
  setTimeout(run,2500);setInterval(run,UPD_EVERY);
  document.addEventListener('visibilitychange',()=>{
    if(document.visibilityState==='hidden'){if(updPend&&!isNative())updRecargar(updPend)}else run();
  });
  addEventListener('online',run);
  /* El service worker nuevo tomó el control: misma regla que una versión nueva */
  window.__swUpdated=()=>updPedir(updPend||'sw-'+Date.now());
})();
