// Etapa 3 · fase 2: pruebas unitarias de la fusión de tres vías (src/js/09b-fusion.js), sin navegador.
const fs=require('fs'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'..','..','src','js','09b-fusion.js'),'utf8');
const {fusionar}=new Function(src+';return {fusionar}')();
const log=[];const ok=(c,m)=>{log.push((c?'✔ ':'✘ ')+m);if(!c)process.exitCode=1};
const C=o=>JSON.parse(JSON.stringify(o));
const base={name:'Dylan',budget:50000,
  savings:[{id:'a1',name:'Ahorro',principal:10000},{id:'a2',name:'Corriente',principal:5000}],
  cards:[{id:'c1',name:'Visa',balance:2000,limit:50000}],
  expenses:[{id:'e1',desc:'Colmado',amt:500,via:'a:a1'},{id:'e2',desc:'Gasolina',amt:1000,via:'c:c1'}],
  incomes:[],loans:[{id:'l1',name:'Vehículo',principal:900000,pays:[{id:'p1',amt:15000}]}],
  catBudget:{comida:16000,ocio:3000},goals:[{id:'g1',name:'Viaje',meta:100000}],
  profiles:{active:'p1',list:[{id:'p1',name:'Personal'}],store:{p2:{expenses:[{id:'x1',desc:'Otro perfil',amt:5}]}}},
  _upd:1,_synced:1,_owner:'u',_rev:'r1'};
