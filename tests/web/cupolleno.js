// Etapa 4 · fase 3: cuando el almacenamiento local se llena, guardar no falla en silencio.
// 1) Con caché de Mercado: se borra la caché (se descarga sola otra vez) y los datos de la persona sí se guardan.
// 2) Sin nada que liberar: aparece un aviso y la app sigue funcionando.
const {BASE,sinAviso}=require('./lib.js');
const {chromium}=require('playwright');
const ok=(c,m)=>console.log((c?'PASS ':'FAIL ')+m);
(async()=>{const b=await chromium.launch();
  const corrida=async conMercado=>{
    const c=await b.newContext({viewport:{width:390,height:844}});await sinAviso(c);
    await c.route(/fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr|api\.github|supabase\.co/,r=>r.abort());
    await c.addInitScript(()=>{if(sessionStorage.getItem('i'))return;sessionStorage.setItem('i','1');localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.0')});
    const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
    await p.goto(BASE+'index.html');await p.waitForTimeout(2500);
    const r=await p.evaluate(conMercado=>{
      if(conMercado)localStorage.setItem('alcancia.v1.mkt',JSON.stringify({v:6,at:Date.now(),d:{relleno:'m'.repeat(200000)}}));
      let lo=0,hi=6e6;while(hi-lo>16){const m=(lo+hi)>>1;try{localStorage.setItem('perf.relleno','x'.repeat(m));lo=m}catch(e){hi=m}}
      localStorage.setItem('perf.relleno','x'.repeat(lo));
      let lleno=false;try{localStorage.setItem('perf.mas','x'.repeat(64))}catch(e){lleno=true}
      const antes=JSON.parse(localStorage.getItem('alcancia.v1')||'{}').base;
      window.__toasts=[];new MutationObserver(()=>{const t=document.querySelector('.toast');if(t&&!window.__toasts.includes(t.textContent))window.__toasts.push(t.textContent)}).observe(document.body,{childList:true,subtree:true,characterData:true});
      document.querySelector('#curSeg [data-base="'+(antes==='USD'?'DOP':'USD')+'"]').click();
      const despues=JSON.parse(localStorage.getItem('alcancia.v1')||'{}').base;
      return {lleno,antes,guardado:!!despues&&despues!==antes,mkt:localStorage.getItem('alcancia.v1.mkt')!==null,};
    },conMercado);
    await p.waitForTimeout(2800);r.aviso=(await p.evaluate(()=>window.__toasts)).filter(t=>/espacio/.test(t)).join(' ');
    // La app sigue respondiendo: cambiar de pestaña
    await p.evaluate(()=>document.querySelector('[data-tab="movimientos"]').click());await p.waitForTimeout(400);
    r.vista=await p.evaluate(()=>document.getElementById('view').innerText.length);r.errs=errs;
    await c.close();return r};
  const a=await corrida(true);
  ok(a.lleno,'Prueba 1: el almacenamiento quedó lleno antes de guardar');
  ok(a.guardado,'Con caché de Mercado: los datos de la persona se guardan igual');
  ok(!a.mkt,'Con caché de Mercado: se liberó la caché de Mercado');
  ok(!a.aviso,'Con caché de Mercado: no hace falta avisar');
  const s=await corrida(false);
  ok(s.lleno,'Prueba 2: el almacenamiento quedó lleno antes de guardar');
  ok(!s.guardado,'Sin nada que liberar: el guardado local no cabe (situación real)');
  ok(/No queda espacio para guardar/.test(s.aviso),'Sin nada que liberar: aparece el aviso ('+s.aviso.slice(0,40)+'…)');
  ok(s.vista>0,'La app sigue funcionando después del aviso');
  ok(!a.errs.length&&!s.errs.length,'Sin errores de JavaScript '+a.errs.concat(s.errs).join(' | '));
  await b.close()})();
