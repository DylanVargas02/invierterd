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
ok(await p.$('[data-mkinv="banca"][aria-pressed="true"]'),tag+'Tasas e inversiones abre en «Tasas de la banca»');
await p.click('[data-mkinv="abiertos"]');await p.waitForTimeout(300);let t=await p.textContent('#view');
const rows=await p.$$eval('[data-mkfab]',e=>e.map(x=>x.textContent.replace(/\s+/g,' ')));
ok(rows.length===17&&rows[0].includes('Fondo Abierto Dinámico Excel')&&rows[0].includes('9.77 %'),tag+'fondos abiertos RD$: 17, primero Dinámico Excel 9.77 % en el último año (PDF ADOSAFI sep 2026)');
ok(/Renta Fija Liquidez Popular/.test(t)&&/ADOSAFI, boletín de sept?\.? 2026/.test(t)&&/Fuente privada/.test(t),tag+'fuente ADOSAFI identificada como privada');
await p.click('[data-mkfas="r30"]');await p.waitForTimeout(200);
const r30=await p.$$eval('[data-mkfab]',e=>e.map(x=>x.textContent.replace(/\s+/g,' ')));
ok(r30[0].includes('Reservas Larimar')&&r30[0].includes('11.59 %'),tag+'por 30 días: Reservas Larimar 11.59 %');
await p.click('[data-mkfa="USD"]');await p.waitForTimeout(200);ok((await p.$$('[data-mkfab]')).length===8,tag+'fondos abiertos US$: 8');
await p.click('[data-mkfab]');await p.waitForTimeout(800);ok(/Fondo abierto · dólares/.test(await p.textContent('.sheet')),tag+'ficha de fondo abierto');
await p.keyboard.press('Escape');await p.waitForTimeout(200);
await p.click('[data-mkinv="fondos"]');await p.waitForTimeout(300);t=await p.textContent('#view');
ok(!/Fondo Abierto Dinámico Excel/.test(t),tag+'«Fondos cerrados» (SIMV) no mezcla los fondos de ADOSAFI');
await p.click('[data-mkinv="pensiones"]');await p.waitForTimeout(300);t=await p.textContent('#view');
const afp=await p.$$eval('.mk2-list:not(details .mk2-list) [data-mkpen]',e=>e.map(x=>x.textContent.replace(/\s+/g,' ')));
ok(/6\.42 %/.test(t)&&/oct\.? 2026/.test(t),tag+'pensiones: promedio del sistema 6.42 % (SIPEN, oct 2026)');
ok(afp.length===6&&afp[0].includes('AFP Reservas')&&afp[0].includes('7.10 %')&&afp.some(x=>x.includes('AFP Popular')&&x.includes('5.49 %')),tag+'AFP ordenadas: Reservas 7.10 % primero; Popular 5.49 %');
ok(/\+1\.21 %/.test(t)&&/inflación interanual de 5\.14 %/.test(t),tag+'rentabilidad sobre la inflación: (1.064173/1.051431 − 1) = +1.21 %');
ok(/INABIMA/.test(t)&&/Otros fondos de pensiones/.test(t),tag+'fondos de reparto aparte');
await p.click('[data-mkpen]');await p.waitForTimeout(500);ok(/por encima del promedio del sistema/.test(await p.textContent('.sheet'))&&await p.$('#mkPn path'),tag+'ficha de AFP con gráfico');
if(w===390)await p.screenshot({path:OUT+'/mk5_afp_m.png'});
await p.keyboard.press('Escape');await p.waitForTimeout(200);
if(w===1440)await p.screenshot({path:OUT+'/mk5_pen_d.png',fullPage:true});else await p.screenshot({path:OUT+'/mk5_pen_m.png',fullPage:true});
const ov=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);ok(!ov,tag+'sin desbordamiento horizontal');
ok(!E.length,tag+'sin errores de JavaScript '+E.join(' | '));
await c.close()}
await b.close()})();
