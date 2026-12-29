const {OUT,BASE,sinAviso}=require('./lib.js');
// Sección 1: registro sin fricción. Bienvenida con un solo botón, inicio en una pantalla, «Completa tu Caoba · X de 7»,
// preguntas del perfil desde el tercer día y medición con track(). El aviso de cuenta y el código se prueban en acct.js.
const {chromium}=require('playwright');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
(async()=>{const b=await chromium.launch();
for(const [w,h] of [[390,844],[1440,900]]){const tag=`[${w}] `;
  const c=await b.newContext({viewport:{width:w,height:h}});await sinAviso(c);
  await c.addInitScript(()=>{try{localStorage.setItem('alcancia.v1.consent','si');localStorage.setItem('alcancia.v1.novedad','3.4')}catch(e){}});
  const EV=[];await c.route(/rest\/v1\/usage_events/,r=>{EV.push(...JSON.parse(r.request().postData()));r.fulfill({status:201,body:''})});
  await c.route(/rest\/v1\/(?!usage_events)/,r=>r.fulfill({contentType:'application/json',body:'[]'}));
  const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
  await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());
  // Bienvenida
  const btns=await p.$$eval('.wel-act .btn',e=>e.map(x=>x.textContent.trim()));
  ok(btns.join('|')==='Ver el mercado|Registrar mis finanzas'&&/Ya tengo cuenta/.test(await p.textContent('#wLogin'))&&await p.$('.wel-sec #wDemo')&&await p.$('.wel-act > #wMkt.wel-start'),tag+'bienvenida: «Ver el mercado» primero, «Registrar mis finanzas» después, «Ya tengo cuenta» y el ejemplo');
  if(w===390)await p.screenshot({path:OUT+'/reg_bienvenida_m.png'});
  // Inicio en una pantalla
  // El foco inicial (con retardo) no le roba el campo a quien ya empezó a escribir: antes lo escrito en el monto caía en el nombre
  await p.evaluate(()=>{document.getElementById('wStart').click();document.getElementById('qsAmt').focus()});
  await p.waitForTimeout(150);await p.keyboard.type('7');await p.waitForTimeout(100);
  ok((await p.inputValue('#oName'))===''&&(await p.inputValue('#qsAmt'))==='7',tag+'escribir en el monto enseguida no termina en el nombre');
  await p.fill('#qsAmt','');
  ok((await p.$$('#qsF input:not([type=hidden])')).length===2&&!(await p.$('#oAge'))&&!(await p.$('#oProv')),tag+'inicio: solo nombre y saldo opcional; sin edad, provincia ni ocupación');
  await p.click('#oNext');ok(/nombre/.test(await p.textContent('#oErr')),tag+'el nombre es lo único obligatorio');
  if(w===390)await p.screenshot({path:OUT+'/reg_inicio_m.png'});
  await p.fill('#oName','Luis');await p.fill('#qsAmt','42,500');await p.click('#oNext');await p.waitForTimeout(500);
  let st=await p.evaluate(()=>JSON.parse(localStorage.getItem('alcancia.v1')));
  ok(st.onboarded&&!st.example&&st.name==='Luis'&&st.savings.length===1&&st.savings[0].principal===42500&&st.alta>0,tag+'directo al resumen con la cuenta principal de RD$42,500');
  ok(await p.evaluate(()=>!document.querySelector('#onbLayer .onb'))&&/Hola, Luis/.test(await p.textContent('body')),tag+'resumen a la vista');
  await p.evaluate(()=>dispatchEvent(new Event('pagehide')));await p.waitForTimeout(600);
  // Completa tu Caoba
  let t=await p.textContent('.cmp');ok(/Completa tu Caoba · 0 de 7/.test(t)&&/Agrega el banco de «Cuenta principal»/.test(t)&&(await p.$$('.cmp > .cmp-l li')).length===3,tag+'«Completa tu Caoba · 0 de 7», con los 3 próximos pasos a la vista');
  await p.click('.cmp [data-cmpno="tarjetas"]').catch(async()=>{await p.click('.cmp-more summary');await p.click('[data-cmpno="tarjetas"]')});await p.waitForTimeout(200);
  ok(/1 de 7/.test(await p.textContent('.cmp h2')),tag+'«No tengo» cuenta como paso hecho');
  await p.click('[data-cmp="cuenta"]');await p.waitForTimeout(300);ok(await p.$('.sheet'),tag+'cada paso abre su formulario');await p.keyboard.press('Escape');await p.waitForTimeout(200);
  await p.click('#cmpHide');await p.waitForTimeout(200);ok(!(await p.$('.cmp')),tag+'la tarjeta se puede ocultar');
  await p.click('#setBtn');await p.click('#aCmp');await p.waitForTimeout(300);ok(await p.$('.cmp'),tag+'y volver a mostrar desde Ajustes');
  if(w===390)await p.screenshot({path:OUT+'/reg_resumen_m.png',fullPage:true});else await p.screenshot({path:OUT+'/reg_resumen_d.png'});
  // Preguntas del perfil: no el primer día; sí desde el tercero, una a la vez
  ok(!(await p.$('.pq')),tag+'el primer día no hay preguntas de perfil');
  await p.evaluate(()=>{const S=JSON.parse(localStorage.getItem('alcancia.v1'));S.alta=Date.now()-2*864e5-6e4;localStorage.setItem('alcancia.v1',JSON.stringify(S))});
  await p.reload();await p.waitForTimeout(500);await p.evaluate(()=>document.getElementById('splash')?.remove());
  t=await p.textContent('.pq');ok(/1 de 4/.test(t)&&/¿Cuántos años tienes\?/.test(t)&&await p.$('#pqSkip'),tag+'tercer día: una pregunta con «Omitir»');
  await p.fill('#pqV','12');await p.click('#pqOk');ok(/número de años/.test(await p.textContent('#pqErr')),tag+'edad fuera de rango no se guarda');
  await p.click('#pqSkip');await p.waitForTimeout(200);ok(!(await p.$('.pq')),tag+'«Omitir»: no se pregunta otra cosa el mismo día');
  await p.evaluate(()=>{const S=JSON.parse(localStorage.getItem('alcancia.v1'));S.profAsk.at=Date.now()-864e5;localStorage.setItem('alcancia.v1',JSON.stringify(S))});
  await p.reload();await p.waitForTimeout(500);await p.evaluate(()=>document.getElementById('splash')?.remove());
  ok(/¿En qué provincia vives\?/.test(await p.textContent('.pq')),tag+'al día siguiente, la próxima pregunta (la omitida no se repite)');
  await p.selectOption('#pqV','Santiago');await p.click('#pqOk');await p.waitForTimeout(200);
  st=await p.evaluate(()=>JSON.parse(localStorage.getItem('alcancia.v1')));ok(st.profile.prov==='Santiago'&&!st.profile.age&&st.profAsk.skip.includes('age'),tag+'respuesta guardada en el perfil');
  // Medición
  const rr=EV.find(e=>e.event==='registro_rapido');
  ok(EV.some(e=>e.event==='empezar')&&rr&&rr.props&&typeof rr.props.seg==='number'&&rr.props.saldo===true,tag+`se mide el tiempo hasta el resumen (${rr&&rr.props&&rr.props.seg} s) sin enviar montos ni nombres`);
  ok(rr&&rr.props.seg<10,tag+'abrir → resumen en menos de 10 s');
  ok(!JSON.stringify(EV).match(/Luis|42500|42,500|Santiago/),tag+'la analítica no lleva nombre, montos ni provincia');
  ok(!E.length,tag+'sin errores de JavaScript '+E.join(' | '));await c.close()}
await b.close()})();
