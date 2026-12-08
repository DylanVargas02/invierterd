// Bóveda cifrada de la app Android, lado JavaScript: migración, fallas, recuperación, purga, escrituras de emergencia y cédula.
// El lado nativo (cifrado con Android Keystore) se prueba en el emulador (androidTest/boveda); aquí el plugin se simula
// en Node con el mismo contrato (ver bovmock.js).
const {BASE}=require('./lib.js');
const {chromium}=require('playwright');
const {nuevaBoveda,telefono,sinSplash,abrir,ls,lsKeys,sembrar,guia,tema,sha,SENS,KEY,wait}=require('./bovmock.js');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};

(async()=>{const b=await chromium.launch();
 // A · Instalación nueva con bóveda: todo lo sensible va cifrado desde el principio
 const VA=nuevaBoveda();const pa=await telefono(b,VA);await abrir(pa,800);
 ok(VA.migrado&&Object.keys(VA.datos).length===0,'instalación nueva: marca de migración sin datos que mover');
 await guia(pa,'Ana');await wait(800);
 const sA=JSON.parse(VA.datos[KEY]||'null');ok(sA&&sA.name==='Ana'&&!sA.example,'el estado se guarda en la bóveda');
 ok(await ls(pa,KEY)===null,'nada del estado en localStorage');
 ok(!(KEY in VA.prefs),'ni en Preferences (texto plano)');
 await abrir(pa);ok((await pa.textContent('body')).includes('Ana'),'al reabrir, los datos salen de la bóveda');
 ok(pa.E.length===0,'sin errores (A): '+pa.E.join(' | '));
 const BASE_STATE=VA.datos[KEY];

 // B · Migración desde una versión anterior: texto plano → bóveda, hash verificado, luego se borra y se purga
 const st=JSON.parse(BASE_STATE);st.name='Migrada';st.savings=(st.savings||[]).concat([{id:'zz9',name:'Cuenta Ficticia Z9',entity:'Banco Ficticio',type:'Cuenta de ahorro',cur:'DOP',principal:777777,rate:0,start:Date.now()-864e5,months:1,open:true,isr:false,liquid:true}]);
 st.mail=Object.assign({},st.mail||{},{keepCed:true});st._upd=Date.now()-60e3;
 const ESTADO=JSON.stringify(st),AUTH=JSON.stringify({access_token:'AT-fict',refresh_token:'RT-fict',expires_at:Math.floor(Date.now()/1000)+3600,user:{id:'u1',email:'z9@ejemplo.com'}}),CORREOS='["z9@ejemplo.com"]';
 const VB=nuevaBoveda({prefs:{[KEY]:ESTADO}});const pb=await telefono(b,VB);
 await sembrar(pb,{[KEY]:ESTADO,[KEY+'.auth']:AUTH,[KEY+'.correos']:CORREOS,[KEY+'.ced']:'00112345678',[KEY+'.view']:'cuentas',[KEY+'.consent']:'no',[KEY+'.novedad']:'3.0'});
 await abrir(pb,2000);
 ok(VB.migrado,'migración: marca puesta');
 ok(VB.datos[KEY+'.auth']===AUTH&&sha(VB.datos[KEY+'.auth'])===sha(AUTH),'sesión migrada idéntica (hash igual)');
 ok(VB.datos[KEY+'.correos']===CORREOS,'correos migrados idénticos');
 const sB=JSON.parse(VB.datos[KEY]);ok(sB.name==='Migrada'&&sB.savings.some(x=>x.name==='Cuenta Ficticia Z9'&&x.principal===777777),'estado migrado con sus cuentas y montos');
 ok(sB.mail.keepCed===false,'la opción de recordar la cédula queda apagada');
 ok(!JSON.stringify(VB.datos).includes('00112345678'),'la cédula no pasa a la bóveda');
 const kB=await lsKeys(pb);ok(!kB.some(k=>SENS.test(k)),'texto plano sensible borrado de localStorage: '+kB.filter(k=>SENS.test(k)).join(','));
 ok(!kB.includes(KEY+'.ced'),'cédula borrada de localStorage');
 ok(kB.includes(KEY+'.view')&&kB.includes(KEY+'.consent'),'las preferencias no sensibles se quedan');
 ok(!(KEY in VB.prefs),'copia en Preferences borrada');
 ok(VB.purga&&VB.conservar&&VB.conservar[KEY+'.view']==='cuentas'&&!Object.keys(VB.conservar).some(k=>SENS.test(k)||k===KEY+'.ced'),'purga física programada conservando solo lo no sensible');
 ok(VB.llamadas.indexOf('programarPurga')>VB.llamadas.indexOf('migrar'),'la purga se programa después de migrar');
 // Arranque en frío tras la purga: localStorage vacío, se restauran las preferencias y los datos salen de la bóveda
 await abrir(pb,1200);
 ok(!VB.purga&&VB.conservar===null,'purga terminada y confirmada');
 ok(await ls(pb,KEY+'.view')==='cuentas'&&await ls(pb,KEY+'.consent')==='no','preferencias restauradas tras la purga');
 ok((await lsKeys(pb)).every(k=>!SENS.test(k)&&k!==KEY+'.ced'),'después de la purga no hay nada sensible en localStorage');
 ok((await pb.textContent('body')).includes('Cuenta Ficticia Z9'),'la app muestra las cuentas migradas');
 ok(pb.E.length===0,'sin errores (B): '+pb.E.join(' | '));

 // C · Falla en la migración: no se borra nada y se reintenta al siguiente arranque
 const VC=nuevaBoveda({falla:{migrar:1,guardar:0}});const pc=await telefono(b,VC);
 await sembrar(pc,{[KEY]:ESTADO,[KEY+'.auth']:AUTH});await abrir(pc,1500);
 const lc=JSON.parse(await ls(pc,KEY)||'{}');ok(!VC.migrado&&lc.name==='Migrada'&&lc.savings.some(x=>x.name==='Cuenta Ficticia Z9')&&await ls(pc,KEY+'.auth')===AUTH,'falla: el texto plano queda intacto (estado y sesión)');
 if(await ls(pc,KEY)!==ESTADO)console.log('   nota: el arranque guardó el estado (difiere en: '+Object.keys(lc).filter(k=>JSON.stringify(lc[k])!==JSON.stringify(st[k])).join(',')+')');
 ok(!VC.purga,'falla: no se programa la purga');
 await tema(pc,'dark');await wait(300);ok(JSON.parse(await ls(pc,KEY)).theme==='dark','falla: la app sigue guardando normalmente');
 await abrir(pc,1500);ok(VC.migrado&&JSON.parse(VC.datos[KEY]).theme==='dark'&&await ls(pc,KEY)===null,'reintento al reabrir: migra con el último cambio');
 ok(pc.E.length===0,'sin errores (C): '+pc.E.join(' | '));

 // D · Hash devuelto distinto: no se borra el texto plano; el siguiente arranque reconcilia
 const VD=nuevaBoveda({hashMalo:true});const pd=await telefono(b,VD);
 await sembrar(pd,{[KEY]:ESTADO,[KEY+'.auth']:AUTH});await abrir(pd,1500);
 ok(JSON.parse(await ls(pd,KEY)||'{}').name==='Migrada'&&await ls(pd,KEY+'.auth')===AUTH&&!VD.purga,'hash distinto: no se borra nada');
 VD.hashMalo=false;await abrir(pd,1500);
 ok(await ls(pd,KEY)===null&&await ls(pd,KEY+'.auth')===null&&VD.datos[KEY+'.auth']===AUTH&&VD.purga,'al reabrir: se reconcilia, se recifra y se borra');

 // E · Cambios durante la migración: se guardan cifrados antes de borrar
 const VE=nuevaBoveda({demora:900});const pe=await telefono(b,VE);
 await sembrar(pe,{[KEY]:ESTADO});await pe.goto(pe.base);await wait(250);await sinSplash(pe);await tema(pe,'dark');await wait(3000);
 ok(VE.migrado&&JSON.parse(VE.datos[KEY]).theme==='dark','cambio hecho durante la migración: queda en la bóveda');
 ok(await ls(pe,KEY)===null,'y el texto plano se borra después');
 ok(!(KEY in VE.prefs),'y no reaparece la copia en Preferences');
 // Guardado justo antes de terminar la migración: la copia de Preferences programada no debe recrearse después de borrarla
 const VE2=nuevaBoveda({demora:500,prefs:{[KEY]:ESTADO}});const pe2=await telefono(b,VE2);
 await sembrar(pe2,{[KEY]:ESTADO});await pe2.goto(pe2.base);await wait(250);await sinSplash(pe2);
 await pe2.waitForFunction(()=>window.CAOBA_BOVEDA&&window.CAOBA_BOVEDA()==='migrando',null,{timeout:5000}).catch(()=>{});
 await wait(320);await tema(pe2,'dark');await wait(2500);
 ok(VE2.migrado&&!(KEY in VE2.prefs)&&JSON.parse(VE2.datos[KEY]).theme==='dark','guardado al final de la migración: queda cifrado y sin copia en Preferences');

 // F · Ambas ranuras dañadas: datos de ejemplo, aviso de recuperación, nada se sube a la nube
 const VF=nuevaBoveda({migrado:true,corrupto:[KEY]});const pf=await telefono(b,VF);let subidas=0;
 await pf.context().route(/rest\/v1\/app_state/,r=>{if(r.request().method()!=='GET')subidas++;r.fulfill({contentType:'application/json',body:'[]'})});
 await abrir(pf,1200);
 ok(!!(await pf.$('#bovCuenta'))&&!!(await pf.$('#bovImp')),'datos ilegibles: ofrece entrar a la cuenta o importar un respaldo');
 ok(/No pudimos leer/.test(await pf.textContent('#layer')),'explica lo que pasó');
 ok(subidas===0,'no se sube nada a la nube');
 await pf.click('#bovCuenta');await wait(300);ok(!!(await pf.$('#aEmail')),'«Entrar a mi cuenta» abre el inicio de sesión');

 // G · Se usó la ranura anterior: aviso
 const VG=nuevaBoveda({migrado:true,datos:{[KEY]:ESTADO},anterior:[KEY]});const pg=await telefono(b,VG);await pg.goto(pg.base);await wait(250);await sinSplash(pg);
 await pg.waitForSelector('.toast',{timeout:4000}).catch(()=>{});ok(/copia anterior/.test(await pg.textContent('body')),'ranura anterior: avisa');

 // H · La bóveda no acepta una escritura: copia de emergencia, se cancela la purga y se recifra al reabrir
 const VH=nuevaBoveda({migrado:true,datos:{[KEY]:ESTADO},purga:false});const ph=await telefono(b,VH);await abrir(ph,800);
 VH.purga=true;VH.conservar={};VH.falla.guardar=99;await tema(ph,'dark');await wait(2500);
 ok(JSON.parse(await ls(ph,KEY)||'{}').theme==='dark','emergencia: el cambio queda guardado (texto plano temporal)');
 ok(JSON.parse(await ls(ph,KEY+'.bovPendiente')||'{}')[KEY]==='v','emergencia: queda marcado para recifrar');
 ok(!VH.purga,'emergencia: se cancela la purga programada');
 VH.falla.guardar=0;await abrir(ph,1500);
 ok(JSON.parse(VH.datos[KEY]).theme==='dark'&&await ls(ph,KEY)===null&&await ls(ph,KEY+'.bovPendiente')===null,'al reabrir: el cambio pasa a la bóveda y se borra el texto plano');
 ok(VH.purga,'y se vuelve a programar la purga');
 ok(ph.E.length===0,'sin errores (H): '+ph.E.join(' | '));

 // I · Web: la cédula guardada por versiones anteriores se borra; el resto sigue en localStorage como siempre
 const pw=await (await b.newContext({serviceWorkers:'block'})).newPage();await pw.context().route(/fonts\.|cdnjs|jsdelivr|rest\/v1/,r=>r.abort());
 await pw.goto(BASE+'manifest.webmanifest');await pw.evaluate(k=>{localStorage.setItem(k+'.ced','00112345678')},KEY);
 await pw.goto(BASE);await wait(800);
 ok(await ls(pw,KEY+'.ced')===null,'web: la cédula guardada se borra al abrir');
 await pw.evaluate(()=>document.getElementById('splash')?.remove());await guia(pw,'Web');await wait(500);
 ok(JSON.parse(await ls(pw,KEY)||'{}').name==='Web','web: el estado sigue en localStorage (sin bóveda)');

 // J · Android sin bóveda (WebView antigua): igual que antes, con la copia en Preferences
 const VJ=nuevaBoveda({soportado:false});const pj=await telefono(b,VJ);await abrir(pj,600);await guia(pj,'Vieja');await wait(800);
 ok(JSON.parse(await ls(pj,KEY)||'{}').name==='Vieja'&&JSON.parse(VJ.prefs[KEY]||'{}').name==='Vieja'&&VJ.llamadas.length===0,'sin bóveda: localStorage y Preferences como antes, sin llamar al plugin');
 ok(pj.E.length===0,'sin errores (J): '+pj.E.join(' | '));
 await b.close()})();
