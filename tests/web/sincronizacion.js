// Etapa 3 · fase 1: sincronización entre dispositivos sin pérdidas silenciosas.
// Varios «dispositivos» (contextos de navegador) comparten una nube simulada SOLO en la prueba, con la misma regla que
// PostgREST: insert falla si la fila existe y update filtrado por updated_at no cambia nada si otro escribió antes.
const {OUT,BASE,sinAviso}=require('./lib.js');
const {chromium}=require('playwright');
const KEY='alcancia.v1',UID='u_dylan@x.com';
const cloud=new Map();let offline=false;const log=[];const ok=(c,m)=>{log.push((c?'✔ ':'✘ ')+m);if(!c)process.exitCode=1};
const MOCK=`window.supabase={createClient(url,key,opts){
 const sk=opts.auth.storageKey;const L=[];const get=()=>{try{return JSON.parse(localStorage.getItem(sk))}catch(e){return null}};
 const emit=(e,s)=>L.forEach(f=>f(e,s));
 const mk=em=>{const s={user:{id:'u_'+em,email:em}};localStorage.setItem(sk,JSON.stringify(s));emit('SIGNED_IN',s);return s};
 return{auth:{onAuthStateChange(f){L.push(f);setTimeout(()=>f('INITIAL_SESSION',get()),0);return{data:{subscription:{unsubscribe(){}}}}},
  async getSession(){return{data:{session:get()}}},
  async signInWithOtp({email}){return{error:null}},
  async verifyOtp(a){if(a.token!=='12345678')return{data:{},error:{message:'invalid'}};const s=mk(a.email);return{data:{user:s.user,session:s},error:null}},
  async signOut(){localStorage.removeItem(sk);emit('SIGNED_OUT',null);return{error:null}}},
 from(){return{
   insert(r){return{select:async()=>{window.__pushes=(window.__pushes||0)+1;const x=await window.cloudCas(r.user_id,null,JSON.stringify(r));return x.e?{data:null,error:{message:x.e,code:x.code}}:{data:x.rows,error:null}}}},
   update(body){const f={};const o={eq(k,v){f[k]=v;return o},select:async()=>{window.__pushes=(window.__pushes||0)+1;const x=await window.cloudCas(f.user_id,f.updated_at,JSON.stringify(Object.assign({user_id:f.user_id},body)));return x.e?{data:null,error:{message:x.e}}:{data:x.rows,error:null}}};return o},
   upsert:async()=>{window.__upserts=(window.__upserts||0)+1;return{error:{message:'upsert no se usa'}}},
   select(){return{eq(_,id){return{maybeSingle:async()=>{const r=await window.cloudGet(id);return r&&r.e?{data:null,error:{message:r.e}}:{data:r?JSON.parse(r):null,error:null}}}}}}}},
 rpc:async()=>({error:null})}}};`;
async function device(b,name){const ctx=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block',acceptDownloads:true});
 await ctx.exposeFunction('cloudGet',id=>offline?{e:'offline'}:(cloud.has(id)?cloud.get(id):null));
 await ctx.exposeFunction('cloudCas',(id,prev,r)=>{if(offline)return{e:'Failed to fetch'};const cur=cloud.has(id)?JSON.parse(cloud.get(id)):null;
   if(prev===null){if(cur)return{e:'duplicate key value violates unique constraint',code:'23505'};cloud.set(id,r);return{rows:[{updated_at:JSON.parse(r).updated_at}]}}
   if(!cur||Date.parse(cur.updated_at)!==Date.parse(prev))return{rows:[]};cloud.set(id,r);return{rows:[{updated_at:JSON.parse(r).updated_at}]}});
 await sinAviso(ctx);await ctx.addInitScript(MOCK);await ctx.route(/fonts\.|cdnjs|jsdelivr/,r=>r.abort());
 const p=await ctx.newPage();p.errs=[];p.on('pageerror',e=>p.errs.push(name+': '+e.message));return p}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const go=async(p,u)=>{await p.goto(u);await wait(300);await p.evaluate(()=>{const s=document.getElementById('splash');if(s)s.remove()})};
