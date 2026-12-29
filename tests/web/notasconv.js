// Próxima subasta de Notas: convocatoria del BCRD (mercado/datos/notas_convocatoria.json) en Tasas → Notas y en Historias.
const {BASE}=require('./lib.js');
const {chromium}=require('playwright');const {route}=require('./mkmock.js');
const fs=require('fs'),path=require('path');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
// Copia fija de la convocatoria del 9 dic 2026 (el archivo publicado lo reescribe el actualizador con cada subasta)
const CONV=JSON.parse(fs.readFileSync(path.join(__dirname,'datos','notas_convocatoria_9dic.json'),'utf8'));
if(CONV.fecha_subasta!=='2026-12-09')throw new Error('Esta prueba usa la convocatoria del 9 dic 2026');
const init=()=>{try{localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.4');localStorage.removeItem('alcancia.v1.mkt')}catch(e){}};
async function abrir(b,w,ahora,conv){
  const c=await b.newContext({viewport:{width:w,height:844},serviceWorkers:'block'});await c.addInitScript(init);await route(c,{});
  await c.route(/raw\.githubusercontent\.com\/.*notas_convocatoria\.json/,r=>r.fulfill(conv?{contentType:'application/json',body:JSON.stringify(conv)}:{status:404,body:'{}'}));
  const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));await p.clock.setFixedTime(new Date(ahora));
  await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());
  await p.click('#wMkt');await p.waitForSelector('.pt-cinta',{timeout:8000});await p.click('[data-mks="moneda"]');await p.waitForTimeout(200);await p.waitForTimeout(300);
  return {c,p,E};
}
const aNotas=async p=>{await p.click('[data-mks="inversion"]');await p.waitForTimeout(300);await p.click('[data-tz="notas"]');await p.waitForTimeout(300)};
(async()=>{const b=await chromium.launch();
for(const w of [390,320,1280]){const tag=`[${w}] `;const {c,p,E}=await abrir(b,w,'2026-12-04T20:00:00Z',CONV);
  if(w===390){const L=await p.$$eval('.hist-b',e=>e.map(x=>x.querySelector('.hist-l').textContent));
    ok(L.includes('Subasta'),tag+'Historias: «Subasta» con la convocatoria nueva ('+L.join(', ')+')');
    await p.click('.hist-b:has-text("Subasta")');await p.waitForSelector('.hv');const t=await p.textContent('.hv');
    ok(/Próxima subasta de Notas/.test(t)&&/10\.50 % cupón/.test(t)&&/DO1002262520 · nueva/.test(t)&&/puesto de bolsa/.test(t),tag+'la historia lista las 4 Notas con su cupón y marca la nueva');
    await p.keyboard.press('Escape');await p.waitForTimeout(300)}
  await aNotas(p);
  const nc=await p.$('.nc');ok(!!nc,tag+'Tasas → Notas muestra «Próxima subasta»');
  const txt=await p.textContent('.nc');
  ok(/Miércoles 9 dic de 2026/.test(txt)&&/RD\$10,000 millones en 4 Notas/.test(txt)&&/mínimo RD\$1,000,000/.test(txt)&&/liquidación el 11 dic de 2026/.test(txt),tag+'fecha, monto total, mínimo y liquidación');
  const fil=await p.$$eval('.nc-l li',e=>e.map(x=>x.textContent.replace(/\s+/g,' ').trim()));
  ok(fil.length===4&&/10\.00 %/.test(fil[0])&&/9\.25 %/.test(fil[1])&&/9\.50 %/.test(fil[2])&&/10\.50 %/.test(fil[3]),tag+'cupones 10.00, 9.25, 9.50 y 10.50 %');
  ok(/Nueva/.test(fil[3])&&/sin subastas/.test(fil[3])&&!/Nueva/.test(fil[0]),tag+'la Nota a 5 años (DO1002262520) sale como nueva y sin rendimiento previo');
  ok(/le quedan 1\.3 años/.test(fil[0])&&/le quedan 5 años/.test(fil[3]),tag+'plazo que le queda a cada Nota');
  const sale=await p.$$eval('.nc, .nc *',e=>e.filter(x=>x.scrollWidth>x.clientWidth+1&&getComputedStyle(x).overflow!=='visible').length+(document.documentElement.scrollWidth>innerWidth?1:0));
  ok(sale===0,tag+'nada se sale de la tarjeta ni de la pantalla');
  ok(!E.length,tag+'sin errores: '+E.join(' | '));await c.close()}
// Después del día de la subasta, la tarjeta y la historia desaparecen
{const {c,p}=await abrir(b,390,'2026-12-10T15:00:00Z',CONV);
  ok(!(await p.$$eval('.hist-b .hist-l',e=>e.map(x=>x.textContent))).includes('Subasta'),'[390] pasada la subasta, no hay historia');
  await aNotas(p);ok(!(await p.$('.nc')),'[390] pasada la subasta, no hay tarjeta');await c.close()}
// Sin convocatoria: nada
{const {c,p}=await abrir(b,390,'2026-12-04T20:00:00Z',null);await aNotas(p);ok(!(await p.$('.nc')),'[390] sin convocatoria publicada, no aparece la tarjeta');await c.close()}
await b.close()})();
