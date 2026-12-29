// Etapa 4 · Guardia de precisión: guarda el texto visible de cada pantalla con la hora congelada,
// para comprobar que una optimización no cambia ninguna cifra (ni un centavo).
// Uso: NODE_PATH=... node tools/perf/cifras.js salida.json      (antes y después del cambio)
//      node tools/perf/cifras.js --comparar antes.json despues.json
const fs=require('fs'),path=require('path');
if(process.argv[2]==='--comparar'){
  const A=JSON.parse(fs.readFileSync(process.argv[3])),B=JSON.parse(fs.readFileSync(process.argv[4]));let mal=0,n=0;
  for(const k of Object.keys(A)){n++;if(A[k]!==B[k]){mal++;console.log('FAIL distinto:',k);const a=A[k].split('\n'),b=(B[k]||'').split('\n');for(let i=0;i<Math.max(a.length,b.length);i++)if(a[i]!==b[i]){console.log('   antes:  ',a[i]);console.log('   después:',b[i]);break}}}
  for(const k of Object.keys(B))if(!(k in A)){mal++;console.log('FAIL nuevo:',k)}
  console.log(mal?`FAIL ${mal} de ${n} pantallas cambiaron`:`PASS ${n} pantallas idénticas`);process.exit(mal?1:0);
}
const {chromium}=require('playwright');
const mock=require(path.join(__dirname,'..','..','tests','web','mkmock.js'));
const {estado}=require('./medir.js');
const BASE=process.env.BASE||'http://localhost:8775/';
const AHORA=new Date('2026-12-11T15:00:00-04:00').getTime();
(async()=>{const b=await chromium.launch();const out={};
  for(const n of [0,1000,5000,20000]){
    const ctx=await b.newContext({viewport:{width:390,height:844},timezoneId:'America/Santo_Domingo',locale:'es-DO',reducedMotion:'reduce'});
    await ctx.route(/fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|api\.github\.com/,r=>r.abort());await mock.route(ctx);
    const st=n?JSON.stringify(estado(n,AHORA)):null;
    await ctx.addInitScript(([st])=>{if(sessionStorage.getItem('i'))return;sessionStorage.setItem('i','1');localStorage.clear();
      localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.4');sessionStorage.setItem('alcancia.v1.ses','1');localStorage.setItem('alcancia.v1.view','resumen');localStorage.setItem('alcancia.v1.avisoCuenta','2026-12-11');if(st)localStorage.setItem('alcancia.v1',st)},[st]);
    const p=await ctx.newPage();await p.clock.setFixedTime(AHORA);   // Date.now() fijo: las cifras en vivo son deterministas
    await p.goto(BASE+'index.html');await p.waitForTimeout(3000);
    // texto visible + tamaño de letra calculado de las cifras que se ajustan (.big y .fit)
    const txt=()=>p.evaluate(()=>document.getElementById('view').innerText+'\n[tamaños] '+[...document.querySelectorAll('#view .deep .big, #view .fit')].map(e=>getComputedStyle(e).fontSize).join(' '));
    const clic=async sel=>{await p.evaluate(sel=>{const e=document.querySelector(sel);if(e)e.click()},sel);await p.waitForTimeout(300)};
    const abrir=async()=>{await p.evaluate(()=>document.querySelectorAll('#view details:not([open])').forEach(d=>d.querySelector('summary').click()));await p.waitForTimeout(300)};
    const k=x=>`${n||'ejemplo'}·${x}`;
    out[k('resumen')]=await txt();
    for(let i=0;i<3;i++)await clic('#mvMore');out[k('resumen·mas')]=await txt();
    await clic('[data-mvp="y1"]');out[k('resumen·1año')]=await txt();
    await clic('[data-tab="movimientos"]');out[k('gastos·mes')]=await txt();
    await abrir();out[k('gastos·mes·abierto')]=await txt();
    await clic('[data-fu="ano"]');out[k('gastos·año')]=await txt();
    await abrir();out[k('gastos·año·abierto')]=await txt();
    await clic('[data-by="cuenta"]');await abrir();out[k('gastos·año·cuenta·abierto')]=await txt();
    await clic('[data-by="tipo"]');
    await clic('[data-fo="1"]');await abrir();out[k('gastos·año-anterior·abierto')]=await txt();
    await clic('[data-chu$=":ano"]');out[k('gastos·grafico-anual')]=await txt();
    await clic('[data-ms="ingresos"]');await clic('[data-fu="ano"]');await abrir();out[k('ingresos·año·abierto')]=await txt();
    await p.waitForTimeout(1000);out[k('ingresos·año·1s')]=await txt();
    for(const t of ['cuentas','inversion']){await clic(`[data-tab="${t}"]`);out[k(t)]=await txt();await p.waitForTimeout(1000);out[k(t+'·1s')]=await txt()}
    await clic('[data-tab="resumen"]');await p.waitForTimeout(1000);out[k('resumen·1s')]=await txt();
    await ctx.close();process.stderr.write(`n=${n} listo\n`);
  }
  await b.close();fs.writeFileSync(process.argv[2]||'cifras.json',JSON.stringify(out,null,1));console.log('Pantallas:',Object.keys(out).length);
})();
