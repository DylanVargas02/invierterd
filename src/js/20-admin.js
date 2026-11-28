/* ---------- Administración (etapas 4 y 6): solo para cuentas registradas en la tabla admins ----------
   La base de datos decide quién es administrador (función is_admin con seguridad por fila);
   esta pantalla solo se muestra si la base de datos lo confirma. */
let isAdm=false;
async function checkAdmin(){isAdm=false;if(!sbUser)return false;try{const c=await sbClient();const {data,error}=await c.rpc('is_admin');isAdm=!error&&data===true}catch(e){}return isAdm}
let admTab='fuentes';
function openAdmin(){
  if(!isAdm){toast('Esta sección es solo para administradores');return}
  sheet(`<h3>Administración</h3><div class="seg seg-top" role="group" aria-label="Sección">${[['fuentes','Fuentes'],['cargar','Cargar tasa'],['hist','Historial'],['uso','Uso'],['soporte','Soporte']].map(([k,l])=>`<button type="button" data-adm="${k}" aria-pressed="${admTab===k}">${l}</button>`).join('')}</div><div id="admBody"></div>`,'var(--brand)');
  document.querySelectorAll('[data-adm]').forEach(b=>b.onclick=()=>{admTab=b.dataset.adm;openAdmin()});
  ({fuentes:admFuentes,cargar:admLoad,hist:admHist,uso:admUsage,soporte:admSupport})[admTab]();
}
function admLoad(pre){
  pre=pre||{};const opt=(o,v)=>Object.entries(o).map(([k,l])=>`<option value="${k}" ${k===v?'selected':''}>${l}</option>`).join('');
  $('#admBody').innerHTML=`<form class="form" id="admF" novalidate>
    ${pre.supersedes?`<p class="mk-note">Corrección del dato #${pre.supersedes}. El dato anterior no se borra: queda en el historial marcado como reemplazado.</p>`:'<p class="lead-s">Cada carga se guarda como un dato nuevo, con su fuente y su fecha. Nada se sobrescribe.</p>'}
    <div class="field"><label for="amI">Institución</label><input id="amI" list="amIL" value="${esc(pre.institution||'')}" maxlength="80"><datalist id="amIL">${ALL_ENTS.map(e=>`<option>${esc(e)}</option>`).join('')}</datalist></div>
    <div class="two"><div class="field"><label for="amIT">Tipo de institución</label><select id="amIT">${opt(MKR_ITYPE,pre.institution_type||'banco')}</select></div><div class="field"><label for="amP">Producto</label><select id="amP">${opt(MKR_PROD,pre.product||'certificado')}</select></div></div>
    <div class="field"><label for="amPN">Nombre del producto <span class="opt">opcional</span></label><input id="amPN" value="${esc(pre.product_name||'')}" maxlength="120" placeholder="Ej. Certificado financiero"></div>
    <div class="two"><div class="field"><label for="amC">Moneda</label><select id="amC">${CURS.map(c=>`<option ${c===(pre.currency||'DOP')?'selected':''}>${c}</option>`).join('')}</select></div><div class="field"><label for="amR">Tasa</label><input id="amR" inputmode="decimal" value="${pre.rate!=null?esc(pre.rate):''}" placeholder="% anual o RD$ por unidad"></div></div>
    <div class="two"><div class="field"><label for="amRT">Tipo de tasa</label><select id="amRT">${opt(MKR_RT,pre.rate_type||'nominal')}</select></div><div class="field"><label for="amT">Plazo en días <span class="opt">opcional</span></label><input id="amT" inputmode="numeric" value="${pre.term_days!=null?esc(pre.term_days):''}" placeholder="180"></div></div>
    <div class="field"><label for="amM">Monto mínimo <span class="opt">opcional</span></label><input id="amM" inputmode="decimal" value="${pre.min_amount!=null?esc(pre.min_amount):''}"></div>
    <div class="two"><div class="field"><label for="amVF">Vigente desde <span class="opt">opcional</span></label><input type="date" id="amVF" value="${esc(pre.valid_from||'')}"></div><div class="field"><label for="amVT">Vigente hasta <span class="opt">opcional</span></label><input type="date" id="amVT" value="${esc(pre.valid_to||'')}"></div></div>
    <div class="field"><label for="amO">Fecha del dato</label><input type="date" id="amO" value="${esc((pre.observed_at||new Date().toISOString()).slice(0,10))}"></div>
    <div class="field"><label for="amS">Fuente</label><input id="amS" value="${esc(pre.source_name||'')}" maxlength="120" placeholder="Ej. Banco Central · tasas por entidad"></div>
    <div class="field"><label for="amU">Enlace de la fuente <span class="opt">recomendado</span></label><input id="amU" type="url" value="${esc(pre.source_url||'')}" placeholder="https://…"></div>
    <fieldset class="field"><legend>Estado</legend><div class="choice three-c">${Object.entries(MKR_ST).map(([k,l])=>pill('amSt',k,l,(pre.status||'por_verificar')===k)).join('')}</div><small class="hint">«Dato real» solo si lo verificaste en la fuente. Si no, «Por verificar».</small></fieldset>
    <div class="field"><label for="amN">Notas <span class="opt">opcional</span></label><input id="amN" value="${esc(pre.notes||'')}" maxlength="400"></div>
    <p class="err" id="err" role="alert"></p><button class="btn" type="submit">Guardar dato</button></form>`;
  $('#admF').onsubmit=async e=>{e.preventDefault();const err=m=>{$('#err').textContent=m},v=id=>$(id).value.trim();
    const r=parseFloat(v('#amR').replace(',','.')),st=(document.querySelector('[name=amSt]:checked')||{}).value||'por_verificar';
    if(v('#amI').length<2)return err('Escribe la institución.');if(!(r>=0&&r<1000))return err('Revisa la tasa: solo números, con punto o coma decimal.');
    if(v('#amS').length<2)return err('Indica la fuente del dato.');if(v('#amU')&&!/^https?:\/\//.test(v('#amU')))return err('El enlace debe empezar con https://');
    if(st==='real'&&!v('#amU'))return err('Para marcarlo como dato real, agrega el enlace de la fuente.');
    const row={institution:v('#amI'),institution_type:v('#amIT'),product:v('#amP'),product_name:v('#amPN')||null,currency:v('#amC'),rate:r,rate_type:v('#amRT'),
      term_days:v('#amT')?parseInt(v('#amT'),10):null,min_amount:v('#amM')?money(v('#amM')):null,valid_from:v('#amVF')||null,valid_to:v('#amVT')||null,
      observed_at:new Date(v('#amO')+'T12:00:00').toISOString(),source_name:v('#amS'),source_url:v('#amU')||null,status:st,notes:v('#amN')||null,supersedes:pre.supersedes||null};
    const b=e.target.querySelector('[type=submit]');b.disabled=true;b.textContent='Guardando…';
    try{const c=await sbClient();const {error}=await c.from('market_observations').insert(row);if(error)throw error;toast('Dato guardado');track('admin_tasa_cargada');loadMarket(true);admTab='hist';openAdmin()}
    catch(x){err('No se pudo guardar: '+(x&&x.message||'revisa tu conexión'));b.disabled=false;b.textContent='Guardar dato'}};
}
async function admHist(){
  $('#admBody').innerHTML='<p class="hint center">Cargando…</p>';
  try{const c=await sbClient();const {data,error}=await c.from('market_observations').select('*').order('created_at',{ascending:false}).limit(60);if(error)throw error;
    const rep=new Set(data.filter(o=>o.supersedes).map(o=>o.supersedes));
    $('#admBody').innerHTML=data.length?`<div class="mkr-list">${data.map(o=>`<div class="adm-h${rep.has(o.id)?' old':''}">${mkrRow(o)}<div class="adm-a"><span class="num">#${o.id}${o.supersedes?' · corrige #'+o.supersedes:''}${rep.has(o.id)?' · reemplazado':''}</span>${rep.has(o.id)?'':`<button type="button" class="link-btn" data-fix="${o.id}">Corregir</button>`}</div></div>`).join('')}</div>`:'<p class="hint center">Aún no has cargado datos.</p>';
    document.querySelectorAll('[data-fix]').forEach(b=>b.onclick=()=>{const o=data.find(x=>x.id===+b.dataset.fix);admTab='cargar';openAdmin();admLoad(Object.assign({},o,{supersedes:o.id,observed_at:new Date().toISOString(),valid_from:o.valid_from,valid_to:o.valid_to}))});
  }catch(x){$('#admBody').innerHTML='<p class="err">No se pudo cargar el historial. Revisa tu conexión.</p>'}
}

/* ---------- Fuentes de Mercado (fase 7): estado, corridas, lotes y pendientes ---------- */
const ADM_EST={al_dia:'Al día',sin_datos:'Sin datos',pendiente:'Pendiente',error:'Con error',pausada:'Pausada'};
const ADM_EJ={exito:'Éxito',sin_novedad:'Sin novedad',fallo:'Fallo',parcial:'Parcial',en_curso:'En curso'};
let admPend='';
async function admFuentes(){
  $('#admBody').innerHTML='<p class="hint center">Cargando…</p>';
  let R;try{const c=await sbClient();const {data,error}=await c.rpc('mkt_admin_resumen');if(error)throw error;R=data}catch(x){$('#admBody').innerHTML='<p class="err">No se pudo cargar el estado de las fuentes.</p>';return}
  if(!R){$('#admBody').innerHTML='<p class="err">Tu cuenta no es administradora.</p>';return}
  const d=v=>v?dtFmt.format(new Date(v)):'—',F=R.fuentes||[],P=(R.pendientes||[]).filter(p=>!admPend||p.fuente===admPend),L=R.lotes_con_error||[],Sy=R.sincronizacion||[];
  const sinc=Sy[0]?`<p class="mk2-status"><span class="mk2-dot${Sy[0].status==='succeeded'?'':' warn'}"></span>Última sincronización con GitHub: ${esc(d(Sy[0].start_time))} · ${Sy[0].status==='succeeded'?'correcta':'con error'} · ${Sy.filter(x=>x.status!=='succeeded').length} fallos en las últimas ${Sy.length}</p>`:'';
  $('#admBody').innerHTML=`${sinc}
    <div class="adm-src">${F.map(f=>{const e=f.ultima_ejecucion||{};return `<div class="adm-s${f.estado==='error'?' bad':''}${f.activa?'':' off'}"><div><b>${esc(f.nombre)}</b><small>${esc(f.codigo)} · ${f.tipo==='oficial'?'oficial':f.tipo==='privada'?'privada':'manual'}${f.activa?'':' · inactiva'}</small>
      <small>Último dato: ${esc(f.ultima_observacion||'—')} · consultada ${esc(d(f.ultima_consulta))} · ${(+f.observaciones).toLocaleString('en-US')} observaciones</small>
      ${e.estado?`<small>Última corrida: ${esc(ADM_EJ[e.estado]||e.estado)} · ${esc(d(e.inicio))} · ${esc((e.mensaje||'').slice(0,140))}</small>`:''}${f.notas?`<small class="hint">${esc(f.notas)}</small>`:''}</div>
      <span class="adm-st"><b class="st-${esc(f.estado||'sin_datos')}">${esc(ADM_EST[f.estado]||'Sin datos')}</b>${+f.fallos_seguidos?`<small>${f.fallos_seguidos} fallos seguidos</small>`:''}${+f.pendientes?`<button type="button" class="link-btn" data-admpf="${esc(f.codigo)}">${f.pendientes} pendientes</button>`:''}</span></div>`}).join('')}</div>
    ${L.length?`<h4 class="menu-g">Lotes que no se pudieron aplicar</h4>${L.map(l=>`<div class="adm-s bad"><div><b>${esc(l.id)}</b><small>${esc(((l.resultado||{}).error)||'')} · ${l.intentos} intentos</small></div><button type="button" class="link-btn" data-admre="${esc(l.id)}">Reintentar</button></div>`).join('')}`:''}
    <h4 class="menu-g">Pendientes de revisión${admPend?' · '+esc(admPend)+' <button type="button" class="link-btn" data-admpf="">ver todos</button>':''} (${P.length})</h4>
    <p class="hint">Decidir un pendiente no cambia ningún dato: si hay que corregir, se carga una versión nueva y la anterior queda guardada.</p>
    <div class="adm-pend">${P.slice(0,80).map(p=>`<div class="adm-p"><b>${esc(p.referencia)}</b><small>${esc(p.fuente)} · ${esc(p.regla)}</small><p>${esc(p.detalle)}</p>${p.propuesta?`<p class="hint">Propuesta: ${esc(p.propuesta)}</p>`:''}
      <div class="adm-pa">${[['aceptado','Aceptar'],['corregido','Marcar corregido'],['descartado','Descartar']].map(([k,l])=>`<button type="button" class="btn ghost sm" data-admd="${p.id}:${k}">${l}</button>`).join('')}</div></div>`).join('')||'<p class="hint center">No hay pendientes.</p>'}</div>
    <h4 class="menu-g">Últimas ejecuciones</h4>
    <div class="mk2-tbl five" role="table" aria-label="Ejecuciones"><div role="row" class="mk2-th"><span role="columnheader">Inicio</span><span role="columnheader">Fuente</span><span role="columnheader">Estado</span><span role="columnheader">Nuevos</span><span role="columnheader">Cambiados</span></div>
      ${(R.ejecuciones||[]).slice(0,30).map(e=>`<div role="row" title="${esc(e.mensaje||'')}"><span role="cell">${esc(d(e.inicio))}</span><span role="cell">${esc(e.fuente)}</span><span role="cell">${esc(ADM_EJ[e.estado]||e.estado)}</span><span role="cell" class="num">${e.nuevos}</span><span role="cell" class="num">${e.modificados}</span></div>`).join('')}</div>
    <h4 class="menu-g">Documentos originales</h4>
    <div class="mk2-tbl" role="table" aria-label="Documentos"><div role="row" class="mk2-th"><span role="columnheader">Archivo</span><span role="columnheader">Captura</span><span role="columnheader">Tamaño</span><span role="columnheader">Drive</span></div>
      ${(R.documentos||[]).slice(0,20).map(x=>`<div role="row" title="sha256 ${esc(x.sha256)}"><span role="cell">${x.url_origen?`<a href="${esc(x.url_origen)}" target="_blank" rel="noopener">${esc(x.nombre)}</a>`:esc(x.nombre)}</span><span role="cell">${esc(d(x.fecha_captura))}</span><span role="cell" class="num">${x.bytes?(x.bytes/1024).toFixed(0)+' KB':''}</span><span role="cell">${x.drive_id?`<a href="https://drive.google.com/file/d/${esc(x.drive_id)}/view" target="_blank" rel="noopener">Abrir</a>`:'—'}</span></div>`).join('')}</div>`;
  document.querySelectorAll('[data-admpf]').forEach(b=>b.onclick=()=>{admPend=b.dataset.admpf;admFuentes()});
  document.querySelectorAll('[data-admd]').forEach(b=>b.onclick=async()=>{const [id,dec]=b.dataset.admd.split(':');b.disabled=true;
    try{const c=await sbClient();const {error}=await c.rpc('mkt_admin_decidir',{p_id:+id,p_decision:dec,p_nota:null});if(error)throw error;toast('Decisión guardada');admFuentes()}catch(x){b.disabled=false;toast('No se pudo guardar la decisión')}});
  document.querySelectorAll('[data-admre]').forEach(b=>b.onclick=async()=>{b.disabled=true;
    try{const c=await sbClient();const {error}=await c.rpc('mkt_admin_reintentar',{p_id:b.dataset.admre});if(error)throw error;toast('Se reintentará en la próxima sincronización');admFuentes()}catch(x){b.disabled=false;toast('No se pudo reintentar')}});
}
