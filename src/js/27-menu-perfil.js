/* ---------- Menú de la inicial: perfiles financieros y cuentas de correo ----------
   Perfil financiero: otro conjunto de finanzas dentro de la misma cuenta (personal, familiar, otra persona, proyecto).
   Otra cuenta de correo: otra persona o acceso separado. En el teléfono hay una sola sesión a la vez: al cambiar,
   los datos de la cuenta anterior se guardan en la nube y se borran de este teléfono, así nunca se mezclan. */
Object.assign(PROF_KINDS,{persona:'Otra persona',negocio:'Proyecto o negocio'});
PROF_IC.persona='<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c1-3.6 3.6-5.5 6.5-5.5s5.5 1.9 6.5 5.5"/><path d="M17 8h4M19 6v4"/>';
const MAILS_KEY=KEY+'.correos';
const knownMails=()=>{try{return JSON.parse(localStorage.getItem(MAILS_KEY)||'[]').filter(e=>okMail(e)).slice(0,5)}catch(e){return []}};
function rememberMail(e){if(!e)return;try{const L=[e,...knownMails().filter(x=>x!==e)].slice(0,5);localStorage.setItem(MAILS_KEY,JSON.stringify(L))}catch(x){}}
/* Si quedan cambios sin guardar en la cuenta (sin conexión o con cambios de otro dispositivo), no se borra nada:
   se avisa y la persona decide. Devuelve true solo si la sesión se cerró. */
