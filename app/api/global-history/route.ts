import {fetchChart,yahooSymbol} from '@/lib/global-data';
import {KEYS,ageMinutes,readShared} from '@/lib/shared-cache';
import type {HistoryPoint} from '@/lib/market-data';
// 共用快取每小時更新一年日線：70 分鐘內直接回傳；過期才即時讀取，失敗時用任何時間的共用快取。
const reply=(points:HistoryPoint[],source:string)=>Response.json({points,partial:false,monthsRequested:12,monthsReceived:12,source:'Yahoo Finance',adjustment:'raw'},{headers:{'Cache-Control':'private, max-age=600','X-Market-Cache':source}});
export async function GET(req:Request){
 const symbol=new URL(req.url).searchParams.get('symbol')??'';
 if(!/^[A-Z0-9_]+:[A-Z0-9._!-]+$/.test(symbol)||!yahooSymbol(symbol))return Response.json({error:'此商品不支援平台圖表。'},{status:400});
 const shared=await readShared<Record<string,HistoryPoint[]>>(KEYS.globalHistories);const stored=shared?.data[symbol];
 if(stored?.length&&ageMinutes(shared)<70)return reply(stored,'shared');
 try{const {points}=await fetchChart(symbol,'1y');return reply(points,'live')}
 catch{if(stored?.length)return reply(stored,'shared-stale');return Response.json({error:'行情暫時無法取得，請重試或改用 TradingView 圖表。'},{status:502})}
}
