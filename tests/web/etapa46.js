const {OUT,BASE,BASE_WWW}=require('./lib.js');
const {chromium}=require('playwright');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
const MOCK=`window.__ins=[];window.supabase={createClient(u,k,opts){const sk=opts.auth.storageKey;const L=[];
 const mk=em=>{const s={user:{id:'u_admin',email:em}};localStorage.setItem(sk,JSON.stringify(s));L.forEach(f=>f('SIGNED_IN',s));return s};
 const q=(rows)=>{const o={select(){return o},order(){return o},limit(){return Promise.resolve({data:rows,error:null})},eq(){return o},maybeSingle:async()=>({data:null,error:null}),insert:async r=>{window.__ins.push(r);return{error:null}},upsert:async()=>({error:null})};return o};
 return{auth:{onAuthStateChange(f){L.push(f);setTimeout(()=>f('INITIAL_SESSION',null),0);return{data:{subscription:{unsubscribe(){}}}}},async getSession(){return{data:{session:null}}},
   async signInWithPassword({email}){const s=mk(email);return{data:{user:s.user,session:s},error:null}},async signOut(){return{error:null}}},
  from(t){return q(t==='market_observations'?window.__ins.map((r,i)=>Object.assign({id:i+1,created_at:new Date().toISOString()},r)):[])},
  rpc:async(n,a)=>n==='is_admin'?{data:true,error:null}:n==='usage_summary'?{data:[{day:'2026-11-23',event:'pantalla',screen:'mercado',platform:'web',n:12,devices:3},{day:'2026-11-24',event:'gasto_registrado',screen:'resumen',platform:'android',n:5,devices:2}],error:null}:{data:null,error:null}}}};`;
(async()=>{const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844}});await c.addInitScript(MOCK);await c.route(/jsdelivr/,r=>r.abort());
await require('./mkmock.js').routeMkt(c);let EV=[];await c.route(/rest\/v1\/usage_events/,r=>{EV.push(...JSON.parse(r.request().postData()));r.fulfill({status:201,body:''})});
await c.route(/rest\/v1\/market_latest/,r=>r.fulfill({contentType:'application/json',body:'[]'}));
const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());
// solo mercado sin registro
await p.click('#wMkt');await p.waitForTimeout(400);ok(/Mercado/.test(await p.textContent('#viewName'))&&/Tasa de referencia del BCRD|No se pudieron cargar|Cargando datos del mercado/.test(await p.textContent('#view'))&&!/simulad/i.test(await p.textContent('#view')),'«Solo quiero ver el mercado» abre Mercado con estado vacío honesto');
// consentimiento
await p.waitForTimeout(1800);ok(!!(await p.$('#anBar')),'pide permiso para estadísticas');ok(EV.length===0,'nada se envía antes de aceptar');
await p.click('#anYes');await p.click('[data-tab="finanzas"]');await p.click('[data-tab="cuentas"]');await p.click('[data-tab="mercado"]');await p.evaluate(()=>document.dispatchEvent(new Event('visibilitychange')));
await p.evaluate(()=>{Object.defineProperty(document,'visibilityState',{value:'hidden',configurable:true});document.dispatchEvent(new Event('visibilitychange'))});await p.waitForTimeout(800);
ok(EV.some(e=>e.event==='pantalla'&&e.screen==='mercado')&&EV.every(e=>/^[a-z0-9]+$/.test(e.anon_id)&&!('amount' in e)),'eventos anónimos de pantallas ('+EV.length+')');
ok(EV.every(e=>Object.keys(e).sort().join()==='anon_id,app_version,event,platform,props,screen,session_id'),'solo los campos permitidos');
await p.evaluate(()=>{Object.defineProperty(document,'visibilityState',{value:'visible',configurable:true})});
// administrador
await p.click('#accBtn');await p.click('#meLogin');await p.click('#aSwap');await p.fill('#aEmail','admin@x.com');await p.fill('#aPass','clave1234');await p.click('#f [type=submit]');await p.waitForTimeout(1200);if(await p.$('#qsF')){await p.fill('#oName','Admin');await p.click('#oNext');await p.waitForTimeout(300)}await p.evaluate(()=>document.querySelector('#layer').innerHTML='');
await p.click('#setBtn');await p.waitForTimeout(300);ok(!!(await p.$('#aAdm')),'Ajustes muestra el panel solo a administradores');await p.click('#aAdm');await p.waitForTimeout(300);
if(await p.$('[data-adm="cargar"]'))await p.click('[data-adm="cargar"]');await p.waitForTimeout(200);await p.fill('#amI','Banco Popular');await p.fill('#amR','9,75');await p.fill('#amS','Tarifario');await p.click('label.pill:has(input[name=amSt][value=real])');await p.click('#admF [type=submit]');await p.waitForTimeout(200);
ok(/enlace de la fuente/.test(await p.textContent('#err')),'«Dato real» exige el enlace de la fuente');
await p.fill('#amU','https://example.org/tarifario');await p.click('#admF [type=submit]');await p.waitForTimeout(600);
const ins=await p.evaluate(()=>window.__ins);ok(ins.length===1&&ins[0].rate===9.75&&ins[0].status==='real'&&ins[0].supersedes===null,'tasa cargada como dato nuevo');
ok(/Corregir/.test(await p.textContent('#admBody')),'historial con opción de corregir');await p.click('[data-fix]');await p.waitForTimeout(300);
ok(/Corrección del dato #1/.test(await p.textContent('#admBody')),'corregir crea un dato nuevo que reemplaza al anterior');await p.fill('#amR','9.90');await p.click('#admF [type=submit]');await p.waitForTimeout(600);
const ins2=await p.evaluate(()=>window.__ins);ok(ins2.length===2&&ins2[1].supersedes===1&&ins2[0].rate===9.75,'el dato original no se modifica');
await p.click('[data-adm="uso"]');await p.waitForTimeout(500);const u=await p.textContent('#admBody');ok(/17/.test(u)&&/mercado/.test(u)&&/android/.test(u),'panel de uso con resumen');
console.log(E.length?'ERRORES:\n'+E.join('\n'):'sin errores de página');await b.close()})();
