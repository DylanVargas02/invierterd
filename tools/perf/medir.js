// Etapa 4 · Medición reproducible del rendimiento de Caoba (solo lectura: no cambia la app).
// Uso (desde la raíz del repositorio, con la app compilada y servida):
//   python3 tools/build.py --native
//   python3 -m http.server 8775 --directory . &   python3 -m http.server 8776 --directory www &
//   NODE_PATH=/ruta/a/node_modules node tools/perf/medir.js --cpu 4 --runs 5 --sizes 0,1000,5000,20000 --target web
// --cpu: factor de ralentización de CPU de Chrome DevTools (1 = la máquina, 4 ≈ teléfono Android de gama media).
// --sizes: cantidad de movimientos del estado de volumen; 0 = datos de ejemplo que trae la app (sample()).
// Los estados de volumen se generan con semilla fija: son PRUEBAS DE CARGA, no datos de usuarios, y no se usan para «mejorar» resultados.
// Mercado se sirve con la copia real de la base de prueba que ya usan las pruebas (tests/web/datos) porque Supabase no es alcanzable desde aquí.
const {chromium}=require('playwright');
const path=require('path'),fs=require('fs');
const T=path.join(__dirname,'..','..','tests','web');
const mock=require.main===module?require(path.join(T,'mkmock.js')):null;
const arg=(k,d)=>{const i=process.argv.indexOf('--'+k);return i>0?process.argv[i+1]:d};
const CPU=+arg('cpu',1),RUNS=+arg('runs',3),SIZES=arg('sizes','0,1000,5000,20000').split(',').map(Number),TARGET=arg('target','web');
const BASE=TARGET==='www'?(process.env.BASE_WWW||'http://localhost:8776/'):(process.env.BASE||'http://localhost:8775/');
const OUT=arg('out',path.join(__dirname,'resultados'));fs.mkdirSync(OUT,{recursive:true});

// ---------- Estado de volumen (semilla fija) ----------
function rng(seed){let s=seed>>>0;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296}}
function estado(n,now=Date.now()){
  const R=rng(42+n),DAY=864e5,id=()=>Math.floor(R()*36**8).toString(36);
  const ents=['Banco Popular','Banco BHD','Banreservas','Scotiabank','APAP','Banco Santa Cruz'];
  const acc=[];for(let i=0;i<8;i++)acc.push({id:id(),name:'Cuenta '+(i+1),entity:ents[i%6],type:i%3===2?'Cuenta corriente':'Cuenta de ahorro',cur:i%4===3?'USD':'DOP',principal:50000+i*10000,rate:i%2?0.5:0,start:now-1200*DAY,months:1,open:true,isr:true,liquid:true});
  const inv=[];const IT=['Certificado','Fondo de inversión','Bono','Sell Buy Back (SBB)','Mutuo'];for(let i=0;i<10;i++)inv.push({id:id(),name:IT[i%5]+' '+(i+1),entity:ents[(i+2)%6],type:IT[i%5],cur:i%3?'DOP':'USD',principal:100000+i*25000,rate:6+i*0.4,start:now-(30+i*20)*DAY,months:6,due:now+(60+i*15)*DAY,isr:true,liquid:false});
  const cards=[0,1,2].map(i=>({id:id(),name:'Tarjeta '+(i+1),entity:ents[i],cur:i===2?'USD':'DOP',limit:100000,balance:20000+i*5000,rate:60,payDay:10+i*5,last4:String(1000+i)}));
  const cats=['comida','transporte','vivienda','servicios','salud','ocio','educacion','otros'];
  const via=()=>R()<0.7?'a:'+acc[Math.floor(R()*acc.length)].id:R()<0.8?'c:'+cards[Math.floor(R()*3)].id:'';
  const span=3*365*DAY,expenses=[],incomes=[],transfers=[];
  for(let i=0;i<n;i++){const date=now-Math.floor(R()*span),k=R();
    if(k<0.78)expenses.push({id:id(),desc:'Gasto '+i,cat:cats[Math.floor(R()*8)],amt:Math.round(R()*8000+50),cur:R()<0.9?'DOP':'USD',date,via:via()});
    else if(k<0.95)incomes.push({id:id(),desc:'Ingreso '+i,src:'salario',amt:Math.round(R()*60000+1000),cur:'DOP',date,via:via()});
    else{const a=acc[Math.floor(R()*8)],b=acc[Math.floor(R()*8)];transfers.push({id:id(),desc:'Transferencia',from:'a:'+a.id,to:'a:'+b.id,amt:Math.round(R()*10000),cur:'DOP',date})}}
  const loans=[{id:id(),name:'Préstamo de vehículo',entity:'Banco BHD',type:'Vehículo',cur:'DOP',principal:1200000,rate:12.5,months:60,start:now-14*30.4*DAY}];
  return {example:false,ver:4,onboarded:true,onbDismissed:true,alta:now-1300*DAY,name:'Prueba',base:'DOP',rates:{DOP:1,USD:63.5,EUR:73.4},theme:null,
    savings:acc.concat(inv),loans,cards,expenses,incomes,transfers,paydays:[],catBudget:{comida:16000},recurring:[],goals:[],pending:[],reminders:[],pendingInv:[],home:{on:false,partner:'',adj:0},emTarget:6,seenVer:'3.0'};
}
const med=a=>{const s=[...a].sort((x,y)=>x-y);return s.length?s[Math.floor((s.length-1)/2)]:null};
const r1=x=>x==null?null:Math.round(x*10)/10;

