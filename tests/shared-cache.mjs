import assert from 'node:assert/strict';
import {load} from './helpers/load.mjs';
const cache=await load('lib/shared-cache.ts');const refresh=await load('lib/refresh.ts');const {feeds,NEWS_BATCH_SIZE}=await load('lib/news-catalog.ts');
// 假 KV：與 Workers KV 相同的 get(key,{type:'json'})／put(key,string) 介面
function fakeKV(){const data=new Map();return {data,async get(k){return data.has(k)?JSON.parse(data.get(k)):null},async put(k,v){data.set(k,v)}}}
const minutesAgo=n=>new Date(Date.now()-n*60000).toISOString();
const realFetch=globalThis.fetch;const offline=async()=>{throw Error('offline')};

// 排程：每個新聞批次每 30 分鐘更新一次（每小時兩次），每次執行的對外請求 ≤ 50（Workers 免費方案上限）
const perHour=new Map();for(let slot=0;slot<6;slot++){const p=refresh.plan(new Date(Date.UTC(2026,9,27,1,slot*10)));for(const b of p.newsBatches)perHour.set(b,(perHour.get(b)??0)+1);const news=p.newsBatches.reduce((n,b)=>n+feeds.slice(b*NEWS_BATCH_SIZE,(b+1)*NEWS_BATCH_SIZE).length,0);const requests=news+(p.globalQuotes?20:0)+(p.globalHistories?20:0)+(p.taiwan?1:0)+(p.overview?2:0);assert.ok(requests<=50,`slot ${slot} uses ${requests} requests`)}
assert.equal(perHour.size,refresh.NEWS_BATCHES);assert.ok([...perHour.values()].every(n=>n===2));
assert.equal([0,1,2,3,4,5].filter(s=>refresh.plan(new Date(Date.UTC(2026,9,27,1,s*10))).taiwan).length,2);

// 合併批次：成功的來源換新；失敗的來源保留舊文章、標示 stale，取得時間不前進
const art=(src,n,at)=>({id:`https://x.test/${src}/${n}`,url:`https://x.test/${src}/${n}`,title:`${src} ${n}`,summary:'',publishedAt:at,publisher:src,sourceId:src,language:'zh',topics:['finance'],symbols:[]});
const src=(id,status,count,at)=>({id,name:id,publisher:id,url:'https://x.test',status,count,retrievedAt:at});
const prev={articles:[art('a',1,'2026-10-26T01:00:00Z'),art('b',1,'2026-10-26T01:00:00Z')],sources:[src('a','ok',1,'2026-10-26T01:00:00Z'),src('b','ok',1,'2026-10-26T01:00:00Z')],retrievedAt:'2026-10-26T01:00:00Z',stale:false};
const fresh={articles:[art('a',2,'2026-10-26T02:00:00Z')],sources:[src('a','ok',1,'2026-10-26T02:00:00Z'),src('b','error',0,null)],retrievedAt:'2026-10-26T02:00:00Z',stale:true};
const merged=refresh.mergeBatch(prev,fresh);
assert.deepEqual(merged.articles.map(a=>a.url),['https://x.test/a/2','https://x.test/b/1']);assert.equal(merged.sources[1].status,'stale');assert.equal(merged.sources[1].retrievedAt,'2026-10-26T01:00:00Z');assert.equal(merged.stale,true);
assert.deepEqual(refresh.mergeBatch(null,fresh).articles.map(a=>a.url),['https://x.test/a/2']);

