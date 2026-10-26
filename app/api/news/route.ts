import {getNews} from '@/lib/news-service';
import {feeds,NEWS_BATCH_SIZE} from '@/lib/news-catalog';
import {KEYS,ageMinutes,readShared} from '@/lib/shared-cache';
import {mergeBatch} from '@/lib/refresh';
import type {NewsResult} from '@/lib/news-types';
// 排程每 30 分鐘更新每個批次；共用快取 35 分鐘內直接回傳，過期才即時讀取，即時失敗的來源用快取補。
const FRESH_MINUTES=35;
const batches=Math.ceil(feeds.length/NEWS_BATCH_SIZE);
async function batchResult(batch:number){
 const shared=await readShared<NewsResult>(KEYS.newsBatch(batch));
 if(shared&&ageMinutes(shared)<FRESH_MINUTES)return {data:shared.data,cache:'shared'};
 const live=await getNews(batch);return {data:shared?mergeBatch(shared.data,live):live,cache:shared?'live+shared':'live'};
}
export async function GET(req:Request){
 const raw=new URL(req.url).searchParams.get('batch');let batch:number|undefined;
 if(raw!==null){if(!/^\d+$/.test(raw)||Number(raw)>=batches)return Response.json({error:'新聞批次不存在。'},{status:400});batch=Number(raw)}
 try{
  let data:NewsResult,cache:string;
  if(batch!==undefined)({data,cache}=await batchResult(batch));
  else{const parts=await Promise.all(Array.from({length:batches},(_,b)=>batchResult(b)));data={articles:parts.flatMap(p=>p.data.articles).sort((a,b)=>(Date.parse(b.publishedAt??'')||0)-(Date.parse(a.publishedAt??'')||0)),sources:parts.flatMap(p=>p.data.sources),retrievedAt:parts.map(p=>p.data.retrievedAt).sort().at(-1)!,stale:parts.some(p=>p.data.stale)};cache=[...new Set(parts.map(p=>p.cache))].join(',')}
  if(!data.articles.length)return Response.json({...data,error:'新聞來源暫時無法讀取，請稍後重試。'},{status:503,headers:{'Cache-Control':'no-store'}});
  return Response.json(data,{headers:{'Cache-Control':'private, max-age=60','X-Market-Cache':cache}});
 }catch{return Response.json({error:'新聞暫時無法取得。'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
