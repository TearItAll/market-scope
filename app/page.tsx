'use client';
import {useEffect,useMemo,useRef,useState,lazy,Suspense} from 'react';
import {ArrowRight,ArrowUpRight,BarChart3,Bookmark,Check,Clock3,ExternalLink,Globe2,LayoutGrid,Newspaper,Radio,RefreshCw,Search,Star,TrendingUp,X} from 'lucide-react';
import {curated,type Asset,type Category} from '@/lib/market-catalog';
import marketSeed from '@/lib/home-quotes.json';
import newsSeed from '@/lib/news-seed.json';
import globalSeed from '@/lib/global-quotes-seed.json';
import {assetMentions,topicLabels,type Article,type NewsResult,type NewsTopic} from '@/lib/news-types';
import type {Quote} from '@/lib/market-data';
import type {GlobalQuote} from '@/lib/global-data';
import {feeds,publishers,NEWS_BATCH_SIZE} from '@/lib/news-catalog';
import {combineNewsResults} from '@/lib/news-merge';
import './globals.css';
const MarketDashboard=lazy(()=>import('@/components/market-dashboard'));

type View='overview'|'news'|'markets'|'saved';
const seed=newsSeed as NewsResult;
const nav=[{id:'overview' as View,label:'總覽',icon:LayoutGrid},{id:'news' as View,label:'新聞',icon:Newspaper},{id:'markets' as View,label:'市場',icon:BarChart3},{id:'saved' as View,label:'收藏',icon:Bookmark}];
const marketNames:Record<Category,string>={tw:'台股',us:'美股',etf:'ETF',futures:'期貨',oil:'石油'};
// 首頁跑馬燈與市場快照：台股取 /api/taiwan，國際取 Yahoo（/api/global-quotes）
const twTicker=['2330','2317','2454','0050','00878'];
const globalTicker=['CME_MINI:ES1!','CME_MINI:NQ1!','NASDAQ:NVDA','NASDAQ:AAPL','NYSE:TSM','COMEX:GC1!','NYMEX:CL1!','ICEEUR:BRN1!'];
const tiles=[{kind:'tw',key:'2330',label:'台積電'},{kind:'global',key:'CME_MINI:ES1!',label:'S&P 500 期貨'},{kind:'global',key:'NASDAQ:NVDA',label:'NVIDIA'},{kind:'global',key:'NYMEX:CL1!',label:'WTI 原油'}] as const;

const formatTime=(s:string|null,full=false)=>s?new Date(s).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',...(full?{year:'numeric' as const}:{}),month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):'時間未提供';
const clockTime=(s:string|null)=>s?new Date(s).toLocaleTimeString('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hour12:false}):'—';
// 相對時間只在瀏覽器掛載後計算（now=0 時不顯示），避免伺服器與瀏覽器渲染結果不同。
const ago=(s:string|null,now:number)=>{if(!s||!now)return '';const m=Math.round((now-Date.parse(s))/60000);return m<1?'剛剛':m<60?`${m} 分鐘前`:m<1440?`${Math.round(m/60)} 小時前`:`${Math.round(m/1440)} 天前`};
const fmt=(n:number|null|undefined,d=2)=>n==null?'—':n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const pct=(n:number|null|undefined)=>n==null?'—':`${n>0?'+':''}${fmt(n)}%`;
const tone=(n:number|null|undefined)=>n==null?'flat':n>0?'up':n<0?'down':'flat';
const hue=(s:string)=>[...s].reduce((h,c)=>(h*31+c.charCodeAt(0))%360,7);
const labelOf=(name:string)=>publishers.find(p=>p.name===name)?.label??name.replace(/\s.*$/,'').slice(0,3).toUpperCase();
const isGoogle=(a:Article)=>a.sourceId.startsWith('gnews-');
const fromPublisher=(a:Article,p:string)=>p==='Google 新聞'?isGoogle(a):a.publisher===p&&!isGoogle(a);

function Publisher({name}:{name:string}){const label=labelOf(name);return <span className="pub-badge"><i style={{background:`hsl(${hue(label)} 70% 72%)`}}>{label.slice(0,4)}</i>{name}</span>}

function useDialog(open:boolean){const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{const d=ref.current;if(open&&!d?.open)d?.showModal();if(!open&&d?.open)d.close()},[open]);return ref}

