// Etapa 4 · Fase 1: con mucho volumen, las filas de Gastos/Ingresos se crean al abrir el grupo,
// siguen siendo editables, y el Resumen sigue actualizando sus valores en vivo.
const {BASE,sinAviso}=require('./lib.js');
const {chromium}=require('playwright');
const {estado}=require('../../tools/perf/medir.js');
const ok=(c,m)=>console.log((c?'PASS ':'FAIL ')+m);
(async()=>{const b=await chromium.launch();
  const c=await b.newContext({viewport:{width:390,height:844}});await sinAviso(c);
  await c.route(/fonts\.googleapis|fonts\.gstatic|cdn\.jsdelivr|api\.github|supabase\.co|raw\.githubusercontent/,r=>r.abort());
  const st=JSON.stringify(estado(20000));
  await c.addInitScript(([st])=>{if(sessionStorage.getItem('i'))return;sessionStorage.setItem('i','1');
    localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.4');sessionStorage.setItem('alcancia.v1.ses','1');localStorage.setItem('alcancia.v1.view','resumen');localStorage.setItem('alcancia.v1',st)},[st]);
  // Momento en que la bienvenida se aparta (recibe la clase «out») medido desde el inicio de la carga
  await c.addInitScript(()=>{window.__fuera=-1;new MutationObserver((ms,o)=>{for(const m of ms){const t=m.target;if(t.id==='splash'&&t.classList.contains('out')){window.__fuera=performance.now();o.disconnect()}}}).observe(document,{subtree:true,attributes:true,attributeFilter:['class']})});
  const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));
  await p.goto(BASE+'index.html');await p.waitForTimeout(3200);
  // Fase 2: la bienvenida deja de tapar la app al segundo
  const fuera=await p.evaluate(()=>window.__fuera);
  ok(fuera>0&&fuera<1600,`La bienvenida se aparta a los ${Math.round(fuera)} ms de abrir (1 s mínimo, antes 2,2 s)`);
  // Fase 2: «Ver más» y los filtros de «Últimos» solo vuelven a dibujar su sección
  await p.waitForTimeout(1500);
  const vm=await p.evaluate(()=>{const nb=document.getElementById('netBig'),n0=document.querySelectorAll('.mvp .mvr').length;document.getElementById('mvMore').click();
    return {mismo:document.getElementById('netBig')===nb,n0,n1:document.querySelectorAll('.mvp .mvr').length,boton:!!document.getElementById('mvMore')}});
  ok(vm.mismo&&vm.n1===vm.n0+15&&vm.boton,`«Ver más» agrega 15 movimientos (${vm.n0} → ${vm.n1}) sin volver a dibujar el Resumen`);
  await p.click('[data-mvp="y1"]');
  const f1=await p.evaluate(()=>({sel:document.querySelector('[data-mvp="y1"]').getAttribute('aria-pressed'),n:document.querySelectorAll('.mvp .mvr').length}));
  ok(f1.sel==='true'&&f1.n===6,'El filtro «1 año» se aplica y vuelve a 6 movimientos');
  await p.click('.mvp [data-edit-e], .mvp [data-edit-i]');await p.waitForTimeout(400);
  ok(await p.evaluate(()=>!!document.querySelector('#layer .sheet')),'Un movimiento de «Últimos» se puede editar tras filtrar');
  await p.keyboard.press('Escape');await p.waitForTimeout(300);
  // Resumen: el patrimonio en vivo sigue cambiando
  const v1=await p.evaluate(()=>document.getElementById('netBig').textContent);await p.waitForTimeout(1500);
  const v2=await p.evaluate(()=>document.getElementById('netBig').textContent);
  ok(v1&&v2&&v1!==v2,'Resumen: el patrimonio en vivo se sigue actualizando ('+v1+' → '+v2+')');
  // Gastos › Año: sin filas hasta abrir un grupo
  await p.click('[data-tab="movimientos"]');await p.click('[data-fu="ano"]');
  const r0=await p.evaluate(()=>({nodos:document.getElementsByTagName('*').length,filas:document.querySelectorAll('.cat-it').length,grupos:document.querySelectorAll('details.cat2').length,
    esperadas:[...document.querySelectorAll('details.cat2 .cat2-n small')].reduce((a,s)=>a+(parseInt(s.textContent.replace(/\D/g,''))||0),0)}));
  ok(r0.grupos>0&&r0.filas===0,`Gastos › Año: ${r0.grupos} grupos cerrados y ninguna fila creada todavía`);
  ok(r0.nodos<3000,`Gastos › Año con 20.000 movimientos: ${r0.nodos} elementos en la página (< 3.000)`);
  // Abrir todos los grupos crea exactamente las filas que cada grupo anuncia
  await p.evaluate(()=>document.querySelectorAll('details.cat2:not([open]) summary').forEach(s=>s.click()));await p.waitForTimeout(300);
  const r1=await p.evaluate(()=>document.querySelectorAll('.cat-it').length);
  ok(r1===r0.esperadas&&r1>1000,`Al abrir los grupos aparecen las ${r0.esperadas} filas anunciadas (${r1})`);
  // Una fila creada al abrir abre su formulario de edición
  await p.click('details.cat2[open] .cat-it');await p.waitForTimeout(400);
  ok(await p.evaluate(()=>!!document.querySelector('#layer .sheet')),'Una fila creada al abrir el grupo se puede editar');
  await p.keyboard.press('Escape');await p.waitForTimeout(300);
  // Un grupo que quedó abierto sigue abierto y con filas tras volver a dibujar
  await p.click('[data-fu="mes"]');await p.click('[data-fu="ano"]');
  const r2=await p.evaluate(()=>{const d=document.querySelector('details.cat2[open]');return d?d.querySelectorAll('.cat-it').length:-1});
  ok(r2>0,'Los grupos abiertos se recuerdan y muestran sus filas al volver');
  ok(errs.length===0,'Sin errores de JavaScript'+(errs.length?': '+errs.join(' | '):''));
  await b.close();
})();
