/* ---------- Cuenta y sincronización en la nube (Supabase) ---------- */
const SUPABASE_URL='https://blvwglrfnwgndflfduir.supabase.co', SUPABASE_KEY='sb_publishable_I7WGlO8D0B0uflXjDOQcnQ_vrqCAnM6';
const APP_URL='https://dylanvargas02.github.io/invierterd/';
const SUPA_JS='https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.js';
let sb=null,sbUser=null,syncTimer=null,syncState='idle',accStep={email:'',sent:false},loginFor='',accMode='otp';
/* Contexto de la hoja de cuenta: 'guardar' (crear cuenta para respaldar) o 'entrar' (ya tengo cuenta); origen y hora del aviso para medir */
let accCtx='guardar',accOrigen='',accPromptAt=0;
const canCloud=()=>/^https:\/\/[a-z0-9]+\.supabase\.co$/.test(SUPABASE_URL);
const isPublished=()=>/(^|\.)github\.io$|^localhost$|^127\.0\.0\.1$/.test(location.hostname);
/* Etapa 4 · fase 3: si el almacenamiento del navegador está lleno, los datos de la persona tienen prioridad: se borra la
   caché de Mercado (se vuelve a descargar sola) y se reintenta. Si aun así no cabe, se avisa en vez de fallar en silencio. */
const esCupo=e=>!!e&&(e.name==='QuotaExceededError'||e.name==='NS_ERROR_DOM_QUOTA_REACHED'||e.code===22||e.code===1014);
let cupoAvisoAt=0;
function guardarLocal(j){try{localStorage.setItem(KEY,j)}catch(e){if(!esCupo(e))throw e;try{localStorage.removeItem(KEY+'.mkt')}catch(_){}localStorage.setItem(KEY,j);track('cupo_lleno',{liberado:'mercado'})}}
function persistLocal(){let j='';try{tabSync();j=JSON.stringify(S);guardarLocal(j);tabV=Date.now().toString(36)+Math.random().toString(36).slice(2,6);localStorage.setItem(KEY+'.v',tabV);tabRaw=j}
  catch(e){if(esCupo(e)&&Date.now()-cupoAvisoAt>60000){cupoAvisoAt=Date.now();/* después del aviso de la acción (dura 2,2 s), para que no lo tape */setTimeout(()=>toast('No queda espacio para guardar en este dispositivo. Los últimos cambios podrían perderse al cerrar la app: exporta un respaldo o sincroniza con tu cuenta.'),2300);track('cupo_lleno',{liberado:'no'})}}
  nativeMirror(j)}
async function sbClient(){
  if(sb)return sb;
  if(!canCloud())throw new Error('Las cuentas todavía no están activadas.');
  if(!isPublished())throw new Error('Para iniciar sesión abre la app publicada.');
  if(!window.supabase)await loadScript(SUPA_JS);
  if(!window.supabase)throw new Error('No se pudo cargar el servicio de cuentas. Revisa tu conexión.');
  sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,flowType:'implicit',storageKey:KEY+'.auth'}});
  sb.auth.onAuthStateChange((ev,session)=>{const before=sbUser;sbUser=session?session.user:null;paintAcc();if(sbUser&&(!before||before.id!==sbUser.id))setTimeout(afterLogin,0)});
  return sb;
}
/* ---------- Sincronización (etapa 3 · fase 1: no sobrescribir lo de otro dispositivo) ----------
   Cada escritura en app_state lleva la versión que este dispositivo vio por última vez (S._rev = updated_at exacto
   que devolvió la nube). Si otro dispositivo escribió después, la nube no cambia: se avisa y la persona elige
   (fase 2: combinar registro por registro). Nunca se sube a ciegas ni se borran cambios sin subir. */
let retryN=0,retryT=null,pushing=null,pendingRemote=null,conflictRow=null,conflictShown=false,pendingMerge=false;
const RETRY_S=[5,15,60,300];
const isDirty=()=>(S._upd||0)>(S._synced||0);
const sameRev=(a,b)=>!!a&&!!b&&Date.parse(a)===Date.parse(b);
const sheetOpen=()=>!!($('#layer')&&$('#layer').firstChild)||document.documentElement.classList.contains('onb-open');
function cloudData(){const d=JSON.parse(JSON.stringify(S));delete d.onbDraft;delete d._rev;return d}
/* ---------- Base de la fusión (fase 2) ----------
   Copia de la última versión que este dispositivo sincronizó con la nube ({uid, rev, data}). Vive en IndexedDB para no
   ocupar el cupo de localStorage. Sin base válida (versión anterior de la app, otro usuario), se pregunta como en la fase 1. */
