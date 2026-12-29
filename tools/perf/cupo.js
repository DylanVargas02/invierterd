// Etapa 4 · ¿Hasta cuántos movimientos guarda Caoba en el almacenamiento local del navegador?
// Carga un estado de volumen, abre Mercado (llena su caché local), cambia la moneda base (llama a save()) y
// revisa si el cambio quedó escrito en localStorage. Uso: NODE_PATH=... node tools/perf/cupo.js 20000,30000,38000,45000
const {chromium}=require('playwright');const path=require('path');
const mock=require(path.join(__dirname,'..','..','tests','web','mkmock.js'));
const {estado}=require('./medir.js');
const BASE=process.env.BASE||'http://localhost:8775/';
(async()=>{const b=await chromium.launch();
  for(const n of (process.argv[2]||'20000,30000,38000,45000').split(',').map(Number)){
    const ctx=await b.newContext({viewport:{width:390,height:844}});
    await ctx.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|api\.github\.com/,r=>r.abort());await mock.route(ctx);
    const st=JSON.stringify(estado(n));
    await ctx.addInitScript(([st])=>{if(sessionStorage.getItem('i'))return;sessionStorage.setItem('i','1');localStorage.clear();
      localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.4');sessionStorage.setItem('alcancia.v1.ses','1');localStorage.setItem('alcancia.v1.view','resumen');
      try{localStorage.setItem('alcancia.v1',st);window.__ini='ok'}catch(e){window.__ini='no cupo: '+e.name}},[st]);
    const p=await ctx.newPage();await p.goto(BASE+'index.html');await p.waitForTimeout(3000);
    const ini=await p.evaluate(()=>({ini:window.__ini,mov:(()=>{try{const s=JSON.parse(localStorage.getItem('alcancia.v1')||'{}');return (s.expenses||[]).length+(s.incomes||[]).length+(s.transfers||[]).length}catch(e){return null}})()}));
    await p.evaluate(()=>document.querySelector('[data-tab="mercado"]').click());await p.waitForLoadState('networkidle');await p.waitForTimeout(1500);
    const mkt=await p.evaluate(()=>(localStorage.getItem('alcancia.v1.mkt')||'').length);
    await p.evaluate(()=>document.querySelector('[data-tab="resumen"]').click());
    // --lleno: ocupa el espacio que queda (como si la persona hubiera seguido registrando) para ver qué hace save() sin cupo
    if(process.argv.includes('--lleno'))await p.evaluate(()=>{let lo=0,hi=6e6;while(hi-lo>64){const m=(lo+hi)>>1;try{localStorage.setItem('perf.relleno','x'.repeat(m));lo=m}catch(e){hi=m}}localStorage.setItem('perf.relleno','x'.repeat(lo))});
    const antes=await p.evaluate(()=>JSON.parse(localStorage.getItem('alcancia.v1')||'{}').base);
    await p.evaluate(()=>{const b=document.querySelector('[data-base="USD"]');if(b)b.click()});await p.waitForTimeout(800);
    const despues=await p.evaluate(()=>JSON.parse(localStorage.getItem('alcancia.v1')||'{}').base);
    const total=await p.evaluate(()=>Object.keys(localStorage).reduce((a,k)=>a+k.length+localStorage.getItem(k).length,0));
    const aviso=await p.evaluate(()=>{const t=document.querySelector('.toast,#toast');return t?t.textContent.slice(0,120):''});
    console.log(JSON.stringify({n,aviso,estadoKB:Math.round(st.length/1024),carga:ini.ini,movEnLocal:ini.mov,cacheMercadoKB:Math.round(mkt/1024),baseAntes:antes,baseDespues:despues,cambioGuardado:antes!==despues,totalLocalKB:Math.round(total/1024)}));
    await ctx.close();
  }
  await b.close()})();
