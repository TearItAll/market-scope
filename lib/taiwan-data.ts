import {date,normalize,number,upstream,type Quote} from './market-data';
// 證交所資料的實際讀取（API 路由與排程共用）。
export type TaiwanQuotes={quotes:Quote[];retrievedAt:string};
export type Overview={index:{date:string;close:number|null;change:number|null;percent:number|null}|null;valuations:{code:string;date:string;pe:number|null;pb:number|null;yield:number|null}[];partial:boolean;retrievedAt:string};

export async function fetchTaiwanQuotes():Promise<TaiwanQuotes>{
 const rows=await upstream('https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL');if(!Array.isArray(rows))throw new Error('format');
 const quotes=normalize(rows);if(quotes.length<10)throw new Error('empty');return {quotes,retrievedAt:new Date().toISOString()};
}

export async function fetchOverview():Promise<Overview>{
 const results=await Promise.allSettled([upstream('https://openapi.twse.com.tw/v1/indicesReport/MI_5MINS_HIST'),upstream('https://openapi.twse.com.tw/v1/exchangeReport/BWIBBU_ALL')]);
 const rows=results[0].status==='fulfilled'&&Array.isArray(results[0].value)?results[0].value:[];
 const points=rows.map(r=>({date:date(r.Date),close:number(r.ClosingIndex)})).filter(r=>r.date&&r.close!==null).sort((a,b)=>a.date.localeCompare(b.date));const last=points.at(-1),prev=points.at(-2);
 const values=results[1].status==='fulfilled'&&Array.isArray(results[1].value)?results[1].value:[];
 const valuations=values.map(r=>({code:r.Code,date:date(r.Date),pe:number(r.PEratio),pb:number(r.PBratio),yield:number(r.DividendYield)}));
 if(!last&&!valuations.length)throw new Error('overview unavailable');
 return {index:last?{...last,change:prev?last.close!-prev.close!:null,percent:prev&&prev.close!>0?(last.close!/prev.close!-1)*100:null}:null,valuations,partial:results.some(r=>r.status==='rejected'),retrievedAt:new Date().toISOString()};
}
