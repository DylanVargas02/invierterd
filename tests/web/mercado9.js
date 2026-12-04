const {OUT,BASE}=require('./lib.js');
// Sección 4: Tasas e inversiones por producto, con filtros, mejor tasa por grupo, tabla ordenable y cabecera con tendencia.
// Las cifras de control salen de los datos de la muestra (SB oct 2026, BCRD 27 nov 2026), no del código de la app.
const {chromium}=require('playwright');const {route,D}=require('./mkmock.js');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
const now=Date.now(),DIA=864e5;
const ESTADO={example:false,ver:4,onboarded:true,name:'Ana',base:'DOP',profile:{},savings:[
  {id:'c1',name:'Certificado Caribe',entity:'Banco Caribe',type:'Certificado',cur:'DOP',principal:200000,rate:9.5,rateKind:'nominal',start:now-60*DIA,months:12,open:false,isr:true,liquid:false,status:'activa'},
  {id:'c2',name:'Certificado APAP',entity:'APAP',type:'Certificado',cur:'DOP',principal:100000,rate:8,rateKind:'efectiva',start:now-30*DIA,months:6,open:false,isr:true,liquid:false,status:'activa'}],
  loans:[],cards:[],expenses:[],incomes:[],paydays:[],transfers:[],catBudget:{},recurring:[],goals:[],pending:[],pendingInv:[],home:{on:false,partner:'',adj:0},emTarget:6};
