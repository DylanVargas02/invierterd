// Mascotas elegibles: inicio con «Elige tu compañero», saludo en el Resumen, cambio en Ajustes,
// tarjeta «Nuevo» para quien ya usaba Caoba y mascota al final de la guía paso a paso.
const {OUT,BASE,fonts,sinAviso}=require('./lib.js');
const {chromium}=require('playwright');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
(async()=>{const b=await chromium.launch();
const ctx=async(o)=>{const c=await b.newContext(Object.assign({viewport:{width:390,height:844}},o||{}));await sinAviso(c);await fonts(c);await require('./mkmock.js').routeMkt(c);return c};
const c=await ctx();const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
const sh=n=>p.screenshot({path:`${OUT}/mz_${n}.png`});
await p.goto(BASE);await p.waitForTimeout(2600);
// 1. Empezar abre «Elige tu compañero» con las cinco mascotas
await p.click('#wStart');await p.waitForTimeout(400);
const ops=await p.$$eval('[name=mzK]',L=>L.map(x=>x.value));
ok(JSON.stringify(ops)===JSON.stringify(['leon','tigre','aguila','elefante','toro']),'cinco mascotas: '+ops.join(', '));
const noms=await p.$$eval('.mz-opt',L=>L.map(x=>x.innerText.trim().replace(/\s+/g,' ')));
ok(/León rojo/.test(noms[0])&&/Tigre azul/.test(noms[1])&&/Águila amarilla/.test(noms[2])&&/Elefante verde/.test(noms[3])&&/Toro naranja/.test(noms[4]),'nombres y colores: '+noms.join(' · '));
ok(await p.$('.mz-prog[aria-valuenow="1"]'),'barra de pasos: paso 1 de 2');
ok(/Soy León/.test(await p.textContent('.mz-stage .mz-say')),'León habla por defecto');
await sh('1_elegir');
// Cada mascota se dibuja (SVG con su color) y cambia el globo
for(const [k,t] of [['tigre','Tigre'],['aguila','Águila'],['elefante','Elefante'],['toro','Toro']]){
  await p.click(`.mz-opt:has([value="${k}"])`);await p.waitForTimeout(150);
  ok(new RegExp('Soy '+t).test(await p.textContent('.mz-stage .mz-say'))&&await p.$(`.mz-stage [data-mz="${k}"] svg.mz-svg`),'al elegir '+t+' cambia el globo y el dibujo');
}
await p.click('.mz-opt:has([value="elefante"])');await p.waitForTimeout(150);await sh('2_elefante');
await p.click('#mzOk');await p.waitForTimeout(300);
// 2. Nombre con la mascota y paso 2 de 2; «Volver» regresa al selector
ok(await p.$('#qsF #oName')&&await p.$('.qs-mz[data-mz="elefante"]')&&await p.$('.mz-prog[aria-valuenow="2"]'),'paso 2: nombre, con Elefante y barra 2 de 2');
await sh('3_nombre');
await p.click('#qsBack');await p.waitForTimeout(200);ok(await p.$('[name=mzK][value="elefante"]:checked'),'Volver regresa al selector con Elefante marcado');
await p.click('#mzOk');await p.waitForTimeout(200);
await p.fill('#oName','Dylan');await p.click('#oNext');await p.waitForTimeout(500);
// 3. Saludo en el Resumen
const st=await p.evaluate(()=>JSON.parse(localStorage.getItem('alcancia.v1')||'{}'));
ok(st.mascota==='elefante'&&st.example===false,'se guarda la mascota con los datos ('+st.mascota+')');
const say=await p.textContent('.mz-res .mz-say').catch(()=>'');
ok(/Dylan/.test(say)&&/gastos de hoy/.test(say),'Resumen: la mascota saluda por nombre e invita a registrar: «'+say.trim()+'»');
await sh('4_resumen');
await p.click('.mz-res .mz-pet');await p.waitForTimeout(100);ok(await p.$('.mz-res .mz-pet.mz-pop'),'tocar la mascota la anima');
// 4. Cambiar a Toro en Ajustes; «Ninguna» la quita
await p.click('#setBtn');await p.waitForTimeout(300);
ok((await p.$$('[name=aMz]')).length===6,'Ajustes: 5 mascotas y «Ninguna»');
await p.click('.mz-set .mz-opt:has([value="toro"])');await p.waitForTimeout(300);await sh('5_ajustes');
await p.keyboard.press('Escape');await p.waitForTimeout(300);
ok(await p.$('.mz-res [data-mz="toro"]'),'Resumen muestra a Toro tras cambiarlo');
await p.click('#setBtn');await p.waitForTimeout(300);await p.click('.mz-set .mz-opt:has([value="no"])');await p.waitForTimeout(200);await p.keyboard.press('Escape');await p.waitForTimeout(300);
ok(!(await p.$('.mz-res'))&&!(await p.$('.mz-new')),'con «Ninguna» no aparece mascota ni la tarjeta de novedad');
// 5. Guía paso a paso: la mascota aparece al terminar
await p.click('#setBtn');await p.waitForTimeout(300);await p.click('.mz-set .mz-opt:has([value="aguila"])');await p.waitForTimeout(200);await p.keyboard.press('Escape');await p.waitForTimeout(300);
await p.click('#setBtn');await p.click('#aOnb');await p.waitForTimeout(300);await p.fill('#oName','Dylan');
for(let i=0;i<14;i++){if(await p.$('.o-mz'))break;if(await p.$('#gNo'))await p.click('#gNo');else if(await p.$('#onbLayer #oNext'))await p.click('#oNext');else break;await p.waitForTimeout(200)}
ok(await p.$('.o-mz[data-mz="aguila"]'),'final de la guía: Águila celebra');await sh('6_guia');
await c.close();
// 6. Quien ya usaba Caoba (sin mascota) ve la tarjeta «Nuevo: elige tu compañero»
const c2=await ctx();const q=await c2.newPage();q.on('pageerror',x=>E.push(x.message));
await q.addInitScript(()=>{if(!localStorage.getItem('alcancia.v1'))localStorage.setItem('alcancia.v1',JSON.stringify({ver:4,example:false,onboarded:true,name:'Ana',base:'DOP',rates:{DOP:1,USD:60.9,EUR:70.6},savings:[],loans:[],cards:[],expenses:[],incomes:[],paydays:[],transfers:[],catBudget:{},recurring:[],goals:[],pending:[],reminders:[],home:{on:false,partner:'',adj:0},emTarget:6,seenVer:'3.0'}))});
await q.goto(BASE);await q.waitForTimeout(2600);
ok(await q.$('.mz-new')&&(await q.$$('.mz-new .mz-svg')).length===5,'usuaria existente: tarjeta con las cinco mascotas');
await q.screenshot({path:`${OUT}/mz_7_nuevo.png`});
await q.click('#mzNewGo');await q.waitForTimeout(300);ok(await q.$('[name=mzK]')&&!(await q.$('.mz-prog')),'«Elegir» abre el selector (sin barra de pasos)');
await q.click('.mz-opt:has([value="leon"])');await q.click('#mzOk');await q.waitForTimeout(300);
ok(await q.$('.mz-res [data-mz="leon"]')&&!(await q.$('.mz-new')),'León elegido: saluda y la tarjeta desaparece');
const q2=await c2.newPage();await q.close();
await q2.addInitScript(()=>{const s=JSON.parse(localStorage.getItem('alcancia.v1'));if(s&&s.mascota==='leon'&&!sessionStorage.getItem('r')){delete s.mascota;localStorage.setItem('alcancia.v1',JSON.stringify(s));sessionStorage.setItem('r','1')}});
await q2.goto(BASE);await q2.waitForTimeout(2600);ok(await q2.$('.mz-new'),'sin mascota vuelve la tarjeta');await q2.click('#mzNewNo');await q2.waitForTimeout(200);
const s2=await q2.evaluate(()=>JSON.parse(localStorage.getItem('alcancia.v1')));ok(!(await q2.$('.mz-new'))&&s2.mascotaNo===true,'«Ahora no» oculta la tarjeta y se recuerda');
// 7. Modo oscuro y reducir movimiento: la pantalla se dibuja sin errores
const c3=await ctx({colorScheme:'dark',reducedMotion:'reduce'});const r=await c3.newPage();r.on('pageerror',x=>E.push(x.message));
await r.goto(BASE);await r.waitForTimeout(2600);await r.click('#wStart');await r.waitForTimeout(300);await r.click('.mz-opt:has([value="aguila"])');await r.waitForTimeout(200);
const an=await r.$eval('.mz-stage .mz-svg',e=>getComputedStyle(e).animationName);ok(an==='none','reducir movimiento apaga la animación ('+an+')');
await r.screenshot({path:`${OUT}/mz_8_oscuro.png`});
ok(E.length===0,'sin errores de página'+(E.length?': '+E.join(' | '):''));
await b.close()})();
