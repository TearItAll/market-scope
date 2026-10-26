import {getNews} from '@/lib/news-service';
import {feeds,NEWS_BATCH_SIZE} from '@/lib/news-catalog';
export async function GET(req:Request){
 const raw=new URL(req.url).searchParams.get('batch');let batch:number|undefined;
 if(raw!==null){if(!/^\d+$/.test(raw)||Number(raw)>=Math.ceil(feeds.length/NEWS_BATCH_SIZE))return Response.json({error:'新聞批次不存在。'},{status:400});batch=Number(raw)}
 try{const data=await getNews(batch);if(!data.articles.length)return Response.json({...data,error:'新聞來源暫時無法讀取，請稍後重試。'},{status:503,headers:{'Cache-Control':'no-store'}});return Response.json(data,{headers:{'Cache-Control':'private, max-age=60'}});}catch{return Response.json({error:'新聞暫時無法取得。'},{status:503,headers:{'Cache-Control':'no-store'}});}
}
