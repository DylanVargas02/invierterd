/* ---------- Fusión de tres vías (etapa 3 · fase 2) ----------
   fusionar(base, local, remoto, opts) combina dos versiones del estado que partieron de la misma base (la última
   versión sincronizada). Es una función pura: no lee ni escribe S ni el almacenamiento.
   · Listas de registros con id (cuentas, gastos, pagos de un préstamo, …): se combinan registro por registro.
       nuevo en un lado → se agrega · borrado en un lado y sin cambios en el otro → se borra
       borrado en un lado y editado en el otro → se conserva (no se pierde información) y se anota
   · Objetos: campo por campo. Mismo campo cambiado en los dos lados → gana el más reciente y se anota.
   · Saldos guardados (savings.principal, cards.balance): base + (local − base) + (remoto − base),
     igual que applyVia suma y resta. Un gasto en cada dispositivo descuenta los dos.
   · Gastos fijos pagados y cobros confirmados en los dos lados (mismo «orig»): queda uno y se informa el otro
     en «duplicados» para que la app revierta su efecto en el saldo. */
const FUS_SALDOS={savings:'principal',cards:'balance'};
const FUS_META=['_upd','_synced','_owner','_rev','onbDraft'];
const fusIgual=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
const fusEsObj=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const fusEsLista=v=>Array.isArray(v)&&v.length>0&&v.every(x=>fusEsObj(x)&&x.id!=null);
const fusCopia=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
function fusionar(base,local,remoto,opts){
  opts=opts||{};const gana=opts.gana==='remoto'?'remoto':'local',conflictos=[],duplicados=[];
  const nota=(ruta,tipo,l,r,elegido)=>conflictos.push({ruta,tipo,local:fusCopia(l),remoto:fusCopia(r),elegido});
  function valor(b,l,r,ruta,col,clave){
    /* Saldos antes que la igualdad: dos gastos de 300 (uno en cada lado) dejan l === r, pero hay que restar los dos */
    if(col&&FUS_SALDOS[col]===clave&&typeof b==='number'&&typeof l==='number'&&typeof r==='number')return Math.round((b+(l-b)+(r-b))*1e6)/1e6;
    const igual=fusIgual(l,r);
    if(igual&&(typeof l!=='object'||l===null||fusIgual(l,b)))return fusCopia(l);
    /* l y r iguales pero distintos de la base: se recorre igual, por si incluyen saldos cambiados en los dos lados */
    if(!igual&&fusIgual(l,b))return fusCopia(r);
    if(fusIgual(r,b))return fusCopia(l);
    const lista=Array.isArray(l)||Array.isArray(r)||Array.isArray(b);
    if(lista&&(fusEsLista(l)||fusEsLista(r)||fusEsLista(b))&&[b,l,r].every(x=>x===undefined||Array.isArray(x)))return registros(b||[],l||[],r||[],ruta,clave);
    if(fusEsObj(l)&&fusEsObj(r)&&(b===undefined||fusEsObj(b)))return objeto(b||{},l,r,ruta,col);
    if(igual)return fusCopia(l);
    const elegido=gana==='local'?l:r;nota(ruta,'mismo_campo',l,r,gana);return fusCopia(elegido);
  }
  function objeto(b,l,r,ruta,col){
    const o={},ks=new Set([...Object.keys(r),...Object.keys(l)]);
    ks.forEach(k=>{const v=valor(b[k],l[k],r[k],ruta?ruta+'.'+k:k,col,k);if(v!==undefined)o[k]=v});
    return o;
  }
  function registros(b,l,r,ruta,col){
    const B=new Map(b.map(x=>[String(x.id),x])),L=new Map(l.map(x=>[String(x.id),x])),R=new Map(r.map(x=>[String(x.id),x]));
    const orden=[...r.map(x=>String(x.id))];l.forEach(x=>{const k=String(x.id);if(!R.has(k))orden.push(k)});
    const out=[];
    orden.forEach(k=>{const bx=B.get(k),lx=L.get(k),rx=R.get(k),rr=ruta+'['+k+']';
      if(lx&&rx){out.push(bx?objeto(bx,lx,rx,rr,col):fusIgual(lx,rx)?fusCopia(rx):objeto({},lx,rx,rr,col));return}
      if(bx&&!lx&&rx){if(fusIgual(rx,bx))return;nota(rr,'borrado_aqui_editado_alla',null,rx,'remoto');out.push(fusCopia(rx));return}
      if(bx&&lx&&!rx){if(fusIgual(lx,bx))return;nota(rr,'borrado_alla_editado_aqui',lx,null,'local');out.push(fusCopia(lx));return}
      if(!bx&&lx)out.push(fusCopia(lx));else if(!bx&&rx)out.push(fusCopia(rx));
    });
    /* Duplicados de origen: el mismo gasto fijo del mes o el mismo cobro confirmado en los dos dispositivos */
    if(col==='expenses'||col==='incomes'){
      const visto=new Map(),fuera=new Set();
      out.forEach(x=>{if(!x.orig||B.has(String(x.id)))return;const p=visto.get(x.orig);
        if(!p){visto.set(x.orig,x);return}
        const quitar=L.has(String(x.id))&&!R.has(String(x.id))?x:p; /* se conserva el que ya está en la nube */
        fuera.add(quitar);duplicados.push({col,ruta,item:fusCopia(quitar),local:L.has(String(quitar.id))});if(quitar===p)visto.set(x.orig,x)});
      if(fuera.size)return out.filter(x=>!fuera.has(x));
    }
    return out;
  }
  const L=Object.assign({},local),R=Object.assign({},remoto),Bs=Object.assign({},base);
  FUS_META.forEach(k=>{delete L[k];delete R[k];delete Bs[k]});
  const datos=objeto(Bs,L,R,'',null);
  return {datos,conflictos,duplicados};
}
