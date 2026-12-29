const {OUT,BASE,BASE_WWW}=require('./lib.js');
const {chromium}=require('playwright');const fs=require('fs');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
const CAP=`window.__snaps=[];window.__clear=0;window.__prefs={};window.__L={};
window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'android'};
window.capacitorExports={registerPlugin:n=>n==='CaobaWidgets'?{update:async a=>{window.__snaps.push(JSON.parse(a.snapshot))},clear:async()=>{window.__clear++},shareFile:async a=>{window.__shared=a}}:{}};`;
const APP=`window.capacitorApp={App:{addListener:(e,f)=>{window.__L[e]=f},getLaunchUrl:async()=>({url:'caoba://abrir?seccion=inversion'}),exitApp:()=>{window.__exit=1}}};`;
const PREF=`window.capacitorPreferences={Preferences:{set:async a=>{window.__prefs[a.key]=a.value},get:async a=>({value:window.__prefs[a.key]||null})}};`;
(async()=>{const b=await chromium.launch();
// --- Web: respaldo
let c=await b.newContext({viewport:{width:390,height:844},acceptDownloads:true});await require('./lib.js').sinAviso(c);let p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());
await p.click('#wStart');await p.fill('#oName','Web');for(let i=0;i<12;i++){if(await p.$('#gNo'))await p.click('#gNo');else if(await p.$('#onbLayer #oNext'))await p.click('#oNext');else break;await p.waitForTimeout(100)}
await p.waitForTimeout(1200);await p.evaluate(()=>document.querySelector('#layer').innerHTML='');
await p.click('#qaExp');await p.fill('#eAmt','777');await p.click('#eSave').catch(()=>p.click('#f [type=submit]'));await p.waitForTimeout(300);
await p.click('#setBtn');const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#aBkE')]);const path=OUT+'/respaldo.json';await dl.saveAs(path);
const bk=JSON.parse(fs.readFileSync(path,'utf8'));ok(bk.app==='caoba'&&bk.datos.expenses.some(e=>e.amt===777)&&dl.suggestedFilename().startsWith('caoba-respaldo-'),'web: respaldo descargado con los datos');
await c.close();
// --- App Android (www) simulada
c=await b.newContext({viewport:{width:390,height:844}});await require('./lib.js').sinAviso(c);
await c.route(/vendor\/capacitor\.js/,r=>r.fulfill({contentType:'text/javascript',body:CAP}));await c.route(/vendor\/cap-app\.js/,r=>r.fulfill({contentType:'text/javascript',body:APP}));await c.route(/vendor\/cap-preferences\.js/,r=>r.fulfill({contentType:'text/javascript',body:PREF}));
await c.route(/rest\/v1\/market_latest/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify([{id:7,institution:'Banco Central',product:'tasa_cambio',currency:'USD',rate:60.0061,rate_type:'compra',observed_at:'2026-11-17T12:00:00Z',source_name:'BCRD',status:'real'}])}));
p=await c.newPage();p.on('pageerror',x=>E.push('app: '+x.message));
await p.goto(BASE_WWW);await p.waitForTimeout(500);await p.evaluate(()=>document.getElementById('splash')?.remove());
ok(await p.evaluate(()=>document.documentElement.classList.contains('native')),'app: detecta Android');
ok(!(await p.evaluate(()=>navigator.serviceWorker&&navigator.serviceWorker.controller)),'app: sin service worker');
// importar el respaldo de la web
await p.click('#wStart');await p.fill('#oName','Tmp');await p.click('#oNext');await p.waitForTimeout(200);
await p.click('#setBtn');const [fc]=await Promise.all([p.waitForEvent('filechooser'),p.click('#aBkI')]);await fc.setFiles(path);await p.waitForTimeout(300);
ok(/Restaurar este respaldo/.test(await p.textContent('.sheet')),'app: pide confirmar antes de restaurar');await p.click('#bkYes');await p.waitForTimeout(1500);
let st=await p.evaluate(()=>JSON.parse(localStorage.getItem('alcancia.v1')));ok(st.name==='Web'&&st.expenses.some(e=>e.amt===777),'app: los datos de la web llegaron completos');
const snaps=await p.evaluate(()=>window.__snaps);const s=snaps[snaps.length-1];
ok(s&&s.v===2&&s.fin&&typeof s.fin.net.d==='number'&&s.fin.flow.exp.d>=777,'widgets: resumen v2 con patrimonio e ingresos/gastos');
ok(s&&s.mkt&&s.mkt.rows[0].inst==='Banco Central'&&s.mkt.rows[0].st==='real','widgets: tasas verificadas para el widget de Mercado');
const raw=JSON.stringify(s);ok(!/777\.00|Supermercado|desc|via|last4|email/.test(raw)&&!('expenses' in s.fin),'widgets: el resumen no incluye movimientos ni datos sensibles');
ok(await p.evaluate(()=>!!window.__prefs['alcancia.v1']),'app: copia también en el almacenamiento nativo');
// deep link y botón atrás
await p.evaluate(()=>window.__L.appUrlOpen({url:'caoba://abrir?seccion=mercado'}));await p.waitForTimeout(300);ok(await p.evaluate(()=>document.querySelector('[data-tab="mercado"]').getAttribute('aria-selected'))==='true','widget abre la sección Mercado');
await p.click('[data-tab="finanzas"]');await p.click('[data-tab="cuentas"]');await p.click('#setBtn');await p.evaluate(()=>window.__L.backButton());ok(!(await p.$('#layer .sheet')),'atrás cierra la ventana');
await p.evaluate(()=>window.__L.backButton());await p.waitForTimeout(200);ok(await p.evaluate(()=>document.querySelector('[data-tab="mercado"]').getAttribute('aria-selected'))==='true','atrás vuelve al Mercado, la pantalla de entrada');
await p.evaluate(()=>window.__L.backButton());ok(await p.evaluate(()=>window.__exit===1),'atrás en el Mercado sale de la app');
// ocultar montos
await p.click('#setBtn');ok(!!(await p.$('#aWh')),'Ajustes: ocultar montos en widgets');await p.check('#aWh');await p.waitForFunction(()=>(window.__snaps||[]).length&&window.__snaps[window.__snaps.length-1].hideAll===true,null,{timeout:8000}).catch(()=>{});
const s2=await p.evaluate(()=>window.__snaps[window.__snaps.length-1]);ok(s2.hideAll===true,'widgets reciben «ocultar montos»');
// exportar en Android comparte un archivo
await p.click('#aBkE');await p.waitForTimeout(200);const sh=await p.evaluate(()=>window.__shared);ok(sh&&/^caoba-respaldo-/.test(sh.name)&&JSON.parse(sh.text).app==='caoba','app: respaldo con la hoja de compartir');
await p.keyboard.press('Escape');
// cerrar sesión / borrar datos → widgets sin datos
await p.click('#setBtn');await p.click('#aEx');await p.waitForTimeout(300);const hb=await (await p.$('#hcHold')).boundingBox();await p.mouse.move(hb.x+20,hb.y+20);await p.mouse.down();await p.waitForTimeout(5600);await p.mouse.up();await p.click('#hcYes');await p.waitForTimeout(1500);const s3=await p.evaluate(()=>window.__snaps[window.__snaps.length-1]);ok(s3.fin===null,'al borrar datos, los widgets quedan sin cifras');
console.log(E.length?'ERRORES:\n'+E.join('\n'):'sin errores de página');await b.close()})();
