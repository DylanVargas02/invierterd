// Simulación del plugin nativo CaobaBoveda para las pruebas web (mismo contrato que android/.../boveda/CaobaBovedaPlugin.java):
// verifica el hash de cada escritura, guarda la marca de migración, entrega los datos al inicio del documento (como
// addDocumentStartJavaScript, solo en la página de la app) y la purga borra localStorage antes de la página.
const {BASE_WWW}=require('./lib.js');
const crypto=require('crypto');
const KEY='alcancia.v1';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const sha=s=>crypto.createHash('sha256').update(s,'utf8').digest('hex');
const SENS=/^alcancia\.v1(\.auth(-[a-z-]{1,40})?|\.correos)?$/;
function nuevaBoveda(o={}){return Object.assign({soportado:true,migrado:false,datos:{},seq:{},corrupto:[],anterior:[],conservar:null,purga:false,
  falla:{migrar:0,guardar:0,borrar:0},hashMalo:false,demora:0,prefs:{},llamadas:[]},o)}

const CAP=`window.__snaps=[];window.__L={};
window.Capacitor={isNativePlatform:()=>true,getPlatform:()=>'android'};
window.capacitorExports={registerPlugin:n=>n==='CaobaWidgets'?{update:async()=>{},clear:async()=>{},shareFile:async()=>{}}
 :n==='CaobaBoveda'?{migrar:a=>window.__bov('migrar',a),guardar:a=>window.__bov('guardar',a),borrar:a=>window.__bov('borrar',a),
   estado:a=>window.__bov('estado',a),programarPurga:a=>window.__bov('programarPurga',a),purgaHecha:a=>window.__bov('purgaHecha',a)}:{}};`;
const APP=`window.capacitorApp={App:{addListener:(e,f)=>{window.__L[e]=f},getLaunchUrl:async()=>({}),exitApp:()=>{}}};`;
const PREF=`window.capacitorPreferences={Preferences:{set:a=>window.__pref('set',a),get:a=>window.__pref('get',a),remove:a=>window.__pref('remove',a)}};`;

async function telefono(b,V,{base=BASE_WWW}={}){
  const c=await b.newContext({viewport:{width:390,height:844},serviceWorkers:'block'});
  await c.route(/fonts\.|cdnjs|jsdelivr/,r=>r.abort());
  await c.route(/vendor\/capacitor\.js/,r=>r.fulfill({contentType:'text/javascript',body:CAP}));
  await c.route(/vendor\/cap-app\.js/,r=>r.fulfill({contentType:'text/javascript',body:APP}));
  await c.route(/vendor\/cap-preferences\.js/,r=>r.fulfill({contentType:'text/javascript',body:PREF}));
  await c.route(/rest\/v1\//,r=>r.fulfill({contentType:'application/json',body:'[]'}));
  await c.route(/api\.github\.com/,r=>r.fulfill({status:404,body:''}));
  // Inyección al inicio del documento (solo la app Android con bóveda); la purga borra localStorage antes de la página
  await c.route(/localhost:8766\/(index\.html)?(\?.*)?$/,async r=>{const res=await r.fetch();let h=await res.text();
    if(V.soportado){const p={v:1,migrado:V.migrado,datos:V.datos,seq:V.seq,corrupto:V.corrupto,anterior:V.anterior};if(V.conservar)p.conservar=V.conservar;
      h=h.replace('<head>','<head><script>'+(V.purga?'localStorage.clear();':'')+'window.__caobaBoveda='+JSON.stringify(p)+'</script>')}
    r.fulfill({response:res,body:h})});
  await c.exposeFunction('__bov',async(op,a)=>{V.llamadas.push(op);if(V.demora)await wait(V.demora);
    if(op==='migrar'){if(V.falla.migrar>0){V.falla.migrar--;throw new Error('falla simulada')}
      const hs={};for(const [k,v] of Object.entries(a.entradas||{})){if(!SENS.test(k))throw new Error('clave');if(sha(v)!==a.hashes[k])throw new Error('hash');
        V.datos[k]=v;V.seq[k]=(V.seq[k]||0)+1;hs[k]=V.hashMalo?'0'+sha(v).slice(1):sha(v)}
      V.migrado=true;return {ok:true,hashes:hs}}
    if(op==='guardar'){if(V.falla.guardar>0){V.falla.guardar--;throw new Error('falla simulada')}
      if(!SENS.test(a.clave)||sha(a.valor)!==a.hash)throw new Error('hash');V.datos[a.clave]=a.valor;V.seq[a.clave]=(V.seq[a.clave]||0)+1;
      V.corrupto=V.corrupto.filter(k=>k!==a.clave);V.anterior=V.anterior.filter(k=>k!==a.clave);return {seq:V.seq[a.clave],hash:a.hash}}
    if(op==='borrar'){if(V.falla.borrar>0){V.falla.borrar--;throw new Error('falla simulada')}delete V.datos[a.clave];delete V.seq[a.clave];return {}}
    if(op==='programarPurga'){const c={};for(const [k,v] of Object.entries(a.conservar||{}))if(k.startsWith(KEY+'.')&&!SENS.test(k)&&k!==KEY+'.ced')c[k]=v;V.conservar=c;V.purga=true;return {}}
    if(op==='purgaHecha'){V.purga=false;V.conservar=null;return {}}
    if(op==='estado')return {soportado:V.soportado,migrado:V.migrado,claves:Object.keys(V.datos)};
    throw new Error('op')});
  await c.exposeFunction('__pref',async(op,a)=>{if(op==='set'){V.prefs[a.key]=a.value;return}if(op==='get')return {value:V.prefs[a.key]??null};if(op==='remove'){delete V.prefs[a.key];return}});
  const p=await c.newPage();p.E=[];p.on('pageerror',x=>p.E.push(x.message));p.base=base;return p}
const sinSplash=p=>p.evaluate(()=>{document.getElementById('splash')?.remove()});
const abrir=async(p,ms=1500)=>{await p.goto(p.base);await wait(300);await sinSplash(p);await wait(ms)};
const ls=(p,k)=>p.evaluate(k=>localStorage.getItem(k),k);
const lsKeys=p=>p.evaluate(()=>Object.keys(localStorage));
/* Siembra localStorage como lo dejó una versión anterior (sin bóveda), sin que corra la app */
async function sembrar(p,o){await p.goto(p.base+'vendor/cap-app.js');await p.evaluate(o=>{localStorage.clear();for(const [k,v] of Object.entries(o))localStorage.setItem(k,v)},o)}
async function guia(p,nombre){await p.click('#wStart');await p.fill('#oName',nombre);for(let i=0;i<12;i++){if(await p.$('#gNo'))await p.click('#gNo');else if(await p.$('#onbLayer #oNext'))await p.click('#oNext');else break;await wait(120)}
  await wait(1200);await p.evaluate(()=>{document.querySelector('#layer').innerHTML=''})}
async function tema(p,t){await p.click('#setBtn');await p.click(`[name=aTheme][value="${t}"]`,{force:true});await p.keyboard.press('Escape');await p.evaluate(()=>{document.querySelector('#layer').innerHTML=''})}

module.exports={nuevaBoveda,telefono,sinSplash,abrir,ls,lsKeys,sembrar,guia,tema,sha,SENS,KEY,wait};
