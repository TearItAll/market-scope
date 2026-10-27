import {fetchTaiwanQuotes,type TaiwanQuotes} from '@/lib/taiwan-data';
import {KEYS,ageMinutes,readShared} from '@/lib/shared-cache';
// 記憶體快取 15 分鐘 → 共用快取 40 分鐘內 → 即時讀取 → 即時失敗時用任何時間的共用快取（標示 stale）。
let cache:(TaiwanQuotes&{expiry:number})|null=null;
let pending:Promise<TaiwanQuotes>|null=null;
const ok=(v:TaiwanQuotes,stale:boolean,source:string)=>Response.json({quotes:v.quotes,retrievedAt:v.retrievedAt,source:'TWSE',stale},{headers:{'Cache-Control':'public, max-age=300','X-Market-Cache':source}});
export async function GET(){
 if(cache&&cache.expiry>Date.now())return ok(cache,false,'memory');
 const shared=await readShared<TaiwanQuotes>(KEYS.taiwan);
 if(shared&&ageMinutes(shared)<40&&shared.data.quotes?.length){cache={...shared.data,expiry:Date.now()+900000};return ok(shared.data,false,'shared')}
 try{pending??=fetchTaiwanQuotes();try{const v=await pending;cache={...v,expiry:Date.now()+900000};return ok(v,false,'live')}finally{pending=null}}
 catch{if(shared?.data.quotes?.length)return ok(shared.data,true,'shared-stale');return Response.json({error:'證交所資料暫時無法取得，請稍後重試。',source:'TWSE'},{status:502,headers:{'Cache-Control':'no-store'}})}
}