const st=p=>p.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),KEY);
const nube=()=>JSON.parse(cloud.get(UID)).data;
const descs=d=>(d.expenses||[]).map(e=>e.desc);
const cuenta=(d,x)=>descs(d).filter(v=>v===x).length;
const volver=p=>p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
const cerrarHoja=async p=>{if(await p.$('#scrim')){await p.mouse.click(195,20);await wait(400)}};
async function onboard(p,nm){await p.click('#wStart');await p.fill('#oName',nm);await p.fill('#qsAmt','95,000');await p.click('#oNext');await wait(800);await p.evaluate(()=>{document.querySelector('#layer').innerHTML=''})}
async function login(p,email,how){await p.click(how==='onb'?'#wLogin':'#accBtn');if(how!=='onb')await p.click('#meLogin');await p.fill('#aEmail',email);await p.click('#f [type=submit]');await p.waitForSelector('.otp-b');await p.fill('.otp-b >> nth=0','12345678');await wait(1500)}
async function gasto(p,desc,amt){await cerrarHoja(p);await p.click('#qaExp');await p.fill('#eAmt',String(amt));await p.fill('#eDesc',desc);await p.click('#layer [type=submit]');await wait(300);await cerrarHoja(p)}
(async()=>{const b=await chromium.launch();
 const cel=await device(b,'cel');await go(cel,BASE);await onboard(cel,'Dylan');await login(cel,'dylan@x.com');
 ok(cloud.has(UID),'celular: datos subidos al crear la cuenta (insert)');
 const pc=await device(b,'pc');await go(pc,BASE);await login(pc,'dylan@x.com','onb');
 ok(JSON.stringify(await st(pc)).includes('Dylan')&&!(await pc.evaluate(()=>window.__pushes)),'computadora: recibe los datos sin subir nada');
 ok((await st(pc))._rev&&(await st(cel))._rev,'ambos guardan la versión de la nube que vieron');

 // 1 · Celular y luego computadora (que seguía abierta y no se enteró)
 await gasto(cel,'Cel-1',111);await wait(1800);ok(cuenta(nube(),'Cel-1')===1,'1: gasto del celular en la nube');
 await gasto(pc,'PC-1',222);await wait(1800);
 ok(cuenta(nube(),'Cel-1')===1,'1: la computadora NO borra el gasto del celular');
 ok(!!(await pc.$('#cfRemote'))&&!!(await pc.$('#cfCopy')),'1: la computadora avisa del conflicto y ofrece descargar una copia');
 ok(await pc.$eval('#accBtn',e=>e.dataset.sync)==='error','1: el indicador de cuenta muestra que falta guardar');
 ok(cuenta(await st(pc),'PC-1')===1,'1: el gasto de la computadora sigue en la computadora mientras decide');
 await pc.click('#cfRemote');await wait(400);ok(cuenta(await st(pc),'Cel-1')===1,'1: «usar los de mi cuenta» trae el gasto del celular');

 // 2 · Celular sin conexión registra varios gastos; la computadora cambia algo; el celular se reconecta
 offline=true;await gasto(cel,'Cel-off-1',10);await gasto(cel,'Cel-off-2',20);await wait(1800);
 ok(await cel.$eval('#accBtn',e=>e.dataset.sync)==='error','2: sin conexión, el celular marca que falta guardar');
 ok(cuenta(await st(cel),'Cel-off-1')===1&&cuenta(await st(cel),'Cel-off-2')===1,'2: los gastos sin conexión quedan guardados en el celular');
 offline=false;await gasto(pc,'PC-2',333);await wait(1800);ok(cuenta(nube(),'PC-2')===1,'2: gasto de la computadora en la nube');
 await cel.evaluate(()=>window.dispatchEvent(new Event('online')));await wait(1500);
 ok(cuenta(nube(),'PC-2')===1,'2: al reconectarse, el celular NO borra el gasto de la computadora');
 ok(!!(await cel.$('#cfRemote')),'2: el celular avisa del conflicto');
 ok(cuenta(await st(cel),'Cel-off-1')===1,'2: los gastos sin conexión siguen en el celular');
 await cerrarHoja(cel);

 // 3 · Cerrar sesión con cambios sin guardar no borra nada
 await cel.click('#accBtn');await cel.click('#meOut');await wait(800);
 ok(!!(await cel.$('#usOut'))&&!!(await cel.$('#usCopy')),'3: cerrar sesión con cambios pendientes muestra el aviso');
 ok(cuenta(await st(cel),'Cel-off-1')===1,'3: …y no borra los datos del celular');
 await cel.click('#usRetry');await wait(300);ok(!!(await cel.$('#cfLocal')),'3: «elegir qué datos usar» abre el conflicto');
 await cel.click('#cfLocal');await wait(1200);
 ok(cuenta(nube(),'Cel-off-1')===1&&cuenta(nube(),'Cel-off-2')===1,'3: elegir «este dispositivo» sube los gastos sin conexión, una sola vez cada uno');
 ok(cuenta(nube(),'PC-2')===0,'3: (límite de la fase 1) la opción no elegida se reemplaza: PC-2 se descarta por decisión explícita');
 ok(await cel.$eval('#accBtn',e=>e.dataset.sync)==='ok','3: el celular queda sincronizado');

 // 4 · Reintento automático sin evento de conexión
 await volver(pc);await wait(800);ok(cuenta(await st(pc),'Cel-off-2')===1,'4: la computadora baja lo nuevo al volver a la app');
 offline=true;await gasto(pc,'PC-3',444);await wait(1800);ok(!cloud.get(UID).includes('PC-3'),'4: sin conexión no se sube');
 offline=false;await wait(6500);ok(cuenta(nube(),'PC-3')===1,'4: se reintenta solo y sube una sola vez');

 // 5 · Llega un cambio mientras hay un formulario abierto: se aplica al cerrarlo
 await volver(cel);await wait(800);await cel.click('#qaExp');await wait(200);
 await gasto(pc,'PC-4',555);await wait(1800);await volver(cel);await wait(800);
 ok(cuenta(await st(cel),'PC-4')===0&&!!(await cel.$('#eAmt')),'5: con el formulario abierto no se reemplazan los datos');
 await cerrarHoja(cel);await wait(600);ok(cuenta(await st(cel),'PC-4')===1,'5: al cerrar el formulario llegan los datos nuevos');

 // 6 · Reloj atrasado en otro dispositivo: el cambio igual se ve
 const r=JSON.parse(cloud.get(UID));r.data.expenses.push({id:'reloj1',desc:'Reloj',amt:1,cur:'DOP',cat:'otros',date:Date.now(),via:''});
 r.updated_at=new Date(Date.parse(r.updated_at)-3600e3).toISOString();cloud.set(UID,JSON.stringify(r));
 await volver(cel);await wait(800);ok(cuenta(await st(cel),'Reloj')===1,'6: un cambio con hora más vieja (reloj atrasado) también se descarga');

 // 7 · Datos guardados por la versión anterior (sin versión de la nube): no hay conflicto falso
 await volver(pc);await wait(800);
 await pc.evaluate(k=>{const s=JSON.parse(localStorage.getItem(k));delete s._rev;localStorage.setItem(k,JSON.stringify(s))},KEY);await pc.reload();await wait(1500);
 await pc.evaluate(()=>{const s=document.getElementById('splash');if(s)s.remove()});
 await gasto(pc,'PC-5',666);await wait(1800);ok(cuenta(nube(),'PC-5')===1&&!(await pc.$('#cfRemote')),'7: datos sin versión → sube normal, sin conflicto falso');

 // 8 · Dispositivo nuevo
 const nuevo=await device(b,'nuevo');await go(nuevo,BASE);await login(nuevo,'dylan@x.com','onb');
 const sn=await st(nuevo);ok(['Cel-1','Cel-off-1','Cel-off-2','PC-3','PC-4','PC-5','Reloj'].every(x=>cuenta(sn,x)===1)&&JSON.stringify(descs(sn))===JSON.stringify(descs(nube())),'8: el dispositivo nuevo recibe todo, igual a la nube y sin duplicados');
 ok(!(await nuevo.evaluate(()=>window.__pushes)),'8: el dispositivo nuevo no sube nada al entrar');

 // 9 · Cerrar sesión sin cambios pendientes sigue funcionando
 await cerrarHoja(nuevo);await nuevo.click('#accBtn');await nuevo.click('#meOut');await wait(600);ok((await st(nuevo)).example,'9: sin pendientes, cerrar sesión borra el dispositivo como antes');

 const ups=await Promise.all([cel,pc,nuevo].map(p=>p.evaluate(()=>window.__upserts||0)));ok(ups.every(x=>!x),'nunca se usa la subida a ciegas (upsert)');
 const errs=[cel,pc,nuevo].flatMap(p=>p.errs);ok(!errs.length,'sin errores de página '+errs.join(' | '));
 console.log(log.join('\n'));await b.close()})().catch(e=>{console.log(log.join('\n'));console.error(e);process.exit(1)});
