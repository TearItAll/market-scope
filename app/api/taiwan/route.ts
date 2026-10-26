import {normalize,upstream,type Quote} from '@/lib/market-data';
let cache:{quotes:Quote[];retrievedAt:string;expiry:number}|null=null;
let pending:Promise<{quotes:Quote[];retrievedAt:string;expiry:number}>|null=null;
export async function GET(){
 try{
 if(!cache||cache.expiry<Date.now()){
 pending??=(async()=>{ const rows=await upstream('https://openapi.twse.com.tw/v1/exchangeReport/STOCK_DAY_ALL');if(!Array.isArray(rows))throw new Error('format');const quotes=normalize(rows);if(quotes.length<10)throw new Error('empty');return {quotes,retrievedAt:new Date().toISOString(),expiry:Date.now()+900000};})();
 try{cache=await pending;}finally{pending=null;}
 }
 return Response.json({quotes:cache.quotes,retrievedAt:cache.retrievedAt,source:'TWSE',stale:false},{headers:{'Cache-Control':'public, max-age=300'}});
 }catch{return Response.json({error:'證交所資料暫時無法取得，請稍後重試。',source:'TWSE'},{status:502,headers:{'Cache-Control':'no-store'}});}
}
