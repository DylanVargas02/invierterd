const {OUT,BASE}=require('./lib.js');
// Sección 3: noticias en tarjetas con imagen o portada generada, y fila de «Historias» con lo de las últimas 24 horas.
// El reloj del navegador se fija 3 horas después de la noticia más reciente de la muestra (2 dic 2026, 18:17 UTC).
const {chromium}=require('playwright');const {route,D}=require('./mkmock.js');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
const AHORA=new Date('2026-12-02T21:17:00Z');
const SALUD={bcrd_tipo_cambio:{ultima_novedad:'2026-12-02T16:05:00Z'},bcrd_notas:{ultima_novedad:'2026-12-02T12:00:00Z'},sb_simbad:{ultima_novedad:'2026-12-02T14:00:00Z'},bcrd_tpm:{ultima_novedad:'2026-11-30T12:00:00Z'}};
const init=()=>{try{localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.4');localStorage.removeItem('alcancia.v1.mkt')}catch(e){}};
async function abrir(b,o){
  const c=await b.newContext({viewport:{width:o.w,height:o.h||844},reducedMotion:o.rm?'reduce':'no-preference',colorScheme:o.dark?'dark':'light'});
  await c.addInitScript(init);await route(c,o.salud===undefined?SALUD:o.salud);if(o.sinFotos)await c.route(/bcrdgdcprod/,r=>r.fulfill({status:404,body:''}));
  const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
  if(o.reloj!==false)await p.clock.setFixedTime(AHORA);
  await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());
  await p.click('#wMkt');await p.waitForSelector('.pt-cinta',{timeout:8000});await p.click('[data-mks="moneda"]');await p.waitForTimeout(200);await p.waitForTimeout(300);
  return {c,p,E};
}
const pos=p=>p.$eval('.hv',e=>e.querySelector('.hv-top b').textContent+' '+e.querySelector('.hv-pos').textContent).catch(()=>null);
(async()=>{const b=await chromium.launch();
// ---------- Celular ----------
{const {c,p,E}=await abrir(b,{w:390});const tag='[390] ';
  const L=await p.$$eval('.hist-row .hist-b',e=>e.map(x=>x.querySelector('.hist-l').textContent));
  ok(['Noticias','Dólar','Notas','Tasas'].every(x=>L.includes(x))&&!L.includes('TPM'),tag+'Historias de las últimas 24 h: '+L.join(', ')+' (la TPM no cambió)');
  ok(await p.isVisible('.hist-row')&&!(await p.isVisible('.hist-strip')),tag+'en el celular se ve la fila de círculos, no la tira');
  const nN=D.mkt_noticias.filter(n=>AHORA-new Date(n.fecha)<864e5).length;
  ok((await p.getAttribute('.hist-b:has-text("Noticias")','aria-label'))===`Noticias: ${nN} nuevas, sin ver`&&/\d+\.\d{2}/.test(await p.textContent('.hist-b:has-text("Dólar") .hist-p')),tag+`círculos con lo nuevo: Noticias «${nN} nuevas, sin ver» y el valor del dólar`);
  await p.screenshot({path:OUT+'/mk8_historias_m.png'});
  // Visor
  await p.click('.hist-b:has-text("Noticias")');await p.waitForSelector('.hv');
  ok((await p.getAttribute('.hv','role'))==='dialog'&&(await p.$$('.hv-bars span')).length===nN,tag+`visor a pantalla completa con ${nN} barras de progreso`);
  const t=await p.textContent('.hv');ok(/Fuente: Banco Central/.test(t)&&/hace \d+ h/.test(t)&&await p.isVisible('.hv-det'),tag+'cada historia dice fuente, hora y tiene «Ver detalle»');
  await p.screenshot({path:OUT+'/mk8_visor_m.png'});
  ok((await pos(p))==='Noticias 1 de 2',tag+'empieza en la primera');
  await p.waitForTimeout(5600);ok((await pos(p))==='Noticias 2 de 2',tag+'avanza sola a los 5 segundos');
  await p.click('.hv-prev');await p.waitForTimeout(150);ok((await pos(p))==='Noticias 1 de 2',tag+'tocar a la izquierda vuelve');
  // Mantener presionado pausa
  const bx=await p.$eval('.hv-next',e=>{const r=e.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}});
  await p.mouse.move(bx.x,bx.y);await p.mouse.down();await p.waitForTimeout(6000);const pp=await pos(p);await p.mouse.up();await p.waitForTimeout(100);
  ok(pp==='Noticias 1 de 2'&&(await pos(p))==='Noticias 1 de 2',tag+'mantener presionado pausa y al soltar no salta');
  await p.click('.hv-next');await p.waitForTimeout(150);ok((await pos(p))==='Noticias 2 de 2',tag+'tocar a la derecha avanza');
  await p.keyboard.press('ArrowRight');await p.waitForTimeout(150);const sig=await pos(p);ok(/1 de/.test(sig)&&!/Noticias/.test(sig),tag+'flecha derecha pasa a la siguiente historia: '+sig);
  await p.keyboard.press('ArrowLeft');await p.waitForTimeout(150);ok((await pos(p))==='Noticias 2 de 2',tag+'flecha izquierda vuelve');
  await p.keyboard.press('Escape');await p.waitForTimeout(250);
  ok(!(await p.$('.hv'))&&await p.$eval('.hist-b:has-text("Noticias")',e=>e.classList.contains('visto')),tag+'Esc cierra y el círculo queda como visto');
  ok(await p.$eval('.hist-row .hist-b',e=>!e.classList.contains('visto')),tag+'las historias sin ver van primero');
  // Deslizar hacia abajo cierra
  await p.click('.hist-b:has-text("Dólar")');await p.waitForSelector('.hv');
  const td=await p.textContent('.hv');await p.screenshot({path:OUT+'/mk8_visor_dolar_m.png'});
  ok(/Compra · RD\$\s*\d+\.\d{4}/.test(td)&&/Venta · RD\$\s*\d+\.\d{4}/.test(td)&&/Banco Central · tasa del/.test(td)&&await p.$('.hv-spk polyline'),tag+'historia del dólar: compra, venta, variación, tendencia y fuente');
  await p.evaluate(()=>{const el=document.querySelector('.hv'),T=y=>new Touch({identifier:1,target:el,clientX:200,clientY:y});
    el.dispatchEvent(new TouchEvent('touchstart',{touches:[T(200)],changedTouches:[T(200)],bubbles:true}));el.dispatchEvent(new TouchEvent('touchend',{touches:[],changedTouches:[T(420)],bubbles:true}))});
  await p.waitForTimeout(200);ok(!(await p.$('.hv')),tag+'deslizar hacia abajo cierra');
  // Ver detalle
  await p.click('.hist-b:has-text("Tasas")');await p.waitForSelector('.hv');await p.click('.hv-det');await p.waitForTimeout(400);
  ok(await p.$('[data-tz="prest"][aria-pressed="true"],[data-tz="dep"][aria-pressed="true"],[data-tz="ahorro"][aria-pressed="true"]')&&await p.$('.tz-row'),tag+'«Ver detalle» de una tasa abre el producto en Tasas e inversiones');
  // Lo visto se guarda en el teléfono
  await p.reload();await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());await p.waitForSelector('.hist-row',{timeout:8000});
  ok(await p.$eval('.hist-b:has-text("Noticias")',e=>e.classList.contains('visto')),tag+'al volver a abrir, lo visto sigue marcado');
  // Tarjetas de noticias
  await p.click('[data-mks="noticias"]');await p.waitForTimeout(300);
  const im=await p.$eval('.nw-dest img',i=>({alt:i.alt,l:i.loading,w:i.width,h:i.height,r:getComputedStyle(i.parentNode).aspectRatio}));
  ok(im.alt.length>3&&im.l==='lazy'&&im.r.replace(/\s/g,'')==='16/9',tag+`destacada con foto del BCRD 16:9, carga diferida y texto alternativo («${im.alt.slice(0,40)}»)`);
  const sinImg=[...D.mkt_noticias].sort((a,b)=>a.fecha<b.fecha?1:-1).slice(0,30).filter(n=>!n.imagen).length;
  ok((await p.$$('.nw-card .nw-cover')).length===sinImg&&(await p.$$eval('.nw-card .nw-cover',e=>e.every(x=>x.getAttribute('aria-hidden')==='true'))),tag+`${sinImg} noticias sin foto llevan portada de color (decorativa)`);
  const cl=await p.$$eval('.nw-t',e=>e.every(x=>getComputedStyle(x).webkitLineClamp==='2'||x.closest('.nw-dest')));
  ok(cl&&(await p.$$eval('.nw-meta',e=>e.every(x=>/^BCRD( · comunicado)? · (hace|ayer|\d)/.test(x.textContent)))),tag+'títulos en 2 líneas como máximo; fuente y hace cuánto');
  const t0=await p.$eval('.nw-dest .nw-meta',e=>e.textContent);ok(/hace 2 h/.test(t0),tag+'la más reciente dice «'+t0+'»');
  await p.screenshot({path:OUT+'/mk8_noticias_m.png'});
  ok(!(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth)),tag+'sin desbordamiento horizontal');
  ok(!E.length,tag+'sin errores de JavaScript '+E.join(' | '));await c.close()}