async function signOutHere(msg,force){
  if(!force&&sbUser&&!S.example&&isDirty()){try{await pushNow()}catch(e){}if(isDirty()){openUnsaved(msg);return false}}
  try{const c=await sbClient();await c.auth.signOut()}catch(e){}
  sbUser=null;loginFor='';isAdm=false;clearTimeout(retryT);conflictRow=null;pendingRemote=null;wipeLocal();widgetClear();close();render();if(msg)toast(msg);
  return true;
}
function openUnsaved(msg){
  const conf=syncState==='conflict';
  sheet(`<h3>Tienes cambios sin guardar en tu cuenta</h3><div class="form"><p class="lead-s">${conf?'Tu cuenta tiene cambios de otro dispositivo y este dispositivo tiene cambios propios.':'No se pudieron subir porque no hay conexión con tu cuenta.'} Si cierras sesión ahora, esos cambios se borran de este dispositivo.</p>
    <button class="btn" type="button" id="usRetry">${conf?'Elegir qué datos usar':'Intentar guardar de nuevo'}</button>
    <button class="btn ghost" type="button" id="usCopy">Descargar una copia de este dispositivo</button>
    <button class="btn ghost" type="button" id="usNo">No cerrar sesión</button>
    <button class="link-btn danger" type="button" id="usOut">Cerrar sesión y borrar estos cambios</button></div>`,'var(--brand)');
  $('#usRetry').onclick=async()=>{if(conf&&conflictRow){close();conflictShown=false;openConflict(conflictRow);return}close();retryN=0;if(await pushNow())signOutHere(msg);else if(syncState!=='conflict')toast('Todavía no hay conexión. Tus cambios siguen en este dispositivo.')};
  $('#usCopy').onclick=()=>exportBackup();
  $('#usNo').onclick=close;
  $('#usOut').onclick=()=>signOutHere(msg,true);
}
function openMeMenu(){
  ensureProfiles();const P=S.profiles,act=activeProfile(),who=sbUser&&sbUser.email,nm=(S.name||'').trim();
  const row=(id,ic,t,s,cls)=>`<button type="button" class="menu-r ${cls||''}" id="${id}"><span class="menu-ic" style="--mc:var(--brand)"><svg viewBox="0 0 24 24">${ic}</svg></span><span><b>${t}</b>${s?`<small>${s}</small>`:''}</span>${chev}</button>`;
  sheet(`<div class="me-h"><span class="me-av" aria-hidden="true">${esc((nm||who||'C').charAt(0).toUpperCase())}</span><span class="me-id"><b>${esc(nm||'Tu perfil')}</b><small>${who?esc(who):'Sin cuenta: tus datos viven solo en este teléfono'}</small></span></div>
    <h3 class="sr">Tu perfil y tus cuentas</h3>
    <h4 class="menu-g">Perfil financiero en uso</h4>
    <div class="menu me-profs" role="radiogroup" aria-label="Cambiar de perfil">${P.list.map(p=>`<button type="button" class="menu-r${p.id===P.active?' on':''}" role="radio" aria-checked="${p.id===P.active}" data-me-prof="${p.id}"><span class="menu-ic" style="--mc:var(--brand)"><svg viewBox="0 0 24 24">${PROF_IC[p.kind]||PROF_IC.personal}</svg></span><span><b>${esc(p.name)}</b><small>${esc(PROF_KINDS[p.kind]||'Personal')}${p.id===P.active?' · en uso':''}</small></span>${p.id===P.active?'<span class="prof-ok" aria-hidden="true">✓</span>':''}</button>`).join('')}</div>
    <div class="menu">${row('meMine',PROF_IC.personal,'Mi perfil','Nombre, edad, provincia y ocupación')}
      ${S.example?'':row('meAdd','<path d="M12 5v14M5 12h14"/>','Agregar otro perfil','Familiar, de otra persona o de un proyecto')}
      ${row('meAdm','<path d="M4 6h16M4 12h16M4 18h10"/>','Administrar perfiles','Cambiar nombre, tipo o eliminar')}</div>
    <h4 class="menu-g">Cuenta de acceso</h4>
    <div class="menu">${who?row('meAcc','<path d="M4 12a8 8 0 0 1 14-5.3M20 12a8 8 0 0 1-14 5.3"/><path d="M18 3v4h-4M6 21v-4h4"/>','Tu cuenta y sincronización',esc(syncLabel()))+row('meMail','<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>','Entrar con otro correo','Otra persona o un acceso separado')+row('meOut','<path d="M15 4h4v16h-4"/><path d="M10 8l-4 4 4 4M6 12h10"/>','Cerrar sesión','Tus datos quedan guardados en tu cuenta','danger')
      :row('meLogin','<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>','Guarda tus datos o entra a tu cuenta','Con tu correo y un código, sin contraseña')}</div>
    <p class="hint me-note"><b>Perfil</b> separa tus finanzas dentro de tu misma cuenta. <b>Otro correo</b> es otra cuenta: sus datos nunca se mezclan con los tuyos.</p>`,'var(--brand)');
  document.querySelectorAll('[data-me-prof]').forEach(b=>b.onclick=()=>{if(b.dataset.meProf===P.active)return close();switchProfile(b.dataset.meProf)});
  $('#meMine').onclick=openMyProfile;$('#meAdm').onclick=openProfiles;const a=$('#meAdd');if(a)a.onclick=()=>openProfileForm();
  const g=(id,f)=>{const e=$(id);if(e)e.onclick=f};
  g('#meAcc',()=>openAccount());g('#meLogin',()=>{accCtx=hasRealData()?'guardar':'entrar';accOrigen='cuenta';accMode='otp';accPromptAt=Date.now();accStep={email:'',sent:false};track('aviso_cuenta',{origen:'cuenta'});openAccount()});
  g('#meOut',()=>signOutHere('Sesión cerrada. Tus datos siguen en tu cuenta.'));g('#meMail',openOtherMail);
}
function openOtherMail(){
  const L=knownMails().filter(e=>!sbUser||e!==sbUser.email);
  sheet(`<h3>Entrar con otro correo</h3><div class="form"><p class="lead-s">Cerraremos la sesión de <b>${esc(sbUser.email)}</b> en este teléfono. Sus datos quedan guardados en su cuenta y vuelven cuando entres de nuevo.</p>
    ${L.length?`<h4 class="menu-g">Usados en este teléfono</h4><div class="menu">${L.map(e=>`<button type="button" class="menu-r" data-mail="${esc(e)}"><span class="menu-ic" style="--mc:var(--brand)"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/></svg></span><span><b>${esc(e)}</b><small>Te pediremos la contraseña o un código</small></span>${chev}</button>`).join('')}</div>`:''}
    <button class="btn" type="button" id="omNew">${L.length?'Usar otro correo':'Continuar'}</button><button class="btn ghost" type="button" id="omNo">Cancelar</button>
    <p class="hint">Caoba recuerda solo los correos, nunca las contraseñas.</p></div>`,'var(--brand)');
  const go=async e=>{if(!(await signOutHere()))return;accCtx='entrar';accOrigen='otro_correo';accMode='otp';accStep={email:e||'',sent:false};openAccount()};
  document.querySelectorAll('[data-mail]').forEach(b=>b.onclick=()=>go(b.dataset.mail));$('#omNew').onclick=()=>go('');$('#omNo').onclick=openMeMenu;
}
