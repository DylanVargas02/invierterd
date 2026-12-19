const {OUT,BASE,BASE_WWW}=require('./lib.js');
const {chromium}=require('playwright');const {execSync}=require('child_process');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
const st=p=>p.evaluate(()=>JSON.parse(localStorage.getItem('alcancia.v1')));
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844},acceptDownloads:true});await require('./lib.js').sinAviso(c);await c.addInitScript(()=>{try{localStorage.setItem('alcancia.v1.consent','no')}catch(e){}});
let SUP=[];await c.route(/rest\/v1\/support_tickets/,r=>{SUP.push(JSON.parse(r.request().postData()));r.fulfill({status:201,body:''})});
await c.route(/rest\/v1\/market_latest/,r=>r.fulfill({contentType:'application/json',body:'[]'}));
const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
await p.goto(BASE);await p.waitForTimeout(500);await p.evaluate(()=>document.getElementById('splash')?.remove());
// Bienvenida
ok((await p.$$('.wv')).length===3&&await p.$('#wMkt')&&await p.$('#wPriv'),'bienvenida con vista previa, mercado y enlaces legales');
await p.click('#wPriv');await p.waitForTimeout(200);const pt=await p.textContent('.sheet');ok(/Qué información recopila/.test(pt)&&/terceros/.test(pt)&&/eliminen tus datos/.test(pt)&&/Cookies/.test(pt),'política de privacidad completa sobre la bienvenida');
ok(await p.evaluate(()=>{const r=document.querySelector('.sheet').getBoundingClientRect();return document.elementFromPoint(r.left+20,r.top+40).closest('.sheet')!==null}),'la política se ve encima de la bienvenida');
await p.keyboard.press('Escape');await p.click('#wTerms');ok(/No es asesoría/.test(await p.textContent('.sheet')),'términos de uso');await p.keyboard.press('Escape');
await p.click('#wStart');await p.click('#mzOk');await p.fill('#oName','Ana');for(let i=0;i<12;i++){if(await p.$('#gNo'))await p.click('#gNo');else if(await p.$('#onbLayer #oNext'))await p.click('#oNext');else break;await p.waitForTimeout(120)}
await p.waitForTimeout(1200);await p.evaluate(()=>document.querySelector('#layer').innerHTML='');
ok(!(await p.$('#novOk')),'quien empieza no ve el aviso de novedades');
// datos
await p.click('#qaExp');await p.fill('#eAmt','2500');await p.click('#eSave').catch(()=>p.click('#f [type=submit]'));await p.waitForTimeout(300);
await p.click('#qaInc');await p.fill('#eAmt','60000');await p.click('#eSave').catch(()=>p.click('#f [type=submit]'));await p.waitForTimeout(300);
// Menú de la inicial
await p.click('#accBtn');await p.waitForTimeout(200);const mt=await p.textContent('.sheet');
ok(/Perfil financiero en uso/.test(mt)&&await p.$('#meMine')&&await p.$('#meAdd')&&await p.$('#meAdm')&&await p.$('#meLogin'),'menú de la inicial: mi perfil, agregar, administrar e iniciar sesión');
ok(/Otro correo/.test(mt),'explica la diferencia entre perfil y otro correo');
await p.click('#meAdd');await p.fill('#pfN','Mamá');await p.click('label.pill:has(input[name=pfK][value="persona"])');await p.click('#f [type=submit]');await p.waitForTimeout(400);
let S=await st(p);ok(S.profiles.list.some(x=>x.kind==='persona')&&S.expenses.length===0,'perfil de otra persona, vacío y separado');
await p.click('#accBtn');await p.click('[data-me-prof="p1"]');await p.waitForTimeout(300);S=await st(p);ok(S.expenses.length===1,'cambiar de perfil desde el menú');
// Excel
await p.click('#setBtn');await p.click('#aXl');await p.waitForTimeout(200);
const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#f [type=submit]')]);const f=OUT+'/caoba.xlsx';await dl.saveAs(f);
const py=execSync(`python3 -c "
import openpyxl
wb=openpyxl.load_workbook('${f}')
print('|'.join(wb.sheetnames))
ws=wb['Gastos'];print(ws.freeze_panes,ws.auto_filter.ref,ws['A2'].is_date,ws['F2'].value,ws['F2'].number_format)
print([ (c.value) for c in ws[ws.max_row]][:7])
print(wb['Resumen patrimonial']['A2'].value, round(wb['Resumen patrimonial']['B2'].value,2))
"`).toString();console.log(py.trim().split('\n').map(l=>'   '+l).join('\n'));
const L=py.trim().split('\n');ok(L[0].split('|').length===11&&L[0].includes('Bonos')&&L[0].includes('Historial de pagos y cupones'),'11 hojas, una por sección');
ok(/^A2 A1:G2 True 2500/.test(L[1]),'encabezado fijo, filtro, fecha y monto con formato');ok(/SUBTOTAL\(9,G2:G2\)/.test(L[2]),'total con SUBTOTAL que respeta los filtros');ok(/Patrimonio neto/.test(L[3]),'resumen patrimonial');
ok(/^caoba-personal-\d{4}-\d\d-\d\d\.xlsx$/.test(dl.suggestedFilename()),'nombre con perfil y fecha: '+dl.suggestedFilename());
// Soporte
await p.click('#setBtn');await p.click('#aSup');await p.waitForTimeout(200);ok((await p.$$('.faq details')).length>=6,'preguntas frecuentes');
await p.fill('#supB','Mi tarjeta es 4111 1111 1111 1111 y no carga');await p.click('#f [type=submit]');await p.waitForTimeout(200);ok(/tarjeta o de cuenta/.test(await p.textContent('#err')),'no deja enviar números de tarjeta');
await p.fill('#supB','El gráfico de gastos no muestra la categoría Transporte.');await p.click('label.pill:has(input[name=supK][value="error"])');await p.click('#f [type=submit]');await p.waitForTimeout(500);
ok(SUP.length===1&&SUP[0].kind==='error'&&SUP[0].tech&&SUP[0].tech.p==='web'&&!/@/.test(SUP[0].contact||''),'mensaje de soporte enviado con tipo y datos técnicos');ok(/Mensaje enviado/.test(await p.textContent('.sheet')),'confirmación sin prometer plazos');await p.click('#supOk');
// Novedades
await p.click('#setBtn');await p.click('#aNov');ok(/Versión 3\.0/.test(await p.textContent('.sheet'))&&/Versión 2\.0/.test(await p.textContent('.sheet')),'historial de actualizaciones');await p.keyboard.press('Escape');
await p.evaluate(()=>localStorage.setItem('alcancia.v1.novedad','2.0'));await p.reload();await p.waitForTimeout(3600);ok(/Versión 3\.0/.test(await p.textContent('.sheet')||''),'aviso de la versión nueva al entrar');await p.click('#novOk');
await p.reload();await p.waitForTimeout(3600);ok(!(await p.$('#novOk')),'el aviso aparece una sola vez por versión');
console.log(E.length?'ERRORES:\n'+E.join('\n'):'sin errores de página');await b.close()})();
