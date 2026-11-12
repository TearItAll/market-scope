'use client';
import {useEffect,useMemo,useRef,useState,lazy,Suspense} from 'react';
import {ArrowRight,ArrowUpRight,BarChart3,Bookmark,Check,Clock3,Download,ExternalLink,Globe2,Languages,LayoutGrid,Newspaper,Radio,RefreshCw,Search,Star,TrendingUp,X} from 'lucide-react';
import {curated,type Asset,type Category} from '@/lib/market-catalog';
import marketSeed from '@/lib/home-quotes.json';
import newsSeed from '@/lib/news-seed.json';
import globalSeed from '@/lib/global-quotes-seed.json';
import {assetMentions,topicLabels,type Article,type NewsResult,type NewsTopic} from '@/lib/news-types';
import type {Quote} from '@/lib/market-data';
import type {GlobalQuote} from '@/lib/global-data';
import {feeds,publishers,NEWS_BATCH_SIZE} from '@/lib/news-catalog';
import {combineNewsResults} from '@/lib/news-merge';
import {LANG_KEY,LangContext,assetName,feedName,publisherName,topicName,useLang,type Lang} from '@/lib/i18n';
import SideNav from '@/components/side-nav';
import TopBar from '@/components/top-bar';
import {downloadCsv} from '@/lib/csv';
import './globals.css';
const MarketDashboard=lazy(()=>import('@/components/market-dashboard'));

type View='overview'|'news'|'markets'|'saved';
const seed=newsSeed as NewsResult;
const nav=[{id:'overview' as View,label:'總覽',en:'Overview',icon:LayoutGrid},{id:'news' as View,label:'新聞',en:'News',icon:Newspaper},{id:'markets' as View,label:'市場',en:'Markets',icon:BarChart3},{id:'saved' as View,label:'收藏',en:'Saved',icon:Bookmark}];
const marketNames:Record<Category,[string,string]>={tw:['台股','Taiwan'],us:['美股','US'],etf:['ETF','ETFs'],futures:['期貨','Futures'],oil:['石油','Oil']};
// 首頁跑馬燈與市場快照：台股取 /api/taiwan，國際取 Yahoo（/api/global-quotes）
const twTicker=['2330','2317','2454','0050','00878'];
const globalTicker=['CME_MINI:ES1!','CME_MINI:NQ1!','NASDAQ:NVDA','NASDAQ:AAPL','NYSE:TSM','COMEX:GC1!','NYMEX:CL1!','ICEEUR:BRN1!'];
const tiles=[{kind:'tw',key:'2330',label:'台積電',en:'TSMC'},{kind:'global',key:'CME_MINI:ES1!',label:'S&P 500 期貨',en:'S&P 500 Futures'},{kind:'global',key:'NASDAQ:NVDA',label:'NVIDIA',en:'NVIDIA'},{kind:'global',key:'NYMEX:CL1!',label:'WTI 原油',en:'WTI Crude'}] as const;

const locale=(lang:Lang)=>lang==='en'?'en-US':'zh-TW';
const formatTime=(s:string|null,lang:Lang,full=false)=>s?new Date(s).toLocaleString(locale(lang),{timeZone:'Asia/Taipei',...(full?{year:'numeric' as const}:{}),month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}):lang==='en'?'Time not provided':'時間未提供';
const clockTime=(s:string|null)=>s?new Date(s).toLocaleTimeString('zh-TW',{timeZone:'Asia/Taipei',hour:'2-digit',minute:'2-digit',hour12:false}):'—';
// 相對時間只在瀏覽器掛載後計算（now=0 時不顯示），避免伺服器與瀏覽器渲染結果不同。
const ago=(s:string|null,now:number,lang:Lang)=>{if(!s||!now)return '';const m=Math.round((now-Date.parse(s))/60000);if(lang==='en')return m<1?'just now':m<60?`${m}m ago`:m<1440?`${Math.round(m/60)}h ago`:`${Math.round(m/1440)}d ago`;return m<1?'剛剛':m<60?`${m} 分鐘前`:m<1440?`${Math.round(m/60)} 小時前`:`${Math.round(m/1440)} 天前`};
const fmt=(n:number|null|undefined,d=2)=>n==null?'—':n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
// 膠囊徽章用：↑ 2.80%／↓ 1.20%
const badge=(n:number|null|undefined)=>n==null?'—':`${n>0?'↑ ':n<0?'↓ ':''}${fmt(Math.abs(n))}%`;
const tone=(n:number|null|undefined)=>n==null?'flat':n>0?'up':n<0?'down':'flat';
const hue=(s:string)=>[...s].reduce((h,c)=>(h*31+c.charCodeAt(0))%360,7);
const labelOf=(name:string)=>publishers.find(p=>p.name===name)?.label??name.replace(/\s.*$/,'').slice(0,3).toUpperCase();
const isGoogle=(a:Article)=>a.sourceId.startsWith('gnews-');
const fromPublisher=(a:Article,p:string)=>p==='Google 新聞'?isGoogle(a):a.publisher===p&&!isGoogle(a);
const mentionName=(s:string,lang:Lang)=>{const m=assetMentions.find(m=>m.symbol===s);return m?assetName({symbol:s,name:m.name},lang):s};

function Publisher({name}:{name:string}){const {lang}=useLang();const label=labelOf(name);return <span className="pub-badge"><i style={{background:`hsl(${hue(label)} 70% 72%)`}}>{label.slice(0,4)}</i>{publisherName(name,lang)}</span>}

