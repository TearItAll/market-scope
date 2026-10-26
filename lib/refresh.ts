import {collectNews} from './news-service';
import {feeds,NEWS_BATCH_SIZE} from './news-catalog';
import {dropAggregatorDuplicates} from './news-merge';
import type {NewsResult} from './news-types';
import {curated} from './market-catalog';
import {fetchChart,toQuote,yahooSymbol,type GlobalQuote} from './global-data';
import type {HistoryPoint} from './market-data';
import {fetchOverview,fetchTaiwanQuotes} from './taiwan-data';
import {KEYS,readShared,writeShared} from './shared-cache';

// 排程每 10 分鐘執行一次（vite.config.ts 的 triggers.crons）。Workers 免費方案每次執行最多 50 個對外請求、
// CPU 時間很短，所以依「第幾個 10 分鐘」輪流更新：每個新聞批次 30 分鐘更新一次，每次執行約 30–40 個請求。
export const NEWS_BATCHES=Math.ceil(feeds.length/NEWS_BATCH_SIZE);
export function plan(time:Date){
 const slot=Math.floor(time.getUTCMinutes()/10)%6;
 return {
  newsBatches:Array.from({length:NEWS_BATCHES},(_,b)=>b).filter(b=>b%3===slot%3),
  globalQuotes:slot%2===0,
  taiwan:slot===0||slot===3,
  overview:slot===1,
  globalHistories:slot===1,
 };
}

// 新批次結果併入舊的：本次成功的來源用新資料；失敗的來源保留舊文章並標示 stale，取得時間不前進。
export function mergeBatch(previous:NewsResult|null,fresh:NewsResult):NewsResult{
 const ok=new Set(fresh.sources.filter(s=>s.status==='ok').map(s=>s.id));
 const oldSources=new Map((previous?.sources??[]).map(s=>[s.id,s]));
 const kept=(previous?.articles??[]).filter(a=>!ok.has(a.sourceId)&&fresh.sources.some(s=>s.id===a.sourceId));
 const sources=fresh.sources.map(s=>{if(s.status==='ok')return s;const old=oldSources.get(s.id);return old?.count?{...old,status:'stale' as const}:s});
 const byURL=new Map([...fresh.articles,...kept].map(a=>[a.url,a]));
 const articles=dropAggregatorDuplicates([...byURL.values()]).sort((a,b)=>(Date.parse(b.publishedAt??'')||0)-(Date.parse(a.publishedAt??'')||0));
 return {articles,sources,retrievedAt:sources.map(s=>s.retrievedAt).filter((d):d is string=>!!d).sort().at(-1)??fresh.retrievedAt,stale:sources.some(s=>s.status!=='ok')};
}

async function refreshNewsBatch(batch:number,fetcher:typeof fetch){
 const group=feeds.slice(batch*NEWS_BATCH_SIZE,(batch+1)*NEWS_BATCH_SIZE);let fresh=await collectNews(fetcher,group);
 // 個別來源偶爾逾時或拒絕（例如自由時報），失敗的來源再試一次，成功的結果併回本批。
 const failed=group.filter(f=>fresh.sources.find(s=>s.id===f.id)?.status!=='ok');
 if(failed.length&&failed.length<group.length){const retry=await collectNews(fetcher,failed);const sources=fresh.sources.map(s=>retry.sources.find(r=>r.id===s.id)??s);fresh={articles:dropAggregatorDuplicates([...fresh.articles,...retry.articles]),sources,retrievedAt:fresh.retrievedAt,stale:sources.some(s=>s.status!=='ok')}}
 if(!fresh.sources.some(s=>s.status==='ok'))throw new Error(`news batch ${batch} unavailable`);
 const previous=await readShared<NewsResult>(KEYS.newsBatch(batch));
 await writeShared(KEYS.newsBatch(batch),mergeBatch(previous?.data??null,fresh));
 return `news:${batch} ${fresh.sources.filter(s=>s.status==='ok').length}/${fresh.sources.length}`;
}

const globalSymbols=()=>curated.map(a=>a.symbol).filter(s=>yahooSymbol(s));
// Workers 每次執行同時只能開 6 個對外連線，多的會排隊；請求的逾時從送出前就開始計時，排在後面的會逾時。
// 所以分組送出，每組最多 6 個，前一組結束才送下一組。
async function inGroups<T,R>(items:T[],size:number,run:(item:T)=>Promise<R>){const out:PromiseSettledResult<R>[]=[];for(let i=0;i<items.length;i+=size)out.push(...await Promise.allSettled(items.slice(i,i+size).map(run)));return out}
async function refreshGlobalQuotes(fetcher:typeof fetch){
 const symbols=globalSymbols();const results=await inGroups(symbols,6,async s=>{const {points,meta}=await fetchChart(s,'5d',fetcher);return toQuote(points,meta)});
 const fresh=results.flatMap(r=>r.status==='fulfilled'&&r.value?[r.value]:[]);if(!fresh.length)throw new Error('global quotes unavailable');
 const previous=await readShared<Record<string,GlobalQuote>>(KEYS.globalQuotes);const merged={...(previous?.data??{}),...Object.fromEntries(fresh.map(q=>[q.symbol,q]))};
 await writeShared(KEYS.globalQuotes,merged);return `global quotes ${fresh.length}/${symbols.length}`;
}
async function refreshGlobalHistories(fetcher:typeof fetch){
 const symbols=globalSymbols();const results=await inGroups(symbols,6,async s=>[s,(await fetchChart(s,'1y',fetcher)).points] as const);
 const fresh=results.flatMap(r=>r.status==='fulfilled'?[r.value]:[]);if(!fresh.length)throw new Error('global histories unavailable');
 const previous=await readShared<Record<string,HistoryPoint[]>>(KEYS.globalHistories);await writeShared(KEYS.globalHistories,{...(previous?.data??{}),...Object.fromEntries(fresh)});
 return `global histories ${fresh.length}/${symbols.length}`;
}
async function refreshTaiwan(){const value=await fetchTaiwanQuotes();await writeShared(KEYS.taiwan,value);return `taiwan ${value.quotes.length}`}
async function refreshOverview(){const value=await fetchOverview();await writeShared(KEYS.overview,value);return 'overview'}

/** 排程入口：工作依序執行（每批新聞本身 6 個來源並行，剛好是連線上限），失敗的工作不影響其他工作。 */
export async function refreshShared(time=new Date(),fetcher:typeof fetch=fetch){
 const p=plan(time);const jobs:(()=>Promise<string>)[]=[
  ...p.newsBatches.map(b=>()=>refreshNewsBatch(b,fetcher)),
  ...(p.globalQuotes?[()=>refreshGlobalQuotes(fetcher)]:[]),
  ...(p.globalHistories?[()=>refreshGlobalHistories(fetcher)]:[]),
  ...(p.taiwan?[()=>refreshTaiwan()]:[]),
  ...(p.overview?[()=>refreshOverview()]:[])];
 const results:string[]=[];
 for(const job of jobs){try{results.push(await job())}catch(e){results.push(`failed: ${e instanceof Error?e.message:String(e)}`)}}
 return results;
}