const f=(l,r,o)=>fusionar(C(base),l,r,o);
// 1. Un gasto nuevo en cada lado, con su efecto en el saldo
let L=C(base),R=C(base);
L.expenses.push({id:'eL',desc:'Cel',amt:300,via:'a:a1'});L.savings[0].principal-=300;
R.expenses.push({id:'eR',desc:'PC',amt:700,via:'a:a1'});R.savings[0].principal-=700;
let x=f(L,R);
ok(x.datos.expenses.map(e=>e.id).join()==='e1,e2,eR,eL','1: quedan los dos gastos nuevos (sin perder ni duplicar)');
ok(x.datos.savings[0].principal===9000,'1: el saldo descuenta los dos gastos (10 000 − 300 − 700 = 9 000)');
ok(!x.conflictos.length,'1: sin diferencias que revisar');
// 2. Borrado en un lado sin cambios en el otro
L=C(base);R=C(base);L.expenses=L.expenses.filter(e=>e.id!=='e1');L.savings[0].principal+=500;
x=f(L,R);ok(!x.datos.expenses.some(e=>e.id==='e1')&&x.datos.savings[0].principal===10500,'2: borrado aquí → se borra y el saldo se devuelve');
x=f(C(base),L);ok(!x.datos.expenses.some(e=>e.id==='e1')&&x.datos.savings[0].principal===10500,'2: borrado allá → se borra también');
// 3. Borrado en un lado y editado en el otro → se conserva
L=C(base);R=C(base);L.expenses=L.expenses.filter(e=>e.id!=='e2');R.expenses[1].desc='Gasolina premium';
x=f(L,R);ok(x.datos.expenses.some(e=>e.id==='e2'&&e.desc==='Gasolina premium'),'3: borrado aquí y editado allá → se conserva lo editado');
ok(x.conflictos.length===1&&x.conflictos[0].tipo==='borrado_aqui_editado_alla','3: …y se anota para revisar');
x=f(R,L);ok(x.datos.expenses.some(e=>e.id==='e2')&&x.conflictos[0].tipo==='borrado_alla_editado_aqui','3: al revés también se conserva');
// 4. Mismo registro, campos distintos → se combinan
L=C(base);R=C(base);L.expenses[0].desc='Colmado La Esquina';R.expenses[0].cat='comida';
x=f(L,R);ok(x.datos.expenses[0].desc==='Colmado La Esquina'&&x.datos.expenses[0].cat==='comida'&&!x.conflictos.length,'4: campos distintos del mismo gasto → se combinan sin diferencias');
// 5. Mismo campo → gana el más reciente y se anota
L=C(base);R=C(base);L.expenses[0].amt=550;R.expenses[0].amt=600;
x=f(L,R,{gana:'remoto'});ok(x.datos.expenses[0].amt===600&&x.conflictos.length===1&&x.conflictos[0].local===550,'5: mismo campo → gana el más reciente (otro dispositivo) y se anota el valor perdido');
x=f(L,R,{gana:'local'});ok(x.datos.expenses[0].amt===550,'5: …o el de este dispositivo si es el más reciente');
// 6. Saldo de tarjeta por diferencia y nombre de cuenta cambiado a la vez
L=C(base);R=C(base);L.cards[0].balance+=250;R.cards[0].balance+=1000;R.cards[0].name='Visa Oro';
x=f(L,R);ok(x.datos.cards[0].balance===3250&&x.datos.cards[0].name==='Visa Oro','6: tarjeta: consumos de los dos lados (2 000 + 250 + 1 000) y nombre nuevo');
// 7. Pagos de préstamo anidados
L=C(base);R=C(base);L.loans[0].pays.push({id:'pL',amt:15000});R.loans[0].pays.push({id:'pR',amt:15000});
x=f(L,R);ok(x.datos.loans[0].pays.length===3,'7: pagos de préstamo hechos en cada dispositivo → quedan los tres');
// 8. Perfiles guardados y valores sueltos
L=C(base);R=C(base);L.profiles.store.p2.expenses.push({id:'x2',desc:'Nuevo',amt:1});R.budget=60000;L.catBudget.ocio=4000;R.catBudget.comida=18000;
x=f(L,R);ok(x.datos.profiles.store.p2.expenses.length===2&&x.datos.budget===60000&&x.datos.catBudget.ocio===4000&&x.datos.catBudget.comida===18000,'8: perfiles guardados, presupuesto y categorías se combinan');
// 9. Gasto fijo pagado en los dos dispositivos → queda uno
L=C(base);R=C(base);L.expenses.push({id:'fL',desc:'Luz',amt:2950,orig:'rec:r1:2026-12'});R.expenses.push({id:'fR',desc:'Luz',amt:2950,orig:'rec:r1:2026-12'});
x=f(L,R);ok(x.datos.expenses.filter(e=>e.orig==='rec:r1:2026-12').length===1&&x.datos.expenses.some(e=>e.id==='fR'),'9: gasto fijo pagado en los dos → queda uno (el de la nube)');
ok(x.duplicados.length===1&&x.duplicados[0].item.id==='fL'&&x.duplicados[0].ruta==='expenses','9: …y se informa el otro para revertir su efecto en el saldo');
// 10. Cobro confirmado en los dos con la cuenta: saldo correcto tras revertir el duplicado
L=C(base);R=C(base);L.incomes.push({id:'iL',amt:72000,via:'a:a2',orig:'pd:s1:2026-12-15'});L.savings[1].principal+=72000;
R.incomes.push({id:'iR',amt:72000,via:'a:a2',orig:'pd:s1:2026-12-15'});R.savings[1].principal+=72000;
x=f(L,R);const dup=x.duplicados[0];if(dup)x.datos.savings[1].principal-=dup.item.amt;
ok(x.datos.incomes.length===1&&x.datos.savings[1].principal===77000,'10: cobro confirmado en los dos → un ingreso y el saldo sube una sola vez');
// 11. Metadatos y borrador no viajan
L=C(base);L.onbDraft={step:2};x=f(L,C(base));ok(!('_rev' in x.datos)&&!('_upd' in x.datos)&&!('onbDraft' in x.datos),'11: la fusión no mezcla metadatos de sincronización ni el borrador');
// 12. Sin cambios → igual a la base
x=f(C(base),C(base));const b2=C(base);['_upd','_synced','_owner','_rev'].forEach(k=>delete b2[k]);ok(JSON.stringify(x.datos)===JSON.stringify(b2),'12: sin cambios en ningún lado → queda igual');
// 13. Lista vacía en un lado y registros nuevos en el otro (primer gasto en cada dispositivo)
const b0=C(base);b0.incomes=[];L=C(b0);R=C(b0);L.incomes=[{id:'n1',amt:1}];R.incomes=[{id:'n2',amt:2}];
x=fusionar(b0,L,R);ok(x.datos.incomes.length===2,'13: primer ingreso en cada dispositivo → quedan los dos');
// 14. El mismo monto gastado en cada dispositivo (dos gastos distintos): el saldo baja dos veces
L=C(base);R=C(base);L.expenses.push({id:'m1',amt:300,via:'a:a1'});L.savings[0].principal-=300;R.expenses.push({id:'m2',amt:300,via:'a:a1'});R.savings[0].principal-=300;
x=f(L,R);ok(x.datos.savings[0].principal===9400&&x.datos.expenses.length===4,'14: mismo monto en cada lado → dos gastos y el saldo baja dos veces (10 000 − 600)');
console.log(log.join('\n'));