try{
 // 台股：共用快取新鮮時不連線；過期且連線失敗時回傳舊資料並標示 stale；都沒有時 502
 const kv=fakeKV();cache.setSharedStore(kv);globalThis.fetch=offline;
 const quotes=[{code:'2330',name:'台積電',date:'2026-10-22',close:2385,open:null,high:null,low:null,change:-35,percent:-1.45,volume:1}];
 await kv.put('taiwan:quotes',JSON.stringify({savedAt:minutesAgo(5),data:{quotes,retrievedAt:minutesAgo(5)}}));
 let r=await (await load('app/api/taiwan/route.ts','fresh')).GET();assert.equal(r.status,200);assert.equal(r.headers.get('X-Market-Cache'),'shared');assert.equal((await r.json()).quotes[0].code,'2330');
 await kv.put('taiwan:quotes',JSON.stringify({savedAt:minutesAgo(600),data:{quotes,retrievedAt:minutesAgo(600)}}));
 r=await (await load('app/api/taiwan/route.ts','stale')).GET();assert.equal(r.status,200);assert.equal(r.headers.get('X-Market-Cache'),'shared-stale');assert.equal((await r.json()).stale,true);
 cache.setSharedStore(null);r=await (await load('app/api/taiwan/route.ts','none')).GET();assert.equal(r.status,502);

 // 國際報價：新鮮快取有的代碼直接用，其餘即時讀取；即時失敗時用舊快取補
 cache.setSharedStore(kv);const q=s=>({symbol:s,date:'2026-10-26',close:1,open:1,high:1,low:1,change:0,percent:0,volume:1,currency:'USD',exchange:'X',time:null});
 await kv.put('global:quotes',JSON.stringify({savedAt:minutesAgo(5),data:{'NASDAQ:NVDA':q('NASDAQ:NVDA')}}));
 globalThis.fetch=async url=>{assert.ok(String(url).includes('/AAPL?'));return Response.json({chart:{result:[{meta:{symbol:'AAPL',currency:'USD',exchangeTimezoneName:'America/New_York',regularMarketTime:1793044801},timestamp:[1792935000,1793021400],indicators:{quote:[{open:[1,2],high:[1,2],low:[1,2],close:[10,11],volume:[5,6]}]}}]}})};
 const gq=await load('app/api/global-quotes/route.ts');r=await gq.GET(new Request('https://t/api/global-quotes?symbols=NASDAQ:NVDA,NASDAQ:AAPL'));let j=await r.json();
 assert.equal(r.headers.get('X-Market-Cache'),'shared+live');assert.deepEqual(j.quotes.map(x=>x.symbol).sort(),['NASDAQ:AAPL','NASDAQ:NVDA']);assert.ok(Math.abs(j.quotes.find(x=>x.symbol==='NASDAQ:AAPL').percent-10)<1e-9);
 await kv.put('global:quotes',JSON.stringify({savedAt:minutesAgo(300),data:{'NASDAQ:TSLA':q('NASDAQ:TSLA')}}));globalThis.fetch=offline;
 j=await (await gq.GET(new Request('https://t/api/global-quotes?symbols=NASDAQ:TSLA,NASDAQ:META'))).json();assert.deepEqual(j.quotes.map(x=>x.symbol),['NASDAQ:TSLA']);assert.deepEqual(j.failed,['NASDAQ:META']);

 // 國際日線：快取 70 分鐘內直接回傳；過期且連線失敗時用舊快取
 const pts=[{date:'2026-10-26',close:1,open:1,high:1,low:1,volume:1}];await kv.put('global:histories',JSON.stringify({savedAt:minutesAgo(10),data:{'NYMEX:CL1!':pts}}));
 const gh=await load('app/api/global-history/route.ts');r=await gh.GET(new Request('https://t/api/global-history?symbol=NYMEX:CL1!'));assert.equal(r.headers.get('X-Market-Cache'),'shared');
 await kv.put('global:histories',JSON.stringify({savedAt:minutesAgo(500),data:{'NYMEX:CL1!':pts}}));r=await gh.GET(new Request('https://t/api/global-history?symbol=CME_MINI:ES1!'));assert.equal(r.status,502);r=await gh.GET(new Request('https://t/api/global-history?symbol=NYMEX:CL1!'));assert.equal(r.headers.get('X-Market-Cache'),'shared-stale');

 // 排程實際執行（:30 這一輪：新聞批次 0、3、6 與台股）：台股寫入快取；新聞全部失敗時不覆寫、回報失敗
 const kv2=fakeKV();cache.setSharedStore(kv2);
 globalThis.fetch=async url=>{if(String(url).includes('STOCK_DAY_ALL'))return Response.json(Array.from({length:12},(_,i)=>({Code:String(2330+i),Name:'t',Date:'1151022',ClosingPrice:'100',Change:'1'})));throw Error('offline')};
 const results=await refresh.refreshShared(new Date(Date.UTC(2026,9,27,1,30)));

 // 新聞批次重試：第一次失敗的來源再試一次，成功後與第一次成功的來源一起寫入
 const kv3=fakeKV();cache.setSharedStore(kv3);const rss=t=>`<rss><channel><item><title>${t}</title><link>https://www.cna.com.tw/news/${encodeURIComponent(t)}.aspx</link><pubDate>Mon, 26 Oct 2026 08:00:00 GMT</pubDate></item></channel></rss>`;
 const group0=feeds.slice(0,NEWS_BATCH_SIZE);const flaky=group0[1].url;let flakyCalls=0;
 globalThis.fetch=async url=>{if(String(url)===flaky&&++flakyCalls===1)throw Error('timeout');const f=group0.find(f=>f.url===String(url));if(!f)throw Error('offline');return new Response(f.hosts.includes('cna.com.tw')?rss(f.id):'<rss><channel></channel></rss>')};
 const r0=await refresh.refreshShared(new Date(Date.UTC(2026,9,27,1,0)));assert.ok(r0[0].startsWith('news:0'));const b0=JSON.parse(kv3.data.get('news:batch:0')).data;
 assert.equal(flakyCalls,2);assert.ok(b0.articles.some(a=>a.sourceId===group0[0].id));assert.ok(b0.articles.some(a=>a.sourceId===group0[1].id));assert.equal(b0.sources.find(s=>s.id===group0[1].id).status,'ok');
 assert.ok(results.includes('taiwan 12'));assert.equal(results.filter(r=>r.startsWith('failed: news batch')).length,3);assert.ok(kv2.data.has('taiwan:quotes'));assert.ok(![...kv2.data.keys()].some(k=>k.startsWith('news:')));
}finally{globalThis.fetch=realFetch;cache.setSharedStore(undefined)}
console.log('Passed: cron rotation within subrequest limits, batch merge with stale sources, shared-cache freshness, live fallback, stale fallback and scheduled refresh writes.');