async function abrir(b,w,h,o={}){
  const c=await b.newContext({viewport:{width:w,height:h||844},colorScheme:o.dark?'dark':'light'});
  await c.addInitScript(([E,ej])=>{try{localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.0');if(!ej&&!localStorage.getItem('alcancia.v1'))localStorage.setItem('alcancia.v1',JSON.stringify(E));localStorage.setItem('alcancia.v1.view','mercado')}catch(e){}},[ESTADO,!!o.ejemplo]);
  await route(c);const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
  await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());
  if(o.ejemplo)await p.click('#wMkt');
  await p.waitForSelector('.mk2-inds',{timeout:8000});await p.click('[data-mks="inversion"]');await p.waitForTimeout(400);
  return {c,p,E};
}
const visibles=(p,sel)=>p.$$eval(sel,e=>e.filter(x=>x.offsetParent&&!x.closest('details')).map(x=>x.textContent.replace(/\s+/g,' ').trim()));
const prestDOP=D.mkt_tasas_entidad.filter(r=>r.producto==='sb_activa_consumo'&&r.moneda==='DOP'&&r.tasa!=null&&r.monto>0);
(async()=>{const b=await chromium.launch();
// ---------- Celular ----------
{const {c,p,E}=await abrir(b,390);const tag='[390] ';
  // Cabecera
  const ind=await p.$$eval('.mk2-ind',e=>e.map(x=>({t:x.textContent.replace(/\s+/g,' '),spk:!!x.querySelector('svg.mk2-spk polyline'),sr:(x.querySelector('.sr')||{}).textContent||''})));
  ok(ind.length===3&&/Compra ?RD\$60\.6460/.test(ind[0].t)&&/Venta ?RD\$61\.1019/.test(ind[0].t)&&/5\.50 %/.test(ind[1].t)&&/5\.14 %/.test(ind[2].t),tag+'cabecera fija: dólar compra/venta, TPM 5.50 % e inflación 5.14 %');
  ok(ind.every(x=>x.spk&&/de .* a /.test(x.sr))&&/\+0\.44 %/.test(ind[0].t)&&/25 pb/.test(ind[1].t)&&/0\.03 pp/.test(ind[2].t),tag+'cada indicador con su variación y una línea de tendencia descrita para lector de pantalla');
  // Pestañas
  const tabs=await p.$$eval('[data-tz]',e=>e.map(x=>x.textContent));
  ok(tabs.join('|')==='Certificados y depósitos|Cuentas de ahorro|Préstamos|Fondos|Notas del BCRD|Pensiones|Dólar',tag+'7 pestañas de producto');
  ok(await p.$('[data-tz="dep"][aria-pressed="true"]')&&!(await p.isVisible('.tz-fdesk'))&&await p.isVisible('#tzFiltros'),tag+'en el celular, los filtros van en un botón');
  // Fila compacta
  const r0=await p.$eval('.tz-list .tz-row',e=>({t:e.textContent.replace(/\s+/g,' '),h:e.getBoundingClientRect().height,inst:!!e.querySelector('.inst'),tt:(e.querySelector('.tz-tt')||{}).textContent,st:!!e.querySelector('.tz-st')}));
  ok(r0.inst&&r0.tt==='Nominal'&&r0.st&&/%/.test(r0.t)&&r0.h>=48,tag+'fila: monograma, entidad y producto, tasa grande, nominal/efectiva, plazo y estado');
  ok((await p.$$('.tz-row.best')).length>=1&&!(await p.$('.tz-row.sis.best')),tag+'mejor tasa de cada grupo destacada (nunca un promedio)');
  // Logos: cada entidad con su archivo en icons/entidades; las demás, monograma
  const lg=await p.$$eval('.tz-list .tz-row',e=>e.map(x=>({n:x.querySelector('.tz-m b').textContent,logo:!!x.querySelector('.inst.logo img'),mono:!!x.querySelector('.inst:not(.logo):not(.tz-prom)')})));
  ok(lg.some(r=>r.n==='Caribe'&&r.logo)&&lg.some(r=>r.n==='Banreservas'&&r.logo)&&lg.every(r=>r.logo||r.mono||/Promedio/.test(r.n)),tag+`logos en su entidad (${lg.filter(r=>r.logo).length} con logo, ${lg.filter(r=>r.mono).length} con monograma)`);
  const con=await p.$$eval('.tz-row .inst:not(.tz-prom):not(.logo)',e=>{const L=c=>{const v=c.match(/\d+/g).slice(0,3).map(x=>{x/=255;return x<=.03928?x/12.92:((x+.055)/1.055)**2.4});return .2126*v[0]+.7152*v[1]+.0722*v[2]};
    return Math.min(...e.map(x=>{const s=getComputedStyle(x),a=L(s.backgroundColor),b=L(s.color);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)}))});
  ok(con>=4.5,tag+`contraste del monograma ≥ 4.5:1 (mínimo ${con.toFixed(2)})`);
  // Tus inversiones frente al mercado: solo el mismo tipo de tasa
  const cmp=await p.textContent('.mkr-cmp');
  ok(/Tus inversiones frente al mercado/.test(cmp)&&/Certificado Caribe/.test(cmp)&&/Recibes 9\.50 % nominal/.test(cmp)&&/Más que \d+ de \d+/.test(cmp),tag+'«Tus inversiones frente al mercado»: el certificado nominal se compara');
  ok(/Certificado APAP/.test(cmp)&&/Sin datos comparables/.test(cmp)&&/no se comparan con una efectiva/.test(cmp),tag+'el certificado con tasa efectiva no se compara con tasas nominales');
  // Hoja de filtros
  await p.click('#tzFiltros');await p.waitForSelector('#tzSheet h3');
  ok(await p.getAttribute('.sheet','aria-labelledby')==='tzSheetT'&&await p.$('#tzSheet [data-tzpl]')&&await p.$('#tzSheet [data-tztipo]')&&await p.$('#tzSheet [data-tzmin]')&&await p.$('#tzSheet [data-tzreal]')&&await p.$('#tzSheet [data-tzq]')&&await p.$('#tzSheet [data-tzord]'),tag+'hoja inferior con moneda, plazo, tipo de entidad, monto, solo reales, búsqueda y orden');
  await p.selectOption('#tzSheet [data-tzpl]','30');await p.waitForTimeout(250);
  let ver=await p.textContent('#tzVer');const n30=+ver.match(/\d+/)[0];
  ok(n30>=1&&n30<6,tag+`plazo «hasta 30 días»: ${n30} resultado(s) (la SB no publica plazo por entidad)`);
  await p.click('#tzSheet [data-tztipo="asoc"]');await p.waitForTimeout(250);ok(await p.getAttribute('#tzSheet [data-tztipo="asoc"]','aria-pressed')==='true',tag+'los filtros de tipo usan aria-pressed');
  await p.click('#tzVer');await p.waitForTimeout(250);
  ok(/Filtros 2/.test((await p.textContent('#tzFiltros')).replace(/\s+/g,' ')),tag+'el botón muestra 2 filtros activos');
  ok(/no se muestran con este filtro|Ningún dato con esos filtros/.test(await p.textContent('#view')),tag+'avisa cuántas filas sin plazo se ocultan');
  await p.click('#tzFiltros');await p.waitForSelector('#tzSheet');await p.click('#tzSheet [data-tzclr]');await p.waitForTimeout(250);await p.click('#tzVer');
  ok(!/Filtros \d/.test((await p.textContent('#tzFiltros')).replace(/\s+/g,' ')),tag+'«Quitar filtros» deja todo como al principio');
  // Préstamos: de la menor a la mayor; búsqueda
  await p.click('[data-tz="prest"]');await p.waitForTimeout(300);
  const L=await visibles(p,'.tz-row:not(.sis)'),min=prestDOP.filter(r=>{const t=prestDOP.reduce((a,x)=>a+x.monto,0);return r.monto/t>=.01}).sort((a,b)=>a.tasa-b.tasa)[0];
  ok(L[0].includes(min.nombre)&&L[0].includes(min.tasa.toFixed(2)+' %')&&/Mejor tasa/.test(L[0]),tag+`préstamos de consumo: la menor primero (${min.nombre} ${min.tasa.toFixed(2)} %)`);
  await p.click('#tzFiltros');await p.fill('#tzSheet [data-tzq]','popular');await p.waitForTimeout(600);
  ok(await p.evaluate(()=>document.activeElement&&document.activeElement.id)==='tzQS',tag+'escribir en la búsqueda no pierde el foco');
  await p.click('#tzVer');await p.waitForTimeout(200);const Lq=await visibles(p,'.tz-row');ok(Lq.length>=1&&Lq.every(x=>/popular/i.test(x)),tag+'buscar «popular»: '+Lq.length+' fila(s)');
  await p.click('#tzFiltros');await p.click('#tzSheet [data-tzclr]');await p.click('#tzVer');
  // Detalle
  await p.locator('.tz-row:visible').first().click();await p.waitForTimeout(800);ok(await p.$('.sheet #mkEn path'),tag+'tocar una fila abre su detalle con gráfico');
  ok(await p.$('.sheet .lc-tbl table tbody tr'),tag+'cada gráfico tiene una tabla con los datos');
  await p.keyboard.press('Escape');await p.waitForTimeout(200);
  // Accesibilidad: letra y blancos táctiles
  const chk=await p.evaluate(()=>{const v=document.querySelector('.mk2');const T=[...v.querySelectorAll('*')].filter(e=>e.offsetParent&&e.childNodes.length&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()));
    const small=T.filter(e=>parseFloat(getComputedStyle(e).fontSize)<12).map(e=>e.className+':'+e.textContent.trim().slice(0,20));
    const B=[...v.querySelectorAll('button,select,input,summary')].filter(e=>e.offsetParent&&!e.closest('.lc')&&!e.classList.contains('hv-prev'));
    const tiny=B.filter(e=>{const r=e.getBoundingClientRect();return r.height<40-0.5}).map(e=>(e.className||e.tagName)+':'+e.textContent.trim().slice(0,15));return {small,tiny}});
  ok(!chk.small.length,tag+'todo el texto de Mercado mide 12 px o más '+chk.small.slice(0,4).join(' | '));
  ok(!chk.tiny.length,tag+'todos los controles miden 40 px o más de alto '+chk.tiny.slice(0,6).join(' | '));
  await p.screenshot({path:OUT+'/mk9_tasas_m.png',fullPage:true});
  ok(!E.length,tag+'sin errores de JavaScript '+E.join(' | '));await c.close()}
// ---------- Escritorio: tabla ordenable ----------
{const {c,p,E}=await abrir(b,1440,900);const tag='[1440] ';
  ok(await p.isVisible('.tz-fdesk')&&!(await p.isVisible('#tzFiltros'))&&await p.isVisible('.tz-tbl')&&!(await p.isVisible('.tz-list')),tag+'en escritorio: barra de filtros a la vista y tabla');
  const pos=await p.$eval('.tz-tbl thead th',e=>getComputedStyle(e).position);ok(pos==='sticky',tag+'encabezado fijo al desplazarse');
  await p.click('.tz-tbl [data-tzs="ent"]');await p.waitForTimeout(250);
  const N=await visibles(p,'.tz-tbl tbody tr td:first-child .tz-tb>span:last-child');const srt=[...N].sort((a,b)=>a.localeCompare(b,'es',{sensitivity:'base'}));
  ok(await p.getAttribute('.tz-tbl th:has([data-tzs="ent"])','aria-sort')==='ascending'&&N.slice(0,5).join()===srt.slice(0,5).join(),tag+'ordenar por entidad (A-Z) con aria-sort');
  await p.click('.tz-tbl [data-tzs="tasa"]');await p.waitForTimeout(250);
  const T=(await visibles(p,'.tz-tbl tbody td.num b')).map(x=>parseFloat(x));ok(T.every((v,i)=>!i||T[i-1]>=v),tag+'ordenar por tasa (de mayor a menor)');
  await p.click('[data-tz="ahorro"]');await p.waitForTimeout(250);
  await p.click('.tz-fdesk [data-tzreal]');await p.waitForTimeout(250);ok(await p.getAttribute('.tz-fdesk [data-tzreal]','aria-pressed')==='true',tag+'«Solo datos reales» con aria-pressed');
  await p.fill('.tz-fdesk [data-tzmin]','5000');await p.waitForTimeout(600);ok(await p.evaluate(()=>document.activeElement.id)==='tzMinD'&&/Quitar filtros \(2\)/.test(await p.textContent('.tz-fdesk')),tag+'monto mínimo: conserva el foco y cuenta 2 filtros');
  await p.click('[data-tzclr]');await p.waitForTimeout(200);
  for(const t of ['dep','ahorro','prest','fondos','notas','pen','dolar']){await p.click(`[data-tz="${t}"]`);await p.waitForTimeout(200)}
  ok(await p.$('[data-tz="dolar"][aria-pressed="true"]')&&/RD\$61\.1019/.test(await p.textContent('.tz-tbl')),tag+'pestaña Dólar: tasa de referencia del BCRD');
  await p.click('[data-tz="dep"]');await p.waitForTimeout(200);
  await p.screenshot({path:OUT+'/mk9_tasas_d.png',fullPage:true});
  ok(!E.length,tag+'sin errores de JavaScript '+E.join(' | '));await c.close()}
// ---------- Sin desbordes: 5 anchos, claro y oscuro, cada pestaña ----------
for(const [w,dark] of [[320,0],[390,1],[768,0],[1024,1],[1440,0]]){const {c,p,E}=await abrir(b,w,800,{dark,ejemplo:!(w%2)});let mal=[];
  for(const t of ['dep','ahorro','prest','fondos','notas','pen','dolar']){await p.click(`[data-tz="${t}"]`);await p.waitForTimeout(150);
    if(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1))mal.push(t)}
  if(w<700){await p.click('#tzFiltros');await p.waitForTimeout(200);if(await p.evaluate(()=>{const s=document.querySelector('.sheet');return s.scrollWidth>s.clientWidth+1}))mal.push('hoja de filtros');await p.keyboard.press('Escape')}
  if(w===320)await p.screenshot({path:OUT+'/mk9_tasas_320.png'});
  ok(!mal.length&&!E.length,`[${w}${dark?' oscuro':''}] sin desbordamiento horizontal en las 7 pestañas ${mal.join(',')} ${E.join(' | ')}`);await c.close()}
await b.close()})();
