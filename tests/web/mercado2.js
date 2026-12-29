const {OUT,BASE,BASE_WWW}=require('./lib.js');
const {chromium}=require('playwright');const {route,D}=require('./mkmock.js');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
(async()=>{const b=await chromium.launch();
// Copia local del Mercado: vale 5 minutos; con 10 minutos se vuelve a pedir a Supabase (antes duraba 30 y la web mostraba el dólar viejo)
for(const [min,pide] of [[10,true],[2,false]]){
  const c=await b.newContext({viewport:{width:390,height:844},timezoneId:'America/Santo_Domingo'});
  const ahora=Date.parse('2026-11-28T04:00:00Z');
  await c.addInitScript(([at])=>{try{localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.4');
    localStorage.setItem('alcancia.v1.mkt',JSON.stringify({v:6,at,d:{fx:{c:[{d:'2026-11-20',v:60.1},{d:'2026-11-21',v:60.2}],v:[{d:'2026-11-20',v:60.5},{d:'2026-11-21',v:60.6}]},fxm:{c:[],v:[]},
      estado:[{codigo:'bcrd_tipo_cambio',ultima_consulta:'2026-11-28T03:30:00Z',ultima_observacion:'2026-11-21',estado:'al_dia'}],macro:{},news:[]}}))}catch(e){}},[ahora-min*60e3]);
  let pidio=0;await route(c);c.on('request',r=>{if(/rest\/v1\/mkt_obs/.test(r.url()))pidio++});
  const p=await c.newPage();await p.clock.setFixedTime(new Date(ahora));
  await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());await p.click('#wMkt');await p.waitForTimeout(1500);await p.click('[data-mks="moneda"]');await p.waitForTimeout(200);
  const t=await p.textContent('#view');
  ok(pide?pidio>0&&/RD\$61\.1019/.test(t):pidio===0&&/RD\$60\.6000/.test(t),`[390] copia del Mercado de hace ${min} min: ${pide?'se vuelve a pedir y muestra el dato nuevo':'se usa sin volver a pedir'}`);
  await c.close()}
// Carga atrasada: si la última revisión de las fuentes es más vieja de lo que permite el horario, se avisa en vez de mostrar «al día»
for(const [cuando,atrasada,txt] of [['2026-12-08T14:30:00Z',true,'martes 10:30 a. m., última revisión del 28 nov'],['2026-11-28T12:00:00Z',false,'sábado 8 a. m., última revisión 9 horas antes']]){
  const c=await b.newContext({viewport:{width:390,height:844},timezoneId:'America/Santo_Domingo'});await c.addInitScript(()=>{try{localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.4')}catch(e){}});
  await route(c);const p=await c.newPage();await p.clock.setFixedTime(new Date(cuando));
  await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());await p.click('#wMkt');await p.waitForSelector('.mk2-status');
  const st=await p.textContent('.mk2-status'),w=await p.$('.mk2-status .mk2-dot.warn');
  ok(atrasada?/Datos posiblemente atrasados: la carga automática no revisa las fuentes desde el 28 nov/.test(st)&&!!w&&!/fuentes con datos/.test(st):/fuentes con datos/.test(st)&&!/no revisa/.test(st),`[390] ${txt}: ${atrasada?'avisa que la carga está atrasada':'sin aviso de atraso'}`);
  await c.close()}
for(const [w,h] of [[390,844],[1440,900]]){
const c=await b.newContext({viewport:{width:w,height:h}});await c.addInitScript(()=>{try{localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.4')}catch(e){}});
await route(c);const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
// Hora fija poco después de la captura de los datos de prueba (28 nov 2026, 2:41 UTC): la carga está al día
await p.clock.setFixedTime(new Date('2026-11-28T04:00:00Z'));
await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());
await p.click('#wMkt');await p.waitForTimeout(1500);await p.click('[data-mks="moneda"]');await p.waitForTimeout(200);
const t=await p.textContent('#view');const tag=`[${w}] `;
ok(/RD\$60\.6460/.test(t)&&/RD\$61\.1019/.test(t),tag+'indicadores: compra 60.6460 y venta 61.1019 (BCRD 27 nov 2026)');
ok(/0\.2094/.test(t)&&/\+0\.35 %/.test(t),tag+'variación diaria de la compra: +0.2094 (+0.35 %)');
const comp=D.mkt_obs.filter(o=>o.serie==='bcrd.usd_dop.compra.diaria').sort((a,b)=>a.fecha_ref<b.fecha_ref?-1:1);
const ye=comp.filter(o=>o.fecha_ref<='2025-12-31').at(-1),apr=(ye.valor/60.646-1)*100;
ok(t.includes('▲ '+apr.toFixed(1)+' %')&&apr.toFixed(1)==='3.7',tag+`apreciación del peso en 2026: ${apr.toFixed(2)} % (BCRD publica ▲ 3.7 %; cierre 2025 = ${ye.valor} el ${ye.fecha_ref})`);
ok(!/simulad/i.test(t),tag+'ningún dato simulado en Mercado');
ok(/fuentes con datos/.test(t)&&/Banco Central de la República Dominicana/.test(t),tag+'estado de actualización y fuente visibles');
ok(await p.$('#mkFx path[d^="M"]'),tag+'gráfico del dólar dibujado');
await p.$eval('#mkFx',e=>e.scrollIntoView({block:'center'}));await p.waitForTimeout(100);const box=await p.$eval('#mkFx svg',e=>{const r=e.getBoundingClientRect();return [r.left+r.width-0.5,r.top+r.height/2]});
await p.mouse.move(box[0],box[1]);await p.mouse.down();await p.waitForTimeout(150);const tip=await p.textContent('#mkFx .lc-tip');await p.mouse.up();
ok(/27 nov( de)? 2026/.test(tip)&&/60\.65/.test(tip),tag+'al tocar el borde derecho muestra el 27 nov 2026: '+tip.replace(/\s+/g,' ').trim());
await p.click('[data-mkper="todo"]');await p.waitForTimeout(300);
ok(/Promedios mensuales desde 1985/.test(await p.textContent('#view'))&&/1985/.test(await p.textContent('#mkFx .lc-x')),tag+'«Todo» usa los promedios mensuales desde 1985');
await p.click('[data-mkper="1m"]');await p.waitForTimeout(300);
const xs=await p.textContent('#mkFx .lc-x');ok(/oct( de)? 2026/.test(xs)&&/27 nov( de)? 2026/.test(xs),tag+'1 mes: eje con fechas reales ('+xs.replace(/\s+/g,' ')+')');
if(w===1440)await p.screenshot({path:OUT+'/mk2_moneda_d.png',fullPage:true});else await p.screenshot({path:OUT+'/mk2_moneda_m.png',fullPage:true});
// Notas
const fila=txt=>p.locator('[data-tzo]:visible',{hasText:txt}).first();
await p.click('[data-mks="inversion"]');await p.waitForTimeout(300);await p.click('[data-tz="notas"]');await p.waitForTimeout(300);
const tn=await p.textContent('#view');const hoyL='2026-11-28',/* el mismo día que el reloj fijo de la página */vig=D.mkt_notas.filter(n=>n.estado==='vigente'&&n.vencimiento>=hoyL&&n.ultimo_rendimiento!=null).length;
ok((await p.locator('.tz-row:visible, tr[data-tzo]:visible').count())===vig,tag+`Notas vigentes con rendimiento listadas: ${vig}`);
ok(/[Nn]o es la tasa cupón/.test(tn)&&/plazo es lo que le falta para vencer/.test(tn),tag+'aclaración: rendimiento de subasta y plazo restante');
ok(/DO1002262322/.test(tn)&&/10\.99 %/.test(tn),tag+'DO1002262322: rendimiento 10.99 % de la última subasta');
if(w===1440)await p.screenshot({path:OUT+'/mk2_notas_d.png',fullPage:true});
await fila('DO1002261621').click();await p.waitForTimeout(800);const sn=await p.textContent('.sheet');
ok(/Sin adjudicación · en revisión/.test(sn)&&/10\.20 %/.test(sn)&&await p.$('#mkNt path'),tag+'ficha de Nota: gráfico, subastas y la del 25 nov sin adjudicación');
ok(/puntos básicos|punto básico/.test(sn),tag+'ficha de Nota explica el cambio en puntos básicos');
if(w===390)await p.screenshot({path:OUT+'/mk2_nota_m.png'});
await p.keyboard.press('Escape');await p.waitForTimeout(200);
// Fondos cerrados (SIMV): dentro de Fondos
await p.click('[data-tz="fondos"]');await p.waitForTimeout(300);await p.click('.tz-ctx summary');await p.waitForTimeout(200);let tf=await p.textContent('#view');
const n1=(await p.$$('[data-fondo]')).length;ok(n1===55,tag+'fondos con dato del último mes (oct 2026): '+n1);
ok(/no incluye los beneficios/.test(tf)&&/no están auditados/.test(tf),tag+'advertencias de valor cuota y de auditoría');
await p.click('[data-mkf="fcur:USD"]');await p.waitForTimeout(200);const nu=(await p.$$('[data-fondo]')).length;
await p.click('[data-mkf="fact:0"]');await p.waitForTimeout(200);const na=(await p.$$('[data-fondo]')).length;
ok(nu>0&&na>nu&&na<78,tag+`filtros: ${nu} en US$ con dato reciente, ${na} en US$ en total`);
await p.click('[data-mkf="fcur:"]');await p.waitForTimeout(200);ok((await p.$$('[data-fondo]')).length===78,tag+'todos los fondos: 78');
await p.click('[data-mkf="fact:1"]');await p.click('[data-mkf="fcur:"]');await p.waitForTimeout(200);
if(w===1440)await p.screenshot({path:OUT+'/mk2_fondos_d.png',fullPage:true});
const code=D.mkt_fondos.find(f=>f.nombre==='Fondo de Inversión Cerrado Inmobiliario Excel II').codigo;
await p.click(`[data-fondo="${code}"]`);await p.waitForTimeout(800);const sf=await p.textContent('.sheet');
const O=D.mkt_obs.filter(o=>o.serie==='simv.vc.'+code).sort((a,b)=>a.fecha_ref<b.fecha_ref?-1:1),L=O.at(-1);
ok(sf.includes(L.valor.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}))&&await p.$('#mkFd path'),tag+`ficha de fondo: valor cuota ${L.valor} (${L.fecha_ref}) y gráfico`);
await p.keyboard.press('Escape');
await p.click('[data-tz="dep"]');await p.waitForTimeout(300);ok(/Superintendencia de Bancos, SIMBAD/.test(await p.textContent('#view'))&&!/simulad/i.test(await p.textContent('#view')),tag+'tasas por entidad: datos de la SB, nada simulado');
ok(E.length===0,tag+'sin errores: '+E.join(' | '));
await c.close();}
await b.close()})();
