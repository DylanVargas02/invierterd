const {OUT,BASE,BASE_WWW}=require('./lib.js');
const {chromium}=require('playwright');
const KEY='alcancia.v1';
const cloud=new Map();let offline=false;const log=[];const ok=(c,m)=>{log.push((c?'✔ ':'✘ ')+m);if(!c)process.exitCode=1};
const MOCK=`window.supabase={createClient(url,key,opts){
 const sk=opts.auth.storageKey;const L=[];const get=()=>{try{return JSON.parse(localStorage.getItem(sk))}catch(e){return null}};
 const emit=(e,s)=>L.forEach(f=>f(e,s));
 const mk=em=>{const s={user:{id:'u_'+em,email:em}};localStorage.setItem(sk,JSON.stringify(s));emit('SIGNED_IN',s);return s};
 return{auth:{onAuthStateChange(f){L.push(f);setTimeout(()=>{if(opts.auth.detectSessionInUrl&&/access_token=/.test(location.hash)){mk(decodeURIComponent(location.hash.match(/email=([^&]*)/)[1]))}else f('INITIAL_SESSION',get())},0);return{data:{subscription:{unsubscribe(){}}}}},
  async getSession(){await new Promise(r=>setTimeout(r,5));return{data:{session:get()}}},
  async signInWithOAuth(a){window.__oauth=a;return{error:null}},
  async signInWithPassword({email,password}){if(password!=='clave1234')return{data:{},error:{message:'Invalid login credentials'}};const s=mk(email);return{data:{user:s.user,session:s},error:null}},
  async signUp({email}){if(/^confirmar@/.test(email)){window.__signup=email;return{data:{user:{id:'u_'+email,email},session:null},error:null}}const s=mk(email);return{data:{user:s.user,session:s},error:null}},
  async resend(a){window.__resend=(window.__resend||[]).concat(a.type+':'+a.email);return{error:null}},
  async resetPasswordForEmail(e){window.__reset=e;return{error:null}},
  async updateUser(){return{error:null}},
  async signInWithOtp({email}){window.__sent=(window.__sent||[]).concat(email);return{error:null}},
  async verifyOtp(a){if(a.token&&a.token!=='12345678')return{data:{},error:{message:'Token has expired or is invalid'}};
    const em=a.email&&!a.token_hash?a.email:(a.token_hash==='hashOK'?'amigo@x.com':null);if(!em)return{data:{},error:{message:'invalid'}};const s=mk(em);return{data:{user:s.user,session:s},error:null}},
  async signOut(){localStorage.removeItem(sk);emit('SIGNED_OUT',null);return{error:null}}},
 from(){return{upsert:async r=>{const e=await window.cloudPut(r.user_id,JSON.stringify(r));window.__pushes=(window.__pushes||0)+1;return{error:e?{message:e}:null}},
   insert(r){return{select:async()=>{window.__pushes=(window.__pushes||0)+1;const x=await window.cloudCas(r.user_id,null,JSON.stringify(r));return x.e?{data:null,error:{message:x.e,code:x.code}}:{data:x.rows,error:null}}}},
   update(body){const f={};const o={eq(k,v){f[k]=v;return o},select:async()=>{window.__pushes=(window.__pushes||0)+1;const x=await window.cloudCas(f.user_id,f.updated_at,JSON.stringify(Object.assign({user_id:f.user_id},body)));return x.e?{data:null,error:{message:x.e}}:{data:x.rows,error:null}}};return o},
   select(){return{eq(_,id){return{maybeSingle:async()=>{const r=await window.cloudGet(id);return{data:r?JSON.parse(r):null,error:null}}}}}}}},
 rpc:async(n)=>{if(n!=='delete_my_account')return{data:false,error:null};await window.cloudDel(get().user.id);return{error:null}}}}};`;
async function device(b,name){const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
 await ctx.exposeFunction('cloudGet',id=>cloud.has(id)?cloud.get(id):null);
 await ctx.exposeFunction('cloudPut',(id,r)=>{if(offline)return 'offline';cloud.set(id,r);return null});
 await ctx.exposeFunction('cloudDel',id=>{cloud.delete(id)});
 /* Igual que PostgREST: insert falla si la fila existe; update con filtro de updated_at solo cambia la fila si coincide */
 await ctx.exposeFunction('cloudCas',(id,prev,r)=>{if(offline)return{e:'offline'};const cur=cloud.has(id)?JSON.parse(cloud.get(id)):null;
   if(prev===null){if(cur)return{e:'duplicate key value violates unique constraint',code:'23505'};cloud.set(id,r);return{rows:[{updated_at:JSON.parse(r).updated_at}]}}
   if(!cur||Date.parse(cur.updated_at)!==Date.parse(prev))return{rows:[]};cloud.set(id,r);return{rows:[{updated_at:JSON.parse(r).updated_at}]}});
 await ctx.route(/auth\/v1\/settings/,r=>r.fulfill({contentType:'application/json',body:JSON.stringify({external:{google:!globalThis.__gOff,azure:!globalThis.__gOff,email:true}})}));await ctx.addInitScript(MOCK);await ctx.route(/fonts\.|cdnjs|jsdelivr/,r=>r.abort());
 const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(name+': '+e.message));p.name=name;return p}
