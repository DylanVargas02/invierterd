/* ---------- App Android: botón atrás, abrir una sección desde un widget y copia de seguridad local ---------- */
/* Sin bóveda (o antes de migrar): copia los datos también en Preferences, para no depender solo del navegador interno.
   Con la bóveda activa no se usa: la bóveda cifrada ya es la copia nativa y Preferences guarda en texto plano. */
let nmT=null;
const nmActivo=()=>bovModo==='local'||bovModo==='migrar';
function nativeMirror(j){if(!nmActivo()||!isNative()||!window.capacitorPreferences||!j)return;clearTimeout(nmT);
  // Se vuelve a revisar al disparar: si la migración empezó mientras tanto, no se recrea la copia en texto plano
  nmT=setTimeout(()=>{if(nmActivo())capacitorPreferences.Preferences.set({key:KEY,value:j}).catch(()=>{})},400)}
/* Enlaces de los widgets: caoba://abrir?seccion=resumen  ·  caoba://abrir?accion=ingreso|gasto|transferencia[&cuenta=ID]
   Una acción abre directo el formulario correspondiente, con la cuenta ya elegida si viene en el enlace. */
function deepParams(u){const o={};String(u||'').replace(/[?&]([a-z]+)=([^&#]*)/gi,(_,k,v)=>{try{o[k.toLowerCase()]=decodeURIComponent(v)}catch(e){o[k.toLowerCase()]=v}});return o}
function openDeep(u){
  const q=deepParams(u);
  if(document.documentElement.classList.contains('onb-open'))return;
  const acc=q.cuenta&&accts().find(s=>String(s.id)===q.cuenta),via=acc?'a:'+acc.id:undefined;
  if(q.accion){
    const a={ingreso:'ingreso',gasto:'gasto',transferencia:'transferencia'}[q.accion];if(!a)return;
    close();
    if(a==='transferencia')openTransfer(null,acc&&acc.type!=='Efectivo'?{kind:'tr',from:via}:{kind:'tr'});
    else openExpense(a,via?{via}:{});
    track('widget_accion',{a,cuenta:!!acc});return;
  }
  if(!q.seccion)return;
  const sec={resumen:'resumen',movimientos:'movimientos',inversion:'inversion',mercado:'mercado',cuentas:'cuentas'}[q.seccion];if(!sec)return;
  close();goTo(sec);track('widget_abierto',{sec});
}
(function nativeBoot(){
  if(!isNative())return;
  document.documentElement.classList.add('native');
  setTimeout(()=>loadMarket(),1500);setInterval(()=>loadMarket(),30*60e3);
  const A=window.capacitorApp&&capacitorApp.App;
  if(A){
    A.addListener('appUrlOpen',e=>openDeep(e&&e.url));
    A.getLaunchUrl().then(r=>{if(r&&r.url)setTimeout(()=>openDeep(r.url),300)}).catch(()=>{});
    /* Atrás: cierra la ventana abierta; si no hay, vuelve al Resumen; desde el Resumen, sale de la app */
    A.addListener('backButton',()=>{
      if($('#tour')){endTour();return}
      if($('#layer').firstChild){close();return}
      if(document.documentElement.classList.contains('onb-open')){const l=$('#oLater')||$('#oBack');if(l)l.click();return}
      if(view!=='resumen'){goTo('resumen');return}
      A.exitApp();
    });
    A.addListener('appStateChange',s=>{if(s&&s.isActive){pullIfNewer();loadMarket()}else{anFlush();widgetSync()}});
  }
  /* Si el almacenamiento del navegador interno se borró pero la copia nativa existe, se recupera (solo sin bóveda) */
  try{if(bovModo!=='boveda'&&!localStorage.getItem(KEY)&&window.capacitorPreferences)capacitorPreferences.Preferences.get({key:KEY}).then(r=>{if(r&&r.value&&!localStorage.getItem(KEY)){localStorage.setItem(KEY,r.value);bovIdle().then(()=>location.reload())}}).catch(()=>{})}catch(e){}
})();

/* ---------- Bóveda: migración, recuperación y purga (solo app Android con bóveda) ----------
   Migración (primer arranque con bóveda): se calcula el SHA-256 de cada dato sensible en texto plano, el lado nativo
   cifra, relee, descifra y compara, y pone la marca. Solo si todos los hashes coinciden se borra el texto plano.
   Lo que cambie mientras tanto se reenvía cifrado antes de borrar. Cualquier falla deja todo como estaba. */
async function bovMigrar(){
  if(bovModo!=='migrar')return 'nada';const P=bovP();if(!P)return 'sin-plugin';
  // El navegador interno perdió el estado pero Preferences lo tiene: primero se recupera (recarga) y luego se migra
  if(lsGet(KEY)==null&&window.capacitorPreferences){const r=await capacitorPreferences.Preferences.get({key:KEY}).catch(()=>null);if(r&&r.value)return 'espera'}
  bovModo='migrando';bovSucias.clear();clearTimeout(nmT);
  try{
    const ent={};lsKeys().filter(enBoveda).forEach(k=>{const v=lsGet(k);if(v!=null)ent[k]=v});
    if(ent[KEY]!=null){try{JSON.parse(ent[KEY])}catch(e){delete ent[KEY]}}   // un estado ilegible no se toca
    const hashes={};for(const k in ent)hashes[k]=await sha256(ent[k]);
    const r=await P.migrar({entradas:ent,hashes});
    if(!r||!r.ok)throw new Error('sin confirmación');
    for(const k in ent)if(!r.hashes||r.hashes[k]!==hashes[k])throw new Error('hash distinto');
    Object.assign(bovMem,ent);bovModo='boveda';
    const sucias=[...bovSucias];bovSucias.clear();
    sucias.forEach(k=>{const v=lsGet(k);if(v==null)delete bovMem[k];else bovMem[k]=v;bovEscribir(k)});
    await bovIdle();
    const pe=bovPendiente();Object.keys(ent).forEach(k=>{if(!(k in pe)&&!sucias.includes(k))lsDel(k)});
    if(window.capacitorPreferences)await capacitorPreferences.Preferences.remove({key:KEY}).catch(()=>{});
    await bovProgramarPurga();
    track('boveda_migrada',{n:Object.keys(ent).length});return 'ok';
  }catch(e){
    // Nada se borró: se sigue con el texto plano en esta sesión y se reintenta en el próximo arranque
    if(bovModo==='migrando')bovModo='local';track('boveda_migracion_fallida');return 'falla';
  }
}
/* LevelDB (localStorage) deja los valores borrados en sus archivos: el próximo arranque en frío, antes de que la página
   abra el almacenamiento, la app nativa borra la carpeta y luego se restauran solo las preferencias no sensibles. */
async function bovProgramarPurga(){
  const P=bovP();if(!P||bovModo!=='boveda'||Object.keys(bovPendiente()).length)return;
  const conservar={};lsKeys().forEach(k=>{if(k.startsWith(KEY+'.')&&!enBoveda(k)&&k!==KEY+'.ced'&&k!==BOV_PEND){const v=lsGet(k);if(v!=null)conservar[k]=v}});
  await P.programarPurga({conservar}).catch(()=>{});
}
function bovRecuperar(){
  sheet(`<h3>No pudimos leer los datos de este teléfono</h3><div class="form">
    <p class="lead-s">Los datos guardados en este teléfono no se pudieron abrir. Se guardó una copia aparte y no se borró nada de tu cuenta.</p>
    <button class="btn" type="button" id="bovCuenta">Entrar a mi cuenta y recuperarlos</button>
    <button class="btn ghost" type="button" id="bovImp">Importar un respaldo</button>
    <p class="hint">Mientras tanto verás datos de ejemplo, que no se guardan en tu cuenta.</p></div>`,'var(--brand)');
  $('#bovCuenta').onclick=()=>{close();accCtx='entrar';accOrigen='recuperacion';accMode='otp';accStep={email:'',sent:false};openAccount()};
  $('#bovImp').onclick=()=>{close();importBackup()};
}
async function bovArranque(){
  if(!BOV)return;
  if(BOV.conservar){const P=bovP();if(P)P.purgaHecha().catch(()=>{})}
  if((BOV.corrupto||[]).includes(KEY)){track('boveda_corrupta');setTimeout(bovRecuperar,600)}
  else if((BOV.anterior||[]).includes(KEY)){track('boveda_anterior');setTimeout(()=>toast('Se abrió la copia anterior de tus datos. Si tienes cuenta, se traerá lo más reciente.'),900)}
  if(bovModo==='boveda'&&bovRestos.length){bovRestos.splice(0).forEach(k=>bovEscribir(k));await bovIdle();await bovProgramarPurga()}
  else if(bovModo==='migrar')await bovMigrar();
}
