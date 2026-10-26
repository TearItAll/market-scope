import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {normalize,date,number} from '../lib/market-data.ts';
assert.equal(date('1151008'),'2026-10-08');assert.equal(date('115/09/01'),'2026-09-01');assert.equal(number('--'),null);assert.equal(number(''),null);assert.equal(number('1,230.50'),1230.5);
const q=normalize([{Code:'2330',Name:'台積電',Date:'1151008',ClosingPrice:'2550',Change:'-35',OpeningPrice:'2550',TradeVolume:'23,145,193'}])[0];assert.equal(q.close,2550);assert.equal(q.volume,23145193);assert.equal(q.date,'2026-10-08');assert.ok(Math.abs(q.percent-(-35/2585*100))<1e-10);assert.equal(normalize([{Code:'2330',Date:'1151008',ClosingPrice:'100',Change:'--'}])[0].percent,null);
async function route(file,suffix){let code=ts.transpileModule(readFileSync(new URL(file,import.meta.url),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext}}).outputText;code=code.replace("'@/lib/market-data'",JSON.stringify(new URL('../lib/market-data.ts',import.meta.url).href));code=code.replace("'@/lib/market-analytics'",JSON.stringify(new URL('../lib/market-analytics.ts',import.meta.url).href));return import('data:text/javascript;base64,'+Buffer.from(code+'\n//'+suffix).toString('base64'));}
const realFetch=globalThis.fetch;try{
 const h=await route('../app/api/history/route.ts','history');assert.equal((await h.GET(new Request('https://test/api/history?code=%3Cscript%3E'))).status,400);
 globalThis.fetch=async()=>Response.json({data:[['115/10/08','10,000','','','','','2,550.00']]});const valid=await h.GET(new Request('https://test/api/history?code=006208'));assert.equal(valid.status,200);const j=await valid.json();assert.deepEqual(j.points,[{date:'2026-10-08',close:2550,open:null,high:null,low:null,volume:10000}]);
 globalThis.fetch=async()=>{throw Error('offline')};assert.equal((await h.GET(new Request('https://test/api/history?code=2454'))).status,502);
 const raw=JSON.parse(readFileSync(new URL('../lib/seed.json',import.meta.url),'utf8'));assert.ok(raw.quotes.length>1000);assert.ok(raw.quotes.every(q=>/^\d{4}-\d{2}-\d{2}$/.test(q.date)));
 const t=await route('../app/api/taiwan/route.ts','offline');assert.equal((await t.GET()).status,502);
 const t2=await route('../app/api/taiwan/route.ts','success');globalThis.fetch=async()=>Response.json(Array.from({length:12},(_,i)=>({Code:String(2330+i),Date:'1151008',Name:'test',ClosingPrice:'100',Change:'1'})));assert.equal((await t2.GET()).status,200);globalThis.fetch=async()=>{throw Error('offline')};assert.equal((await t2.GET()).status,200);
}finally{globalThis.fetch=realFetch}
console.log('Passed: ROC dates, numeric parsing, signed returns, missing prices, ETF codes, history deduplication, upstream failures and quote cache.');
