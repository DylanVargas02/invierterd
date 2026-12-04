// Simula la API de Supabase (PostgREST) con los datos reales cargados en la base local.
const {datos}=require('./lib.js');
const D={};for(const v of ['mkt_obs','mkt_notas','mkt_fondos','mkt_estado','mkt_subastas','mkt_tasas_entidad','mkt_noticias','mkt_fondos_rend','mkt_series'])D[v]=datos(v);
function query(url){
  const u=new URL(url),view=u.pathname.split('/').pop();let rows=D[view];if(!rows)return null;
  let limit=Infinity,off=0,order=null;
  for(const [k,val] of u.searchParams){
    if(k==='select'||k==='apikey')continue;
    if(k==='limit'){limit=+val;continue}if(k==='offset'){off=+val;continue}if(k==='order'){order=val;continue}
    const i=val.indexOf('.'),op=val.slice(0,i),arg=val.slice(i+1);
    if(op==='eq')rows=rows.filter(r=>String(r[k])===arg);
    else if(op==='in'){const S=new Set(arg.replace(/^\(|\)$/g,'').split(','));rows=rows.filter(r=>S.has(String(r[k])))}
    else if(op==='gte')rows=rows.filter(r=>String(r[k])>=arg);
    else if(op==='like'){const re=new RegExp('^'+arg.replace(/[.]/g,'\\.').replace(/\*/g,'.*')+'$');rows=rows.filter(r=>re.test(String(r[k])))}
    else throw new Error('op '+op);
  }
  if(order){const [c,dir]=order.split('.');rows=[...rows].sort((a,b)=>(a[c]<b[c]?-1:a[c]>b[c]?1:0)*(dir==='desc'?-1:1))}
  return rows.slice(off,off+Math.min(limit,1000));
}
const FOTO=require('fs').readFileSync(require('path').join(__dirname,'datos','foto.jpg'));
// Fotos del BCRD: una imagen local en su lugar. Salud de las fuentes (estado.json): sin datos salvo que la prueba la indique.
async function extras(ctx,salud){
  await ctx.route(/bcrdgdcprod\.blob\.core\.windows\.net|cdn\.bancentral\.gov\.do/,r=>r.fulfill({contentType:'image/jpeg',body:FOTO}));
  // Convocatoria de subasta de Notas: sin datos salvo que la prueba la entregue (una ruta registrada después tiene prioridad)
  await ctx.route(/raw\.githubusercontent\.com\/.*notas_convocatoria\.json/,r=>r.fulfill({status:404,body:'{}'}));
  await ctx.route(/raw\.githubusercontent\.com\/.*estado\.json/,r=>r.fulfill(salud?{contentType:'application/json',body:JSON.stringify(salud)}:{status:404,body:'{}'}));
}
async function route(ctx,salud){
  await extras(ctx,salud);
  await ctx.route(/rest\/v1\/mkt_/,r=>{const q=query(r.request().url());r.fulfill(q?{contentType:'application/json',body:JSON.stringify(q)}:{status:404,body:'{}'})});
  await ctx.route(/rest\/v1\/market_latest/,r=>r.fulfill({contentType:'application/json',body:'[]'}));
}
async function routeMkt(ctx,salud){await extras(ctx,salud);await ctx.route(/rest\/v1\/mkt_/,r=>{const q=query(r.request().url());r.fulfill(q?{contentType:'application/json',body:JSON.stringify(q)}:{status:404,body:'{}'})})}
module.exports={route,routeMkt,D};
