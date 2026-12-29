const {OUT,BASE,BASE_WWW}=require('./lib.js');
const {chromium}=require('playwright');const {fonts}=require('./lib.js');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844}});await require('./lib.js').sinAviso(c);await fonts(c);
const ROWS=[{id:1,institution:'Banco Central de la República Dominicana',institution_type:'gobierno',product:'tasa_cambio',product_name:'Dólar · tasa de referencia',currency:'USD',rate:60.0061,rate_type:'compra',term_days:null,min_amount:null,valid_from:null,valid_to:null,observed_at:'2026-11-17T12:00:00Z',source_name:'Banco Central',source_url:'https://www.bancentral.gov.do/',status:'real',notes:null},
 {id:2,institution:'Banco Popular',institution_type:'banco',product:'certificado',product_name:'Certificado financiero',currency:'DOP',rate:9.75,rate_type:'nominal',term_days:180,min_amount:10000,valid_from:null,valid_to:null,observed_at:'2026-11-20T12:00:00Z',source_name:'Tarifario',source_url:'https://example.org/t',status:'por_verificar',notes:null}];
await c.route(/supabase\.co\/rest\/v1\/market_latest/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify(ROWS)}));
await require('./mkmock.js').routeMkt(c);let EV=[];await c.route(/supabase\.co\/rest\/v1\/usage_events/,r=>{EV.push(...JSON.parse(r.request().postData()));r.fulfill({status:201,body:''})});
const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
const sh=n=>p.screenshot({path:`${OUT}/f4_${n}.png`});
await p.goto(BASE);await p.waitForTimeout(2900);
ok(!(await p.$('#wGoogle'))&&!(await p.$('#wNew'))&&await p.$('#wStart')&&await p.$('#wLogin')&&await p.$('#wDemo')&&await p.$('#wMkt'),'bienvenida: Mercado, registrar finanzas, «Ya tengo cuenta» y ejemplo');
await p.click('#wStart');await p.waitForTimeout(400);ok(await p.$('.o-tree'),'guía');await sh('g1');
await p.fill('#oName','Dylan');await p.click('#oNext');await p.waitForTimeout(400);ok(/Hola, Dylan/.test(await p.textContent('body'))&&!(await p.$('#onbLayer .onb')),'inicio rápido: con el nombre va directo al resumen');
// La guía paso a paso sigue en Ajustes, ya sin preguntas de perfil
await p.click('#setBtn');await p.click('#aOnb');await p.waitForTimeout(300);await p.fill('#oName','Dylan');await p.click('#oNext');await p.waitForTimeout(300);
ok(!(await p.$('#oAge')),'la guía ya no pregunta edad, provincia ni ocupación');
// cuentas
await p.selectOption('#ac_e0','Banco Popular');await p.fill('#ac_a0','50000');await p.fill('#ac_40','4521');await p.click('#oNext');await p.waitForTimeout(300);
// ingresos: otro
await p.click('label.pill:has(input[value="otros"])');await p.waitForTimeout(250);ok(!(await p.$eval('#oSrcO',e=>e.hidden)),'otro ingreso abre recuadro');
await p.fill('#oSrcO_n','Pensión');await p.fill('#oSal','20000');await sh('g3');await p.click('#oNext');await p.waitForTimeout(300);
// inversiones: no
await p.click('#gNo');await p.waitForTimeout(300);
// tarjetas: sí
await p.click('#gYes');await p.waitForTimeout(300);await p.selectOption('#cd_e0','Banco BHD');await p.fill('#cd_l0','100000');await p.fill('#cd_b0','12000');await p.fill('#cd_d0','20');await p.click('#oNext');await p.waitForTimeout(300);
// prestamos: sí
await p.click('#gYes');await p.waitForTimeout(300);await p.selectOption('#ln_e0','Banreservas');await p.fill('#ln_a0','600000');await p.fill('#ln_r0','12');await p.fill('#ln_m0','48');await p.fill('#ln_p0','10');await p.waitForTimeout(200);
const lc=await p.textContent('#ln_x0');ok(/Tu cuota mensual/.test(lc),'préstamo: cuota en vivo · '+lc.replace(/\s+/g,' ').slice(0,90));await sh('g6');await p.click('#oNext');await p.waitForTimeout(300);
ok(!(await p.textContent('.onb h2')).includes('anoten solos'),'sin paso de correo');
// fijos
await p.click('#oNext');await p.waitForTimeout(400);await sh('g9');
ok(await p.$('.o-tree.big'),'listo con árbol grande');await p.click('#oNext');await p.waitForTimeout(900);
ok(!(await p.$('#mcGo')),'no ofrece conectar Gmail');
const st=await p.evaluate(()=>JSON.parse(localStorage.getItem('alcancia.v1')));
ok(st.onboarded&&!st.example,'datos reales');ok(!st.profile||!st.profile.age,'sin datos de perfil en el registro');ok(st.customCats&&st.customCats.inc.some(x=>x.n==='Pensión'),'tipo de ingreso Pensión guardado');
ok(st.loans[0]&&st.loans[0].type==='Vehículo','préstamo creado');ok(!st.pending.length&&!st.pendingInv.length,'sin pendientes del correo');
// préstamo: estado
const ls=await p.evaluate(()=>{const S=JSON.parse(localStorage.getItem('alcancia.v1'));return S.loans[0]});
// gasto con Otro nuevo y cuenta nueva
await p.click('#qaExp');await p.waitForTimeout(300);await p.fill('#eAmt','1500');await p.click('label.cp:has(input[value="otros"])');await p.fill('#eOtro_n','Mascotas');
await p.click('#eAddAcc');await p.selectOption('#eNe','APAP');await p.fill('#eNb','8000');await sh('e1');await p.click('#eSave');await p.waitForTimeout(400);
const st2=await p.evaluate(()=>JSON.parse(localStorage.getItem('alcancia.v1')));const sv=st2.savings.find(s=>s.entity==='APAP');
ok(st2.customCats.exp.some(x=>x.n==='Mascotas'),'categoría Mascotas guardada');ok(sv&&Math.abs(sv.principal-6500)<0.01,'cuenta nueva APAP con 8000-1500='+(sv&&sv.principal));
// Crédito → préstamo → abono
await p.click('[data-tab="movimientos"]');await p.waitForTimeout(300);ok(await p.$('[data-ms="gastos"][aria-pressed="true"]'),'Movimientos: gastos');await p.click('[data-ms="ingresos"]');await p.waitForTimeout(300);ok(await p.$('#bdn')||await p.$('.bdn'),'Movimientos: ingresos');
await p.click('[data-tab="cuentas"]');await p.waitForTimeout(300);ok((await p.$$('.acard')).length===2,'Cuentas: 2 tarjetas de cuenta');ok(/•••• 4521/.test(await p.textContent('#view')),'últimos 4 dígitos visibles');
await p.click('[data-cu="conectadas"]');await p.waitForTimeout(200);ok(/Ninguna entidad ofrece conexión/.test(await p.textContent('#view')),'Conectadas: estado vacío honesto');
await p.click('[data-tab="inversion"]');await p.waitForTimeout(300);ok(/Aún no registras inversiones/.test(await p.textContent('#view')),'Inversión sin cuentas mezcladas');
await p.click('[data-tab="cuentas"]');await p.click('[data-cu="credito"]');await p.waitForTimeout(300);await p.click('[data-cs="prestamos"]');await p.waitForTimeout(300);
await p.click('[data-loan]');await p.waitForTimeout(300);const before=await p.textContent('.la-kpi');await sh('l1');
await p.click('#lpA');await p.waitForTimeout(300);await p.fill('#lpAmt','50000');await p.waitForTimeout(200);const prev=await p.textContent('#lpPrev');ok(/Ahorras en intereses/.test(prev),'abono: vista previa · '+prev.replace(/\s+/g,' ').slice(0,120));await sh('l2');
await p.click('#lpOk');await p.waitForTimeout(400);const after=await p.textContent('.la-kpi');ok(before!==after,'abono recalcula');await sh('l3');
// borrar préstamo con mantener 3 s
await p.click('#lpDel');await p.waitForTimeout(300);const hb=await p.$('#hcHold');const bx=await hb.boundingBox();await p.mouse.move(bx.x+20,bx.y+20);await p.mouse.down();await p.waitForTimeout(1500);await p.mouse.up();await p.waitForTimeout(200);
ok(!(await p.$('#hcYes')),'soltar antes de 3 s no confirma');await p.mouse.down();await p.waitForTimeout(3300);await p.mouse.up();ok(await p.$('#hcYes'),'3 s → pide confirmar');await p.click('#hcYes');await p.waitForTimeout(300);
ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('alcancia.v1')).loans.length===0),'préstamo eliminado');
// recordatorio
await p.evaluate(()=>document.querySelector('[data-tab="resumen"]').click());await p.waitForTimeout(300);await p.click('#calOpen');await p.waitForTimeout(300);await p.click('#clAdd');await p.waitForTimeout(200);await p.click('#caRem');await p.waitForTimeout(200);
await p.fill('#rT','Pagar marbete');await p.click('form#f button[type=submit]');await p.waitForTimeout(300);ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('alcancia.v1')).reminders.length===1),'recordatorio guardado');
// ajustes
await p.click('#setBtn');await p.waitForTimeout(300);ok(!(await p.$('#aHome')),'sin hogar compartido');await sh('s1');ok(!(await p.$('#aMail')),'Ajustes sin conectar correo');await p.click('#aCats');await p.waitForTimeout(300);ok(/Mascotas/.test(await p.textContent('.mc')),'mis categorías');await p.keyboard.press('Escape');
// mercado
await p.click('[data-tab="mercado"]');await p.waitForTimeout(2000);
const mt=await p.textContent('#view');ok(/Banco Central/.test(mt)&&/Fuente/.test(mt)&&!/simulad/i.test(mt),'Mercado: datos reales del BCRD con fuente, sin simulados');
await p.click('[data-mks="moneda"]');await p.waitForTimeout(300);ok(await p.$('#mkFx svg path'),'gráfico del dólar con fechas reales');await p.evaluate(()=>document.querySelector('#mkFx').scrollIntoView({block:'center'}));await p.waitForTimeout(100);const bb=await (await p.$('#mkFx svg')).boundingBox();await p.mouse.click(bb.x+bb.width*.6,bb.y+40);await p.waitForTimeout(150);ok(!(await p.$eval('#mkFx .lc-tip',e=>e.hidden)),'tooltip en la línea');await sh('m1');
await p.click('[data-mks="inversion"]');await p.waitForTimeout(300);await p.click('[data-tz="notas"]');await p.waitForTimeout(200);await p.locator('[data-tzo]:visible').first().click();await p.waitForTimeout(600);ok(await p.$('.sheet'),'ficha de una Nota del BCRD');await sh('m2');await p.keyboard.press('Escape');
await p.click('[data-tz="fondos"]');await p.waitForTimeout(300);await p.click('.tz-ctx summary');await p.waitForTimeout(200);ok((await p.$$('[data-fondo]')).length>10,'fondos cerrados con valor cuota');await sh('m3');
ok(EV.length===0||EV.every(e=>!JSON.stringify(e).match(/Dylan|50000|4521|Pensi/)),'analítica: sin consentimiento no se envía nada sensible ('+EV.length+' eventos)');
console.log(E.length?'ERRORES:\n'+E.join('\n'):'sin errores de página');await b.close()})();
