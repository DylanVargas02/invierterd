// Etapa 4 · fase 4: Mercado no vuelve a bajar todo si las fuentes no cambiaron desde la copia de hoy.
const {BASE,sinAviso}=require('./lib.js');
const {chromium}=require('playwright');
const mock=require('./mkmock.js');
const ok=(c,m)=>console.log((c?'PASS ':'FAIL ')+m);
(async()=>{const b=await chromium.launch();
  const corrida=async(prep,estadoMod)=>{
    const c=await b.newContext({viewport:{width:390,height:844}});await sinAviso(c);
    await c.route(/fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr|api\.github/,r=>r.abort());await mock.route(c);
    if(estadoMod)await c.route(/rest\/v1\/mkt_estado/,r=>{const e=JSON.parse(JSON.stringify(mock.D.mkt_estado));e[0].ultima_consulta='2099-01-01T00:00:00Z';r.fulfill({contentType:'application/json',body:JSON.stringify(e)})});
    await c.addInitScript(([prep])=>{if(sessionStorage.getItem('i'))return;sessionStorage.setItem('i','1');localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.0');
      if(prep){const o=JSON.parse(prep);o.at=o._at||Date.now()-6*60e3;delete o._at;localStorage.setItem('alcancia.v1.mkt',JSON.stringify(o))}},[prep]);
    const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));const urls=[];p.on('request',q=>{if(/rest\/v1\/mkt_/.test(q.url()))urls.push(new URL(q.url()).pathname.split('/').pop())});
    await p.goto(BASE+'index.html');await p.waitForTimeout(2500);
    await p.evaluate(()=>document.querySelector('[data-tab="mercado"]').click());await p.waitForLoadState('networkidle');await p.waitForTimeout(1200);
    const r={urls,errs,cache:await p.evaluate(()=>localStorage.getItem('alcancia.v1.mkt')),txt:await p.evaluate(()=>document.getElementById('view').innerText)};
    await c.close();return r};
  // 1) Primera visita: descarga completa
  const a=await corrida(null);
  ok(a.urls.length>=15&&a.urls.includes('mkt_obs'),`Primera visita: descarga completa (${a.urls.length} solicitudes a Supabase)`);
  const prev=JSON.parse(a.cache);
  // 2) Copia de hoy con más de 5 minutos y fuentes sin cambios: solo se pide el estado
  const b2=await corrida(a.cache);
  const hoy=new Date(prev.at-6*60e3).toDateString()===new Date().toDateString();
  if(hoy){
    ok(b2.urls.length===1&&b2.urls[0]==='mkt_estado',`Sin cambios en las fuentes: solo ${b2.urls.length} solicitud (${b2.urls.join(', ')})`);
    const c2=JSON.parse(b2.cache);ok(Date.now()-c2.at<60e3&&JSON.stringify(c2.d.fx)===JSON.stringify(prev.d.fx)&&JSON.stringify(c2.d.notas)===JSON.stringify(prev.d.notas),'La copia se renueva con los mismos datos');
    ok(b2.txt===a.txt,'Mercado muestra exactamente lo mismo que con la descarga completa');
  }else ok(true,'(cerca de medianoche: la copia es de ayer y se descarga todo; no se comprueba la ruta ligera)');
  // 3) Si el estado de las fuentes cambió: descarga completa
  const c3=await corrida(a.cache,true);
  ok(c3.urls.length>=15&&c3.urls.includes('mkt_obs'),`Fuentes con datos nuevos: descarga completa (${c3.urls.length} solicitudes)`);
  // 4) Copia de otro día: descarga completa
  const viejo=JSON.parse(a.cache);viejo._at=Date.now()-26*3600e3;
  const d4=await corrida(JSON.stringify(viejo));
  ok(d4.urls.length>=15,`Copia de otro día: descarga completa (${d4.urls.length} solicitudes)`);
  ok(![a,b2,c3,d4].some(r=>r.errs.length),'Sin errores de JavaScript');
  await b.close();
})();
