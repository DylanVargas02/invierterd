const {OUT,BASE,sinAviso}=require('./lib.js');
// Auditoría de diseño (sección 6): 5 anchos × claro/oscuro × 5 identidades, en Resumen, Mercado (Historias y noticias) y Tasas.
// Revisa que nada se desborde a lo ancho, que no haya errores y que el texto de Mercado mida 12 px o más. Guarda capturas para la hoja.
const {chromium}=require('playwright');const {route}=require('./mkmock.js');const fs=require('fs');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
const SKINS=['azul','pastel','oscuro','natural','editorial'],ANCHOS=[320,390,768,1024,1440];
const DIR=OUT+'/auditoria';fs.mkdirSync(DIR,{recursive:true});
(async()=>{const b=await chromium.launch();
for(const skin of SKINS)for(const theme of ['light','dark']){const mal=[];
  for(const w of ANCHOS){
    const c=await b.newContext({viewport:{width:w,height:w<700?844:900},colorScheme:theme});await sinAviso(c);
    await c.addInitScript(()=>{try{localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.4')}catch(e){}});
    await route(c);const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
    await p.goto(BASE);await p.waitForTimeout(300);await p.evaluate(()=>document.getElementById('splash')?.remove());
    await p.click('#wDemo');await p.waitForTimeout(200);
    await p.evaluate(([skin,theme])=>{const S=JSON.parse(localStorage.getItem('alcancia.v1'));S.skin=skin;S.theme=theme;S.onbDismissed=true;localStorage.setItem('alcancia.v1',JSON.stringify(S));sessionStorage.setItem('alcancia.v1.ses','1');localStorage.setItem('alcancia.v1.view','resumen')},[skin,theme]);
    await p.reload();await p.waitForTimeout(500);await p.evaluate(()=>{document.getElementById('splash')?.remove();document.getElementById('tour')?.remove();document.documentElement.classList.remove('tour-open')});
    const ancho=async v=>{if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))mal.push(w+' '+v)};
    await ancho('resumen');const tag=`${skin}/${theme}/${w}`;
    if(w===390||w===1440)await p.screenshot({path:`${DIR}/${skin}_${theme}_${w}_resumen.png`});
    await p.click('[data-tab="mercado"]').catch(()=>p.evaluate(()=>{setView('mercado');render()}));await p.waitForSelector('.pt-cinta',{timeout:8000});await ancho('portada');await p.click('[data-mks="moneda"]');await p.waitForTimeout(300);await ancho('mercado');
    if(w===390||w===1440)await p.screenshot({path:`${DIR}/${skin}_${theme}_${w}_mercado.png`});
    await p.click('[data-mks="inversion"]');await p.waitForTimeout(300);await ancho('tasas');
    const chico=await p.evaluate(()=>[...document.querySelectorAll('.mk2 *')].filter(e=>e.offsetParent&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())&&parseFloat(getComputedStyle(e).fontSize)<12).length);
    if(chico)mal.push(w+' tasas: '+chico+' textos de menos de 12 px');
    if(w===390||w===1440)await p.screenshot({path:`${DIR}/${skin}_${theme}_${w}_tasas.png`});
    await p.click('[data-mks="noticias"]');await p.waitForTimeout(300);await ancho('noticias');
    if(E.length)mal.push(w+' errores: '+E.join(' | '));
    await c.close()}
  ok(!mal.length,`${skin} · ${theme === 'dark' ? 'oscuro' : 'claro'}: 5 anchos sin desbordes ni errores en Resumen, Mercado, Tasas y Noticias ${mal.join('; ')}`)}
await b.close()})();
