const {OUT,BASE}=require('./lib.js');
// Objetivo del 29 dic 2026: el Mercado es la entrada de la app. Los módulos de finanzas personales y sus datos no cambian.
const {chromium}=require('playwright');const {route}=require('./mkmock.js');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
const ESTADO={example:false,ver:4,onboarded:true,name:'Ana',base:'DOP',profile:{},savings:[{id:'s1',name:'Cuenta principal',entity:'Banco Popular',type:'Cuenta de ahorro',cur:'DOP',principal:42500,rate:0,start:Date.now()-9e8,months:1,open:true,liquid:true}],
  loans:[],cards:[],expenses:[{id:'e1',desc:'Supermercado',cat:'comida',amt:1500,cur:'DOP',date:Date.now()-1e6,via:''}],incomes:[],catBudget:{comida:9000},recurring:[],goals:[],alertasMk:[]};
async function abrir(b,w,{estado,vista,dark}={}){
  const c=await b.newContext({viewport:{width:w,height:844},colorScheme:dark?'dark':'light'});
  await c.addInitScript(([E,v])=>{try{if(sessionStorage.getItem('i'))return;sessionStorage.setItem('i','1');localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.4');
    if(E)localStorage.setItem('alcancia.v1',JSON.stringify(E));if(v)localStorage.setItem('alcancia.v1.view',v)}catch(e){}},[estado||null,vista||null]);
  await route(c);const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
  await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());return {c,p,E};
}
const activa=p=>p.$eval('#tabs [aria-selected="true"]',e=>e.dataset.tab);
(async()=>{const b=await chromium.launch();
for(const [w,dark] of [[320,0],[390,1],[1440,0]]){const tag=`[${w}] `;
  // Persona nueva
  {const {c,p,E}=await abrir(b,w,{dark});
    ok(!(await p.evaluate(()=>{const o=document.querySelector('.onb');return o.scrollWidth>o.clientWidth+1})),tag+'bienvenida sin desborde horizontal');
    await p.screenshot({path:`${OUT}/enf_bienvenida_${w}.png`});
    await p.click('#wMkt');await p.waitForSelector('.pt-cinta',{timeout:8000});
    ok(await activa(p)==='mercado'&&!(await p.$('.onb')),tag+'«Ver el mercado» abre el Mercado sin pedir nombre ni cuenta');
    ok(/publicados por sus fuentes/.test(await p.textContent('#notice')),tag+'el aviso distingue los datos publicados de las cifras de ejemplo');
    await p.screenshot({path:`${OUT}/enf_mercado_${w}.png`});
    const T=await p.$$eval('#tabs [data-tab]',e=>e.map(x=>x.dataset.tab).join());
    ok(T==='mercado,finanzas'&&await p.isHidden('#finNav'),tag+'barra principal: Mercado y «Mis finanzas»; sin secciones personales a la vista en el Mercado');
    await p.click('[data-tab="finanzas"]');ok(await activa(p)==='finanzas'&&await p.getAttribute('#finNav [aria-current]','data-tab')==='resumen',tag+'«Mis finanzas» abre en Resumen');await p.waitForTimeout(150);await p.screenshot({path:`${OUT}/enf_finanzas_${w}.png`});
    for(const t of ['resumen','movimientos','cuentas','inversion']){await p.click(`[data-tab="${t}"]`);await p.waitForTimeout(120)}
    ok(/Estás viendo un ejemplo/.test(await p.textContent('#notice')),tag+'fuera del Mercado se avisa que las cifras son de ejemplo');
    ok(!E.length,tag+'sin errores de JavaScript '+E.join(' | '));await c.close()}
  // Persona con datos: nada cambia en lo guardado y se respeta su última pestaña
  {const {c,p,E}=await abrir(b,w,{estado:ESTADO});
    ok(await activa(p)==='mercado',tag+'sin pestaña guardada, abre en el Mercado');
    await p.click('[data-tab="finanzas"]');
    ok(!(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1||document.querySelector('#finNav').scrollWidth>document.querySelector('#finNav').clientWidth+1)),tag+'«Mis finanzas» sin desborde horizontal');
    for(const t of ['resumen','movimientos','cuentas','mercado','finanzas']){await p.click(`[data-tab="${t}"]`);await p.waitForTimeout(120)}
    ok(await p.getAttribute('#finNav [aria-current]','data-tab')==='cuentas',tag+'«Mis finanzas» vuelve a la última sección usada');
    const s=await p.evaluate(()=>JSON.parse(localStorage.getItem('alcancia.v1')));
    ok(['savings','expenses','catBudget'].every(k=>JSON.stringify(s[k])===JSON.stringify(ESTADO[k])),tag+'cuentas, gastos y presupuesto guardados quedan idénticos');
    ok(!E.length,tag+'con datos: sin errores '+E.join(' | '));await c.close()}
  {const {c,p}=await abrir(b,w,{estado:ESTADO,vista:'cuentas'});ok(await activa(p)==='mercado',tag+'quien dejó la app en Cuentas también entra por el Mercado');
    await p.click('[data-tab="finanzas"]');await p.click('[data-tab="cuentas"]');await p.reload();await p.waitForTimeout(400);ok(await activa(p)==='finanzas'&&await p.getAttribute('#finNav [aria-current]','data-tab')==='cuentas',tag+'al recargar la página se conserva la sección');await c.close()}
}
// Portada: indicadores, noticias sin repetir y datos con fuente; lo que se toca lleva a su sección
for(const w of [320,390,768,1000,1440]){const {c,p,E}=await abrir(b,w,{estado:ESTADO});await p.waitForSelector('.pt-cinta',{timeout:8000});const T=`[${w}] portada: `;
  const m=await p.evaluate(()=>{const g=s=>[...document.querySelectorAll(s)];return{cinta:g('.pt-i').length,cT:g('.pt-i').every(e=>/BCRD/.test(e.textContent)&&/20\d\d/.test(e.textContent)),ids:g('.pt [data-mknw]').map(e=>e.dataset.mknw),temas:g('.pt-temas h2').length,cajas:g('.pt-box').map(e=>e.textContent),dep:g('.pt-r [data-mkent] b').map(e=>parseFloat(e.textContent)),des:document.documentElement.scrollWidth>innerWidth+1,sec:document.querySelector('[data-mks][aria-pressed="true"]').dataset.mks}});
  ok(m.sec==='portada'&&m.cinta===5&&m.cT,T+'abre ahí, con 5 indicadores, cada uno con fuente y fecha');
  ok(m.ids.length>=12&&new Set(m.ids).size===m.ids.length&&m.temas===3,T+`${m.ids.length} noticias en 3 temas, ninguna repetida`);
  ok(m.cajas.length===3&&/Superintendencia de Bancos/.test(m.cajas[1])&&m.dep.length===5&&m.dep.every((x,i)=>!i||x<=m.dep[i-1]),T+'dólar, depósitos de mayor a menor y Notas, con su fuente');
  const o=await p.evaluate(()=>{const y=s=>document.querySelector(s).getBoundingClientRect().top+scrollY;return{usd:y('.pt-usd'),lead:y('.pt-lead'),bell:document.querySelectorAll('#mkAl').length,enUsd:!!document.querySelector('.pt-usd #mkAl'),kv:document.querySelectorAll('.pt-kv b').length,largo:[...document.querySelectorAll('.pt [data-mknw] b')].some(e=>/^BCRD informa que/.test(e.textContent)),mast:getComputedStyle(document.querySelector('.mk-mast')).backgroundColor}});
  ok(o.usd<o.lead&&o.usd<844&&o.kv===2&&o.bell===1&&o.enUsd,T+'el dólar (compra y venta) y «Crear alerta» van primero, antes de las noticias');
  ok(!o.largo&&o.mast==='rgb(11, 37, 69)',T+'titulares sin la fórmula repetida y franja superior azul '+o.mast);
  ok(!m.des,T+'sin desborde horizontal');await p.screenshot({path:`${OUT}/enf_portada_${w}.png`,fullPage:true});
  await p.click('.pt-lb');ok(!!(await p.$('.sheet .nw-h')),T+'la noticia principal se abre');await p.keyboard.press('Escape');await p.waitForTimeout(250);
  await p.click('.pt-i[data-mkgo="tz:prest"]');await p.waitForTimeout(200);ok(!!(await p.$('[data-tz="prest"][aria-pressed="true"]')),T+'«Préstamos» de la cinta lleva a sus tasas');
  await p.reload();await p.waitForSelector('[data-mks]',{timeout:8000});ok(await p.getAttribute('[data-mks][aria-pressed="true"]','data-mks')==='inversion',T+'al recargar se conserva la sección');
  ok(!E.length,T+'sin errores '+E.join(' | '));await c.close()}
// Barra de secciones: arriba en computadora, abajo en teléfono y tableta; un solo botón de Ajustes a la vista
for(const w of [390,999,1000,1440,1920]){const {c,p,E}=await abrir(b,w,{estado:ESTADO});await p.click('[data-tab="finanzas"]');await p.waitForTimeout(150);
  const m=await p.evaluate(()=>{const r=s=>document.querySelector(s).getBoundingClientRect(),n=r('nav.tabs'),h=r('.brand h1'),t=r('#tabs'),a=r('.top-actions'),v=r('#view');
    return{arriba:n.top===0&&n.height<=64&&n.width>=innerWidth-20,abajo:Math.abs(n.bottom-innerHeight)<2,libre:h.top>=n.bottom,sinChoque:t.right<=a.left,alineado:Math.abs(r('.side-brand').left-v.left)<2,des:document.documentElement.scrollWidth>innerWidth+1,aj:[...document.querySelectorAll('#setBtn,#sideSet')].filter(e=>e.offsetWidth).length}});
  const T=`[${w}] `;
  if(w>=1000){ok(m.arriba&&m.libre&&m.sinChoque&&m.alineado,T+'barra arriba, delgada, alineada con el contenido y sin taparlo '+JSON.stringify(m));
    await p.evaluate(()=>scrollTo(0,600));await p.waitForTimeout(100);ok(await p.evaluate(()=>document.querySelector('nav.tabs').getBoundingClientRect().top===0),T+'la barra sigue a mano al bajar');
    await p.click('#setBtn');ok(!!(await p.$('.sheet')),T+'Ajustes abre desde la barra, también después de bajar')}
  else ok(m.abajo&&!m.arriba,T+'la barra sigue abajo');
  ok(!m.des&&m.aj===1&&!E.length,T+'sin desborde, un solo «Ajustes» '+E.join(' | '));await c.close()}
// Recorrido del ejemplo: empieza en el Mercado y llega al final
{const {c,p,E}=await abrir(b,390);await p.click('#wDemo');await p.waitForSelector('.tour-card');await p.waitForSelector('.pt-cinta',{timeout:8000});
  ok(await p.textContent('#tourT')==='Mercado','el recorrido empieza por el Mercado');await p.waitForTimeout(300);await p.screenshot({path:OUT+'/enf_tour.png'});
  const V=[];for(let i=0;i<12&&!(await p.$('#tGo'));i++){V.push(await p.textContent('#tourT'));await p.click('#tNext');await p.waitForTimeout(200)}
  ok(V.length===9&&V[1]==='Alertas'&&V.at(-1).startsWith('Inversiones'),'recorrido completo de 9 pasos: '+V.join(', '));
  ok(/seguir el mercado/.test(await p.textContent('#tourT'))&&!E.length,'cierre del recorrido '+E.join(' | '));await c.close()}
// Sin conexión en la pantalla de entrada: no se piden los datos sin parar, y «Reintentar» funciona
{const c=await b.newContext({viewport:{width:390,height:844}});await c.addInitScript(()=>{localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.4')});
  await route(c);let cae=true,n=0;await c.route(/supabase\.co|raw\.githubusercontent/,r=>{n++;return cae?r.abort():r.fallback()});
  const p=await c.newPage();await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());await p.click('#wMkt');await p.waitForTimeout(3000);
  ok(n>0&&n<=40,`sin conexión: ${n} solicitudes en 3 s (sin ciclo)`);
  ok(/No se pudieron cargar los datos/.test(await p.textContent('#view'))&&await p.$('#mkRe'),'sin conexión: lo dice y ofrece «Reintentar»');await p.screenshot({path:OUT+'/enf_sinconexion.png'});
  cae=false;await p.click('#mkRe');await p.waitForSelector('.pt-cinta',{timeout:8000});ok(true,'«Reintentar» carga los datos al volver la conexión');await c.close()}
await b.close()})();
