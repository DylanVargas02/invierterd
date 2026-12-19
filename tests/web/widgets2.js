const {OUT,BASE,BASE_WWW}=require('./lib.js');
const {chromium}=require('playwright');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
const CAP=`window.__snaps=[];window.__L={};
window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'android'};
window.capacitorExports={registerPlugin:n=>n==='CaobaWidgets'?{update:async a=>{window.__snaps.push(JSON.parse(a.snapshot))},clear:async()=>{},shareFile:async()=>{}}:{}};`;
const APP=`window.capacitorApp={App:{addListener:(e,f)=>{window.__L[e]=f},getLaunchUrl:async()=>({}),exitApp:()=>{}}};`;
const PREF=`window.capacitorPreferences={Preferences:{set:async()=>{},get:async()=>({value:null})}};`;
(async()=>{const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844}});await require('./lib.js').sinAviso(c);
await c.addInitScript(()=>{try{localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.0')}catch(e){}});
await c.route(/vendor\/capacitor\.js/,r=>r.fulfill({contentType:'text/javascript',body:CAP}));
await c.route(/vendor\/cap-app\.js/,r=>r.fulfill({contentType:'text/javascript',body:APP}));
await c.route(/vendor\/cap-preferences\.js/,r=>r.fulfill({contentType:'text/javascript',body:PREF}));
await c.route(/rest\/v1\//,r=>r.fulfill({contentType:'application/json',body:'[]'}));
const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
await p.goto(BASE_WWW);await p.waitForTimeout(500);await p.evaluate(()=>document.getElementById('splash')?.remove());
await p.click('#wStart');await p.click('#mzOk');await p.fill('#oName','Ana');for(let i=0;i<12;i++){if(await p.$('#gNo'))await p.click('#gNo');else if(await p.$('#onbLayer #oNext'))await p.click('#oNext');else break;await p.waitForTimeout(120)}
await p.waitForTimeout(1200);await p.evaluate(()=>document.querySelector('#layer').innerHTML='');
// Datos: dos cuentas, efectivo, movimientos de este mes y del mes anterior, un bono con cupón próximo
await p.evaluate(()=>{const S=JSON.parse(localStorage.getItem('alcancia.v1')),now=Date.now(),D=864e5,d=new Date();
  const pm=new Date(d.getFullYear(),d.getMonth()-1,Math.min(d.getDate(),28),10).getTime(),tm=new Date(d.getFullYear(),d.getMonth(),1,9).getTime();
  S.savings.push({id:'acc1',name:'Ahorro Popular',entity:'Banco Popular',type:'Cuenta de ahorro',cur:'DOP',principal:50000,rate:0,start:now-90*D,months:1,open:true,isr:false,liquid:true,createdAt:now-90*D});
  S.savings.push({id:'acc2',name:'Dólares BHD',entity:'BHD',type:'Cuenta de ahorro',cur:'USD',principal:1200,rate:0,start:now-90*D,months:1,open:true,isr:false,liquid:true});
  S.savings.push({id:'cash1',name:'Efectivo',entity:'Efectivo',type:'Efectivo',cur:'DOP',principal:3000,rate:0,start:now-10*D,months:1,open:true,isr:false,liquid:true});
  S.savings.push({id:'bnd1',name:'Bono Hacienda 2030',entity:'Ministerio de Hacienda',type:'Bono',cur:'DOP',principal:100000,rate:8,start:now-200*D,due:now+4*365*D,months:48,open:false,isr:false,liquid:false,
    bond:{face:100000,qty:1,price:100,cpn:8,freq:6,basis:'30/360',pays:[]}});
  S.incomes.push({id:'i1',desc:'Salario',src:'salario',amt:60000,cur:'DOP',date:tm,via:'a:acc1'},{id:'i0',desc:'Salario',src:'salario',amt:55000,cur:'DOP',date:pm-3600e3,via:'a:acc1'});
  S.expenses.push({id:'e1',desc:'Súper',cat:'comida',amt:12000,cur:'DOP',date:tm+3600e3,via:'a:acc1'},{id:'e0',desc:'Súper',cat:'comida',amt:10000,cur:'DOP',date:pm-3600e3,via:'a:acc1'});
  localStorage.setItem('alcancia.v1',JSON.stringify(S))});
await p.reload();await p.waitForTimeout(600);await p.evaluate(()=>document.getElementById('splash')?.remove());
await p.click('#qaExp');await p.fill('#eAmt','1');await p.keyboard.press('Escape');await p.evaluate(()=>{document.querySelector('#layer').innerHTML=''});
await p.evaluate(()=>window.dispatchEvent(new Event('storage')));
await p.click('#setBtn').catch(()=>{});await p.keyboard.press('Escape');await p.waitForTimeout(1500);
let s=await p.evaluate(()=>window.__snaps[window.__snaps.length-1]);
if(!s){await p.evaluate(()=>window.__L.appStateChange&&window.__L.appStateChange({isActive:false}));await p.waitForTimeout(1200);s=await p.evaluate(()=>window.__snaps[window.__snaps.length-1])}
ok(s&&s.v===2,'resumen de widgets en formato v2');console.log('   dbg',await p.evaluate(()=>{const S=JSON.parse(localStorage.getItem('alcancia.v1'));return JSON.stringify({ex:S.example,onb:S.onboarded,n:S.savings.length,snaps:window.__snaps.length,fins:window.__snaps.map(x=>!!x.fin)})}));
const A=s.fin.acc;ok(A.length===3&&A.find(a=>a.id==='acc2').cur==='USD'&&A.find(a=>a.id==='acc2').bal===1200,'cuentas con saldo en su propia moneda');
ok(A.find(a=>a.id==='cash1').cash===true&&A.every(a=>a.manual===true),'efectivo marcado y todas como registro manual (no conectadas)');
ok(!JSON.stringify(A).match(/last4|number|password/i),'sin números de cuenta en el resumen');
ok(A.find(a=>a.id==='acc1').upd>0,'fecha de última actualización por cuenta');
ok(s.fin.flow.prev&&s.fin.flow.prev.exp.d===10000&&s.fin.flow.prev.inc.d===55000&&/mismo día de/.test(s.fin.flow.prev.label),'comparación con el mismo día del mes anterior');
ok(!s.mkt||(s.mkt.ind&&(!s.mkt.ind.tpm||typeof s.mkt.ind.tpm.v==='number')&&s.mkt.rows.filter(r=>r.fx&&r.inst==='Banco Central').every(r=>typeof r.prev==='number')),'mercado: TPM e inflación del BCRD y valor anterior del dólar para la variación');
ok(s.fin.inv.cpn&&s.fin.inv.cpn.name==='Bono Hacienda 2030'&&Math.abs(s.fin.inv.cpn.amt.d-4000)<1,'próximo cupón del bono (4,000)');
// Enlaces directos de los widgets
const deep=async u=>{await p.evaluate(()=>{document.querySelector('#layer').innerHTML=''});await p.evaluate(u=>window.__L.appUrlOpen({url:u}),u);await p.waitForTimeout(350)};
await deep('caoba://abrir?accion=gasto');ok(await p.$('#eAmt')&&await p.$eval('[data-kind="gasto"]',e=>e.getAttribute('aria-pressed')==='true'),'«− Gasto» abre directo el formulario de gasto');
await deep('caoba://abrir?accion=ingreso');ok(await p.$('#eAmt')&&await p.$eval('[data-kind="ingreso"]',e=>e.getAttribute('aria-pressed')==='true'),'«+ Ingreso» abre directo el formulario de ingreso');
await deep('caoba://abrir?accion=gasto&cuenta=acc2');ok(await p.$eval('input[name=eVia]:checked',e=>e.value)==='a:acc2','− en una cuenta la deja elegida');
await deep('caoba://abrir?accion=ingreso&cuenta=acc1');ok(await p.$eval('input[name=eVia]:checked',e=>e.value)==='a:acc1','+ en una cuenta la deja elegida');
await deep('caoba://abrir?accion=transferencia&cuenta=acc2');ok(await p.$('#trFrom')&&await p.$eval('#trFrom',e=>e.value)==='a:acc2','⇄ abre la transferencia desde esa cuenta');
await deep('caoba://abrir?accion=transferencia&cuenta=noexiste');ok(await p.$('#trFrom'),'cuenta inexistente: abre la transferencia sin preseleccionar');
await deep('caoba://abrir?accion=borrar');ok(!(await p.$('#layer .sheet')),'acción desconocida se ignora');
await deep('caoba://abrir?seccion=cuentas');ok(await p.evaluate(()=>document.querySelector('[data-cu="cuentas"]')!==null),'seccion=cuentas abre Cuentas');
const S2=await p.evaluate(()=>JSON.parse(localStorage.getItem('alcancia.v1')));ok(S2.expenses.length===2&&S2.incomes.length===2,'abrir formularios desde el widget no crea movimientos');
ok(E.length===0,'sin errores: '+E.join(' | '));
await b.close()})();