function useDialog(open:boolean){const ref=useRef<HTMLDialogElement>(null);useEffect(()=>{const d=ref.current;if(open&&!d?.open)d?.showModal();if(!open&&d?.open)d.close()},[open]);return ref}

function Reader({article,onClose,onMarket,onSave,saved}:{article:Article|null;onClose:()=>void;onMarket:(symbol:string)=>void;onSave:(a:Article)=>void;saved:boolean}){
 const ref=useDialog(!!article);const {lang,t}=useLang();
 return <dialog ref={ref} className="sheet" onClose={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose()}} aria-labelledby="reader-title">{article&&<div className="sheet-inner" style={{position:'relative'}}>
  <button className="icon-btn sheet-close" onClick={onClose} aria-label={t('關閉','Close')}><X size={16}/></button>
  <div className="byline"><Publisher name={article.publisher}/><span className="sep"/>{article.language==='en'?'English':t('中文','Chinese')}<span className="sep"/><Clock3 size={12}/>{article.timestampKind==='updated'?t('更新','Updated'):t('發布','Published')} {formatTime(article.publishedAt,lang,true)}</div>
  <h2 id="reader-title">{article.title}</h2>
  <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>{article.topics.map(tp=><span key={tp} className="tag">{topicName(tp,lang)}</span>)}{isGoogle(article)&&<span className="tag">{t('經 Google 新聞','Via Google News')}</span>}</div>
  <div className="summary"><span>{t('來源摘要','Source summary')}</span>{article.summary||t('此來源僅提供標題，請開啟原文閱讀。','This source only provides a headline. Open the original article to read it.')}</div>
  {article.symbols.length>0&&<div><span className="eyebrow" style={{color:'var(--text-3)'}}>{t('相關標的','Related assets')}</span><div style={{display:'flex',gap:6,flexWrap:'wrap',marginTop:8}}>{article.symbols.map(s=><button key={s} className="sym-btn" onClick={()=>onMarket(s)}><TrendingUp size={12}/>{mentionName(s,lang)}</button>)}</div></div>}
  <div className="sheet-actions"><a className="btn primary" href={article.url} target="_blank" rel="noopener noreferrer">{t(`前往 ${article.publisher} 閱讀原文`,`Read on ${publisherName(article.publisher,lang)}`)}<ExternalLink size={14}/></a><button className={`btn ${saved?'on':''}`} onClick={()=>onSave(article)}><Bookmark size={14} fill={saved?'currentColor':'none'}/>{saved?t('已收藏','Saved'):t('稍後閱讀','Read later')}</button></div>
  <p className="note" style={{margin:0}}>{t('標題與摘要由來源 RSS／Atom 或公開新聞列表提供，全文請至原網站閱讀。','Headlines and summaries come from each source’s RSS/Atom feed or public news list. Read the full article on the original site.')}</p>
 </div>}</dialog>
}

