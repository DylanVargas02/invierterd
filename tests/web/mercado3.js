const {OUT,BASE,BASE_WWW}=require('./lib.js');
// Fase 3: TPM, inflación y tasas de la banca en Mercado. Los valores esperados se leyeron aparte de los
// archivos oficiales del BCRD (esperado3.json), no de la base.
const {chromium}=require('playwright');const {route}=require('./mkmock.js');
const X=require('./esperado3.json');
const ok=(c,m)=>{console.log((c?'PASS ':'FAIL ')+m);if(!c)process.exitCode=1};
const f2=v=>v.toFixed(2);
(async()=>{const b=await chromium.launch();
for(const [w,h] of [[390,844],[1440,900]]){
const c=await b.newContext({viewport:{width:w,height:h}});await c.addInitScript(()=>{try{localStorage.setItem('alcancia.v1.consent','no');localStorage.setItem('alcancia.v1.novedad','3.3');localStorage.removeItem('alcancia.v1.mkt')}catch(e){}});
await route(c);const p=await c.newPage();const E=[];p.on('pageerror',x=>E.push(x.message));
await p.goto(BASE);await p.waitForTimeout(400);await p.evaluate(()=>document.getElementById('splash')?.remove());
await p.click('#wMkt');await p.waitForTimeout(1800);await p.click('[data-mks="moneda"]');await p.waitForTimeout(200);const tag=`[${w}] `;
let t=await p.textContent('#view');
ok(t.includes('Tasa de política monetaria')&&t.includes(f2(X.tpm[2])+' %')&&/▲ 25 pb en oct\.? 2026/.test(t),tag+`indicador TPM ${f2(X.tpm[2])} % (subió 25 pb en oct 2026; sep ${f2(X.tpm[0])} %)`);
ok(t.includes('Inflación interanual')&&t.includes(f2(X.ipc)+' %'),tag+`indicador de inflación ${f2(X.ipc)} % (oct 2026)`);
ok(t.includes('Subyacente')&&t.includes(f2(X.sub)+' %')&&t.includes('+'+f2(X.ipc_mes)+' %'),tag+`panel de inflación: subyacente ${f2(X.sub)} %, mensual +${f2(X.ipc_mes)} %`);
ok(/por encima del rango meta/.test(t)&&t.includes(f2(X.ipc_prev)+' %'),tag+`explicación: ${X.ipc} % por encima de 4 % ± 1 %, antes ${X.ipc_prev} %`);
ok(await p.$('#mkIpc path[d^="M"]'),tag+'gráfico de inflación dibujado');
if(w===1440)await p.screenshot({path:OUT+'/mk3_moneda_d.png',fullPage:true});
// Ir a Tasas de la banca desde el indicador de la TPM
await p.click('.mk2-ind[data-mkgo="banca"]');await p.waitForTimeout(400);t=await p.textContent('#view');
ok(await p.$('[data-tz="dep"][aria-pressed="true"]')&&await p.$('.tz-ctx[open] #mkTb'),tag+'el indicador de la TPM abre Depósitos con el promedio de la banca a la vista');
ok(t.includes(f2(X.pas_oct)+' %')&&t.includes(f2(X.pas_oct25)+' %'),tag+`depósitos RD$: ponderado oct 2026 ${X.pas_oct} %, un año antes ${X.pas_oct25} %`);
ok(t.includes(f2(X.pas_0_30)+' %')&&/Hasta 30 días/.test(t)&&/Interbancaria/.test(t),tag+`tabla por plazo (hasta 30 días ${X.pas_0_30} %)`);
const pbAbove=Math.round((X.pas_oct-X.tpm[1])*100);
ok(/pb por encima/.test(t)&&/cada banco paga o cobra distinto/.test(t),tag+`compara con la TPM (≈${pbAbove} pb por encima) y aclara que es promedio del sistema`);
ok(await p.$('#mkTb path[d^="M"]')&&(await p.$$('#mkTb path[d^="M"]')).length===2,tag+'gráfico con promedio ponderado y TPM');
await p.locator('[data-tzmon="USD"]:visible').first().click();await p.waitForTimeout(300);t=await p.textContent('#view');
ok(/Depósitos US\$: promedio ponderado/.test(t)&&(await p.$$('#mkTb path[d^="M"]')).length===1&&!/Interbancaria/.test(t),tag+'depósitos en US$ sin la TPM ni interbancaria');
await p.click('[data-tz="prest"]');await p.waitForTimeout(300);await p.locator('[data-tzmon="DOP"]:visible').first().click();await p.waitForTimeout(300);await p.click('.tz-ctx summary');await p.waitForTimeout(200);t=await p.textContent('#view');
ok(/Préstamos RD\$/.test(t)&&/Hipotecarios/.test(t)&&/cobraron por los préstamos/.test(t),tag+'préstamos en RD$ por destino');
if(w===1440)await p.screenshot({path:OUT+'/mk3_banca_d.png',fullPage:true});else await p.screenshot({path:OUT+'/mk3_banca_m.png',fullPage:true});
const ov=await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);ok(!ov,tag+'sin desbordamiento horizontal');
ok(!E.length,tag+'sin errores de JavaScript '+E.join(' | '));
await c.close()}
await b.close()})();
