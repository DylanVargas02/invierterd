const {OUT,BASE,BASE_WWW}=require('./lib.js');
// Fase 7: panel de administrador de fuentes (con la respuesta real de mkt_admin_resumen de la base de prueba).
const {chromium}=require('playwright');const {route}=require('./mkmock.js');const R=require('./lib.js').datos('admin_resumen');R.documentos[0].drive_id='1MGspq6qzw6T6TtPBCxaTeNeif9T9jBFf';
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
(async()=>{const b=await chromium.launch();
for(const [w,h] of [[390,844],[1440,900]]){
const c=await b.newContext({viewport:{width:w,height:h},serviceWorkers:'block'});await c.addInitScript(()=>{try{localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.0');localStorage.setItem('alcancia.v1.auth',JSON.stringify({user:{id:'u_admin',email:'admin@x.com'}}))}catch(e){}});
await c.addInitScript(R=>{window.__calls=[];window.supabase={createClient(u,k,o){const sk=o.auth.storageKey,get=()=>JSON.parse(localStorage.getItem(sk)||'null');return{auth:{onAuthStateChange(f){setTimeout(()=>f('INITIAL_SESSION',get()),0);return{data:{subscription:{unsubscribe(){}}}}},async getSession(){return{data:{session:get()}}},async signOut(){return{error:null}}},
  from(){return{upsert:async()=>({error:null}),select(){return{eq(){return{maybeSingle:async()=>({data:null,error:null})}}}}}},
  rpc:async(n,a)=>{window.__calls.push([n,a]);return n==='is_admin'?{data:true,error:null}:n==='mkt_admin_resumen'?{data:R,error:null}:{data:true,error:null}}}}}},R);
await c.route(/auth\/v1\/settings/,r=>r.fulfill({contentType:'application/json',body:'{"external":{"email":true}}'}));
await route(c);const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());const tag=`[${w}] `;
await p.waitForTimeout(1200);if(await p.$('#oLater'))await p.click('#oLater');await p.waitForTimeout(300);await p.evaluate(()=>{const l=document.querySelector('#onbLayer');if(l)l.remove()});await p.click('#setBtn');await p.waitForTimeout(400);await p.click('#aAdm');
await p.waitForTimeout(600);let t=await p.textContent('.sheet');
ok(/Superintendencia de Bancos · SIMBAD/.test(t)&&/Al día/.test(t)&&/observaciones/.test(t),tag+'panel: fuentes con estado y número de observaciones');
ok(/Última sincronización con GitHub/.test(t),tag+'estado de la sincronización horaria');
const np=R.pendientes.length;ok(new RegExp('Pendientes de revisión \\('+np+'\\)').test(t),tag+`pendientes abiertos: ${np}`);
ok(/Últimas ejecuciones/.test(t)&&/Documentos originales/.test(t)&&/Abrir/.test(t),tag+'ejecuciones y documentos (con enlace a Drive)');
await p.click('[data-admd]');await p.waitForTimeout(400);
const calls=await p.evaluate(()=>window.__calls);const d=calls.find(x=>x[0]==='mkt_admin_decidir');
ok(d&&d[1].p_decision==='aceptado'&&d[1].p_id===R.pendientes[0].id,tag+'decidir un pendiente llama a mkt_admin_decidir con su id');
await p.click('[data-admpf]');await p.waitForTimeout(400);t=await p.textContent('.sheet');ok(/ver todos/.test(t),tag+'filtro de pendientes por fuente');
if(w===390)await p.screenshot({path:OUT+'/mk7_admin_m.png'});
ok(!E.length,tag+'sin errores de JavaScript '+E.join(' | '));
await c.close()}
await b.close()})();
