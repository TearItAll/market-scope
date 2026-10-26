import {fetchOverview,type Overview} from '@/lib/taiwan-data';
import {KEYS,ageMinutes,readShared} from '@/lib/shared-cache';
// 記憶體 15 分鐘 → 共用快取 70 分鐘內 → 即時 → 即時失敗時用任何時間的共用快取。
let cache:{value:Overview;expiry:number}|null=null;
const ok=(v:Overview,source:string)=>Response.json(v,{headers:{'Cache-Control':'private, max-age=300','X-Market-Cache':source}});
export async function GET(){
 if(cache&&cache.expiry>Date.now())return ok(cache.value,'memory');
 const shared=await readShared<Overview>(KEYS.overview);
 if(shared&&ageMinutes(shared)<70){cache={value:shared.data,expiry:Date.now()+900000};return ok(shared.data,'shared')}
 try{const value=await fetchOverview();cache={value,expiry:Date.now()+900000};return ok(value,'live')}
 catch{if(shared)return ok({...shared.data,partial:true},'shared-stale');return Response.json({error:'市場資訊暫時無法取得。'},{status:502})}
}
