const {OUT,BASE,BASE_WWW}=require('./lib.js');
const {chromium}=require('playwright');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
const st=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('alcancia.v1')));
const iso=t=>{const d=new Date(t);return new Date(d.getTime()-d.getTimezoneOffset()*6e4).toISOString().slice(0,10)};
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844}});await require('./lib.js').sinAviso(c);await c.addInitScript(()=>{try{localStorage.setItem('alcancia.v1.consent','no')}catch(e){}});
await c.route(/rest\/v1\//,r=>r.fulfill({contentType:'application/json',body:'[]'}));const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());
await p.click('#wStart');await p.click('#mzOk');await p.fill('#oName','Dylan');for(let i=0;i<12;i++){if(await p.$('#gNo'))await p.click('#gNo');else if(await p.$('#onbLayer #oNext'))await p.click('#oNext');else break;await p.waitForTimeout(120)}
await p.waitForTimeout(1200);await p.evaluate(()=>document.querySelector('#layer').innerHTML='');
// 1. Formulario por bloques: certificado
await p.click('[data-tab="inversion"]');await p.click('#heroAdd');await p.waitForTimeout(150);ok((await p.$$('.itile')).length>=8,'elegir instrumento con tarjetas visuales');
await p.click('[data-it="Certificado"]');await p.waitForTimeout(200);
ok((await p.$$('#f .fb')).length>=5&&!(await p.$eval('#sAdv',e=>e.open)),'formulario en bloques con «Más detalles» plegado');
ok(/Falta/.test(await p.textContent('#sProg')),'indica qué datos faltan');
const vis=await p.evaluate(()=>[...document.querySelectorAll('#layer input:not([type=hidden]),#layer select')].filter(e=>e.offsetParent&&e.type!=='radio').length);ok(vis<=13,'campos visibles al inicio: '+vis+' (antes 23)');
await p.click('[data-help="tasa"]');ok(/Nominal/.test(await p.textContent('.hlp-t')),'ayuda breve de tasa nominal y efectiva');
await p.selectOption('#sEnt',{index:2});await p.fill('#sAmt','100000');await p.fill('#sRate','10');await p.click('label.pill:has(input[value="efectiva"])');
await p.click('label.pill:has(input[name=sMode][value="meses"])');await p.fill('#sMon','12');await p.fill('#sStart',iso(Date.now()-400*864e5));
ok(/completos/.test(await p.textContent('#sProg')),'progreso: datos esenciales completos');
await p.click('#sAdv summary');await p.fill('#sIss','Banco BHD');await p.fill('#sCode','CF-778');await p.fill('#sPub','10.5');await p.uncheck('#sRen');
await p.click('#f [type=submit]');await p.waitForTimeout(300);
let S=await st(p);const cf=S.savings.find(s=>s.type==='Certificado');
ok(cf&&cf.issuer==='Banco BHD'&&cf.rateKind==='efectiva'&&cf.ratePub===10.5&&cf.renew===false&&cf.createdAt>Date.now()-60e3&&cf.start<Date.now()-300*864e5,'certificado con emisor, TEA, tasa publicada; fecha de inversión distinta de la de registro');
ok(/Vencida/.test(await p.textContent('#view')),'vencido sin renovación');
// 2. Bono
await p.click('#heroAdd');await p.click('[data-it="Bono"]');await p.waitForTimeout(200);ok(/Nuevo bono/.test(await p.textContent('.sheet h3')),'el bono tiene su propio formulario');
await p.fill('#bIss','Ministerio de Hacienda');await p.fill('#bFace','100000');await p.fill('#bPrice','100');await p.fill('#bCpn','8');await p.selectOption('#bFreq','6');
await p.fill('#bBuy',iso(Date.now()-370*864e5));await p.fill('#bDue',iso(Date.now()+(3*365-370)*864e5));await p.click('.adv-d summary');await p.uncheck('#bIsr');await p.waitForTimeout(150);
const calc=await p.textContent('#bCalc');ok(/RD\$4,000\.00/.test(calc)&&/8\.0\d %/.test(calc),'cupón semestral 8 % sobre 100,000 = 4,000; YTM ≈ 8 % · '+calc.slice(0,140));
await p.click('#f [type=submit]');await p.waitForTimeout(300);S=await st(p);const bo=S.savings.find(s=>s.bond);
ok(bo&&bo.bond.face===100000&&bo.bond.cpn===8&&bo.bond.freq===6&&bo.issuer==='Ministerio de Hacienda','bono guardado con nominal, cupón y frecuencia');
await p.evaluate(id=>{const e=document.querySelector(`[data-edit-s="${id}"]`);e.closest('details')&&(e.closest('details').open=true);e.click()},bo.id);await p.waitForTimeout(300);
let t=await p.textContent('.sheet');ok(/Tasa cupón/.test(t)&&/Rendimiento al vencimiento/.test(t)&&/Intereses devengados/.test(t)&&/Ganancia o pérdida de capital/.test(t)&&/Cupones cobrados/.test(t),'ficha separa cupón, YTM, devengados, ganancia de capital y flujo');
const pend=(await p.$$('[data-cpn]')).length;ok(pend>=2,'cupones pasados por registrar: '+pend);
await p.click('[data-cpn]');await p.waitForTimeout(200);ok(/4,000\.00/.test(await p.textContent('.sheet .lead-s')),'pago esperado prellenado');await p.click('#f [type=submit]');await p.waitForTimeout(300);
S=await st(p);const b2=S.savings.find(s=>s.bond);ok(b2.bond.pays.length===1&&S.incomes.some(i=>i.bondCpn===b2.id&&i.amt===4000),'cupón registrado como ingreso y en el historial del bono');
const v0=await p.evaluate(id=>0,b2.id);ok(!(S.incomes.filter(i=>i.bondCpn).length>1),'sin duplicar el flujo');
await p.keyboard.press('Escape');
// 3. Bono incompleto
await p.click('#heroAdd');await p.click('[data-it="Bono"]');await p.fill('#bFace','50000');await p.click('#f [type=submit]');await p.waitForTimeout(300);S=await st(p);ok(S.savings.filter(s=>s.bond).length===2,'bono con datos pendientes se puede guardar');
// 4. Cuenta de ahorro con intereses
await p.click('[data-tab="cuentas"]');await p.click('#heroAdd');await p.waitForTimeout(200);
await p.selectOption('#sEnt',{index:1});await p.fill('#sAmt','120000');ok(await p.$eval('#sPays',e=>!e.checked),'una cuenta nueva no supone que paga intereses');
await p.check('#sPays');await p.fill('#sRate','6');await p.fill('#sStart',iso(Date.now()-365*864e5));await p.fill('#sRFrom',iso(Date.now()-365*864e5));await p.click('#sAdv summary');await p.uncheck('#sIsr');
const sw=await p.$eval('#sColF',e=>e.getBoundingClientRect()),l4=await p.$eval('#s4F',e=>e.getBoundingClientRect());ok(sw.top>=l4.bottom-1||sw.bottom<=l4.top+1,'selector de color sin superponerse');
await p.click('label.sw:has(input[name=sCol][value="4"])');ok(await p.$eval('#sPrev',e=>getComputedStyle(e).getPropertyValue('--c1').trim().length>0),'vista previa de la tarjeta');
await p.click('#f [type=submit]');await p.waitForTimeout(300);S=await st(p);const ac=S.savings.find(s=>s.rate===6&&s.type==='Cuenta de ahorro');
await p.evaluate(id=>document.querySelector(`[data-edit-s="${id}"]`).click(),ac.id);await p.waitForTimeout(300);t=await p.textContent('.sheet');
const est=120000*(Math.pow(1+.06/12,12)-1);const m=t.match(/Intereses estimados\+RD\$([\d,]+\.\d\d)/);ok(m&&Math.abs(+m[1].replace(/,/g,'')-est)<15,'intereses estimados '+(m&&m[1])+' ≈ '+est.toFixed(2));
ok(/Intereses acreditados/.test(t),'distingue intereses estimados de acreditados');
await p.click('#adCr');await p.fill('#crA','7300');await p.click('#f [type=submit]');await p.waitForTimeout(300);S=await st(p);const ac2=S.savings.find(s=>s.id===ac.id);
ok(ac2.principal===127300&&ac2.credits.length===1&&ac2.accrFrom>Date.now()-864e5,'intereses acreditados se suman al saldo y reinician la estimación');
await p.click('#adEd');await p.fill('#sRate','5');await p.click('#f [type=submit]');await p.waitForTimeout(300);S=await st(p);ok(S.savings.find(s=>s.id===ac.id).rateHist.length===1,'cambio de tasa guarda el historial');
// 5. Identidades
await p.keyboard.press('Escape');await p.click('#setBtn');ok((await p.$$('[name=aSkin]')).length===5,'Ajustes: cinco identidades');ok(!(await p.evaluate(()=>document.documentElement.getAttribute('data-skin'))),'azul financiero por defecto');
await p.click('label.skin:has(input[value="oscuro"])');await p.waitForTimeout(200);ok(await p.evaluate(()=>document.documentElement.getAttribute('data-skin'))==='oscuro'&&(await st(p)).skin==='oscuro','cambiar a Premium oscuro y guardarlo');
await p.click('label.skin:has(input[value="azul"])');
console.log(E.length?'ERRORES:\n'+E.join('\n'):'sin errores de página');await b.close()})();