// ---------- Movimiento reducido: no avanza sola ----------
{const {c,p}=await abrir(b,{w:390,rm:true,sinFotos:true});await p.click('.hist-b:has-text("Noticias")');await p.waitForSelector('.hv');await p.waitForTimeout(5600);
  ok((await pos(p))==='Noticias 1 de 2'&&/Reanudar/.test(await p.getAttribute('.hv-pp','aria-label')),'[reduce] con «reducir movimiento» no avanza sola y se puede reanudar');
  await p.keyboard.press('Escape');await p.click('[data-mks="noticias"]');await p.waitForTimeout(800);
  ok(await p.$$eval('.nw-img',e=>e.length>0&&e.slice(0,3).every(x=>x.classList.contains('err')&&!x.querySelector('img'))),'[reduce] si la foto no carga se ve la portada de color');await c.close()}
// ---------- Pantalla de 320 px, modo oscuro ----------
{const {c,p,E}=await abrir(b,{w:320,h:640,dark:true});
  ok(!(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth))&&await p.$eval('.hist-l',e=>e.scrollWidth<=e.clientWidth+1),'[320 oscuro] sin desbordamiento; etiquetas completas');
  await p.screenshot({path:OUT+'/mk8_historias_320d.png'});await p.click('[data-mks="noticias"]');await p.waitForTimeout(300);await p.screenshot({path:OUT+'/mk8_noticias_320d.png'});
  ok(!E.length,'[320 oscuro] sin errores de JavaScript');await c.close()}
// ---------- Escritorio: la misma información en una tira ----------
{const {c,p,E}=await abrir(b,{w:1440,h:900});
  ok(!(await p.isVisible('.hist-row'))&&await p.isVisible('.hist-strip')&&(await p.$$('.hist-card')).length===4,'[1440] en escritorio se ve una tira horizontal con 4 novedades');
  await p.screenshot({path:OUT+'/mk8_historias_d.png'});await p.click('[data-mks="noticias"]');await p.waitForTimeout(400);await p.screenshot({path:OUT+'/mk8_noticias_d.png',fullPage:true});
  ok(!E.length,'[1440] sin errores de JavaScript');await c.close()}
// ---------- Sin novedades en 24 h: no hay fila ----------
{const {c,p}=await abrir(b,{w:390,salud:null,reloj:false});ok(!(await p.$('.hist')),'[sin novedades] la fila se oculta si no hay nada nuevo en 24 h');await c.close()}
await b.close()})();
