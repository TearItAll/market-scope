import {fetchChart,toQuote,yahooSymbol,type GlobalQuote} from '@/lib/global-data';
import {KEYS,ageMinutes,readShared} from '@/lib/shared-cache';
// 一次最多 40 檔。共用快取 25 分鐘內的報價直接使用；其餘即時讀取，即時失敗的代碼用任何時間的共用快取補上。
export async function GET(req:Request){
 const symbols=[...new Set((new URL(req.url).searchParams.get('symbols')??'').split(',').filter(s=>/^[A-Z0-9_]+:[A-Z0-9._!-]+$/.test(s)&&yahooSymbol(s)))].slice(0,40);
 if(!symbols.length)return Response.json({error:'請提供支援的代碼。'},{status:400});
 const shared=await readShared<Record<string,GlobalQuote>>(KEYS.globalQuotes);const fresh=ageMinutes(shared)<25;
 const cached=fresh?symbols.filter(s=>shared!.data[s]):[];const live=symbols.filter(s=>!cached.includes(s));
 const results=await Promise.allSettled(live.map(async s=>{const {points,meta}=await fetchChart(s,'5d');return toQuote(points,meta)}));
 const failed:string[]=[];const quotes:GlobalQuote[]=cached.map(s=>shared!.data[s]);
 results.forEach((r,i)=>{if(r.status==='fulfilled'&&r.value)quotes.push(r.value);else if(shared?.data[live[i]])quotes.push(shared.data[live[i]]);else failed.push(live[i])});
 if(!quotes.length)return Response.json({error:'行情暫時無法取得。',failed},{status:502});
 return Response.json({quotes,failed,source:'Yahoo Finance',retrievedAt:new Date().toISOString(),sharedAt:shared?.savedAt??null},{headers:{'Cache-Control':'private, max-age=120','X-Market-Cache':live.length?(cached.length?'shared+live':'live'):'shared'}});
}
