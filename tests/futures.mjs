import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
const href=file=>new URL(file,import.meta.url).href;
function moduleURL(file,suffix=''){let code=ts.transpileModule(readFileSync(new URL(file,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;code=code.replace("'./market-data'",JSON.stringify(href('../lib/market-data.ts'))).replace("'@/lib/market-analytics'",JSON.stringify(href('../lib/market-analytics.ts'))).replace("'@/lib/futures-data'",JSON.stringify(futuresURL));return 'data:text/javascript;base64,'+Buffer.from(code+'\n//'+suffix).toString('base64');}
let futuresURL='';futuresURL=moduleURL('../lib/futures-data.ts');
const load=(file,suffix)=>import(moduleURL(file,suffix));
const f=await import(futuresURL);
const bytes=readFileSync(new URL('./fixtures/taifex-mtx.csv',import.meta.url));const text=f.latin1(bytes);
const points=f.parseTaifex(text,'MTX');
// 結算日仍取到期月契約；週契約、價差與盤後時段（10/27 只有盤後）不納入。
assert.deepEqual(points,[{date:'2026-10-21',contract:'202610',open:47282,high:47321,low:46592,close:46649,volume:57478},{date:'2026-10-22',contract:'202611',open:47197,high:47333,low:46222,close:46262,volume:121971}]);
assert.deepEqual(f.parseTaifex(text,'TX'),[]);
assert.deepEqual(f.monthWindow('20261001',new Date('2026-10-27T03:00:00Z')),['2026/10/01','2026/10/27']);assert.deepEqual(f.monthWindow('20260201'),['2026/02/01','2026/02/28']);
const realFetch=globalThis.fetch;try{
 const r=await load('../app/api/futures-history/route.ts','route');assert.equal((await r.GET(new Request('https://test/api/futures-history?code=2330'))).status,400);assert.equal((await r.GET(new Request('https://test/api/futures-history?code=TX&months=12'))).status,400);
 let calls=0;globalThis.fetch=async(url,init)=>{calls++;assert.equal(init.method,'POST');return new Response(bytes)};const ok=await r.GET(new Request('https://test/api/futures-history?code=MTX&months=2'));assert.equal(ok.status,200);const j=await ok.json();assert.equal(calls,2);assert.equal(j.points.length,2);assert.equal(j.source,'TAIFEX');assert.equal(j.partial,false);
 globalThis.fetch=async()=>new Response('<html>alert("日期時間錯誤")</html>');const r2=await load('../app/api/futures-history/route.ts','html');assert.equal((await r2.GET(new Request('https://test/api/futures-history?code=TX&months=1'))).status,502);
 globalThis.fetch=async()=>{throw Error('offline')};const r3=await load('../app/api/futures-history/route.ts','offline');assert.equal((await r3.GET(new Request('https://test/api/futures-history?code=BRF'))).status,502);
}finally{globalThis.fetch=realFetch}
console.log('Passed: TAIFEX Big5 session filter, nearest-month selection, weekly/spread exclusion, month windows, route validation, HTML error pages and upstream failures.');
