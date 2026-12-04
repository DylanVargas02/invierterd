const {OUT,BASE,BASE_WWW}=require('./lib.js');
// Fase 6: alertas de mercado (reglas de la persona, evaluadas con código).
const {chromium}=require('playwright');const {route,D}=require('./mkmock.js');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
(async()=>{const b=await chromium.launch();
for(const [w,h] of [[390,844],[1440,900]]){
const c=await b.newContext({viewport:{width:w,height:h}});await c.addInitScript(()=>{try{if(!sessionStorage.getItem('ini')){sessionStorage.setItem('ini','1');localStorage.clear();localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.0')}}catch(e){}});
let extra=false;
await route(c);
await c.route(/rest\/v1\/mkt_noticias/,r=>{const L=[...D.mkt_noticias];if(extra)L.unshift({id:'bcrd:9999',categoria:'noticia',titulo:'BCRD informa que las remesas crecieron en noviembre',resumen:'Prueba',url:'https://www.bancentral.gov.do/a/d/9999',fecha:'2026-11-28T12:00:00-04:00',temas:['remesas']});const off=+new URL(r.request().url()).searchParams.get('offset')||0;r.fulfill({contentType:'application/json',body:JSON.stringify(L.slice(off,off+1000))})});
const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());
await p.click('#wMkt');await p.waitForTimeout(1800);const tag=`[${w}] `;
ok(/Crear alerta/.test(await p.textContent('#mkAl')),tag+'botón «Crear alerta» visible en Mercado');
// 1. Dólar venta >= 61.00 (último dato 61.1019): se cumple al crearla
await p.click('#mkAl');await p.waitForTimeout(300);
await p.selectOption('#alTipo','dolar');await p.fill('[name="valor"]','61.00');await p.click('#alForm [type="submit"]');await p.waitForTimeout(400);
let sh=await p.textContent('.sheet');ok(/Dólar \(venta\) sube a RD\$61\.00 o más/.test(sh)&&/está en RD\$61\.1019 el 27 nov/.test(sh),tag+'alerta del dólar creada y cumplida con el dato del 27 nov (61.1019)');
// 2. Depósitos a plazo RD$ >= 8.50: Caribe 8.85 %
await p.selectOption('#alTipo','deposito');await p.fill('[name="valor"]','8.50');await p.click('#alForm [type="submit"]');await p.waitForTimeout(400);
sh=await p.textContent('.sheet');ok(/Caribe \(8\.85 %\)/.test(sh),tag+'alerta de depósitos: Caribe paga 8.85 % (SB, oct 2026)');
// 3. Préstamo de consumo RD$ <= 10 %: nadie cumple
await p.selectOption('#alTipo','prestamo');await p.fill('[name="valor"]','10');await p.click('#alForm [type="submit"]');await p.waitForTimeout(400);
sh=await p.textContent('.sheet');ok(/préstamos de consumo en RD\$ a 10\.00 % o menos/.test(sh)&&/Aún no se ha cumplido/.test(sh),tag+'alerta de préstamos sin cumplirse (mínimo 14.57 %)');
// 4. Noticias de remesas: no avisa lo ya publicado
await p.selectOption('#alTipo','noticia');await p.selectOption('[name="tema"]','remesas');await p.click('#alForm [type="submit"]');await p.waitForTimeout(400);
sh=await p.textContent('.sheet');ok((sh.match(/Aún no se ha cumplido/g)||[]).length===2,tag+'alerta de noticias no avisa noticias anteriores');
await p.keyboard.press('Escape');await p.waitForTimeout(200);
// 5. Llega una noticia nueva de remesas: aviso, punto en la pestaña y mensaje
extra=true;await p.evaluate(()=>{localStorage.removeItem('alcancia.v1.mkt')});await p.reload();await p.waitForTimeout(2200);
const dot=await p.$('[data-tab="mercado"] .tab-dot');const bell=await p.textContent('#mkAl').catch(()=>'');
ok(dot&&/1/.test(bell),tag+'noticia nueva: punto en la pestaña Mercado y contador en Alertas');
await p.click('#mkAl');await p.waitForTimeout(300);sh=await p.textContent('.sheet');
ok(/Noticia nueva: «BCRD informa que las remesas crecieron en noviembre»/.test(sh),tag+'la alerta muestra la noticia nueva');
await p.keyboard.press('Escape');await p.waitForTimeout(200);
ok(!(await p.$('[data-tab="mercado"] .tab-dot')),tag+'al abrir las alertas se marcan como vistas');
// 6. Persisten y se pueden borrar
const n=await p.evaluate(()=>JSON.parse(localStorage.getItem('alcancia.v1')).alertasMk.length);ok(n===4,tag+'las 4 alertas quedan guardadas con los datos');
await p.click('#mkAl');await p.waitForTimeout(300);await p.click('[data-ald]');await p.waitForTimeout(300);
ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('alcancia.v1')).alertasMk.length)===3,tag+'borrar una alerta');
if(w===390)await p.screenshot({path:OUT+'/mk6_alertas_m.png'});
await p.keyboard.press('Escape');
const ov=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);ok(!ov,tag+'sin desbordamiento horizontal');
ok(!E.length,tag+'sin errores de JavaScript '+E.join(' | '));
await c.close()}
await b.close()})();
