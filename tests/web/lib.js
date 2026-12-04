// Utilidades comunes de las pruebas web de Caoba.
const fs=require('fs'),path=require('path'),zlib=require('zlib');
const OUT=process.env.OUT||path.join(__dirname,'..','out');
fs.mkdirSync(OUT,{recursive:true});
const BASE=process.env.BASE||'http://localhost:8765/';       // la PWA (raíz del repositorio)
const BASE_WWW=process.env.BASE_WWW||'http://localhost:8766/'; // la copia para Android (www/)
// Datos reales de Mercado guardados de la base de prueba (comprimidos)
const cache={};
function datos(n){if(!cache[n])cache[n]=JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(__dirname,'datos',n+'.json.gz'))).toString('utf8'));return cache[n]}
// Las fuentes web externas no hacen falta en las pruebas: se bloquean para que no haya esperas de red
async function fonts(ctx){await ctx.route(/fonts\.googleapis\.com|fonts\.gstatic\.com/,r=>r.abort())}
/* El aviso «Guarda tus datos» sale tras el primer movimiento; las pruebas que no lo revisan lo marcan como ya visto hoy */
const sinAviso=ctx=>ctx.addInitScript(()=>{try{const d=new Date();localStorage.setItem('alcancia.v1.avisoCuenta',d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'))}catch(e){}});
module.exports={sinAviso,OUT,BASE,BASE_WWW,datos,fonts};
