const {OUT,BASE,BASE_WWW}=require('./lib.js');
// Fase 4: noticias del BCRD y tasas por entidad de la SB.
// Referencia independiente: SIMBAD publica en su portada 18.22 % para préstamos de consumo en pesos (oct 2026).
const {chromium}=require('playwright');const {route,D}=require('./mkmock.js');
const X=require('./esperado4.json');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
(async()=>{const b=await chromium.launch();
for(const [w,h] of [[390,844],[1440,900]]){
const c=await b.newContext({viewport:{width:w,height:h}});await c.addInitScript(()=>{try{localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.0');localStorage.removeItem('alcancia.v1.mkt');localStorage.removeItem('alcancia.v1.mk2')}catch(e){}});
await route(c);const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());
await p.click('#wMkt');await p.waitForTimeout(1800);const tag=`[${w}] `;
// Noticias
await p.click('[data-mks="noticias"]');await p.waitForTimeout(300);let t=await p.textContent('#view');
ok(/creció 5\.4 % interanual en octubre 2026/.test(t),tag+'noticias: la del IMAE de octubre (25 nov 2026) aparece');
ok((await p.$$('.nw-card')).length===30&&(await p.$$('.nw-dest')).length===1&&/Ver más noticias \(\d+\)/.test(t),tag+'30 noticias (1 destacada) y botón «Ver más»');
ok(!(await p.$$eval('.nw-card',e=>e.some(x=>/El Banco Central de la República Dominicana \(BCRD\) informa/.test(x.textContent)))),tag+'la lista no muestra el resumen');
await p.click('.nw-card >> text=/creció 5\\.4 %/');await p.waitForTimeout(300);
const shN=await p.textContent('.sheet'),first=await p.$eval('.sheet a.btn',a=>a.href);
ok(/25 nov/.test(shN)&&/indicador mensual de actividad económica/.test(shN)&&/^https:\/\/www\.bancentral\.gov\.do\/a\/d\/\d+/.test(first),tag+'el detalle trae fecha, resumen y enlace al BCRD: '+first);
await p.keyboard.press('Escape');await p.waitForTimeout(200);
await p.click('[data-mknt="remesas"]');await p.waitForTimeout(300);t=await p.textContent('#view');
const rem=D.mkt_noticias.filter(n=>(n.temas||[]).includes('remesas')).length;
ok((await p.$$('.nw-card')).length===Math.min(30,rem)&&/remesas/i.test(t),tag+`filtro «Remesas»: ${rem} noticias`);
await p.click('[data-mknt="tasa_politica"]');await p.waitForTimeout(300);t=await p.textContent('#view');
ok(/BCRD · comunicado/.test(t),tag+'filtro «Política monetaria» incluye los comunicados');
if(w===1440)await p.screenshot({path:OUT+'/mk4_noticias_d.png',fullPage:true});else await p.screenshot({path:OUT+'/mk4_noticias_m.png'});
// Tasas por entidad
await p.click('[data-mks="inversion"]');await p.waitForTimeout(200);await p.click('[data-mkinv="entidades"]');await p.waitForTimeout(300);t=await p.textContent('#view');
ok(t.includes(X.prom.toFixed(2)+' %')&&X.prom===18.22,tag+`consumo RD$: promedio del sistema ${X.prom} % (SIMBAD publica 18.22 %)`);
const rows=await p.$$eval('.mk2-list:not(details .mk2-list) [data-mkent]',e=>e.map(x=>x.textContent.replace(/\s+/g,' ')));
ok(rows.length===X.main&&rows[0].includes(X.primero)&&rows[0].includes(X.primera_tasa.toFixed(2)+' %')&&rows.at(-1).includes(X.ult),tag+`ranking de la más baja a la más alta: ${X.main} entidades, 1.ª ${X.primero} ${X.primera_tasa} %`);
ok(/con menos del 1 % del monto/.test(t)&&/no es la tasa que ofrecen hoy|a cada persona le ofrecen/.test(t),tag+'entidades pequeñas aparte y aclaración del promedio');
await p.click('[data-mkep="plazo"]');await p.waitForTimeout(300);t=await p.textContent('#view');
const pr=await p.$$eval('.mk2-list:not(details .mk2-list) [data-mkent]',e=>e.map(x=>x.textContent.replace(/\s+/g,' ')));
ok(pr[0].includes(X.p_primero)&&pr[0].includes(X.p_tasa.toFixed(2)+' %')&&t.includes(X.p_prom.toFixed(2)+' %')&&/no es la tasa que ofrecen hoy/.test(t),tag+`depósitos a plazo RD$: de la más alta a la más baja (1.ª ${X.p_primero} ${X.p_tasa} %, sistema ${X.p_prom} %)`);
await p.click('[data-mkem="USD"]');await p.waitForTimeout(300);t=await p.textContent('#view');ok(/US\$|dólar/i.test(t)&&(await p.$$('[data-mkent]')).length>0,tag+'depósitos a plazo en US$');
await p.click('[data-mkem="DOP"]');await p.click('[data-mkep="consumo"]');await p.waitForTimeout(300);
await p.click('.mk2-list [data-mkent]');await p.waitForTimeout(900);const sh=await p.textContent('.sheet');
ok(sh.includes(X.primero)&&/puesto 1 de/.test(sh)&&/por debajo del promedio del sistema/.test(sh)&&await p.$('#mkEn path'),tag+'ficha de la entidad: puesto, comparación con el sistema y gráfico');
if(w===390)await p.screenshot({path:OUT+'/mk4_ficha_m.png'});
await p.keyboard.press('Escape');await p.waitForTimeout(200);
if(w===1440)await p.screenshot({path:OUT+'/mk4_ent_d.png',fullPage:true});else await p.screenshot({path:OUT+'/mk4_ent_m.png',fullPage:true});
const ov=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);ok(!ov,tag+'sin desbordamiento horizontal');
ok(!E.length,tag+'sin errores de JavaScript '+E.join(' | '));
await c.close()}
await b.close()})();