function Reader({article,onClose,onMarket,onSave,saved}:{article:Article|null;onClose:()=>void;onMarket:(symbol:string)=>void;onSave:(a:Article)=>void;saved:boolean}){
 const ref=useDialog(!!article);
 return <dialog ref={ref} className="sheet" onClose={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose()}} aria-labelledby="reader-title">{article&&<div className="sheet-inner" style={{position:'relative'}}>
  <button className="icon-btn sheet-close" onClick={onClose} aria-label="關閉"><X size={16}/></button>
  <div className="byline"><Publisher name={article.publisher}/><span className="sep"/>{article.language==='en'?'English':'中文'}<span className="sep"/><Clock3 size={12}/>{article.timestampKind==='updated'?'更新':'發布'} {formatTime(article.publishedAt,true)}</div>
  <h2 id="reader-title">{article.title}</h2>
  <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>{article.topics.map(t=><span key={t} className="tag">{topicLabels[t]}</span>)}{isGoogle(article)&&<span className="tag">經 Google 新聞</span>}</div>
  <div className="summary"><span>來源摘要</span>{article.summary||'此來源僅提供標題，請開啟原文閱讀。'}</div>
  {article.symbols.length>0&&<div><span className="eyebrow" style={{color:'var(--text-3)'}}>相關標的</span><div style={{display:'flex',gap:6,flexWrap:'wrap',marginTop:8}}>{article.symbols.map(s=><button key={s} className="sym-btn" onClick={()=>onMarket(s)}><TrendingUp size={12}/>{assetMentions.find(a=>a.symbol===s)?.name??s}</button>)}</div></div>}
  <div className="sheet-actions"><a className="btn primary" href={article.url} target="_blank" rel="noopener noreferrer">前往 {article.publisher} 閱讀原文<ExternalLink size={14}/></a><button className={`btn ${saved?'on':''}`} onClick={()=>onSave(article)}><Bookmark size={14} fill={saved?'currentColor':'none'}/>{saved?'已收藏':'稍後閱讀'}</button></div>
  <p className="note" style={{margin:0}}>標題與摘要由來源 RSS／Atom 或公開新聞列表提供，全文請至原網站閱讀。</p>
 </div>}</dialog>
}