export default function Home(){
 const [lang,setLang]=useState<Lang>('zh');const en=lang==='en';const t=(zh:string,e:string)=>en?e:zh;const defaultLanguage=en?'en':'all';
 const [view,setView]=useState<View>('overview');const [topic,setTopic]=useState<NewsTopic|'all'>('all');const [query,setQuery]=useState('');const [language,setLanguage]=useState('all');const [publisher,setPublisher]=useState('all');const [sort,setSort]=useState('newest');
 const [data,setData]=useState<NewsResult>(seed);const [newsState,setNewsState]=useState<'loading'|'ready'|'error'>('loading');
 const [quotes,setQuotes]=useState<Quote[]>(marketSeed.quotes);const [global,setGlobal]=useState<GlobalQuote[]>(globalSeed.quotes as GlobalQuote[]);const [quoteState,setQuoteState]=useState('loading');
 const [refresh,setRefresh]=useState(0);const [saved,setSaved]=useState<Article[]>([]);const [read,setRead]=useState<Article|null>(null);const [hydrated,setHydrated]=useState(false);const [notice,setNotice]=useState('');const [showSources,setShowSources]=useState(false);const [limit,setLimit]=useState(16);const [clock,setClock]=useState('');const [now,setNow]=useState(0);
 const [initialAsset,setInitialAsset]=useState<Asset>(curated[0]);const [watched,setWatched]=useState<Asset[]>([]);
 const sourceRef=useDialog(showSources);

 useEffect(()=>{
  try{const stored=JSON.parse(localStorage.getItem('market-scope-news-v1')??'[]');if(Array.isArray(stored))setSaved(stored.filter(a=>a&&typeof a.title==='string'&&typeof a.url==='string'&&/^https:\/\//.test(a.url)&&Array.isArray(a.topics)&&Array.isArray(a.symbols)).slice(0,100));const cached=JSON.parse(localStorage.getItem('market-scope-news-cache')??'null') as NewsResult|null;if(cached?.articles?.length&&cached.retrievedAt>seed.retrievedAt)setData(combineNewsResults({...seed,stale:true},[{...cached,stale:true}]))}catch{}
  // 語言：網址 ?lang= 優先，其次是上次的選擇
  try{const p=new URLSearchParams(location.search).get('lang');const l=p==='en'||p==='zh'?p:localStorage.getItem(LANG_KEY);if(l==='en')setLang('en')}catch{}
  setHydrated(true);
  const sync=()=>{const p=new URLSearchParams(location.search);const v=p.get('view');setView(['overview','news','markets','saved'].includes(v??'')?v as View:'overview');setQuery(p.get('q')??'');const a=curated.find(a=>a.symbol===p.get('symbol'));if(a)setInitialAsset(a);const l=p.get('lang');if(l==='en'||l==='zh')setLang(l)};sync();
  window.addEventListener('popstate',sync);return()=>window.removeEventListener('popstate',sync);
 },[]);
 useEffect(()=>{
  document.documentElement.lang=en?'en':'zh-Hant';document.title=en?'Market Scope | News & Markets':'Market Scope｜新聞與市場';setLanguage(en?'en':'all');
  const tick=()=>{setNow(Date.now());setClock(new Date().toLocaleString(locale(lang),{timeZone:'Asia/Taipei',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}))};tick();const timer=window.setInterval(tick,30000);return()=>window.clearInterval(timer);
 },[lang,en]);
 useEffect(()=>{try{const s=JSON.parse(localStorage.getItem('market-scope-v1')??'null');setWatched(Array.isArray(s?.favorites)?s.favorites.filter((a:Asset)=>a&&a.symbol&&a.name).slice(0,8):[])}catch{}},[view]);
 useEffect(()=>{if(!hydrated)return;try{localStorage.setItem('market-scope-news-v1',JSON.stringify(saved))}catch{setNotice(t('瀏覽器無法保存，收藏暫存於本次使用期間。','This browser can’t save. Saved stories last for this session only.'))}},[saved,hydrated]);
 // 新聞分批載入：每批最多 6 個來源，完成一批就合併顯示
 useEffect(()=>{let active=true,success=0;const c=new AbortController();const tm=setTimeout(()=>c.abort(),16000);setNewsState('loading');
  const batches=Array.from({length:Math.ceil(feeds.length/NEWS_BATCH_SIZE)},(_,i)=>i);
  Promise.all(batches.map(async batch=>{let part:NewsResult;const group=feeds.slice(batch*NEWS_BATCH_SIZE,(batch+1)*NEWS_BATCH_SIZE);try{const r=await fetch(`/api/news?batch=${batch}`,{signal:c.signal});const result=await r.json() as NewsResult;if(!Array.isArray(result.sources)||!Array.isArray(result.articles))throw Error();part=result;if(r.ok&&result.articles.length)success++}catch{part={articles:[],sources:group.map(f=>({id:f.id,name:f.name,publisher:f.publisher,url:f.home,status:'error' as const,count:0,retrievedAt:null})),retrievedAt:new Date().toISOString(),stale:true}}if(active)setData(base=>combineNewsResults(base,[part]))})).then(()=>{if(active)setNewsState(success?'ready':'error')}).finally(()=>clearTimeout(tm));
  return()=>{active=false;c.abort();clearTimeout(tm)}},[refresh]);
 useEffect(()=>{if(!hydrated||newsState==='loading')return;try{localStorage.setItem('market-scope-news-cache',JSON.stringify(data))}catch{}},[data,newsState,hydrated]);
 useEffect(()=>{let active=true;const c=new AbortController();const tm=setTimeout(()=>c.abort(),14000);setQuoteState('loading');
  Promise.allSettled([fetch('/api/taiwan',{signal:c.signal}).then(async r=>{if(!r.ok)throw Error();const d=await r.json() as {quotes:Quote[]};if(!d.quotes?.length)throw Error();if(active)setQuotes(d.quotes)}),fetch(`/api/global-quotes?symbols=${encodeURIComponent(globalTicker.join(','))}`,{signal:c.signal}).then(async r=>{if(!r.ok)throw Error();const d=await r.json() as {quotes:GlobalQuote[]};if(active)setGlobal(old=>{const m=new Map(old.map(q=>[q.symbol,q]));for(const q of d.quotes)m.set(q.symbol,q);return [...m.values()]})})]).then(r=>{if(active)setQuoteState(r.every(x=>x.status==='fulfilled')?'ready':'error')}).finally(()=>clearTimeout(tm));
  return()=>{active=false;c.abort();clearTimeout(tm)}},[refresh]);
 useEffect(()=>{setLimit(16)},[view,topic,query,language,publisher,sort]);
 useEffect(()=>{if(!notice)return;const id=setTimeout(()=>setNotice(''),3200);return()=>clearTimeout(id)},[notice]);

 function navigate(next:View,q='',symbol?:string){setView(next);setQuery(q);setTopic('all');setPublisher('all');setLanguage(defaultLanguage);setRead(null);const url=new URL(location.href);url.search='';if(next!=='overview')url.searchParams.set('view',next);if(q)url.searchParams.set('q',q);if(symbol)url.searchParams.set('symbol',symbol);if(en)url.searchParams.set('lang','en');history.pushState({},'',url);window.scrollTo({top:0,behavior:'smooth'})}
 function switchLang(next:Lang){setLang(next);try{localStorage.setItem(LANG_KEY,next)}catch{}const url=new URL(location.href);if(next==='en')url.searchParams.set('lang','en');else url.searchParams.delete('lang');history.replaceState({},'',url)}
 function openMarket(symbol:string){const a=curated.find(a=>a.symbol===symbol);if(a)setInitialAsset(a);navigate('markets','',symbol)}
 function openCategory(c:Category){const a=curated.find(a=>a.category===c)!;setInitialAsset(a);navigate('markets','',a.symbol)}
 // 從標的找新聞：英文介面用英文關鍵字（例如 TSMC），中文介面用中文名稱
 function newsFor(a:Pick<Asset,'symbol'|'name'|'category'>){const m=assetMentions.find(m=>m.symbol===a.symbol);if(a.category==='oil')return en?'oil':'原油';if(en)return m?.terms.find(x=>/^[\x20-\x7e]+$/.test(x))??assetName(a,'en');return m?.name??a.name.replace(/ .*$/,'')}
 const isSaved=(a:Article)=>saved.some(s=>s.id===a.id);
 function toggleSave(a:Article){if(isSaved(a)){setSaved(s=>s.filter(x=>x.id!==a.id));setNotice(t('已移除收藏','Removed from saved'))}else if(saved.length>=100)setNotice(t('目前最多收藏 100 篇新聞。','You can save up to 100 stories.'));else{setSaved(s=>[a,...s]);setNotice(t('已加入稍後閱讀','Saved for later'))}}

 const pool=view==='saved'?saved:data.articles;
 // langPool：套用語言篩選後的新聞，分類與媒體的篇數都以它計算
 const langPool=useMemo(()=>language==='all'?pool:pool.filter(a=>a.language===language),[pool,language]);
 const articles=useMemo(()=>{const q=query.trim().toLowerCase();const list=langPool.filter(a=>(topic==='all'||a.topics.includes(topic))&&(publisher==='all'||fromPublisher(a,publisher))&&(!q||`${a.title} ${a.summary} ${a.symbols.join(' ')} ${a.publisher}`.toLowerCase().includes(q)));return [...list].sort((a,b)=>{const d=(Date.parse(b.publishedAt??'')||0)-(Date.parse(a.publishedAt??'')||0);return sort==='oldest'?-d:d})},[langPool,topic,publisher,query,sort]);
 const topicCounts=useMemo(()=>Object.fromEntries(Object.keys(topicLabels).map(tp=>[tp,langPool.filter(a=>a.topics.includes(tp as NewsTopic)).length])),[langPool]);
 const publisherCounts=useMemo(()=>Object.fromEntries(publishers.map(p=>[p.name,langPool.filter(a=>fromPublisher(a,p.name)).length])),[langPool]);
 const listedPublishers=language==='all'?publishers:publishers.filter(p=>publisherCounts[p.name]>0||publisher===p.name);
 const quoteMap=useMemo(()=>new Map(quotes.map(q=>[q.code,q])),[quotes]);const globalMap=useMemo(()=>new Map(global.map(q=>[q.symbol,q])),[global]);
 const okSources=data.sources.filter(s=>s.status==='ok').length;
 const tickerItems=[...twTicker.flatMap(code=>{const q=quoteMap.get(code);return q?[{id:`TWSE:${code}`,name:assetName({symbol:`TWSE:${code}`,name:q.name},lang),price:q.close,percent:q.percent}]:[]}),...globalTicker.flatMap(s=>{const q=globalMap.get(s);const a=curated.find(a=>a.symbol===s);return q?[{id:s,name:a?(en?assetName(a,lang):a.name.replace(/ .*$/,'')):s,price:q.close,percent:q.percent}]:[]})];
 const lead=articles.find(a=>a.summary)??articles[0];const secondary=articles.filter(a=>a!==lead).slice(0,4);const stream=view==='overview'&&!query&&topic==='all'?articles.filter(a=>a!==lead&&!secondary.includes(a)):articles;
 const languageOptions:[string,string][]=en?[['en','English'],['all','All languages'],['zh','Chinese']]:[['all','全部'],['zh','中文'],['en','English']];

 function Stream({items}:{items:Article[]}){return <div className="stream">{items.map(a=><article key={a.id} className="stream-item">
  <time className="num" title={formatTime(a.publishedAt,lang,true)}>{clockTime(a.publishedAt)}</time>
  <div style={{minWidth:0}}><button onClick={()=>setRead(a)} style={{textAlign:'left'}}><h3>{a.title}</h3></button>{a.summary&&<p>{a.summary}</p>}<div className="row"><Publisher name={a.publisher}/><span className="muted" style={{fontSize:12}}>{ago(a.publishedAt,now,lang)}</span>{a.topics.slice(0,2).map(tp=><button key={tp} className="tag" onClick={()=>{navigate('news');setTopic(tp)}}>{topicName(tp,lang)}</button>)}{a.symbols.slice(0,2).map(s=><button key={s} className="sym-btn" onClick={()=>openMarket(s)}><TrendingUp size={11}/>{mentionName(s,lang)}</button>)}</div></div>
  <button className={`save-btn ${isSaved(a)?'on':''}`} onClick={()=>toggleSave(a)} aria-label={`${isSaved(a)?t('取消收藏','Unsave'):t('收藏','Save')} ${a.title}`}><Bookmark size={15} fill={isSaved(a)?'currentColor':'none'}/></button>
 </article>)}</div>}

 function NewsCard({a}:{a:Article}){return <article className="card news-card">
  <div className="top"><Publisher name={a.publisher}/><button className={`save-btn ${isSaved(a)?'on':''}`} onClick={()=>toggleSave(a)} aria-label={`${isSaved(a)?t('取消收藏','Unsave'):t('收藏','Save')} ${a.title}`}><Bookmark size={15} fill={isSaved(a)?'currentColor':'none'}/></button></div>
  <button onClick={()=>setRead(a)} style={{textAlign:'left'}}><h3>{a.title}</h3></button>
  {a.summary&&<p>{a.summary}</p>}
  <div className="foot"><div style={{display:'flex',gap:6,flexWrap:'wrap'}}>{a.topics.slice(0,2).map(tp=><span key={tp} className="tag">{topicName(tp,lang)}</span>)}{a.symbols.slice(0,1).map(s=><button key={s} className="sym-btn" onClick={()=>openMarket(s)}><TrendingUp size={11}/>{mentionName(s,lang)}</button>)}</div><span className="muted num" style={{fontSize:12}}>{formatTime(a.publishedAt,lang)}</span></div>
 </article>}

 // 匯出目前清單（套用中的分類、語言、媒體與關鍵字）為 CSV
 function exportNews(){const name=view==='saved'?'saved':view==='news'?'news':'overview';downloadCsv(`market-scope-${name}-${new Date().toISOString().slice(0,10)}.csv`,[[t('發布時間（台北）','Published (Taipei)'),t('標題','Title'),t('媒體','Outlet'),t('語言','Language'),t('分類','Topics'),t('連結','URL')],...articles.map(a=>[formatTime(a.publishedAt,lang,true),a.title,publisherName(a.publisher,lang),a.language,a.topics.map(tp=>topicName(tp,lang)).join(' / '),a.url])]);setNotice(t(`已匯出 ${articles.length} 篇`,`Exported ${articles.length} stories`))}
 const loading=newsState==='loading'||quoteState==='loading';const failed=newsState==='error'||quoteState==='error';
 const topStatus:'ready'|'loading'|'error'=loading?'loading':failed?'error':'ready';
 const headActions=<div className="head-actions"><button className="btn" onClick={exportNews} disabled={!articles.length}><Download size={14}/>{t('匯出','Export')}</button><button className="btn primary" onClick={()=>setRefresh(r=>r+1)}><RefreshCw size={14} className={loading?'spin':''}/>{t('重新整理','Refresh')}</button></div>;
 const navLabel=nav.find(n=>n.id===view)!;
 const clockTimeOnly=clock.split(' ').at(-1)??'';
 const noSaved=view==='saved'&&!saved.length;
 const empty=<div className="card empty" style={{marginTop:16}}>{view==='saved'?<Bookmark size={28}/>:<Search size={28}/>}<h3>{noSaved?t('還沒有收藏的新聞','No saved stories yet'):t('沒有符合條件的新聞','No stories match these filters')}</h3><p>{noSaved?t('點新聞右側的書籤，就能在這裡稍後閱讀。','Tap the bookmark next to a story to read it here later.'):t('試試其他關鍵字、語言、媒體或分類。','Try another keyword, language, outlet or topic.')}</p><button className="btn sm" onClick={()=>{if(noSaved)navigate('news');else{setQuery('');setTopic('all');setLanguage(defaultLanguage);setPublisher('all')}}}>{noSaved?t('探索新聞','Browse news'):t('清除篩選','Clear filters')}<ArrowRight size={13}/></button>{!noSaved&&language!=='all'&&<button className="btn sm" onClick={()=>setLanguage('all')}>{t('顯示所有語言','Show all languages')}</button>}</div>;

 return <LangContext.Provider value={lang}><div className="app">
  <SideNav items={nav.map(n=>({id:n.id,label:en?n.en:n.label,icon:n.icon,badge:n.id==='saved'?saved.length:undefined}))} active={view} onSelect={id=>navigate(id as View)} onHome={()=>navigate('overview')} label={t('主選單','Main menu')} homeLabel={t('Market Scope 首頁','Market Scope home')}/>
  <div className="main-col">
  <TopBar crumbs={['Market Scope',en?navLabel.en:navLabel.label]} searchPlaceholder={t('搜尋新聞、公司或關鍵字','Search news, companies, keywords')} searchLabel={t('搜尋新聞','Search news')} onSearch={q=>navigate(view==='saved'?'saved':'news',q)} status={topStatus} statusText={loading?t('更新中','Updating'):failed?t('部分為已保存資料','Partly saved data'):t(`已更新 ${clockTimeOnly}`,`Updated ${clockTimeOnly}`)} onStatus={()=>setShowSources(true)} statusLabel={t('資料來源狀態','Source status')}>
   <span className="clock num">{clock} {t('台北','Taipei')}</span>
   <button className="icon-btn lang-btn" onClick={()=>switchLang(en?'zh':'en')} aria-label={en?'切換為中文':'Switch to English'} title={en?'切換為中文':'Switch to English'} lang={en?'zh-Hant':'en'}><Languages size={14}/>{en?'中文':'EN'}</button>
   <button className="icon-btn" onClick={()=>setShowSources(true)} aria-label={t('資料來源狀態','Source status')} title={t('資料來源狀態','Source status')}><Radio size={15}/></button>
  </TopBar>
  {view!=='markets'&&tickerItems.length>0&&<div className="ticker" aria-label={t('行情跑馬燈','Price ticker')}><div className="ticker-track">{[0,1].map(copy=><div key={copy} style={{display:'flex'}} aria-hidden={copy===1}>{tickerItems.map(it=><button key={it.id} className="tick" onClick={()=>openMarket(it.id)} tabIndex={copy?-1:0}><b>{it.name}</b><span className="num">{fmt(it.price)}</span><span className={`pill num ${tone(it.percent)}`}>{badge(it.percent)}</span></button>)}</div>)}</div></div>}

  <main className="page">
   {view==='markets'?<Suspense fallback={<div className="card empty"><RefreshCw size={22} className="spin"/><p>{t('正在載入市場看板…','Loading markets…')}</p></div>}><MarketDashboard key={initialAsset.symbol} initialAsset={initialAsset} updateKey={refresh} onNews={a=>navigate('news',newsFor(a))}/></Suspense>

   :view==='overview'?<>
    <div className="page-head"><div><span className="eyebrow">Today</span><h1>{t('今日市場與新聞','Today’s markets & news')}</h1><p>{t(`${okSources} / ${data.sources.length} 個來源已更新 · ${data.articles.length} 篇近期報導`,`${okSources} / ${data.sources.length} sources updated · ${data.articles.length} recent stories`)}</p><span className="status-line"><span className={`dot ${newsState==='error'?'warn':newsState==='loading'?'idle':''}`}/>{newsState==='loading'?t('正在更新新聞來源','Updating news sources'):newsState==='error'?t('連線未完成・顯示已保存新聞','Connection incomplete · showing saved news'):data.stale?t('部分來源暫時無法更新','Some sources couldn’t update'):t('新聞來源已更新','News sources updated')}<button className="link-btn" onClick={()=>setShowSources(true)}>{t('來源狀態','Sources')}<ArrowRight size={12}/></button></span></div>{headActions}</div>
    <div className="index-strip">{tiles.map(tl=>{const q=tl.kind==='tw'?quoteMap.get(tl.key):globalMap.get(tl.key);const sym=tl.kind==='tw'?`TWSE:${tl.key}`:tl.key;const date=q?q.date:'';const ccy=tl.kind==='tw'?'TWD':(q as GlobalQuote|undefined)?.currency??'';return <button key={tl.key} className="card index-tile" onClick={()=>openMarket(sym)}><div className="label"><span>{en?tl.en:tl.label}</span><span>{date}</span></div><strong className="num">{fmt(q?.close)}<small className="muted" style={{fontSize:12,fontWeight:500,marginLeft:6}}>{ccy}</small></strong><div className="chg num"><span className={`pill ${tone(q?.percent)}`}>{badge(q?.percent)}</span><ArrowUpRight size={14} className="muted"/></div></button>})}</div>
    <div className="overview-grid">
     <div className="stack">
      {lead&&<section className="card headline">
       <article className="lead"><span className="eyebrow">Top story</span><button onClick={()=>setRead(lead)} style={{textAlign:'left'}}><h2>{lead.title}</h2></button><p>{lead.summary}</p><div className="lead-foot"><div className="byline"><Publisher name={lead.publisher}/><span className="sep"/>{ago(lead.publishedAt,now,lang)}</div><div style={{display:'flex',gap:6}}><button className={`save-btn ${isSaved(lead)?'on':''}`} onClick={()=>toggleSave(lead)} aria-label={t('收藏頭條','Save top story')}><Bookmark size={15} fill={isSaved(lead)?'currentColor':'none'}/></button><button className="btn sm" onClick={()=>setRead(lead)}>{t('閱讀摘要','Read summary')}<ArrowUpRight size={13}/></button></div></div></article>
       <div className="secondary">{secondary.map(a=><article key={a.id}><div className="byline"><Publisher name={a.publisher}/><span className="sep"/>{ago(a.publishedAt,now,lang)}</div><button onClick={()=>setRead(a)} style={{textAlign:'left'}}><h3>{a.title}</h3></button></article>)}</div>
      </section>}
      <section className="card">
       <div className="card-head"><h2><Newspaper size={15}/>{t('最新報導','Latest stories')}</h2><div style={{display:'flex',gap:8,alignItems:'center'}}>{en&&<div className="seg" role="group" aria-label="News language">{([['en','English'],['all','All']] as const).map(([v,label])=><button key={v} className={language===v?'active':''} onClick={()=>setLanguage(v)}>{label}</button>)}</div>}<button className="link-btn" onClick={()=>navigate('news')}>{t('新聞中心','Newsroom')}<ArrowRight size={12}/></button></div></div>
       <div className="chips-row" style={{padding:'12px 18px 14px'}}><button className={`chip ${topic==='all'?'active':''}`} onClick={()=>setTopic('all')}>{t('全部','All')}</button>{(Object.keys(topicLabels) as NewsTopic[]).map(id=><button key={id} className={`chip ${topic===id?'active':''}`} onClick={()=>setTopic(id)}>{topicName(id,lang)}<small>{topicCounts[id]}</small></button>)}</div>
       {stream.length?<Stream items={stream.slice(0,limit)}/>:empty}
       {stream.length>limit&&<div style={{padding:14,borderTop:'1px solid var(--line)',display:'flex',justifyContent:'center'}}><button className="btn" onClick={()=>setLimit(l=>l+16)}>{t('載入更多','Load more')}<span className="muted">{t(`${stream.length-limit} 篇`,`${stream.length-limit} more`)}</span></button></div>}
      </section>
     </div>
     <aside className="stack">
      <section className="card">
       <div className="card-head"><h2><BarChart3 size={15}/>{t('市場快照','Market snapshot')}</h2><span className="meta">{quoteState==='error'?t('部分為已保存資料','Some data is saved'):t('收盤／日線','Close / daily')}</span></div>
       <div className="mini-list" style={{marginTop:12}}>{[...twTicker.slice(0,3).map(c=>({sym:`TWSE:${c}`,q:quoteMap.get(c),name:assetName({symbol:`TWSE:${c}`,name:quoteMap.get(c)?.name??c},lang),sub:c})),...globalTicker.map(s=>{const a=curated.find(a=>a.symbol===s);return {sym:s,q:globalMap.get(s),name:a?assetName(a,lang):s,sub:s.split(':')[1]}})].map(r=><button key={r.sym} className="mini-row" onClick={()=>openMarket(r.sym)}><span style={{minWidth:0}}><b>{r.name}</b><small className="num">{r.sub}</small></span><span className="num">{fmt(r.q?.close)}</span><span className={`pill num ${tone(r.q?.percent)}`}>{badge(r.q?.percent)}</span></button>)}</div>
       <div style={{display:'grid',gridTemplateColumns:'repeat(5,1fr)',gap:6,padding:14,borderTop:'1px solid var(--line)'}}>{(Object.keys(marketNames) as Category[]).map(c=><button key={c} className="btn sm" onClick={()=>openCategory(c)}>{marketNames[c][en?1:0]}</button>)}</div>
      </section>
      <section className="card">
       <div className="card-head"><h2><Star size={15}/>{t('追蹤標的新聞','News for your watchlist')}</h2><button className="link-btn" onClick={()=>openCategory('tw')}>{t('管理自選','Manage')}<ArrowRight size={12}/></button></div>
       <div className="card-body" style={{display:'flex',gap:8,flexWrap:'wrap'}}>{(watched.length?watched:curated.slice(0,6)).map(a=><button key={a.symbol} className="chip" onClick={()=>navigate('news',newsFor(a))}><Search size={11}/>{assetName(a,lang)}</button>)}</div>
      </section>
      <section className="card">
       <div className="card-head"><h2><Globe2 size={15}/>{t('新聞來源','News sources')}</h2><button className="link-btn" onClick={()=>setShowSources(true)}>{t('詳情','Details')}<ArrowRight size={12}/></button></div>
       <div className="card-body"><div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline'}}><span className="num" style={{fontSize:26,fontWeight:600,letterSpacing:'-0.03em'}}>{okSources}<span className="muted" style={{fontSize:14}}> / {data.sources.length}</span></span><span className="muted" style={{fontSize:12}}>{t(`個頻道已更新 · ${publishers.length} 家媒體`,`feeds updated · ${publishers.length} outlets`)}</span></div>
        <div style={{display:'grid',gap:6,marginTop:12}}>{[...listedPublishers].sort((a,b)=>(publisherCounts[b.name]??0)-(publisherCounts[a.name]??0)).slice(0,6).map(p=><button key={p.name} className="filter-item" onClick={()=>{navigate('news');setPublisher(p.name)}}><span><Publisher name={p.name}/></span><small className="num">{publisherCounts[p.name]}</small></button>)}</div></div>
      </section>
     </aside>
    </div>
   </>

   :<>
    <div className="page-head"><div><span className="eyebrow">{view==='saved'?'Saved':'Newsroom'}</span><h1>{view==='saved'?t('稍後閱讀','Read later'):t('新聞中心','Newsroom')}</h1><p>{view==='saved'?t('收藏的報導保存在此瀏覽器。','Saved stories are kept in this browser.'):t(`${publishers.length} 家媒體 · ${feeds.length} 個頻道（RSS、鉅亨新聞列表與 Google 新聞）`,`${publishers.length} outlets · ${feeds.length} feeds (RSS, Anue news lists and Google News)`)}</p><span className="status-line"><span className={`dot ${newsState==='error'?'warn':newsState==='loading'?'idle':''}`}/>{newsState==='loading'?t('正在更新','Updating'):t(`取得時間 ${formatTime(data.retrievedAt,lang)}`,`Fetched ${formatTime(data.retrievedAt,lang)}`)}</span></div>{headActions}</div>
    <div className="news-layout">
     <aside className="filters">
      <div className="filter-group"><h4>{t('分類','Topic')}</h4><div className="filter-list"><button className={`filter-item ${topic==='all'?'active':''}`} onClick={()=>setTopic('all')}><span>{t('全部','All')}</span><small className="num">{langPool.length}</small></button>{(Object.keys(topicLabels) as NewsTopic[]).map(id=><button key={id} className={`filter-item ${topic===id?'active':''}`} onClick={()=>setTopic(id)}><span>{topicName(id,lang)}</span><small className="num">{topicCounts[id]}</small></button>)}</div></div>
      <div className="filter-group"><h4>{t('語言','Language')}</h4><div className="seg" style={{width:'100%'}}>{languageOptions.map(([v,label])=><button key={v} style={{flex:1}} className={language===v?'active':''} onClick={()=>setLanguage(v)}>{label}</button>)}</div></div>
      <div className="filter-group"><h4>{t('媒體','Outlet')}</h4><div className="filter-list"><button className={`filter-item ${publisher==='all'?'active':''}`} onClick={()=>setPublisher('all')}><span>{t('全部媒體','All outlets')}</span><small className="num">{langPool.length}</small></button>{listedPublishers.map(p=><button key={p.name} className={`filter-item ${publisher===p.name?'active':''}`} onClick={()=>setPublisher(p.name)}><span><Publisher name={p.name}/></span><small className="num">{publisherCounts[p.name]}</small></button>)}</div></div>
     </aside>
     <div style={{minWidth:0}}>
      <div className="card news-toolbar"><label className="input"><Search size={14}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('搜尋新聞、公司或關鍵字…','Search news, companies or keywords…')} aria-label={t('搜尋新聞','Search news')}/>{query&&<button onClick={()=>setQuery('')} aria-label={t('清除關鍵字','Clear search')}><X size={13}/></button>}</label><select className="select" value={sort} onChange={e=>setSort(e.target.value)} aria-label={t('排序','Sort')}><option value="newest">{t('最新優先','Newest first')}</option><option value="oldest">{t('最早優先','Oldest first')}</option></select></div>
      <div className="result-head"><h2>{query?t(`「${query}」`,`“${query}”`):topic==='all'?(view==='saved'?t('我的收藏','My saved stories'):t('全部報導','All stories')):t(`${topicName(topic,lang)}新聞`,`${topicName(topic,lang)} news`)}{publisher!=='all'&&<span className="tag accent" style={{marginLeft:8}}>{publisherName(publisher,lang)}</span>}</h2><span className="num">{t(`${articles.length} 篇`,`${articles.length} stories`)}</span></div>
      {articles.length?<div className="news-grid">{articles.slice(0,limit).map(a=><NewsCard key={a.id} a={a}/>)}</div>:empty}
      {articles.length>limit&&<button className="btn load-more" onClick={()=>setLimit(l=>l+16)}>{t('載入更多新聞','Load more stories')}<span className="muted">{t(`${articles.length-limit} 篇`,`${articles.length-limit} more`)}</span></button>}
     </div>
    </div>
   </>}
  </main>

  <footer className="footer"><span>{t('MARKET SCOPE · 你的新聞與市場觀察室','MARKET SCOPE · Your news and markets desk')}</span><span>{t(`新聞：${publishers.length} 家媒體・${feeds.length} 個頻道`,`News: ${publishers.length} outlets · ${feeds.length} feeds`)} · {t('行情','Quotes')}: TWSE, TAIFEX, Yahoo Finance, TradingView · <button onClick={()=>setShowSources(true)}>{t('來源與時效','Sources & freshness')}</button></span></footer>
  </div>

  <Reader article={read} onClose={()=>setRead(null)} onMarket={openMarket} onSave={toggleSave} saved={!!read&&isSaved(read)}/>
  <dialog ref={sourceRef} className="sheet" onClose={()=>setShowSources(false)} onClick={e=>{if(e.target===e.currentTarget)setShowSources(false)}} aria-labelledby="sources-title"><div className="sheet-inner" style={{position:'relative'}}>
   <button className="icon-btn sheet-close" onClick={()=>setShowSources(false)} aria-label={t('關閉','Close')}><X size={16}/></button>
   <div><span className="eyebrow">Sources</span><h2 id="sources-title">{t('新聞來源狀態','News source status')}</h2><p className="muted" style={{margin:'6px 0 0'}}>{t(`${okSources} / ${data.sources.length} 個頻道取得資料。新聞依發布／更新時間排序，內容是來源提供的標題與摘要；Google 新聞的媒體名稱取自每則報導。`,`${okSources} / ${data.sources.length} feeds returned data. Stories are sorted by publish/update time and show the headline and summary each source provides; Google News outlet names come from each story.`)}</p></div>
   <div className="source-table">{data.sources.map(s=><div key={s.id} className="source-row"><div style={{minWidth:0}}><b style={{fontWeight:500}}>{feedName(s.id,s.name,lang)}</b><small>{s.retrievedAt?t(`取得 ${formatTime(s.retrievedAt,lang,true)}`,`Fetched ${formatTime(s.retrievedAt,lang,true)}`):t('尚未取得','Not fetched yet')}</small></div><span className={`tag ${s.status==='ok'&&newsState==='ready'?'':'warn'}`}>{newsState==='ready'?(s.status==='ok'?t(`${s.count} 篇`,`${s.count} stories`):t('暫時無法更新','Unavailable')):t('已保存快照','Saved snapshot')}</span><a className="icon-btn" style={{width:28,height:28}} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={t(`開啟 ${s.name}`,`Open ${feedName(s.id,s.name,lang)}`)}><ExternalLink size={12}/></a></div>)}</div>
   <p className="note" style={{margin:0}}>{t('行情：台股為證交所每日收盤；台灣期貨為期交所每日行情；國際商品為 Yahoo Finance 日線（可能延遲）。收藏與自選保存在此瀏覽器，不跨裝置同步。','Quotes: Taiwan stocks use TWSE daily closes; Taiwan futures use TAIFEX daily data; international assets use Yahoo Finance daily bars (may be delayed). Saved stories and watchlists stay in this browser and don’t sync across devices.')}</p>
   <button className="btn primary" onClick={()=>{setRefresh(r=>r+1);setShowSources(false)}}><RefreshCw size={14}/>{t('重新整理資料','Refresh data')}</button>
  </div></dialog>
  {notice&&<div className="toast" role="status"><Check size={15}/>{notice}</div>}
 </div></LangContext.Provider>
}