async function corrida(b,n,run){
  const ctx=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  await ctx.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|api\.github\.com/,r=>r.abort());
  await mock.route(ctx);
  const st=n>0?JSON.stringify(estado(n)):null;
  await ctx.addInitScript(([st])=>{
    sessionStorage.setItem('perf.cargas',String(+(sessionStorage.getItem('perf.cargas')||0)+1));   // >1 = la página se recargó sola (p. ej. version.json distinto): corrida no válida
    if(!sessionStorage.getItem('perf.init')){sessionStorage.setItem('perf.init','1');
      try{localStorage.clear();const d=new Date(),t=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
        localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.2');sessionStorage.setItem('alcancia.v1.ses','1');localStorage.setItem('alcancia.v1.view','resumen');localStorage.setItem('alcancia.v1.avisoCuenta',t);
        if(st)localStorage.setItem('alcancia.v1',st)}catch(e){}}
    window.__lt=[];window.__splash=null;new MutationObserver((ms,o)=>{for(const m of ms)for(const n of m.removedNodes)if(n.id==='splash'){window.__splash=performance.now();o.disconnect()}}).observe(document,{childList:true,subtree:true});window.__splashOut=null;new MutationObserver((ms,o)=>{for(const m of ms)if(m.target.id==='splash'&&m.target.classList.contains('out')){window.__splashOut=performance.now();o.disconnect()}}).observe(document,{subtree:true,attributes:true,attributeFilter:['class']});try{new PerformanceObserver(l=>l.getEntries().forEach(e=>window.__lt.push([e.startTime,e.duration]))).observe({type:'longtask',buffered:true})}catch(e){}
  },[st]);
  const page=await ctx.newPage();const cdp=await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');if(CPU>1)await cdp.send('Emulation.setCPUThrottlingRate',{rate:CPU});
  const reqs=[];page.on('requestfinished',async q=>{try{const s=await q.sizes();reqs.push({u:q.url(),b:s.responseBodySize,t:Date.now()})}catch(e){}});
  const t0=Date.now();
  await page.goto(BASE+'index.html',{waitUntil:'load'});
  await page.waitForTimeout(3500);
  const ini=await page.evaluate(()=>{const nv=performance.getEntriesByType('navigation')[0],p=Object.fromEntries(performance.getEntriesByType('paint').map(e=>[e.name,e.startTime]));
    const lt=window.__lt,tbt=lt.filter(([s])=>s<5000).reduce((a,[,d])=>a+Math.max(0,d-50),0);
    return {cargas:+sessionStorage.getItem('perf.cargas'),splash:window.__splash,splashOut:window.__splashOut,dcl:nv.domContentLoadedEventEnd,load:nv.loadEventEnd,fcp:p['first-contentful-paint'],nLong:lt.length,maxLong:Math.max(0,...lt.map(x=>x[1])),tbt,
      ls:Object.fromEntries(Object.keys(localStorage).map(k=>[k,localStorage.getItem(k).length])),heap:performance.memory?performance.memory.usedJSHeapSize:null,nodes:document.getElementsByTagName('*').length}});
  // Coste en reposo en Resumen (bucle tickLive cada 100 ms)
  const m=async()=>Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x=>[x.name,x.value]));
  const a=await m();await page.waitForTimeout(5000);const z=await m();
  const idle={scriptMsPorSeg:(z.ScriptDuration-a.ScriptDuration)*1000/5,tareaMsPorSeg:(z.TaskDuration-a.TaskDuration)*1000/5,layouts:z.LayoutCount-a.LayoutCount,estilos:z.RecalcStyleCount-a.RecalcStyleCount};
  // Cambio de pestaña: desde el toque hasta el siguiente cuadro pintable
  // sync: trabajo síncrono del toque (render + estilo + diseño forzado); cuadro: hasta el siguiente cuadro (incluye la espera del cuadro, ~16 ms mínimo)
  const tab=async id=>page.evaluate(async id=>{const b=document.querySelector(`[data-tab="${id}"]`);const t=performance.now();b.click();void document.body.offsetHeight;const s=performance.now()-t;await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));return {s,f:performance.now()-t}},id);
  const tabs={};for(const id of ['movimientos','cuentas','inversion','resumen','movimientos','cuentas','inversion','resumen']){(tabs[id]=tabs[id]||[]).push(await tab(id))}
  // Interacciones dentro de una pestaña (cada una vuelve a dibujar la vista completa con render())
  const clic=async sel=>page.evaluate(async sel=>{const b=document.querySelector(sel);if(!b)return null;const t=performance.now();b.click();void document.body.offsetHeight;const s=performance.now()-t;await new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));return {s,f:performance.now()-t}},sel);
  await tab('resumen');
  const mas=[];for(let i=0;i<5;i++){const v=await clic('#mvMore');if(v!=null)mas.push(v)}   // Resumen › Últimos › «Ver más»
  const anio=await clic('[data-mvp="y1"]');                                                   // Resumen › Últimos › 1 año
  await tab('movimientos');
  const acc={gAno:await clic('[data-fu="ano"]'),gMes:await clic('[data-fu="mes"]'),chAnual:await clic('[data-chu$=":ano"]'),ingresos:await clic('[data-ms="ingresos"]'),gastos:await clic('[data-ms="gastos"]')};
  // Guardado: mismas operaciones que persistLocal() (JSON.stringify del estado completo + localStorage.setItem)
  const guardar=await page.evaluate(()=>{const raw=localStorage.getItem('alcancia.v1');let t=performance.now();const o=JSON.parse(raw);const tp=performance.now()-t;
    t=performance.now();const j=JSON.stringify(o);const ts=performance.now()-t;t=performance.now();localStorage.setItem('alcancia.v1',j);const tw=performance.now()-t;
    t=performance.now();JSON.parse(JSON.stringify(o));const tc=performance.now()-t;return {bytes:j.length,parse:tp,stringify:ts,setItem:tw,copiaNube:tc}});
  // Mercado: primera visita (descarga completa) con la copia real de la base de prueba
  const nAntes=reqs.length;const tm=Date.now();
  await page.evaluate(()=>document.querySelector('[data-tab="mercado"]').click());
  await page.waitForLoadState('networkidle');await page.waitForTimeout(1500);
  const mreq=reqs.slice(nAntes).filter(r=>/rest\/v1|raw\.githubusercontent/.test(r.u));
  const merc={ms:mreq.length?Math.max(...mreq.map(r=>r.t))-tm:null,solicitudes:mreq.length,kb:mreq.reduce((s,r)=>s+(r.b||0),0)/1024,
    ls:await page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(k=>[k,localStorage.getItem(k).length])))};
  const recargas=await page.evaluate(()=>+sessionStorage.getItem('perf.cargas'));if(recargas>1)process.stderr.write(`AVISO: la página se recargó sola (${recargas} cargas); esta corrida no es válida. Revisa que version.json coincida con index.html\n`);
  // Memoria retenida: se fuerza la recolección de basura antes de leerla (si no, depende de cuándo corrió el recolector)
  try{await cdp.send('HeapProfiler.enable');await cdp.send('HeapProfiler.collectGarbage');await cdp.send('HeapProfiler.collectGarbage')}catch(e){}
  const fin=await m();
  await ctx.close();
  return {n,run,recargas,ini,idle,tabs,mas,anio,acc,guardar,merc,heapFinal:fin.JSHeapUsedSize,nodosFinal:fin.Nodes,totalMs:Date.now()-t0};
}
module.exports={estado};
if(require.main===module)(async()=>{
  const b=await chromium.launch();const res=[];
  for(const n of SIZES)for(let r=0;r<RUNS;r++){const x=await corrida(b,n,r);res.push(x);process.stderr.write(`n=${n} corrida ${r+1}/${RUNS} lista\n`)}
  await b.close();
  const file=path.join(OUT,`medicion-${TARGET}-cpu${CPU}.json`);fs.writeFileSync(file,JSON.stringify({fecha:new Date().toISOString(),cpu:CPU,target:TARGET,runs:RUNS,res},null,1));
  // Resumen por tamaño (medianas)
  const filas=[];for(const n of SIZES){const R=res.filter(x=>x.n===n),g=f=>r1(med(R.map(f).filter(v=>v!=null)));
    const S_=f=>g(x=>{const v=f(x);return v==null?null:v.s}),Sm=f=>g(x=>{const a=f(x);return a&&a.length?med(a.map(v=>v.s)):null});
    filas.push({movimientos:n||'ejemplo',FCP:g(x=>x.ini.fcp),DCL:g(x=>x.ini.dcl),finSplash:g(x=>x.ini.splash),usable:g(x=>x.ini.splashOut),TBT5s:g(x=>x.ini.tbt),tareaMax:g(x=>x.ini.maxLong),
      reposo_msS:g(x=>x.idle.scriptMsPorSeg),layoutsReposo5s:g(x=>x.idle.layouts),
      tabMov:Sm(x=>x.tabs.movimientos),tabCuentas:Sm(x=>x.tabs.cuentas),tabInv:Sm(x=>x.tabs.inversion),tabRes:Sm(x=>x.tabs.resumen),
      verMas:Sm(x=>x.mas),filtro1a:S_(x=>x.anio),gastosAno:S_(x=>x.acc.gAno),graficoAnual:S_(x=>x.acc.chAnual),segIngresos:S_(x=>x.acc.ingresos),
      estadoKB:g(x=>x.guardar.bytes/1024),guardar_ms:g(x=>x.guardar.stringify+x.guardar.setItem),copiaNube_ms:g(x=>x.guardar.copiaNube),
      mercado_ms:g(x=>x.merc.ms),mercadoSolic:g(x=>x.merc.solicitudes),mercadoKB:g(x=>x.merc.kb),cacheMktKB:g(x=>(x.merc.ls['alcancia.v1.mkt']||0)/1024),heapMB:g(x=>x.heapFinal/1048576)})}
  console.table(filas);fs.writeFileSync(file.replace('.json','-resumen.json'),JSON.stringify(filas,null,1));
  console.log('Guardado en',file);
})();