let baseMem=null;
function idb(){return new Promise((res,rej)=>{try{if(!window.indexedDB)return rej(new Error('sin IndexedDB'));const q=indexedDB.open('caoba',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>res(q.result);q.onerror=()=>rej(q.error)}catch(e){rej(e)}})}
async function baseGet(){if(baseMem)return baseMem;try{const db=await idb();return await new Promise(res=>{const t=db.transaction('kv'),r=t.objectStore('kv').get('base');r.onsuccess=()=>{baseMem=baseMem||r.result||null;res(baseMem)};r.onerror=()=>res(null);t.oncomplete=t.onerror=()=>db.close()})}catch(e){return null}}
function baseKv(f){idb().then(db=>{const t=db.transaction('kv','readwrite');f(t.objectStore('kv'));t.oncomplete=t.onerror=t.onabort=()=>db.close()}).catch(()=>{})}
/* propia=true: data ya es una copia que nadie más modifica (la que se acaba de subir), no hace falta copiarla otra vez */
function baseSet(rev,data,propia){if(!sbUser||!rev||!data)return;baseMem={uid:sbUser.id,rev,data:propia?data:JSON.parse(JSON.stringify(data))};const v=baseMem;baseKv(s=>s.put(v,'base'))}
function baseClear(){baseMem=null;baseKv(s=>s.delete('base'))}
/* Diferencias que la fusión resolvió eligiendo un lado: quedan en este dispositivo para revisarlas */
const DIF_KEY=KEY+'.diferencias';
const difLeer=()=>{try{return JSON.parse(localStorage.getItem(DIF_KEY)||'[]')}catch(e){return []}};
function difAnotar(L){if(!L.length)return;try{localStorage.setItem(DIF_KEY,JSON.stringify(L.map(c=>Object.assign({t:Date.now()},c)).concat(difLeer()).slice(0,30)))}catch(e){}}
/* Combina lo local con la versión de la nube. true: S quedó combinado (falta subirlo) · 'luego': hay una ventana abierta · false: sin base */
async function mergeWith(row){
  const b=await baseGet(),uid=sbUser&&sbUser.id;
  if(!uid||!row||!row.data||!b||b.uid!==uid||S._owner!==uid||!S._rev||!sameRev(b.rev,S._rev))return false;
  if(sheetOpen()){pendingMerge=true;return 'luego'}
  const tl=S._upd||0,tr=Date.parse(row.updated_at)||0,draft=S.onbDraft,synced=S._synced;
  const r=fusionar(b.data,cloudData(),row.data,{gana:tl>=tr?'local':'remoto'});
  S=r.datos;if(draft!==undefined)S.onbDraft=draft;S._owner=uid;S._rev=row.updated_at;S._synced=synced;S._upd=Math.max(Date.now(),(synced||0)+1);
  normalizeS();
  /* Un gasto fijo o un cobro registrado en los dos dispositivos: queda uno y se revierte el efecto del otro en el saldo */
  r.duplicados.forEach(d=>{if(d.ruta==='expenses')applyVia(d.item,-1,'e');else if(d.ruta==='incomes')applyVia(d.item,-1,'i')});
  baseSet(row.updated_at,row.data);difAnotar(r.conflictos);persistLocal();pendingMerge=false;
  $('#onbLayer').innerHTML='';document.documentElement.classList.remove('onb-open');render();
  toast(r.conflictos.length?`Combinamos los cambios de tus dispositivos. ${r.conflictos.length===1?'Hubo 1 diferencia':'Hubo '+r.conflictos.length+' diferencias'}: revísalas en Tu cuenta.`:'Combinamos los cambios de tus dispositivos');
  track('sync_fusion',{dif:r.conflictos.length,dup:r.duplicados.length});
  return true;
}
/* Una sola subida a la vez: dos subidas con la misma versión darían un conflicto falso */
async function pushNow(){
  if(!sbUser||S.example)return false;
  while(pushing)await pushing.catch(()=>{});
  if(!sbUser||S.example)return false;
  pushing=pushOnce();try{return await pushing}finally{pushing=null}
}
async function pushOnce(){
  syncState='sync';paintAcc();
  try{const c=await sbClient(),uid=sbUser.id;
    /* Si otro dispositivo escribió antes: se combina y se vuelve a intentar (como mucho 3 veces) */
    const resolver=async row=>{const m=await mergeWith(row);if(m===true)return 'otra';if(m==='luego'){syncState='pend';paintAcc();return false}return onConflict(row)};
    for(let intento=0;intento<4;intento++){
      if(!S._rev||S._owner!==uid){
        /* Sin versión conocida (datos de antes de esta versión de la app, o de otro usuario): mirar la nube primero */
        const row=await fetchRemote();
        if(row){if(S._owner===uid&&Date.parse(row.updated_at)===(S._synced||0)){S._rev=row.updated_at;baseSet(row.updated_at,row.data)}else return onConflict(row)}
        else S._rev=null;
      }
      const t=S._upd||Date.now(),prev=S._rev,at=new Date(Math.max(t,prev?Date.parse(prev)+1:0)).toISOString();
      S._owner=uid;const body={data:cloudData(),updated_at:at};
      const r=prev?await c.from('app_state').update(body).eq('user_id',uid).eq('updated_at',prev).select('updated_at')
                  :await c.from('app_state').insert(Object.assign({user_id:uid},body)).select('updated_at');
      let row=null;
      if(r.error){if(!prev&&(r.error.code==='23505'||/duplicate/i.test(r.error.message||'')))row=await fetchRemote();if(!row)throw r.error}
      else if(!r.data||!r.data.length){row=await fetchRemote();if(!row){S._rev=null;throw new Error('sin fila')}}
      if(row){if(intento===3)return onConflict(row);const x=await resolver(row);if(x==='otra')continue;return x}
      S._rev=r.data[0].updated_at;S._synced=t;baseSet(S._rev,body.data,true);persistLocal();syncState='ok';retryN=0;clearTimeout(retryT);paintAcc();
      if(isDirty())schedulePush();
      return true;
    }
    return false}
  catch(e){syncState='error';paintAcc();scheduleRetry();return false}
}
function scheduleRetry(){
  if(!sbUser||S.example||!isDirty())return;
  const d=RETRY_S[Math.min(retryN,RETRY_S.length-1)]*1e3;retryN++;clearTimeout(retryT);
  retryT=setTimeout(()=>{if(navigator.onLine===false)scheduleRetry();else pushNow()},d);
}
/* Solo cuando no se puede combinar (sin base): se pregunta qué datos usar */
function onConflict(row){
  if(!conflictRow||!sameRev(conflictRow.updated_at,row.updated_at))conflictShown=false;
  conflictRow=row;syncState='conflict';paintAcc();clearTimeout(retryT);
  if(!conflictShown&&!sheetOpen())openConflict(row);
  return false;
}
function schedulePush(){if(!sbUser||S.example)return;clearTimeout(syncTimer);if(syncState!=='conflict')syncState='pend';paintAcc();syncTimer=setTimeout(pushNow,1200)}
function applyRemote(row){
  const keepTheme=S.theme;S=row.data||{};S._synced=S._upd=Date.parse(row.updated_at)||Date.now();S._owner=sbUser.id;S._rev=row.updated_at;
  pendingRemote=null;conflictRow=null;conflictShown=false;retryN=0;baseSet(row.updated_at,row.data);
  if(S.theme===undefined)S.theme=keepTheme;normalizeS();persistLocal();syncState='ok';
  $('#onbLayer').innerHTML='';document.documentElement.classList.remove('onb-open');render();
}
async function fetchRemote(){const c=await sbClient();const {data,error}=await c.from('app_state').select('data,updated_at').eq('user_id',sbUser.id).maybeSingle();if(error)throw error;return data}
/* Solo la versión (unos bytes): el estado completo se baja únicamente si cambió */
async function fetchRev(){const c=await sbClient();const {data,error}=await c.from('app_state').select('updated_at').eq('user_id',sbUser.id).maybeSingle();if(error)throw error;return data}
async function afterLogin(){
  if(!sbUser||loginFor===sbUser.id)return;loginFor=sbUser.id;checkAdmin();rememberMail(sbUser.email);
  try{
    const row=await fetchRemote();
    if(!row){if(!S.example){S._owner=sbUser.id;S._rev=null;await pushNow();toast('Tus datos quedaron guardados en tu cuenta')}else{toast('Sesión iniciada. Empecemos.');S.onbDismissed=true;save();openQuickStart()}return}
    const remoteT=Date.parse(row.updated_at)||0,mine=S._owner===sbUser.id,dirty=isDirty();
    const inSync=mine&&(S._rev?sameRev(row.updated_at,S._rev):remoteT===(S._synced||0));
    if(S.example||(S._owner&&!mine)||(mine&&!dirty)){if(!inSync)applyRemote(row);else{S._rev=row.updated_at;persistLocal();if(!(await baseGet()))baseSet(row.updated_at,row.data)}syncState='ok';paintAcc();return}
    /* Mismo usuario con cambios: si la nube no cambió, es la base; si cambió, la subida combina */
    if(inSync){S._rev=row.updated_at;baseSet(row.updated_at,row.data);await pushNow();return}
    if(mine&&S._rev){await pushNow();return}
    onConflict(row);
  }catch(e){loginFor='';syncState='error';paintAcc()}
}
/* Al volver a la app, cada 2 minutos con la app a la vista y al tocar «Sincronizar ahora».
   Con cambios pendientes no se descarga: se sube, y la subida combina si otro dispositivo cambió algo. */
async function pullIfNewer(){
  if(!sbUser)return;
  if(isDirty()){if(!S.example&&syncState!=='sync')pushNow();return}
  try{const v=await fetchRev();if(!v||isDirty())return;
    const changed=S._rev?!sameRev(v.updated_at,S._rev):Date.parse(v.updated_at)!==(S._synced||0);
    if(!changed)return;
    const row=await fetchRemote();if(!row||isDirty())return;
    if(S._owner===sbUser.id&&!S._rev&&Date.parse(row.updated_at)===(S._synced||0)){S._rev=row.updated_at;baseSet(row.updated_at,row.data);persistLocal();return}
    if(sheetOpen()){pendingRemote=row;return}
    applyRemote(row);toast('Datos actualizados desde tu cuenta')}catch(e){}
}
/* Al cerrar una ventana: combina o aplica lo que llegó mientras estaba abierta, o muestra el conflicto pendiente */
function syncOnClose(){setTimeout(()=>{if(sheetOpen())return;
  tabSync();if(!sbUser)return;
  if(pendingMerge){pendingMerge=false;pushNow();return}
  if(syncState==='conflict'&&conflictRow&&!conflictShown){openConflict(conflictRow);return}
  if(pendingRemote&&!isDirty()){const r=pendingRemote;pendingRemote=null;if(!S._rev||!sameRev(r.updated_at,S._rev)){applyRemote(r);toast('Datos actualizados desde tu cuenta')}}
  else if(pendingRemote)pendingRemote=null},250)}
function openConflict(row){
  conflictShown=true;
  const when=dtFmt.format(new Date(Date.parse(row.updated_at)));
  sheet(`<h3>¿Qué datos quieres usar?</h3><div class="form"><p class="lead-s">Este dispositivo tiene cambios que no están en tu cuenta, y tu cuenta tiene cambios guardados el ${esc(when)} desde otro dispositivo.</p>
  <button class="btn" type="button" id="cfRemote">Usar los de mi cuenta</button>
  <button class="btn ghost" type="button" id="cfLocal">Usar los de este dispositivo y guardarlos en mi cuenta</button>
  <p class="hint">La opción que no elijas se reemplaza. Si quieres conservar una copia de lo que tiene este dispositivo, descárgala antes.</p>
  <button class="link-btn" type="button" id="cfCopy">Descargar una copia de este dispositivo</button></div>`,'var(--brand)');
  $('#cfCopy').onclick=()=>exportBackup();
  $('#cfRemote').onclick=()=>{conflictRow=null;close();applyRemote(row);toast('Listo: estás viendo los datos de tu cuenta')};
  $('#cfLocal').onclick=async()=>{conflictRow=null;close();S._owner=sbUser.id;S._rev=row.updated_at;S._upd=Date.now();syncState='pend';
    if(await pushNow())toast('Tus datos de este dispositivo quedaron en tu cuenta')};
}
/* Diferencias resueltas por la fusión: lista para revisar (Tu cuenta → Ver diferencias) */
const DIF_COL={savings:'Cuenta o inversión',cards:'Tarjeta',loans:'Préstamo',expenses:'Gasto',incomes:'Ingreso',transfers:'Transferencia',recurring:'Gasto fijo',paydays:'Cobro fijo',goals:'Meta',reminders:'Recordatorio',alertasMk:'Alerta',pays:'Pago de préstamo',catBudget:'Presupuesto'};
function difTexto(c){
  const m=String(c.ruta).match(/^(?:profiles\.store\.[^.]+\.)?([a-zA-Z]+)(?:\[([^\]]+)\])?(?:\.(.+))?$/)||[],col=m[1],id=m[2],campo=m[3];
  const rec=id&&Array.isArray(S[col])?S[col].find(x=>String(x.id)===id):null,o=c.local||c.remoto||{};
  const nom=(rec&&(rec.desc||rec.name||rec.title))||(typeof o==='object'&&o&&(o.desc||o.name||o.title))||'';
  const fv=v=>v==null?'—':typeof v==='object'?'(varios datos)':typeof v==='number'?String(Math.round(v*100)/100):String(v);
  const qu=(DIF_COL[col]||col||'Dato')+(nom?' «'+nom+'»':'');
  if(c.tipo==='borrado_aqui_editado_alla')return qu+': lo borraste en este dispositivo, pero se editó en otro. Se conservó.';
  if(c.tipo==='borrado_alla_editado_aqui')return qu+': se borró en otro dispositivo, pero lo editaste aquí. Se conservó.';
  return qu+(campo?' · '+campo:'')+': aquí '+fv(c.local)+', en otro dispositivo '+fv(c.remoto)+'. Se usó '+(c.elegido==='local'?'el de este dispositivo':'el del otro dispositivo')+' (el más reciente).';
}
function openDiferencias(){
  const L=difLeer();
  sheet(`<h3>Diferencias combinadas</h3><div class="form"><p class="lead-s">Cuando dos dispositivos cambiaron el mismo dato, se usó el cambio más reciente. Si algo no quedó bien, corrígelo como cualquier otro dato.</p>
    ${L.length?`<ul class="dif-l" style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:8px;font-size:13.5px">${L.map(c=>`<li><small class="num">${esc(dtFmt.format(new Date(c.t)))}</small><br>${esc(difTexto(c))}</li>`).join('')}</ul>`:'<p class="hint">No hay diferencias.</p>'}
    ${L.length?'<button class="btn ghost" type="button" id="difClr">Ya las revisé</button>':''}</div>`,'var(--brand)');
  const b=$('#difClr');if(b)b.onclick=()=>{try{localStorage.removeItem(DIF_KEY)}catch(e){}close();toast('Lista vaciada')};
}
/* ---------- Dos pestañas o ventanas en el mismo navegador ----------
   Cada escritura local deja una marca (KEY.v). Si otra pestaña escribió desde la última vez que esta leyó o escribió,
   se combina (base = lo último que esta pestaña vio) antes de guardar, para no pisar lo de la otra. */
let tabCambio=false; /* true si esta pestaña tenía cambios propios que la otra no tiene */
function tabSync(){tabCambio=false;
  let v=null;try{v=localStorage.getItem(KEY+'.v')}catch(e){return false}
  if(!v||v===tabV||tabRaw===null)return false;
  let cur;try{cur=localStorage.getItem(KEY)}catch(e){return false}
  if(!cur){tabV=v;return false}
  try{const base=JSON.parse(tabRaw),otra=JSON.parse(cur),mia=JSON.parse(JSON.stringify(S));
    /* Otra pestaña cerró sesión, cambió de cuenta o volvió a los datos de ejemplo: se adopta lo suyo tal cual */
    if(!!otra.example!==!!mia.example||(otra._owner||'')!==(mia._owner||'')){const draft=S.onbDraft;S=otra;if(draft!==undefined&&S.onbDraft===undefined)S.onbDraft=draft;normalizeS();tabRaw=cur;tabV=v;baseMem=null;return true}
    const r=fusionar(base,mia,otra,{gana:(S._upd||0)>=(otra._upd||0)?'local':'remoto'});
    const meta=(otra._synced||0)>=(S._synced||0)?otra:S,draft=S.onbDraft,cambio=!fusIgual(r.datos,(()=>{const x=Object.assign({},otra);FUS_META.forEach(k=>delete x[k]);return x})());
    S=r.datos;['_owner','_rev','_synced'].forEach(k=>{if(meta[k]!==undefined)S[k]=meta[k]});if(draft!==undefined)S.onbDraft=draft;
    S._upd=Math.max(S._synced||0,otra._upd||0,mia._upd||0);if(cambio)S._upd=Math.max(S._upd,Date.now());
    normalizeS();difAnotar(r.conflictos);tabRaw=cur;tabV=v;tabCambio=cambio;
    if((S._owner&&baseMem&&baseMem.uid!==S._owner)||(baseMem&&S._rev&&!sameRev(baseMem.rev,S._rev)))baseMem=null; /* la otra pestaña tiene una base más nueva: se relee */
    return true}
  catch(e){tabRaw=cur;tabV=v;return false}
}
/* Solo se vuelve a escribir si esta pestaña aportó algo; si no, se adopta y se redibuja (evita un ir y venir entre pestañas) */
window.addEventListener('storage',e=>{if(e.key!==KEY+'.v'||sheetOpen())return;if(tabSync()){if(tabCambio)persistLocal();render()}});
function wipeLocal(){try{localStorage.removeItem(KEY);localStorage.removeItem(KEY+'.ced');localStorage.removeItem(DIF_KEY)}catch(e){}baseClear();tabRaw=null;cedSession='';const keep={base:S.base,rates:S.rates,theme:S.theme};S=Object.assign(sample(),keep);S.onbDismissed=true;normalizeS();persistLocal()}
function paintAcc(){
  const b=$('#accBtn');if(!b)return;
  b.classList.toggle('in',!!sbUser);b.dataset.sync=sbUser?(syncState==='conflict'?'error':syncState):'';
  b.innerHTML=sbUser?`<span class="acc-ini">${esc((sbUser.email||'?').charAt(0).toUpperCase())}</span>`:`<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>`;
  b.setAttribute('aria-label',sbUser?'Tu cuenta: '+sbUser.email:'Iniciar sesión');
  const st=$('#accSync');if(st)st.textContent=syncLabel();
}
const syncLabel=()=>S.example?'Con datos de ejemplo no se sincroniza. Completa la guía o empieza en blanco.':{sync:'Guardando en tu cuenta…',pend:'Cambios por guardar…',error:'No se pudo guardar. Lo intentaremos de nuevo cuando tengas conexión.',conflict:'Tu cuenta tiene cambios de otro dispositivo que no se pudieron combinar. Toca «Sincronizar ahora» para elegir qué datos usar.',ok:'Todo guardado en tu cuenta',idle:'Todo guardado en tu cuenta'}[syncState]||'';
function openAccount(){
  if(!canCloud()){sheet(`<h3>Tu cuenta</h3><div class="form"><p class="lead-s">Las cuentas se están activando. Pronto podrás guardar tus datos en la nube.</p></div>`,'var(--brand)');return}
  if(!isPublished()){sheet(`<h3>Tu cuenta</h3><div class="form"><p class="lead-s">Para iniciar sesión y guardar tus datos en la nube, abre la app publicada:</p><a class="btn" href="${APP_URL}" target="_blank" rel="noopener">Abrir Caoba</a><p class="hint num">${APP_URL}</p></div>`,'var(--brand)');return}
  if(sbUser){
    sheet(`<h3>Tu cuenta</h3><div class="form">
      <div class="mail-st on"><b>${esc(sbUser.email)}</b><span id="accSync">${esc(syncLabel())}</span></div>
      <button class="btn" type="button" id="aSync">Sincronizar ahora</button>
      ${difLeer().length?`<button class="link-btn" type="button" id="aDif">Ver diferencias combinadas (${difLeer().length})</button>`:''}
      <button class="btn ghost" type="button" id="aOut">Cerrar sesión</button>
      <p class="hint">Al cerrar sesión, tus datos se borran de este teléfono y quedan guardados en tu cuenta.</p>
      <button class="link-btn danger" type="button" id="aDel">Eliminar mi cuenta y todos mis datos</button>
      <div id="aDelBox" hidden class="del-box"><p><b>Esto no se puede deshacer.</b> Se borran tu cuenta y todos tus datos de la nube y de este teléfono.</p><button class="btn" type="button" id="aDelYes" style="--accent:var(--spend)">Sí, eliminar mi cuenta</button></div>
      <button class="link-btn" type="button" id="aPriv">Privacidad</button>
      <p class="err" id="aErr" role="alert"></p></div>`,'var(--brand)');
    $('#aSync').onclick=async()=>{retryN=0;conflictShown=false;if(syncState==='conflict'&&conflictRow){close();openConflict(conflictRow);return}if(isDirty())await pushNow();else await pullIfNewer();paintAcc()};
    $('#aOut').onclick=()=>signOutHere('Sesión cerrada. Tus datos siguen en tu cuenta.');
    $('#aDel').onclick=()=>{$('#aDelBox').hidden=false};
    $('#aDelYes').onclick=async()=>{const b=$('#aDelYes');b.disabled=true;b.textContent='Eliminando…';
      try{const {error}=await sb.rpc('delete_my_account');if(error)throw error;try{await sb.auth.signOut()}catch(e){}sbUser=null;loginFor='';wipeLocal();close();render();toast('Tu cuenta y tus datos fueron eliminados')}
      catch(e){$('#aErr').textContent='No se pudo eliminar la cuenta. Revisa tu conexión e inténtalo de nuevo.';b.disabled=false;b.textContent='Sí, eliminar mi cuenta'}};
    const df=$('#aDif');if(df)df.onclick=openDiferencias;
    $('#aPriv').onclick=openPrivacy;return;
  }
  if(accStep.sent&&accStep.email)return openCodeStep();
  const signup=accMode==='new',forgot=accMode==='forgot',otp=accMode==='otp',entrar=accCtx==='entrar';
  if(!accPromptAt)accPromptAt=Date.now();
  sheet(`<h3>${forgot?'Recupera tu contraseña':otp?(entrar?'Entra a tu cuenta':'Guarda tus datos para verlos en otro teléfono'):'Entra con tu contraseña'}</h3><form class="form" id="f" novalidate>
      <p class="lead-s">${forgot?'Escribe el correo de tu cuenta. Te enviaremos un código para crear una contraseña nueva.':otp?`Escribe tu correo y te enviamos un código de ${OTP_LEN} dígitos. No necesitas contraseña${entrar?': si es tu primera vez, la cuenta se crea con ese código.':'.'}`:'Si creaste una contraseña en Ajustes, entra con ella.'}</p>
      <div class="field"><label for="aEmail">Correo electrónico</label><input id="aEmail" type="email" inputmode="email" autocomplete="email" value="${esc(accStep.email)}" placeholder="tu@correo.com"></div>
      ${otp||forgot?'':`<div class="field"><label for="aPass">Contraseña</label><div class="pw"><input id="aPass" type="password" autocomplete="current-password" placeholder="Tu contraseña"><button type="button" class="pw-eye" id="aEye" aria-label="Mostrar contraseña" aria-pressed="false">Ver</button></div></div>`}
      <div class="err" id="err" role="alert"></div>
      <button class="btn" type="submit">${otp?'Enviarme un código':forgot?'Enviarme el código':'Entrar'}</button>
      ${otp&&accOrigen==='movimiento'?'<button class="btn ghost" type="button" id="aLater">Ahora no</button>':''}
      <div class="acc-links">${accMode==='pw'?'<button class="link-btn" type="button" id="aForgot">¿Olvidaste tu contraseña?</button>':''}${forgot?'<button class="link-btn" type="button" id="aSwap" data-to="pw">Volver</button>':`<button class="link-btn" type="button" id="aSwap" data-to="${otp?'pw':'otp'}">${otp?'Tengo contraseña':'Prefiero recibir un código por correo'}</button>`}</div>
      <p class="hint">${entrar?'Si ya registraste datos en este teléfono, se guardan en tu cuenta al entrar.':'Tus datos siguen en este teléfono aunque no crees la cuenta.'} <button class="link-btn" type="button" id="aPriv">Privacidad</button></p>
  </form>`,'var(--brand)');
  const lt=$('#aLater');if(lt)lt.onclick=()=>{accLuego();close()};
  const err=m=>{$('#err').textContent=m};
  const pv=$('#aPriv');if(pv)pv.onclick=openPrivacy;
  const sw=$('#aSwap');if(sw)sw.onclick=()=>{accStep.email=($('#aEmail')||{value:''}).value.trim();accMode=sw.dataset.to;accStep.sent=false;openAccount()};
  const eye=$('#aEye');if(eye)eye.onclick=()=>{const i=$('#aPass'),on=i.type==='password';i.type=on?'text':'password';eye.textContent=on?'Ocultar':'Ver';eye.setAttribute('aria-pressed',on)};
  const fg=$('#aForgot');if(fg)fg.onclick=()=>{accStep.email=$('#aEmail').value.trim();accMode='forgot';openAccount()};
  $('#f').onsubmit=async e=>{e.preventDefault();const email=$('#aEmail').value.trim().toLowerCase(),b=e.target.querySelector('[type=submit]'),lbl=b.textContent;
    if(!okMail(email))return err('Revisa el correo: debe verse como nombre@correo.com.');
    if(otp||forgot){b.disabled=true;b.textContent='Enviando…';try{await sendCode(otp?'email':'recovery',email);accStep={email,sent:true,kind:otp?'email':'recovery',at:Date.now()};openAccount()}catch(x){err(friendlyAuth(x));b.disabled=false;b.textContent=lbl}return}
    const pw=$('#aPass').value;if(pw.length<(signup?8:1))return err(signup?'La contraseña debe tener al menos 8 caracteres.':'Escribe tu contraseña.');
    if(signup&&pw!==$('#aPass2').value)return err('Las contraseñas no coinciden.');
    b.disabled=true;b.textContent=signup?'Creando…':'Entrando…';
    try{const c=await sbClient();
      if(signup){const {data,error}=await c.auth.signUp({email,password:pw,options:{emailRedirectTo:APP_URL}});if(error)throw error;
        if(data.session){sbUser=data.user;close();paintAcc();toast('Cuenta creada');track('cuenta_creada');afterLogin()}
        else{accStep={email,sent:true,kind:'signup',at:Date.now()};track('registro_iniciado');openAccount()}}
      else{const {data,error}=await c.auth.signInWithPassword({email,password:pw});if(error)throw error;sbUser=data.user;accStep={email:'',sent:false};close();paintAcc();toast('Sesión iniciada');track('sesion_iniciada');afterLogin()}}
    catch(x){err(/Invalid login credentials/i.test(x&&x.message||'')?'Correo o contraseña incorrectos.':/Email not confirmed/i.test(x&&x.message||'')?'Confirma tu correo primero: escribe el código que te enviamos o toca el enlace del correo.':/already registered|already been registered/i.test(x&&x.message||'')?'Ese correo ya tiene cuenta. Toca «Ya tengo cuenta».':friendlyAuth(x));b.disabled=false;b.textContent=lbl}};
}
/* ---------- Código por correo: casillas individuales, pegar completo, reenviar y vencimiento ---------- */
const OTP_LEN=8, OTP_EXP_MIN=60, OTP_RESEND_S=60;
const okMail=e=>/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
async function sendCode(kind,email){const c=await sbClient();let r;
  if(kind==='signup')r=await c.auth.resend({type:'signup',email,options:{emailRedirectTo:APP_URL}});
  else if(kind==='recovery')r=await c.auth.resetPasswordForEmail(email,{redirectTo:APP_URL});
  else r=await c.auth.signInWithOtp({email,options:{shouldCreateUser:true,emailRedirectTo:APP_URL}});
  if(r&&r.error)throw r.error}
let otpTimer=null;
function openCodeStep(){
  const k=accStep.kind||'email',email=accStep.email;
  const T={email:['Escribe el código','para entrar'],signup:['Confirma tu correo','para confirmar tu cuenta'],recovery:['Escribe el código','para crear una contraseña nueva']}[k];
  sheet(`<h3>${T[0]}</h3><form class="form" id="f" novalidate>
    <p class="lead-s">Te enviamos un código de ${OTP_LEN} dígitos a <b>${esc(email)}</b> ${T[1]}. Revisa también la carpeta de spam.</p>
    <div class="otp" id="otp" role="group" aria-label="Código de ${OTP_LEN} dígitos">${Array.from({length:OTP_LEN},(_,i)=>`<input class="otp-b" inputmode="numeric" pattern="[0-9]*" maxlength="${i===0?OTP_LEN:1}" aria-label="Dígito ${i+1} de ${OTP_LEN}" autocomplete="${i===0?'one-time-code':'off'}">`).join('')}</div>
    <p class="otp-exp num" id="otpExp" aria-live="polite"></p>
    <div class="err" id="err" role="alert"></div>
    <button class="btn" type="submit">${k==='recovery'?'Continuar':k==='signup'?'Confirmar mi cuenta':'Entrar'}</button>
    <div class="two"><button class="btn ghost" type="button" id="aResend" disabled>Reenviar código</button><button class="btn ghost" type="button" id="aBack">Cambiar correo</button></div>
    <button class="link-btn" type="button" id="aLinkT">¿Te llegó un enlace en vez de un código?</button>
    <div class="field" id="aLinkBox" hidden><label for="aLink">Mantén presionado el botón del correo, copia el enlace y pégalo aquí</label><input id="aLink" type="url" autocomplete="off" placeholder="https://…"></div>
  </form>`,'var(--brand)');
  const err=m=>{$('#err').textContent=m};
  const B=[...document.querySelectorAll('.otp-b')],code=()=>B.map(i=>i.value).join('');
  const fill=(start,digits)=>{digits.split('').slice(0,OTP_LEN-start).forEach((d,j)=>{B[start+j].value=d});const n=Math.min(OTP_LEN-1,start+digits.length);B[n].focus();if(code().length===OTP_LEN)$('#f').requestSubmit()};
  B.forEach((inp,i)=>{
    inp.addEventListener('input',()=>{const d=inp.value.replace(/\D/g,'');if(d.length>1){inp.value='';fill(i,d)}else{inp.value=d;if(d&&i<OTP_LEN-1)B[i+1].focus();if(code().length===OTP_LEN)$('#f').requestSubmit()}err('')});
    inp.addEventListener('keydown',e=>{if(e.key==='Backspace'&&!inp.value&&i>0){B[i-1].value='';B[i-1].focus();e.preventDefault()}else if(e.key==='ArrowLeft'&&i>0)B[i-1].focus();else if(e.key==='ArrowRight'&&i<OTP_LEN-1)B[i+1].focus()});
    inp.addEventListener('paste',e=>{const d=((e.clipboardData||window.clipboardData).getData('text')||'').replace(/\D/g,'');if(d){e.preventDefault();fill(d.length>=OTP_LEN?0:i,d)}});
    inp.addEventListener('focus',()=>inp.select());
  });
  setTimeout(()=>B[0].focus(),60);
  const sent=accStep.at||Date.now(),rs=$('#aResend');
  const tick=()=>{if(!document.getElementById('otpExp')){clearInterval(otpTimer);return}
    const left=sent+OTP_EXP_MIN*60e3-Date.now(),wait=Math.ceil((sent+OTP_RESEND_S*1e3-Date.now())/1e3);
    const mm=x=>Math.floor(x/60)+':'+String(x%60).padStart(2,'0');
    $('#otpExp').textContent=left>0?'El código vence en '+mm(Math.ceil(left/1e3)):'Este código ya venció. Pide uno nuevo.';
    $('#otpExp').classList.toggle('late',left<=0);
    rs.disabled=wait>0;rs.textContent=wait>0?'Reenviar en '+mm(wait):'Reenviar código'};
  clearInterval(otpTimer);otpTimer=setInterval(tick,1000);tick();
  $('#aBack').onclick=()=>{accStep={email,sent:false};openAccount()};
  rs.onclick=async()=>{rs.disabled=true;try{await sendCode(k,email);accStep.at=Date.now();B.forEach(i=>i.value='');openCodeStep();toast('Te enviamos otro código')}catch(e){err(friendlyAuth(e));rs.disabled=false}};
  $('#aLinkT').onclick=()=>{$('#aLinkBox').hidden=false;$('#aLinkT').hidden=true;$('#aLink').focus()};
  $('#f').onsubmit=async e=>{e.preventDefault();const c0=code(),lk=linkToken($('#aLink').value);
    if(!lk&&$('#aLink').value.trim())return err('Ese enlace no es el del correo de Caoba. Cópialo completo, desde el botón del correo.');
    if(!lk&&c0.length<OTP_LEN)return err('Escribe los '+OTP_LEN+' dígitos del código.');
    if(!lk&&Date.now()>sent+OTP_EXP_MIN*60e3)return err('Este código ya venció. Toca «Reenviar código».');
    const b=e.target.querySelector('[type=submit]'),lbl=b.textContent;if(b.disabled)return;b.disabled=true;b.textContent='Verificando…';
    try{const c=await sbClient();const {data,error}=await c.auth.verifyOtp(lk?{token_hash:lk.hash,type:lk.type}:{email,token:c0,type:k==='signup'?'signup':k==='recovery'?'recovery':'email'});if(error)throw error;
      sbUser=data.user;accStep={email:'',sent:false};clearInterval(otpTimer);close();paintAcc();
      if(k==='recovery'){loginFor=sbUser.id;openNewPassword(true);return}
      const u=data.user||{},nuevo=k==='signup'||(u.created_at?Date.now()-Date.parse(u.created_at)<5*60e3:accCtx==='guardar');
      track(nuevo?'cuenta_creada':'sesion_iniciada',{seg:accPromptAt?Math.min(999,Math.round((Date.now()-accPromptAt)/1000)):0,origen:accOrigen||'cuenta'});accPromptAt=0;
      toast(nuevo?'Cuenta creada. Tus datos quedan guardados.':'Sesión iniciada');afterLogin()}
    catch(x){err(friendlyAuth(x));B.forEach(i=>i.value='');B[0].focus();b.disabled=false;b.textContent=lbl}};
}
function openNewPassword(thenSync){
  sheet(`<h3>Crea tu contraseña nueva</h3><form class="form" id="f" novalidate><div class="field"><label for="nP1">Contraseña nueva</label><input id="nP1" type="password" autocomplete="new-password" placeholder="Al menos 8 caracteres"></div>
    <div class="field"><label for="nP2">Repítela</label><input id="nP2" type="password" autocomplete="new-password"></div><p class="err" id="err" role="alert"></p><button class="btn" type="submit">Guardar contraseña</button></form>`,'var(--brand)');
  $('#f').onsubmit=async e=>{e.preventDefault();const a=$('#nP1').value;if(a.length<8)return $('#err').textContent='Al menos 8 caracteres.';if(a!==$('#nP2').value)return $('#err').textContent='No coinciden.';
    try{const c=await sbClient();const {error}=await c.auth.updateUser({password:a});if(error)throw error;close();toast('Contraseña actualizada');if(thenSync){loginFor='';afterLogin()}}catch(x){$('#err').textContent=friendlyAuth(x)}};
}
function linkToken(v){
  v=String(v||'').trim();if(!v)return null;
  try{const u=new URL(v);if(!/\.supabase\.co$/.test(u.hostname)&&u.origin+u.pathname!==APP_URL)return null;
    const h=u.searchParams.get('token_hash')||u.searchParams.get('token');if(!h)return null;
    const t=u.searchParams.get('type');return{hash:h,type:t==='signup'||t==='invite'?'signup':t==='magiclink'?'magiclink':'email'}}catch(e){return null}
}
async function sessionFromUrl(){
  const h=location.hash||'';if(!/access_token=|error_description=/.test(h))return;const rec=/type=recovery/.test(h);
  const err=/error_description=/.test(h)?decodeURIComponent((h.match(/error_description=([^&]*)/)||[])[1]||'').replace(/\+/g,' '):'';
  try{const c=await sbClient();await c.auth.getSession()}catch(e){}
  try{history.replaceState(null,'',location.pathname+location.search)}catch(e){}
  if(err)toast(/expired|invalid/i.test(err)?'Ese enlace ya venció. Pide un código nuevo desde Tu cuenta.':'No se pudo iniciar sesión con ese enlace.');
  else if(sbUser){toast('Sesión iniciada');if(rec)setTimeout(openNewPassword,400)}
}
function friendlyAuth(e){
  const m=String(e&&(e.message||e.error_description||e)||'');
  if(/rate|too many|seconds/i.test(m))return 'Pediste varios códigos seguidos. Espera un minuto e inténtalo de nuevo.';
  if(/expired|invalid|token/i.test(m))return 'El código no es válido o ya venció. Pide uno nuevo.';
  if(/network|fetch|Failed/i.test(m))return 'No hay conexión con el servicio de cuentas. Revisa tu internet.';
  return 'No se pudo completar. '+m;
}
/* openPrivacy vive en 28-ayuda-legal.js */

function normalizeS(){
  ensureProfiles();
  ['cards','incomes','recurring','goals','pending','savings','loans','expenses','pendingInv','paydays','transfers','reminders','alertasMk'].forEach(k=>{if(!Array.isArray(S[k]))S[k]=[]});
  if(!S.catBudget)S.catBudget={};S.home={on:false,partner:'',adj:0};
  S.rates=S.rates||{DOP:1,USD:63.5,EUR:73.4};if(!['DOP','USD'].includes(S.base))S.base='DOP';
  S.mail=Object.assign({},MAIL_DEFAULT,S.mail||{});if(!S.mail.clientId)S.mail.clientId=GOOGLE_CLIENT_ID;
  applyCustom();
}

/* ---------- Tarjetas de crédito ---------- */
const CARD_ART=[['var(--cart1a)','var(--cart1b)'],['var(--cart2a)','var(--cart2b)'],['var(--cart3a)','var(--cart3b)'],['var(--cart4a)','var(--cart4b)']];
function minPay(c){return c.balance<=0?0:Math.min(c.balance,Math.max(c.balance*0.05,c.cur==='DOP'?500:10))}
function dueDate(c){const n=new Date(),t=new Date(n.getFullYear(),n.getMonth(),n.getDate());const at=(y,m)=>new Date(y,m,Math.min(c.payDay,new Date(y,m+1,0).getDate()));let d=at(n.getFullYear(),n.getMonth());if(d<t)d=at(n.getFullYear(),n.getMonth()+1);return d}
function daysTo(d){const n=new Date();n.setHours(0,0,0,0);return Math.round((d-n)/DAY)}
function utilColor(u){return u<.3?'var(--grow-glow)':u<.7?'var(--debt-glow)':'var(--spend-glow)'}


/* ---------- Aviso para guardar los datos en una cuenta ----------
   Sale después del primer movimiento registrado (y, si se pospone, como mucho una vez al día) o al abrir «Tu cuenta».
   Solo correo y código: signInWithOtp con shouldCreateUser crea la cuenta y afterLogin() sube lo que hay en el teléfono. */
const ACC_AVISO=KEY+'.avisoCuenta';
function accLuego(){try{localStorage.setItem(ACC_AVISO,today())}catch(e){}track('aviso_cuenta_luego',{origen:accOrigen||'cuenta'})}
function accAviso(origen){
  if(sbUser||S.example||!canCloud()||!isPublished()||$('#scrim'))return;
  let ult='';try{ult=localStorage.getItem(ACC_AVISO)||''}catch(e){}if(ult===today())return;
  try{localStorage.setItem(ACC_AVISO,today())}catch(e){}
  accCtx='guardar';accOrigen=origen;accMode='otp';accStep={email:'',sent:false};accPromptAt=Date.now();track('aviso_cuenta',{origen});openAccount();
}
