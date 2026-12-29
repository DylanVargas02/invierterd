// Etapa 4 · Cuánto del JavaScript y del CSS que se descarga al abrir se usa en los primeros 5 s (Resumen) y tras visitar las 5 pestañas.
// Uso: NODE_PATH=... node tools/perf/cobertura.js
const {chromium}=require('playwright');const path=require('path');
const mock=require(path.join(__dirname,'..','..','tests','web','mkmock.js'));
const {estado}=require('./medir.js');
const BASE=process.env.BASE||'http://localhost:8775/';
const usado=(cov,css)=>{let tot=0,us=0;for(const e of cov){if(css){tot+=e.text.length;us+=e.ranges.reduce((a,r)=>a+r.end-r.start,0)}else{const len=e.source?e.source.length:0;if(!len)continue;tot+=len;
  // bloques con count>0 dentro de cada función: aproximación estándar de DevTools
  const marks=new Uint8Array(len);for(const f of e.functions)for(const r of f.ranges)marks.fill(r.count>0?1:0,r.startOffset,r.endOffset);us+=marks.reduce((a,x)=>a+x,0)}}return {totalKB:Math.round(tot/1024),usadoKB:Math.round(us/1024),pct:tot?Math.round(us/tot*100):0}};
(async()=>{const b=await chromium.launch();
  for(const fase of ['inicio','cinco_pestanas']){
    const ctx=await b.newContext({viewport:{width:390,height:844}});
    await ctx.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|api\.github\.com/,r=>r.abort());await mock.route(ctx);
    const st=JSON.stringify(estado(1000));
    await ctx.addInitScript(([st])=>{if(sessionStorage.getItem('i'))return;sessionStorage.setItem('i','1');localStorage.clear();localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.2');sessionStorage.setItem('alcancia.v1.ses','1');localStorage.setItem('alcancia.v1.view','resumen');localStorage.setItem('alcancia.v1',st)},[st]);
    const p=await ctx.newPage();await p.coverage.startJSCoverage({reportAnonymousScripts:true});await p.coverage.startCSSCoverage();
    await p.goto(BASE+'index.html');await p.waitForTimeout(5000);
    if(fase==='cinco_pestanas')for(const t of ['movimientos','cuentas','inversion','mercado','resumen']){await p.evaluate(t=>document.querySelector(`[data-tab="${t}"]`).click(),t);await p.waitForTimeout(t==='mercado'?2500:600)}
    const js=await p.coverage.stopJSCoverage(),css=await p.coverage.stopCSSCoverage();
    console.log(fase,'JS',JSON.stringify(usado(js.filter(e=>/index\.html/.test(e.url)),false)),'CSS',JSON.stringify(usado(css,true)));
    await ctx.close()}
  await b.close()})();