const nosplash=p=>p.evaluate(()=>{const s=document.getElementById('splash');if(s)s.remove()});
const go=async(p,u)=>{await p.goto(u);await wait(300);await nosplash(p)};
const st=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),KEY);
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function gtest(p){await p.click('#accBtn');await p.click('#aGoogle');await wait(150);const a=await p.evaluate(()=>window.__oauth);await p.evaluate(()=>document.querySelector('#layer').innerHTML='');return a}
async function login(p,email,how){await p.click(how==='onb'?'#wLogin':'#accBtn');if(how!=='onb')await p.click('#meLogin');await p.fill('#aEmail',email);await p.click('#f [type=submit]');await p.waitForSelector('.otp-b')}
const code=async(p,c)=>{await p.fill('.otp-b >> nth=0',c);await wait(300)};
async function onboard(p,nm){await p.click('#wStart');await p.click('#mzOk');await p.fill('#oName',nm);await p.fill('#qsAmt','95,000');await p.click('#oNext');await wait(800);await p.evaluate(()=>{document.querySelector('#layer').innerHTML=''})}
(async()=>{const b=await chromium.launch();
 // A · teléfono 1: completa la guía y luego crea cuenta
 const p1=await device(b,'tel1');await go(p1,BASE);await onboard(p1,'Dylan');
 let s=await st(p1);ok(s&&!s.example,'guía completada con datos reales');
 ok(!(await p1.$('#wGoogle'))&&!(await p1.$('#wOutlook')),'sin botones de Google ni Outlook');
 await login(p1,'dylan@x.com');ok((await p1.$$('.otp-b')).length===8,'código: 8 casillas');ok(/vence en 60:00|vence en 59:5/.test(await p1.textContent('#otpExp')),'muestra cuándo vence');ok(await p1.$eval('#aResend',e=>e.disabled&&/Reenviar en/.test(e.textContent)),'reenviar espera 1 minuto');
 await p1.fill('.otp-b >> nth=0','1234');await wait(100);await p1.click('#f [type=submit]');await wait(200);ok(/los 8 dígitos/.test(await p1.textContent('#err')),'código incompleto → no se envía');
 await code(p1,'00000000');await wait(200);
 ok(/no es válido|venció/.test(await p1.textContent('#err')),'código equivocado → mensaje claro');
 await p1.evaluate(()=>{const d=new DataTransfer();d.setData('text','Tu código: 1234-5678');document.querySelectorAll('.otp-b')[3].dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))});await wait(1500);
 ok(cloud.has('u_dylan@x.com'),'datos del teléfono subidos a la cuenta al entrar');
 ok(JSON.parse(cloud.get('u_dylan@x.com')).data.profile?.name==='Dylan'||JSON.stringify(cloud.get('u_dylan@x.com')).includes('Dylan'),'la copia en la nube tiene el nombre');
 ok(await p1.evaluate(()=>window.__pushes)===1,'una sola subida al iniciar sesión (sin duplicar)');
 ok(!(await p1.$('#cfRemote')),'sin pregunta de conflicto en el primer inicio');
 ok(await p1.$eval('#accBtn',e=>e.classList.contains('in')),'el botón de cuenta muestra la inicial');
 // B · teléfono 2 nuevo: entra desde la guía y recibe los datos
 const p2=await device(b,'tel2');await go(p2,BASE);await login(p2,'dylan@x.com','onb');await code(p2,'12345678');await wait(1200);
 s=await st(p2);ok(s&&!s.example&&JSON.stringify(s).includes('Dylan'),'teléfono 2 recibe los datos de la cuenta');
 ok(!(await p2.$('#onbLayer #oNext')),'teléfono 2 no repite la guía');
 ok(!(await p2.evaluate(()=>window.__pushes)),'teléfono 2 no sube datos de ejemplo');
 // C · cambio en teléfono 2 → llega al teléfono 1 al volver a la app
 await p2.click('#setBtn');await p2.click('[name=aTheme][value=dark]',{force:true});await p2.keyboard.press('Escape');await p2.evaluate(()=>document.querySelector('#layer').innerHTML='');await wait(1800);
 const t2=JSON.parse(cloud.get('u_dylan@x.com')).data.theme;ok(t2==='dark','cambio del teléfono 2 guardado en la nube');
 await p1.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));await wait(600);
 ok((await st(p1)).theme==='dark','teléfono 1 recibe el cambio al volver a la app');
 // D · conflicto: teléfono 1 cambia sin conexión, teléfono 2 cambia con conexión
 offline=true;await p1.evaluate(()=>{});await p1.click('#setBtn');await p1.click('[name=aTheme][value=light]',{force:true});await p1.evaluate(()=>document.querySelector('#layer').innerHTML='');await wait(1800);
 ok(await p1.$eval('#accBtn',e=>e.dataset.sync)==='error','sin conexión: el indicador muestra que falta guardar');
 offline=false;await p2.click('#setBtn');await p2.click('[name=aTheme][value=""]',{force:true});await p2.evaluate(()=>document.querySelector('#layer').innerHTML='');await wait(1800);
 await p1.reload();await wait(2000);ok(!(await p1.$('#cfRemote')),'al reabrir, teléfono 1 combina los cambios sin preguntar (fase 2)');
 const t2b=(await st(p2)).theme;ok(JSON.parse(cloud.get('u_dylan@x.com')).data.theme===t2b&&(await st(p1)).theme===t2b,'mismo dato cambiado en los dos: gana el cambio más reciente (teléfono 2)');
 ok(await p1.evaluate(k=>JSON.parse(localStorage.getItem(k+'.diferencias')||'[]').length===1,KEY),'…y la diferencia queda anotada para revisar');
 // E · amigo pega el enlace del correo
 const p3=await device(b,'tel3');await go(p3,BASE);await login(p3,'amigo@x.com','onb');
 await p3.click('#aLinkT');await p3.fill('#aLink','https://evil.com/auth/v1/verify?token=hashOK&type=magiclink');await p3.click('#f [type=submit]');await wait(200);
 ok(/no es el del correo/.test(await p3.textContent('#err')),'enlace de otro sitio rechazado');
 await p3.fill('#aLink','https://blvwglrfnwgndflfduir.supabase.co/auth/v1/verify?token=hashOK&type=magiclink&redirect_to=https://dylanvargas02.github.io/invierterd/');await p3.click('#f [type=submit]');await wait(1000);
 ok(await p3.$eval('#accBtn',e=>e.classList.contains('in')),'enlace pegado → sesión iniciada');ok(!cloud.has('u_amigo@x.com'),'cuenta nueva con datos de ejemplo: no sube nada');
 // F · enlace tocado (abre la app con la sesión en la dirección)
 const p4=await device(b,'tel4');await go(p4,BASE+'#access_token=abc&refresh_token=r&email=dylan%40x.com');
 ok(await p4.$eval('#accBtn',e=>e.classList.contains('in')),'enlace tocado → sesión iniciada');ok(!(await p4.evaluate(()=>location.hash)),'la dirección queda limpia');
 ok(JSON.stringify(await st(p4)).includes('Dylan'),'enlace tocado → recibe los datos');
 const p5=await device(b,'tel5');await go(p5,BASE+'#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired');
 ok(/venció/.test(await p5.textContent('body')),'enlace vencido → aviso claro');
 // G · cerrar sesión en teléfono 2
 await p2.click('#accBtn');await p2.click('#meOut');await wait(500);s=await st(p2);
 ok(s.example&&!JSON.stringify(s).includes('Dylan'),'cerrar sesión borra los datos del teléfono');ok(cloud.has('u_dylan@x.com'),'…y siguen en la nube');
 // H · eliminar cuenta en teléfono 1
 await p1.click('#accBtn');await p1.click('#meAcc');await p1.click('#aDel');await p1.click('#aDelYes');await wait(600);
 ok(!cloud.has('u_dylan@x.com'),'eliminar cuenta borra los datos de la nube');ok((await st(p1)).example,'…y del teléfono');
 await p3.screenshot({path:OUT+'/acct_amigo.png'});
 // I · correo y contraseña
 const p6=await device(b,'tel6');await go(p6,BASE);ok(!(await p6.$('#wGoogle'))&&!(await p6.$('#wOutlook'))&&!(await p6.$('#wNew'))&&!!(await p6.$('#wLogin')),'bienvenida solo con correo: «Empezar» y «Ya tengo cuenta»');
 await p6.click('#wLogin');ok(!(await p6.$('#aGoogle'))&&!(await p6.$('#aPass'))&&/Entra a tu cuenta/.test(await p6.textContent('.sheet h3')),'«Ya tengo cuenta»: correo y código, sin contraseña ni Google');await p6.click('#aSwap');await p6.fill('#aEmail','nuevo@x.com');await p6.fill('#aPass','mala');await p6.click('#f [type=submit]');await wait(200);ok(/incorrectos/.test(await p6.textContent('#err')),'contraseña equivocada → mensaje claro');
 await p6.fill('#aPass','clave1234');await p6.click('#f [type=submit]');await wait(1200);ok(await p6.$eval('#accBtn',e=>e.classList.contains('in')),'correo y contraseña → sesión iniciada');
 ok(!!(await p6.$('#onbLayer .qs')),'cuenta nueva sin datos → abre el inicio en una pantalla');
 // J · cuenta nueva solo con correo y código, sin contraseña
 const p8=await device(b,'tel8');await go(p8,BASE);await p8.click('#wLogin');await p8.fill('#aEmail','nueva@x.com');await p8.click('#f [type=submit]');await p8.waitForSelector('.otp-b');
 ok(await p8.evaluate(()=>window.__sent&&window.__sent[0])==='nueva@x.com','envía el código con signInWithOtp (crea la cuenta si no existe)');
 await code(p8,'12345678');await wait(1000);ok(await p8.$eval('#accBtn',e=>e.classList.contains('in'))&&!!(await p8.$('#onbLayer .qs')),'código → cuenta creada y abre el inicio');
 // K · aviso «Guarda tus datos» tras el primer movimiento; se puede posponer y sale como mucho una vez al día
 const p9=await device(b,'tel9');await go(p9,BASE);await p9.click('#wStart');await p9.click('#mzOk');await p9.fill('#oName','Rosa');await p9.click('#oNext');await wait(500);
 ok(/Completa tu Caoba · \d de 7/.test(await p9.textContent('#view')),'resumen con «Completa tu Caoba · X de 7»');
 await p9.click('#qaExp');await p9.fill('#eAmt','350');await p9.click('#layer [type=submit]');await wait(2300);
 ok(/Guarda tus datos para verlos en otro teléfono/.test(await p9.textContent('.sheet h3'))&&!(await p9.$('#aPass'))&&!!(await p9.$('#aLater')),'tras el primer movimiento: aviso con correo y código, y «Ahora no»');
 await p9.click('#aLater');await wait(200);await p9.click('#qaExp');await p9.fill('#eAmt','120');await p9.click('#layer [type=submit]');await wait(2300);
 ok(!(await p9.$('#aLater')),'pospuesto: no vuelve a salir el mismo día');
 await p9.click('#accBtn');await p9.click('#meLogin');ok(/Guarda tus datos/.test(await p9.textContent('.sheet h3')),'«Tu cuenta» muestra el mismo aviso');
 await p9.fill('#aEmail','rosa@x.com');await p9.click('#f [type=submit]');await p9.waitForSelector('.otp-b');await code(p9,'12345678');await wait(1500);
 ok(cloud.has('u_rosa@x.com')&&JSON.parse(cloud.get('u_rosa@x.com')).data.expenses.length===2,'cuenta creada con el código: los 2 gastos del teléfono quedan en la nube');
 await p9.click('#setBtn');ok(!!(await p9.$('#aPw')),'contraseña opcional en Ajustes');await p9.keyboard.press('Escape');
 const p10=await device(b,'tel10');await go(p10,BASE);await p10.click('#wLogin');await p10.click('#aSwap');await p10.click('#aForgot');await wait(150);ok(/Recupera tu contraseña/.test(await p10.textContent('.sheet h3')),'«Olvidé mi contraseña» desde «Ya tengo cuenta» → «Tengo contraseña»');
 await p10.fill('#aEmail','dylan@x.com');await p10.click('#f [type=submit]');await wait(400);ok(await p10.evaluate(()=>window.__reset)==='dylan@x.com'&&(await p10.$$('.otp-b')).length===8,'recuperar: envía y pide el código');
 await code(p10,'12345678');await wait(800);ok(/contraseña nueva/i.test(await p10.textContent('.sheet h3')),'código de recuperación → crear contraseña nueva');
 const errs=[p1,p2,p3,p4,p5,p6,p8,p9,p10].flatMap(p=>p.errs);ok(!errs.length,'sin errores de página '+errs.join(' | '));
 console.log(log.join('\n'));await b.close()})().catch(e=>{console.log(log.join('\n'));console.error(e);process.exit(1)});
