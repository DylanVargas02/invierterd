const {OUT,BASE,BASE_WWW}=require('./lib.js');
// Fase 5: fondos abiertos (boletín ADOSAFI sep 2026) y pensiones (SIPEN oct 2026). Valores esperados tomados a mano del PDF y del Excel oficiales.
const {chromium}=require('playwright');const {route}=require('./mkmock.js');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
(async()=>{const b=await chromium.launch();
for(const [w,h] of [[390,844],[1440,900]]){
const c=await b.newContext({viewport:{width:w,height:h}});await c.addInitScript(()=>{try{localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.0');localStorage.removeItem('alcancia.v1.mkt');localStorage.removeItem('alcancia.v1.mk2')}catch(e){}});
await route(c);const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());
await p.click('#wMkt');await p.waitForTimeout(1800);const tag=`[${w}] `;
await p.click('[data-mks="inversion"]');await p.waitForTimeout(200);
ok(await p.$('[data-tz="dep"][aria-pressed="true"]'),tag+'Tasas e inversiones abre en «Certificados y depósitos»');
const todas=()=>p.$$eval(w<900?'.tz-row':'tr[data-tzo]',e=>e.map(x=>x.textContent.replace(/\s+/g,' ')));
await p.click('[data-tz="fondos"]');await p.waitForTimeout(300);let t=await p.textContent('#view');
const ab=(await todas()).filter(x=>/fondo abierto/.test(x));
ok(ab.length===17&&ab[0].includes('Fondo Abierto Dinámico Excel')&&ab[0].includes('9.77 %'),tag+'fondos abiertos RD$: 17, primero Dinámico Excel 9.77 % en el último año (PDF ADOSAFI sep 2026)');
ok(/Renta Fija Liquidez Popular/.test(t)&&/ADOSAFI, boletín mensual/.test(t)&&/fuente privada/.test(t)&&/sept?\.? 2026/.test(t),tag+'fuente ADOSAFI identificada como privada, con el mes del boletín');
ok(/sin un año de historia/.test(t)&&/no se compara con el de un año/.test(t),tag+'los fondos con solo 30 días van aparte');
await p.locator('[data-tzmon="USD"]:visible').first().click();await p.waitForTimeout(300);ok((await todas()).filter(x=>/fondo abierto/.test(x)).length===8,tag+'fondos abiertos US$: 8');
await p.locator('[data-tzo]:visible',{hasText:'fondo abierto'}).first().click();await p.waitForTimeout(800);ok(/Fondo abierto · dólares/.test(await p.textContent('.sheet')),tag+'ficha de fondo abierto');
await p.keyboard.press('Escape');await p.waitForTimeout(200);await p.locator('[data-tzmon="DOP"]:visible').first().click();await p.waitForTimeout(200);
ok(!/Fondo Abierto Dinámico Excel/.test(await p.textContent('.tz-ctx')),tag+'«Valor cuota» (SIMV) no mezcla los fondos de ADOSAFI');
await p.click('[data-tz="pen"]');await p.waitForTimeout(300);t=await p.textContent('#view');
const afp=await todas();
ok(/6\.42 %/.test(t)&&/oct\.? 2026/.test(t),tag+'pensiones: promedio del sistema 6.42 % (SIPEN, oct 2026)');
ok(afp.length===6&&afp[0].includes('AFP Reservas')&&afp[0].includes('7.10 %')&&afp.some(x=>x.includes('AFP Popular')&&x.includes('5.49 %')),tag+'AFP ordenadas: Reservas 7.10 % primero; Popular 5.49 %');
ok(/\+1\.21 %/.test(t)&&/inflación interanual de 5\.14 %/.test(t),tag+'rentabilidad sobre la inflación: (1.064173/1.051431 − 1) = +1.21 %');
ok(/INABIMA/.test(t)&&/Otros fondos de pensiones/.test(t),tag+'fondos de reparto aparte');
await p.locator('[data-tzo]:visible',{hasText:'AFP Reservas'}).first().click();await p.waitForTimeout(500);ok(/por encima del promedio del sistema/.test(await p.textContent('.sheet'))&&await p.$('#mkPn path'),tag+'ficha de AFP con gráfico');
if(w===390)await p.screenshot({path:OUT+'/mk5_afp_m.png'});
await p.keyboard.press('Escape');await p.waitForTimeout(200);
if(w===1440)await p.screenshot({path:OUT+'/mk5_pen_d.png',fullPage:true});else await p.screenshot({path:OUT+'/mk5_pen_m.png',fullPage:true});
const ov=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);ok(!ov,tag+'sin desbordamiento horizontal');
ok(!E.length,tag+'sin errores de JavaScript '+E.join(' | '));
await c.close()}
await b.close()})();