export default function Home(){
 const [view,setView]=useState<View>('overview');const [topic,setTopic]=useState<NewsTopic|'all'>('all');const [query,setQuery]=useState('');const [language,setLanguage]=useState('all');const [publisher,setPublisher]=useState('all');const [sort,setSort]=useState('newest');
 const [data,setData]=useState<NewsResult>(seed);const [newsState,setNewsState]=useState<'loading'|'ready'|'error'>('loading');
 const [quotes,setQuotes]=useState<Quote[]>(marketSeed.quotes);const [global,setGlobal]=useState<GlobalQuote[]>(globalSeed.quotes as GlobalQuote[]);const [quoteState,setQuoteState]=useState('loading');
 const [refresh,setRefresh]=useState(0);const [saved,setSaved]=useState<Article[]>([]);const [read,setRead]=useState<Article|null>(null);const [hydrated,setHydrated]=useState(false);const [notice,setNotice]=useState('');const [showSources,setShowSources]=useState(false);const [limit,setLimit]=useState(16);const [clock,setClock]=useState('');const [now,setNow]=useState(0);
 const [initialAsset,setInitialAsset]=useState<Asset>(curated[0]);const [watched,setWatched]=useState<Asset[]>([]);
 const sourceRef=useDialog(showSources);

 useEffect(()=>{
  try{const stored=JSON.parse(localStorage.getItem('market-scope-news-v1')??'[]');if(Array.isArray(stored))setSaved(stored.filter(a=>a&&typeof a.title==='string'&&typeof a.url==='string'&&/^https:\/\//.test(a.url)&&Array.isArray(a.topics)&&Array.isArray(a.symbols)).slice(0,100));const cached=JSON.parse(localStorage.getItem('market-scope-news-cache')??'null') as NewsResult|null;if(cached?.articles?.length&&cached.retrievedAt>seed.retrievedAt)setData(combineNewsResults({...seed,stale:true},[{...cached,stale:true}]))}catch{}
  setHydrated(true);
  const sync=()=>{const p=new URLSearchParams(location.search);const v=p.get('view');setView(['overview','news','markets','saved'].includes(v??'')?v as View:'overview');setQuery(p.get('q')??'');const a=curated.find(a=>a.symbol===p.get('symbol'));if(a)setInitialAsset(a)};sync();
  const tick=()=>{setNow(Date.now());setClock(new Date().toLocaleString('zh-TW',{timeZone:'Asia/Taipei',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}))};tick();const timer=window.setInterval(tick,30000);
  window.addEventListener('popstate',sync);return()=>{window.clearInterval(timer);window.removeEventListener('popstate',sync)};
 },[]);
 useEffect(()=>{try{const s=JSON.parse(localStorage.getItem('market-scope-v1')??'null');setWatched(Array.isArray(s?.favorites)?s.favorites.filter((a:Asset)=>a&&a.symbol&&a.name).slice(0,8):[])}catch{}},[view]);
 useEffect(()=>{if(!hydrated)return;try{localStorage.setItem('market-scope-news-v1',JSON.stringify(saved))}catch{setNotice('瀏覽器無法保存，收藏暫存於本次使用期間。')}},[saved,hydrated]);
 // 新聞分批載入：每批最多 6 個來源，完成一批就合併顯示
 useEffect(()=>{let active=true,success=0;const c=new AbortController();const t=setTimeout(()=>c.abort(),16000);setNewsState('loading');
  const batches=Array.from({length:Math.ceil(feeds.length/NEWS_BATCH_SIZE)},(_,i)=>i);
  Promise.all(batches.map(async batch=>{let part:NewsResult;const group=feeds.slice(batch*NEWS_BATCH_SIZE,(batch+1)*NEWS_BATCH_SIZE);try{const r=await fetch(`/api/news?batch=${batch}`,{signal:c.signal});const result=await r.json() as NewsResult;if(!Array.isArray(result.sources)||!Array.isArray(result.articles))throw Error();part=result;if(r.ok&&result.articles.length)success++}catch{part={articles:[],sources:group.map(f=>({id:f.id,name:f.name,publisher:f.publisher,url:f.home,status:'error' as const,count:0,retrievedAt:null})),retrievedAt:new Date().toISOString(),stale:true}}if(active)setData(base=>combineNewsResults(base,[part]))})).then(()=>{if(active)setNewsState(success?'ready':'error')}).finally(()=>clearTimeout(t));
  return()=>{active=false;c.abort();clearTimeout(t)}},[refresh]);
 useEffect(()=>{if(!hydrated||newsState==='loading')return;try{localStorage.setItem('market-scope-news-cache',JSON.stringify(data))}catch{}},[data,newsState,hydrated]);
 useEffect(()=>{let active=true;const c=new AbortController();const t=setTimeout(()=>c.abort(),14000);setQuoteState('loading');
  Promise.allSettled([fetch('/api/taiwan',{signal:c.signal}).then(async r=>{if(!r.ok)throw Error();const d=await r.json() as {quotes:Quote[]};if(!d.quotes?.length)throw Error();if(active)setQuotes(d.quotes)}),fetch(`/api/global-quotes?symbols=${encodeURIComponent(globalTicker.join(','))}`,{signal:c.signal}).then(async r=>{if(!r.ok)throw Error();const d=await r.json() as {quotes:GlobalQuote[]};if(active)setGlobal(old=>{const m=new Map(old.map(q=>[q.symbol,q]));for(const q of d.quotes)m.set(q.symbol,q);return [...m.values()]})})]).then(r=>{if(active)setQuoteState(r.every(x=>x.status==='fulfilled')?'ready':'error')}).finally(()=>clearTimeout(t));
  return()=>{active=false;c.abort();clearTimeout(t)}},[refresh]);
 useEffect(()=>{setLimit(16)},[view,topic,query,language,publisher,sort]);
 useEffect(()=>{if(!notice)return;const id=setTimeout(()=>setNotice(''),3200);return()=>clearTimeout(id)},[notice]);

 function navigate(next:View,q='',symbol?:string){setView(next);setQuery(q);setTopic('all');setPublisher('all');setLanguage('all');setRead(null);const url=new URL(location.href);url.search='';if(next!=='overview')url.searchParams.set('view',next);if(q)url.searchParams.set('q',q);if(symbol)url.searchParams.set('symbol',symbol);history.pushState({},'',url);window.scrollTo({top:0,behavior:'smooth'})}
 function openMarket(symbol:string){const a=curated.find(a=>a.symbol===symbol);if(a)setInitialAsset(a);navigate('markets','',symbol)}
 function openCategory(c:Category){const a=curated.find(a=>a.category===c)!;setInitialAsset(a);navigate('markets','',a.symbol)}
 const isSaved=(a:Article)=>saved.some(s=>s.id===a.id);
 function toggleSave(a:Article){if(isSaved(a)){setSaved(s=>s.filter(x=>x.id!==a.id));setNotice('已移除收藏')}else if(saved.length>=100)setNotice('目前最多收藏 100 篇新聞。');else{setSaved(s=>[a,...s]);setNotice('已加入稍後閱讀')}}

 const pool=view==='saved'?saved:data.articles;
 const articles=useMemo(()=>{const q=query.trim().toLowerCase();const list=pool.filter(a=>(topic==='all'||a.topics.includes(topic))&&(language==='all'||a.language===language)&&(publisher==='all'||fromPublisher(a,publisher))&&(!q||`${a.title} ${a.summary} ${a.symbols.join(' ')} ${a.publisher}`.toLowerCase().includes(q)));return [...list].sort((a,b)=>{const d=(Date.parse(b.publishedAt??'')||0)-(Date.parse(a.publishedAt??'')||0);return sort==='oldest'?-d:d})},[pool,topic,language,publisher,query,sort]);
 const topicCounts=useMemo(()=>Object.fromEntries(Object.keys(topicLabels).map(t=>[t,pool.filter(a=>a.topics.includes(t as NewsTopic)).length])),[pool]);
 const publisherCounts=useMemo(()=>Object.fromEntries(publishers.map(p=>[p.name,pool.filter(a=>fromPublisher(a,p.name)).length])),[pool]);
 const quoteMap=useMemo(()=>new Map(quotes.map(q=>[q.code,q])),[quotes]);const globalMap=useMemo(()=>new Map(global.map(q=>[q.symbol,q])),[global]);
 const okSources=data.sources.filter(s=>s.status==='ok').length;
 const tickerItems=[...twTicker.flatMap(code=>{const q=quoteMap.get(code);return q?[{id:`TWSE:${code}`,name:q.name,price:q.close,percent:q.percent}]:[]}),...globalTicker.flatMap(s=>{const q=globalMap.get(s);const a=curated.find(a=>a.symbol===s);return q?[{id:s,name:a?.name.replace(/ .*$/,'')??s,price:q.close,percent:q.percent}]:[]})];
 const lead=articles.find(a=>a.summary)??articles[0];const secondary=articles.filter(a=>a!==lead).slice(0,4);const stream=view==='overview'&&!query&&topic==='all'?articles.filter(a=>a!==lead&&!secondary.includes(a)):articles;

 function Stream({items}:{items:Article[]}){return <div className="stream">{items.map(a=><article key={a.id} className="stream-item">
  <time className="num" title={formatTime(a.publishedAt,true)}>{clockTime(a.publishedAt)}</time>
  <div style={{minWidth:0}}><button onClick={()=>setRead(a)} style={{textAlign:'left'}}><h3>{a.title}</h3></button>{a.summary&&<p>{a.summary}</p>}<div className="row"><Publisher name={a.publisher}/><span className="muted" style={{fontSize:12}}>{ago(a.publishedAt,now)}</span>{a.topics.slice(0,2).map(t=><button key={t} className="tag" onClick={()=>{navigate('news');setTopic(t)}}>{topicLabels[t]}</button>)}{a.symbols.slice(0,2).map(s=><button key={s} className="sym-btn" onClick={()=>openMarket(s)}><TrendingUp size={11}/>{assetMentions.find(m=>m.symbol===s)?.name??s}</button>)}</div></div>
  <button className={`save-btn ${isSaved(a)?'on':''}`} onClick={()=>toggleSave(a)} aria-label={`${isSaved(a)?'取消收藏':'收藏'} ${a.title}`}><Bookmark size={15} fill={isSaved(a)?'currentColor':'none'}/></button>
 </article>)}</div>}

 function NewsCard({a}:{a:Article}){return <article className="card news-card">
  <div className="top"><Publisher name={a.publisher}/><button className={`save-btn ${isSaved(a)?'on':''}`} onClick={()=>toggleSave(a)} aria-label={`${isSaved(a)?'取消收藏':'收藏'} ${a.title}`}><Bookmark size={15} fill={isSaved(a)?'currentColor':'none'}/></button></div>
  <button onClick={()=>setRead(a)} style={{textAlign:'left'}}><h3>{a.title}</h3></button>
  {a.summary&&<p>{a.summary}</p>}
  <div className="foot"><div style={{display:'flex',gap:6,flexWrap:'wrap'}}>{a.topics.slice(0,2).map(t=><span key={t} className="tag">{topicLabels[t]}</span>)}{a.symbols.slice(0,1).map(s=><button key={s} className="sym-btn" onClick={()=>openMarket(s)}><TrendingUp size={11}/>{assetMentions.find(m=>m.symbol===s)?.name??s}</button>)}</div><span className="muted num" style={{fontSize:12}}>{formatTime(a.publishedAt)}</span></div>
 </article>}

 const empty=<div className="card empty" style={{marginTop:16}}>{view==='saved'?<Bookmark size={28}/>:<Search size={28}/>}<h3>{view==='saved'&&!saved.length?'還沒有收藏的新聞':'沒有符合條件的新聞'}</h3><p>{view==='saved'&&!saved.length?'點新聞右側的書籤，就能在這裡稍後閱讀。':'試試其他關鍵字、語言、媒體或分類。'}</p><button className="btn sm" onClick={()=>{if(view==='saved'&&!saved.length)navigate('news');else{setQuery('');setTopic('all');setLanguage('all');setPublisher('all')}}}>{view==='saved'&&!saved.length?'探索新聞':'清除篩選'}<ArrowRight size={13}/></button></div>;

 return <div className="app">
  <header className="topbar">
   <button className="brand" onClick={()=>navigate('overview')} aria-label="Market Scope 首頁"><span className="brand-mark"><TrendingUp size={17} strokeWidth={2.5}/></span><span style={{textAlign:'left'}}>Market Scope<small>NEWS · MARKETS</small></span></button>
   <nav className="nav" aria-label="主選單">{nav.map(n=><button key={n.id} className={view===n.id?'active':''} onClick={()=>navigate(n.id)} aria-current={view===n.id?'page':undefined}><n.icon size={15}/>{n.label}{n.id==='saved'&&saved.length>0&&<span className="count">{saved.length}</span>}</button>)}</nav>
   <div className="top-tools"><span className="clock num">{clock} 台北</span><button className="icon-btn" onClick={()=>setShowSources(true)} aria-label="資料來源狀態" title="資料來源狀態"><Radio size={15}/></button><button className="icon-btn" onClick={()=>setRefresh(r=>r+1)} aria-label="更新新聞與行情" title="更新新聞與行情"><RefreshCw size={15} className={newsState==='loading'||quoteState==='loading'?'spin':''}/></button></div>
  </header>
  {view!=='markets'&&tickerItems.length>0&&<div className="ticker" aria-label="行情跑馬燈"><div className="ticker-track">{[0,1].map(copy=><div key={copy} style={{display:'flex'}} aria-hidden={copy===1}>{tickerItems.map(t=><button key={t.id} className="tick" onClick={()=>openMarket(t.id)} tabIndex={copy?-1:0}><b>{t.name}</b><span className="num">{fmt(t.price)}</span><span className={`num ${tone(t.percent)}`}>{pct(t.percent)}</span></button>)}</div>)}</div></div>}

  <main className="page">
   {view==='markets'?<Suspense fallback={<div className="card empty"><RefreshCw size={22} className="spin"/><p>正在載入市場看板…</p></div>}><MarketDashboard key={initialAsset.symbol} initialAsset={initialAsset} updateKey={refresh} onNews={q=>navigate('news',/原油|石油/.test(q)?'原油':assetMentions.find(a=>a.terms.some(t=>q.toLowerCase().includes(t.toLowerCase())))?.name??q.replace(/ .*$/,''))}/></Suspense>

   :view==='overview'?<>
    <div className="page-head"><div><span className="eyebrow">Today</span><h1>今日市場與新聞</h1><p>{okSources} / {data.sources.length} 個來源已更新 · {data.articles.length} 篇近期報導</p></div><span className="status-line"><span className={`dot ${newsState==='error'?'warn':newsState==='loading'?'idle':''}`}/>{newsState==='loading'?'正在更新新聞來源':newsState==='error'?'連線未完成・顯示已保存新聞':data.stale?'部分來源暫時無法更新':'新聞來源已更新'}<button className="link-btn" onClick={()=>setShowSources(true)}>來源狀態<ArrowRight size={12}/></button></span></div>
    <div className="index-strip">{tiles.map(t=>{const q=t.kind==='tw'?quoteMap.get(t.key):globalMap.get(t.key);const sym=t.kind==='tw'?`TWSE:${t.key}`:t.key;const date=q?q.date:'';const ccy=t.kind==='tw'?'TWD':(q as GlobalQuote|undefined)?.currency??'';return <button key={t.key} className="card index-tile" onClick={()=>openMarket(sym)}><div className="label"><span>{t.label}</span><span>{date}</span></div><strong className="num">{fmt(q?.close)}<small className="muted" style={{fontSize:12,fontWeight:500,marginLeft:6}}>{ccy}</small></strong><div className="chg num"><span className={tone(q?.percent)}>{pct(q?.percent)}</span><ArrowUpRight size={14} className="muted"/></div></button>})}</div>
    <div className="overview-grid">
     <div className="stack">
      {lead&&<section className="card headline">
       <article className="lead"><span className="eyebrow">Top story</span><button onClick={()=>setRead(lead)} style={{textAlign:'left'}}><h2>{lead.title}</h2></button><p>{lead.summary}</p><div className="lead-foot"><div className="byline"><Publisher name={lead.publisher}/><span className="sep"/>{ago(lead.publishedAt,now)}</div><div style={{display:'flex',gap:6}}><button className={`save-btn ${isSaved(lead)?'on':''}`} onClick={()=>toggleSave(lead)} aria-label="收藏頭條"><Bookmark size={15} fill={isSaved(lead)?'currentColor':'none'}/></button><button className="btn sm" onClick={()=>setRead(lead)}>閱讀摘要<ArrowUpRight size={13}/></button></div></div></article>
       <div className="secondary">{secondary.map(a=><article key={a.id}><div className="byline"><Publisher name={a.publisher}/><span className="sep"/>{ago(a.publishedAt,now)}</div><button onClick={()=>setRead(a)} style={{textAlign:'left'}}><h3>{a.title}</h3></button></article>)}</div>
      </section>}
      <section className="card">
       <div className="card-head"><h2><Newspaper size={15}/>最新報導</h2><button className="link-btn" onClick={()=>navigate('news')}>新聞中心<ArrowRight size={12}/></button></div>
       <div className="chips-row" style={{padding:'12px 18px 14px'}}><button className={`chip ${topic==='all'?'active':''}`} onClick={()=>setTopic('all')}>全部</button>{Object.entries(topicLabels).map(([id,label])=><button key={id} className={`chip ${topic===id?'active':''}`} onClick={()=>setTopic(id as NewsTopic)}>{label}<small>{topicCounts[id]}</small></button>)}</div>
       {stream.length?<Stream items={stream.slice(0,limit)}/>:empty}
       {stream.length>limit&&<div style={{padding:14,borderTop:'1px solid var(--line)',display:'flex',justifyContent:'center'}}><button className="btn" onClick={()=>setLimit(l=>l+16)}>載入更多<span className="muted">{stream.length-limit} 篇</span></button></div>}
      </section>
     </div>
     <aside className="stack">
      <section className="card">
       <div className="card-head"><h2><BarChart3 size={15}/>市場快照</h2><span className="meta">{quoteState==='error'?'部分為已保存資料':'收盤／日線'}</span></div>
       <div className="mini-list" style={{marginTop:12}}>{[...twTicker.slice(0,3).map(c=>({sym:`TWSE:${c}`,q:quoteMap.get(c),name:quoteMap.get(c)?.name??c,sub:c})),...globalTicker.map(s=>({sym:s,q:globalMap.get(s),name:curated.find(a=>a.symbol===s)?.name??s,sub:s.split(':')[1]}))].map(r=><button key={r.sym} className="mini-row" onClick={()=>openMarket(r.sym)}><span style={{minWidth:0}}><b>{r.name}</b><small className="num">{r.sub}</small></span><span className="num">{fmt(r.q?.close)}</span><span className={`pill num ${tone(r.q?.percent)}`}>{pct(r.q?.percent)}</span></button>)}</div>
       <div style={{display:'grid',gridTemplateColumns:'repeat(5,1fr)',gap:6,padding:14,borderTop:'1px solid var(--line)'}}>{(Object.keys(marketNames) as Category[]).map(c=><button key={c} className="btn sm" onClick={()=>openCategory(c)}>{marketNames[c]}</button>)}</div>
      </section>
      <section className="card">
       <div className="card-head"><h2><Star size={15}/>追蹤標的新聞</h2><button className="link-btn" onClick={()=>openCategory('tw')}>管理自選<ArrowRight size={12}/></button></div>
       <div className="card-body" style={{display:'flex',gap:8,flexWrap:'wrap'}}>{(watched.length?watched:curated.slice(0,6)).map(a=><button key={a.symbol} className="chip" onClick={()=>navigate('news',assetMentions.find(m=>m.symbol===a.symbol)?.name??a.name.replace(/ .*$/,''))}><Search size={11}/>{a.name}</button>)}</div>
      </section>
      <section className="card">
       <div className="card-head"><h2><Globe2 size={15}/>新聞來源</h2><button className="link-btn" onClick={()=>setShowSources(true)}>詳情<ArrowRight size={12}/></button></div>
       <div className="card-body"><div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline'}}><span className="num" style={{fontSize:26,fontWeight:600,letterSpacing:'-0.03em'}}>{okSources}<span className="muted" style={{fontSize:14}}> / {data.sources.length}</span></span><span className="muted" style={{fontSize:12}}>個頻道已更新 · {publishers.length} 家媒體</span></div>
        <div style={{display:'grid',gap:6,marginTop:12}}>{[...publishers].sort((a,b)=>(publisherCounts[b.name]??0)-(publisherCounts[a.name]??0)).slice(0,6).map(p=><button key={p.name} className="filter-item" onClick={()=>{navigate('news');setPublisher(p.name)}}><span><Publisher name={p.name}/></span><small className="num">{publisherCounts[p.name]}</small></button>)}</div></div>
      </section>
     </aside>
    </div>
   </>

   :<>
    <div className="page-head"><div><span className="eyebrow">{view==='saved'?'Saved':'Newsroom'}</span><h1>{view==='saved'?'稍後閱讀':'新聞中心'}</h1><p>{view==='saved'?'收藏的報導保存在此瀏覽器。':`${publishers.length} 家媒體 · ${feeds.length} 個頻道（RSS、鉅亨新聞列表與 Google 新聞）`}</p></div><span className="status-line"><span className={`dot ${newsState==='error'?'warn':newsState==='loading'?'idle':''}`}/>{newsState==='loading'?'正在更新':`取得時間 ${formatTime(data.retrievedAt)}`}</span></div>
    <div className="news-layout">
     <aside className="filters">
      <div className="filter-group"><h4>分類</h4><div className="filter-list"><button className={`filter-item ${topic==='all'?'active':''}`} onClick={()=>setTopic('all')}><span>全部</span><small className="num">{pool.length}</small></button>{Object.entries(topicLabels).map(([id,label])=><button key={id} className={`filter-item ${topic===id?'active':''}`} onClick={()=>setTopic(id as NewsTopic)}><span>{label}</span><small className="num">{topicCounts[id]}</small></button>)}</div></div>
      <div className="filter-group"><h4>語言</h4><div className="seg" style={{width:'100%'}}>{[['all','全部'],['zh','中文'],['en','English']].map(([v,label])=><button key={v} style={{flex:1}} className={language===v?'active':''} onClick={()=>setLanguage(v)}>{label}</button>)}</div></div>
      <div className="filter-group"><h4>媒體</h4><div className="filter-list"><button className={`filter-item ${publisher==='all'?'active':''}`} onClick={()=>setPublisher('all')}><span>全部媒體</span><small className="num">{pool.length}</small></button>{publishers.map(p=><button key={p.name} className={`filter-item ${publisher===p.name?'active':''}`} onClick={()=>setPublisher(p.name)}><span><Publisher name={p.name}/></span><small className="num">{publisherCounts[p.name]}</small></button>)}</div></div>
     </aside>
     <div style={{minWidth:0}}>
      <div className="card news-toolbar"><label className="input"><Search size={14}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜尋新聞、公司或關鍵字…" aria-label="搜尋新聞"/>{query&&<button onClick={()=>setQuery('')} aria-label="清除關鍵字"><X size={13}/></button>}</label><select className="select" value={sort} onChange={e=>setSort(e.target.value)} aria-label="排序"><option value="newest">最新優先</option><option value="oldest">最早優先</option></select></div>
      <div className="result-head"><h2>{query?`「${query}」`:topic==='all'?(view==='saved'?'我的收藏':'全部報導'):`${topicLabels[topic]}新聞`}{publisher!=='all'&&<span className="tag accent" style={{marginLeft:8}}>{publisher}</span>}</h2><span className="num">{articles.length} 篇</span></div>
      {articles.length?<div className="news-grid">{articles.slice(0,limit).map(a=><NewsCard key={a.id} a={a}/>)}</div>:empty}
      {articles.length>limit&&<button className="btn load-more" onClick={()=>setLimit(l=>l+16)}>載入更多新聞<span className="muted">{articles.length-limit} 篇</span></button>}
     </div>
    </div>
   </>}
  </main>

  <footer className="footer"><span>MARKET SCOPE · 你的新聞與市場觀察室</span><span>新聞：{publishers.length} 家媒體・{feeds.length} 個頻道 · 行情：TWSE、TAIFEX、Yahoo Finance、TradingView · <button onClick={()=>setShowSources(true)}>來源與時效</button></span></footer>

  <Reader article={read} onClose={()=>setRead(null)} onMarket={openMarket} onSave={toggleSave} saved={!!read&&isSaved(read)}/>
  <dialog ref={sourceRef} className="sheet" onClose={()=>setShowSources(false)} onClick={e=>{if(e.target===e.currentTarget)setShowSources(false)}} aria-labelledby="sources-title"><div className="sheet-inner" style={{position:'relative'}}>
   <button className="icon-btn sheet-close" onClick={()=>setShowSources(false)} aria-label="關閉"><X size={16}/></button>
   <div><span className="eyebrow">Sources</span><h2 id="sources-title">新聞來源狀態</h2><p className="muted" style={{margin:'6px 0 0'}}>{okSources} / {data.sources.length} 個頻道取得資料。新聞依發布／更新時間排序，內容是來源提供的標題與摘要；Google 新聞的媒體名稱取自每則報導。</p></div>
   <div className="source-table">{data.sources.map(s=><div key={s.id} className="source-row"><div style={{minWidth:0}}><b style={{fontWeight:500}}>{s.name}</b><small>{s.retrievedAt?`取得 ${formatTime(s.retrievedAt,true)}`:'尚未取得'}</small></div><span className={`tag ${s.status==='ok'&&newsState==='ready'?'':'warn'}`}>{newsState==='ready'?(s.status==='ok'?`${s.count} 篇`:'暫時無法更新'):'已保存快照'}</span><a className="icon-btn" style={{width:28,height:28}} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={`開啟 ${s.name}`}><ExternalLink size={12}/></a></div>)}</div>
   <p className="note" style={{margin:0}}>行情：台股為證交所每日收盤；台灣期貨為期交所每日行情；國際商品為 Yahoo Finance 日線（可能延遲）。收藏與自選保存在此瀏覽器，不跨裝置同步。</p>
   <button className="btn primary" onClick={()=>{setRefresh(r=>r+1);setShowSources(false)}}><RefreshCw size={14}/>重新整理資料</button>
  </div></dialog>
  {notice&&<div className="toast" role="status"><Check size={15}/>{notice}</div>}
 </div>
}
