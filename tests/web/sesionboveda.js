// Sesión de Supabase guardada en la bóveda (app Android): se usa la librería real supabase-js 2.45.4 (vendor/supabase.js)
// y se simulan las respuestas del servicio de Auth y de la tabla app_state. No se toca el Supabase de producción ni se
// crean cuentas: la prueba con una cuenta real queda como verificación manual (ver claude/etapa2-fase1-informe.md).
const {BASE}=require('./lib.js');
const {chromium}=require('playwright');
const {nuevaBoveda,telefono,sinSplash,abrir,ls,lsKeys,KEY,wait}=require('./bovmock.js');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
const AK=KEY+'.auth';
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,PATCH,DELETE,OPTIONS'};
const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt=(sub,exp)=>b64({alg:'HS256',typ:'JWT'})+'.'+b64({sub,exp,role:'authenticated',aud:'authenticated'})+'.firma';
const usuario=email=>({id:'u-'+email.split('@')[0],aud:'authenticated',role:'authenticated',email,app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-12-01T00:00:00Z'});
const sesion=(email,n,expira=3600)=>{const exp=Math.floor(Date.now()/1000)+expira;return {access_token:jwt('u-'+email.split('@')[0],exp)+'.'+n,token_type:'bearer',expires_in:expira,expires_at:exp,refresh_token:'RT'+n,user:usuario(email)}};
/* Servicio de Auth y app_state simulados; R guarda lo que pidió la app */
async function servicio(p,R){
  const c=p.context();
  await c.route(/supabase\.co\/(auth|rest)\/v1\//,async r=>{const q=r.request(),u=new URL(q.url()),m=q.method();
    if(m==='OPTIONS')return r.fulfill({status:204,headers:CORS});
    const body=q.postData()?(()=>{try{return JSON.parse(q.postData())}catch(e){return q.postData()}})():null;R.log.push(m+' '+u.pathname+(u.search||''));
    const j=(o,s=200)=>r.fulfill({status:s,contentType:'application/json',headers:CORS,body:JSON.stringify(o)});
    const P=u.pathname;
    if(P.endsWith('/auth/v1/otp')||P.endsWith('/auth/v1/recover'))return j({});
    if(P.endsWith('/auth/v1/verify')){R.verify.push(body);if(body.token==='12345678'||body.token_hash==='hashOK'){R.n++;return j(sesion(R.email,R.n))}return j({code:403,error_code:'otp_expired',msg:'Token has expired or is invalid'},403)}
    if(P.endsWith('/auth/v1/token')){R.refresh.push(body&&body.refresh_token);if(R.refreshFalla)return j({code:400,error_code:'refresh_token_not_found',msg:'Invalid Refresh Token: Refresh Token Not Found'},400);R.n++;return j(sesion(R.email,R.n))}
    if(P.endsWith('/auth/v1/logout')){R.logout++;return r.fulfill({status:204,headers:CORS})}
    if(P.endsWith('/auth/v1/user')){if(m==='PUT'){R.userPut.push(body);}return j(usuario(R.email))}
    if(P.endsWith('/auth/v1/settings'))return j({external:{email:true},disable_signup:false});
    if(P.includes('/rest/v1/rpc/'))return j(false);
    if(P.endsWith('/rest/v1/app_state')){if(m==='GET')return j(R.nube?[R.nube]:[]);R.subidas.push(body);if(body&&body.data)R.nube={data:body.data,updated_at:body.updated_at};return j([],201)}
    return j({},404)});
}
const nuevoR=email=>({email,n:0,log:[],verify:[],refresh:[],logout:0,userPut:[],subidas:[],nube:null,refreshFalla:false});
const sesionEn=V=>{try{return JSON.parse(V.datos[AK])}catch(e){return null}};
async function entrar(p,email,via){await p.click(via==='onb'?'#wLogin':'#accBtn');if(via!=='onb')await p.click('#meLogin');await p.fill('#aEmail',email);await p.click('#f [type=submit]');await p.waitForSelector('.otp-b',{timeout:8000})}
const limpiar=p=>p.evaluate(()=>{const o=document.querySelector('#onbLayer');if(o)o.innerHTML='';document.documentElement.classList.remove('onb-open');document.querySelector('#layer').innerHTML=''});
const dentro=p=>p.$eval('#accBtn',e=>e.classList.contains('in')).catch(()=>false);

(async()=>{const b=await chromium.launch();
 // 1 · Código OTP: la sesión queda en la bóveda, nada en localStorage
 const V=nuevaBoveda({migrado:true});const p=await telefono(b,V);const R=nuevoR('ana@ejemplo.com');await servicio(p,R);
 await abrir(p,600);await entrar(p,'ana@ejemplo.com','onb');await p.fill('.otp-b >> nth=0','12345678');await wait(2500);
 let s=sesionEn(V);ok(s&&s.refresh_token==='RT1'&&s.user&&s.user.email==='ana@ejemplo.com','OTP: la sesión se guarda cifrada en la bóveda');
 ok(await ls(p,AK)===null&&!(await lsKeys(p)).some(k=>k.startsWith(AK)),'OTP: ninguna copia de la sesión en localStorage');
 ok(await dentro(p),'OTP: la app muestra la sesión iniciada');
 // 2 · Persistencia: al reabrir, supabase-js lee la sesión de la bóveda (inyectada al inicio del documento)
 await abrir(p,2000);ok(await dentro(p),'persistencia: sigue con la sesión al reabrir');
 ok(R.refresh.length===0,'persistencia: no hizo falta renovar el token');
 // 3 · Renovación automática: token vencido → se renueva y el refresh token nuevo queda en la bóveda
 s=sesionEn(V);s.expires_at=Math.floor(Date.now()/1000)-60;V.datos[AK]=JSON.stringify(s);
 await abrir(p,2500);s=sesionEn(V);
 ok(R.refresh.at(-1)==='RT1'&&s&&s.refresh_token==='RT2'&&s.expires_at>Date.now()/1000,'renovación: usa el refresh token guardado y guarda el nuevo en la bóveda');
 ok(await dentro(p)&&await ls(p,AK)===null,'renovación: sesión activa, nada en localStorage');
 // 4 · Cierre de sesión: se borran la sesión y los datos de la bóveda
 await limpiar(p);await p.click('#accBtn');await p.click('#meAcc');await p.waitForSelector('#aOut');await p.click('#aOut');await wait(1500);
 ok(R.logout===1&&!V.datos[AK],'cierre de sesión: la sesión sale de la bóveda');
 const sx=JSON.parse(V.datos[KEY]||'{}');ok(!sx._owner&&sx.onbDismissed===true,'cierre de sesión: el estado del teléfono queda limpio');
 await abrir(p,1500);ok(!(await dentro(p)),'cierre de sesión: al reabrir no reaparece la sesión');
 ok(p.E.length===0,'sin errores (1-4): '+p.E.join(' | '));

 // 5 · Expiración: el servicio rechaza el refresh token → la sesión se borra de la bóveda
 const V5=nuevaBoveda({migrado:true});const s5=sesion('eva@ejemplo.com',7,-60);V5.datos[AK]=JSON.stringify(s5);
 const p5=await telefono(b,V5);const R5=nuevoR('eva@ejemplo.com');R5.refreshFalla=true;await servicio(p5,R5);
 await abrir(p5,3000);ok(R5.refresh.includes('RT7'),'expiración: intenta renovar con el token guardado');
 ok(!V5.datos[AK]&&!(await dentro(p5)),'expiración: renovación rechazada → sesión borrada de la bóveda y fuera de la cuenta');

 // 6 · Enlace del correo pegado en la app (token_hash) → sesión en la bóveda
 const V6=nuevaBoveda({migrado:true});const p6=await telefono(b,V6);const R6=nuevoR('amigo@ejemplo.com');await servicio(p6,R6);
 await abrir(p6,600);await entrar(p6,'amigo@ejemplo.com','onb');await p6.click('#aLinkT');
 await p6.fill('#aLink','https://blvwglrfnwgndflfduir.supabase.co/auth/v1/verify?token=hashOK&type=magiclink&redirect_to=https://dylanvargas02.github.io/invierterd/');
 await p6.click('#f [type=submit]');await wait(2500);
 ok(R6.verify.some(v=>v.token_hash==='hashOK')&&sesionEn(V6)&&sesionEn(V6).refresh_token==='RT1','enlace del correo: la sesión queda en la bóveda');

 // 7 · Recuperación de contraseña (enlace de tipo recovery) → sesión en la bóveda y contraseña nueva
 const V7=nuevaBoveda({migrado:true});const p7=await telefono(b,V7);const R7=nuevoR('luis@ejemplo.com');await servicio(p7,R7);
 await abrir(p7,600);await p7.click('#wLogin');await p7.click('#aSwap');await p7.click('#aForgot');await p7.fill('#aEmail','luis@ejemplo.com');await p7.click('#f [type=submit]');
 await p7.waitForSelector('.otp-b',{timeout:8000});await p7.fill('.otp-b >> nth=0','12345678');await p7.waitForSelector('#nP1',{timeout:6000}).catch(()=>{});
 ok(R7.log.some(x=>/\/auth\/v1\/recover/.test(x))&&R7.verify.some(v=>v.type==='recovery'),'recuperación: pide el código de recuperación y lo verifica');
 ok(!!(await p7.$('#nP1'))&&sesionEn(V7),'recuperación: con la sesión en la bóveda pide la contraseña nueva');
 if(await p7.$('#nP1')){await p7.fill('#nP1','claveNueva2026');await p7.fill('#nP2','claveNueva2026');await p7.click('#f [type=submit]');await wait(1500)}
 ok(R7.userPut.some(x=>x&&x.password==='claveNueva2026'),'recuperación: la contraseña nueva se envía con la sesión de la bóveda');

 // 8 · Cambio de dispositivo: teléfono nuevo entra a la cuenta y recibe los datos de la nube (en la bóveda)
 const V8=nuevaBoveda({migrado:true});const p8=await telefono(b,V8);const R8=nuevoR('ana@ejemplo.com');
 R8.nube={data:Object.assign(JSON.parse(V.datos[KEY]),{name:'Ana Nube',example:false,onboarded:true,savings:[{id:'n1',name:'Cuenta en la nube',entity:'Banco',type:'Cuenta de ahorro',cur:'DOP',principal:4321,rate:0,start:Date.now()-864e5,months:1,open:true,isr:false,liquid:true}]}),updated_at:new Date(Date.now()-3600e3).toISOString()};
 await servicio(p8,R8);await abrir(p8,600);await entrar(p8,'ana@ejemplo.com','onb');await p8.fill('.otp-b >> nth=0','12345678');await wait(2500);
 const s8=JSON.parse(V8.datos[KEY]||'{}');ok(s8.name==='Ana Nube'&&s8.savings.some(x=>x.name==='Cuenta en la nube'),'cambio de dispositivo: los datos de la cuenta quedan en la bóveda del teléfono nuevo');
 ok(sesionEn(V8)&&await ls(p8,KEY)===null&&await ls(p8,AK)===null,'cambio de dispositivo: sesión y datos solo en la bóveda');
 ok(R8.subidas.length===0,'cambio de dispositivo: no sube datos de ejemplo encima de la nube');

 // 9 · Cerrar sesión cuando la bóveda no acepta el borrado: la sesión no reaparece al reabrir
 const V9=nuevaBoveda({migrado:true});const p9=await telefono(b,V9);const R9=nuevoR('ana@ejemplo.com');await servicio(p9,R9);
 await abrir(p9,600);await entrar(p9,'ana@ejemplo.com','onb');await p9.fill('.otp-b >> nth=0','12345678');await wait(2500);
 ok(!!sesionEn(V9),'(9) sesión iniciada');V9.falla.borrar=99;V9.falla.guardar=99;
 await limpiar(p9);await p9.click('#accBtn');await p9.click('#meAcc');await p9.waitForSelector('#aOut');await p9.click('#aOut');await wait(3000);
 ok(JSON.parse(await ls(p9,KEY+'.bovPendiente')||'{}')[AK]==='x','borrado de emergencia: la sesión queda marcada como borrada');
 V9.falla.borrar=0;V9.falla.guardar=0;await abrir(p9,2000);
 ok(!(await dentro(p9))&&!V9.datos[AK],'al reabrir: la sesión borrada no reaparece y sale de la bóveda');
 ok(await ls(p9,KEY+'.bovPendiente')===null,'y la marca de emergencia se limpia');

 // 10 · Web: la sesión sigue en localStorage como siempre (sin bóveda)
 const cw=await b.newContext({serviceWorkers:'block'});await cw.route(/fonts\.|cdnjs/,r=>r.abort());
 await cw.route(/jsdelivr\.net\/npm\/@supabase\/supabase-js@2\.45\.4\/dist\/umd\/supabase\.js/,r=>r.fulfill({path:require('path').join(__dirname,'..','..','www','vendor','supabase.js'),contentType:'text/javascript'}));
 const pw=await cw.newPage();pw.E=[];pw.on('pageerror',x=>pw.E.push(x.message));const RW=nuevoR('web@ejemplo.com');await servicio(pw,RW);
 await pw.goto(BASE);await wait(500);await sinSplash(pw);await entrar(pw,'web@ejemplo.com','onb');await pw.fill('.otp-b >> nth=0','12345678');await wait(2500);
 const sw=JSON.parse(await ls(pw,AK)||'null');ok(sw&&sw.refresh_token==='RT1','web: la sesión queda en localStorage como antes');
 ok([p,p5,p6,p7,p8,p9,pw].every(x=>x.E.length===0),'sin errores: '+[p,p5,p6,p7,p8,p9,pw].flatMap(x=>x.E).join(' | '));
 await b.close()})();
