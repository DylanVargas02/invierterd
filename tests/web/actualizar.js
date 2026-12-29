// Actualización automática (src/js/31-actualizar.js): web con version.json y app Android con el código del APK publicado.
const {BASE,BASE_WWW,sinAviso}=require('./lib.js');
const {chromium}=require('playwright');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
const init=()=>{try{localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.3')}catch(e){}};
const marca=p=>p.evaluate(()=>{window.__sinRecargar=1});
const sigue=p=>p.evaluate(()=>window.__sinRecargar===1).catch(()=>false);
(async()=>{const b=await chromium.launch();
// ---------- Web: misma versión → nada ----------
{const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});await sinAviso(c);await c.addInitScript(init);
  let pedidas=0;c.on('request',r=>{if(/version\.json/.test(r.url()))pedidas++});
  const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
  await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());await marca(p);
  await p.waitForTimeout(3200);
  const v=await p.evaluate(()=>window.CAOBA_BUILD);
  ok(/^[0-9a-f]{8}$/.test(v||''),'la página trae su versión ('+v+')');
  ok(pedidas>=1&&await sigue(p)&&!(await p.$('.toast')),'revisa version.json al abrir y, si es la misma, no hace nada');
  ok(!E.length,'sin errores: '+E.join(' | '));await c.close()}
// ---------- Web: versión nueva al abrir → recarga sola una vez ----------
{const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});await sinAviso(c);await c.addInitScript(init);
  await c.route(/version\.json/,r=>r.fulfill({contentType:'application/json',body:'{"v":"nueva001"}'}));
  let cargas=0;const p=await c.newPage();p.on('load',()=>cargas++);
  await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());await marca(p);
  await p.waitForTimeout(3500);
  ok(!(await sigue(p)),'con una versión nueva y nada abierto, recarga sola al abrir');
  await p.waitForTimeout(3500);
  ok(cargas===2,'no entra en un ciclo si el sitio todavía entrega la versión anterior ('+cargas+' cargas)');
  await c.close()}
// ---------- Web: versión nueva con un formulario abierto → aviso; recarga al salir de la app ----------
{const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});await sinAviso(c);await c.addInitScript(init);
  let nueva=false;await c.route(/version\.json/,async r=>{if(nueva)r.fulfill({contentType:'application/json',body:'{"v":"nueva002"}'});else r.continue()});
  const p=await c.newPage();
  await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());
  await p.click('#wDemo').catch(()=>{});await p.waitForTimeout(600);await p.evaluate(()=>{document.querySelector('#layer').innerHTML='';document.getElementById('tour')?.remove()});
  await p.click('[data-tab="finanzas"]');await p.click('#finNav [data-tab="resumen"]');await p.click('#qaExp');await p.waitForSelector('#eAmt');await p.focus('#eAmt');await p.keyboard.type('250');await marca(p);
  nueva=true;await p.evaluate(()=>window.dispatchEvent(new Event('online')));await p.waitForTimeout(800);
  ok(await sigue(p)&&(await p.inputValue('#eAmt'))==='250','con un formulario abierto no recarga ni borra lo escrito');
  ok(/versión nueva de Caoba/.test(await p.textContent('.toast').catch(()=>'')),'avisa «Hay una versión nueva de Caoba» con «Actualizar»');
  await p.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>'hidden'});document.dispatchEvent(new Event('visibilitychange'))});
  await p.waitForTimeout(1500);
  ok(!(await sigue(p)),'al salir de la app (segundo plano) se recarga con la versión nueva');
  await c.close()}
// ---------- Ajustes: «Buscar actualizaciones» ----------
{const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});await sinAviso(c);await c.addInitScript(init);
  const p=await c.newPage();await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());
  await p.click('#wDemo').catch(()=>{});await p.waitForTimeout(600);await p.evaluate(()=>{document.querySelector('#layer').innerHTML='';document.getElementById('tour')?.remove()});
  await p.click('#setBtn');await p.waitForSelector('#aUpd');
  ok(/versión [0-9a-f]{7}/.test(await p.textContent('.set-ver')),'Ajustes muestra la versión instalada');
  await p.click('#aUpd');await p.waitForTimeout(800);
  ok(/última versión/.test(await p.textContent('.toast').catch(()=>'')),'«Buscar actualizaciones» confirma «Ya tienes la última versión»');
  await c.close()}
// ---------- App Android: APK nuevo publicado → aviso con descarga ----------
{const CAP=`window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'android'};window.capacitorExports={registerPlugin:()=>({update:async()=>{},clear:async()=>{}})};`;
  const c=await b.newContext({viewport:{width:390,height:844}});await sinAviso(c);await c.addInitScript(init);
  await c.route(/vendor\/capacitor\.js/,r=>r.fulfill({contentType:'text/javascript',body:CAP}));
  await c.route(/vendor\/cap-app\.js/,r=>r.fulfill({contentType:'text/javascript',body:''}));
  await c.route(/vendor\/cap-preferences\.js/,r=>r.fulfill({contentType:'text/javascript',body:''}));
  await c.route(/rest\/v1\//,r=>r.fulfill({contentType:'application/json',body:'[]'}));
  await c.route(/localhost:8766\/(index\.html)?$/,async r=>{const res=await r.fetch();r.fulfill({response:res,body:(await res.text()).replace('window.CAOBA_APK=0','window.CAOBA_APK=5')})});
  let rel=0;await c.route(/api\.github\.com\/repos\/DylanVargas02\/invierterd\/releases\/tags\/android-prueba/,r=>{rel++;r.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({body:'APK de prueba compilado desde abc1234. Código de versión: 7. Para instalarlo…'})})});
  const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
  await p.goto(BASE_WWW);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());
  await p.waitForSelector('.upd-bar',{timeout:6000}).catch(()=>{});
  const href=await p.getAttribute('.upd-bar a','href').catch(()=>null);
  ok(rel===1&&/releases\/download\/android-prueba\/caoba-prueba\.apk$/.test(href||''),'app 5 y APK 7 publicado: aviso con el enlace de descarga');
  const bx=await p.$eval('.upd-bar',e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight}).catch(()=>false);
  ok(bx,'el aviso cabe en la pantalla');
  await p.click('#updX');await p.reload();await p.waitForTimeout(3500);
  ok(!(await p.$('.upd-bar'))&&rel===1,'«×» lo pospone un día y no vuelve a consultar GitHub antes de 6 horas');
  ok(!E.length,'sin errores: '+E.join(' | '));await c.close()}
await b.close()})();
