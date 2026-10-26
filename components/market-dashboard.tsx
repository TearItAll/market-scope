'use client';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Activity,ArrowUpRight,BarChart3,Check,Droplets,Globe2,Info,Layers3,Newspaper,Plus,RefreshCw,Search,Star,X} from 'lucide-react';
import seed from '@/lib/seed.json';
import fundSeed from '@/lib/fund-seed.json';
import overviewSeed from '@/lib/overview-seed.json';
import globalSeed from '@/lib/global-quotes-seed.json';
import PriceChart from '@/components/price-chart';
import Widget from '@/components/market-widget';
import {FundFacts,FundCompare} from '@/components/fund-panels';
import {chartProxies,curated,type Asset,type Category} from '@/lib/market-catalog';
import {taifexProducts} from '@/lib/futures-data';
import {isFutures,yahooSymbol,type GlobalQuote} from '@/lib/global-data';
import type {Fund} from '@/lib/etf-data';
import type {HistoryPoint,Quote} from '@/lib/market-data';
export {curated};
export type {Asset,Category};

const markets:{id:Category;name:string;icon:typeof BarChart3;subtitle:string}[]=[
 {id:'tw',name:'台股',icon:BarChart3,subtitle:'證交所每日收盤、大盤廣度與個股估值'},
 {id:'us',name:'美股',icon:Globe2,subtitle:'美國科技與龍頭企業，日線可能延遲'},
 {id:'etf',name:'ETF',icon:Layers3,subtitle:'台灣與美國 ETF，淨值、配息與並排比較'},
 {id:'futures',name:'期貨',icon:Activity,subtitle:'台指期與美國指數、黃金連續近月合約'},
 {id:'oil',name:'石油',icon:Droplets,subtitle:'WTI、Brent 原油期貨與能源 ETF'}];
const STORE='market-scope-v1';
const SYMBOL=/^[A-Z0-9_]+:[A-Z0-9._!-]+$/;
const fmt=(n:number|null|undefined,d=2)=>n==null?'—':n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const signed=(n:number|null|undefined,d=2)=>n==null?'—':`${n>0?'+':''}${fmt(n,d)}`;
const tone=(n:number|null|undefined)=>n==null?'flat':n>0?'up':n<0?'down':'flat';
const short=(s:string)=>s.split(':')[1]??s;
const isTW=(a:Asset)=>a.symbol.startsWith('TWSE:');
const tvLink=(s:string)=>`https://tw.tradingview.com/chart/?symbol=${encodeURIComponent(s)}`;
const compact=(n:number|null|undefined)=>n==null?'—':n>=1e8?`${fmt(n/1e8)} 億`:n>=1e4?`${fmt(n/1e4)} 萬`:fmt(n,0);

type Row={close:number|null;change:number|null;percent:number|null;volume:number|null;date:string;currency:string};
type Seed={quotes:Quote[];retrievedAt:string};

export default function MarketDashboard({initialAsset,onNews,updateKey=0}:{initialAsset?:Asset;onNews?:(query:string)=>void;updateKey?:number}){
 const [category,setCategory]=useState<Category>(initialAsset?.category??'tw');
 const [selected,setSelected]=useState<Asset>(initialAsset??curated[0]);
 const [quotes,setQuotes]=useState<Quote[]>((seed as Seed).quotes);const [retrievedAt,setRetrievedAt]=useState((seed as Seed).retrievedAt);const [feed,setFeed]=useState<'loading'|'ready'|'error'>('loading');
 const [global,setGlobal]=useState<GlobalQuote[]>(globalSeed.quotes as GlobalQuote[]);const [globalState,setGlobalState]=useState<'loading'|'ready'|'error'>('loading');
 const [funds,setFunds]=useState<Fund[]>(fundSeed.funds as Fund[]);const [overview,setOverview]=useState(overviewSeed);const [overviewStale,setOverviewStale]=useState(true);
 const [favorites,setFavorites]=useState<Asset[]>([]);const [custom,setCustom]=useState<Asset[]>([]);const [comparison,setComparison]=useState<string[]>(['TWSE:0050','TWSE:006208','TWSE:00878']);const [loaded,setLoaded]=useState(false);
 const [query,setQuery]=useState('');const [onlyFav,setOnlyFav]=useState(false);const [etfMarket,setEtfMarket]=useState(initialAsset?.category==='etf'&&!isTW(initialAsset)?'us':'tw');const [sort,setSort]=useState('featured');const [limit,setLimit]=useState(40);
 const [refresh,setRefresh]=useState(0);const [toast,setToast]=useState('');const [addOpen,setAddOpen]=useState(false);const [infoOpen,setInfoOpen]=useState(false);const [newSymbol,setNewSymbol]=useState('');const [newName,setNewName]=useState('');
 const [chartMode,setChartMode]=useState<'native'|'tv'>('native');const [tvInterval,setTvInterval]=useState('D');const [latest,setLatest]=useState<{last?:HistoryPoint;previous?:HistoryPoint}>({});
 const addRef=useRef<HTMLDialogElement>(null),infoRef=useRef<HTMLDialogElement>(null);

 useEffect(()=>{if(updateKey>0)setRefresh(r=>r+1)},[updateKey]);
 // 讀寫瀏覽器自選清單（沿用 market-scope-v1 格式）
 useEffect(()=>{try{const s=JSON.parse(localStorage.getItem(STORE)??'null');const valid=(a:Asset)=>a&&SYMBOL.test(a.symbol)&&typeof a.name==='string'&&markets.some(m=>m.id===a.category);if(Array.isArray(s?.favorites))setFavorites(s.favorites.filter(valid).slice(0,40));if(Array.isArray(s?.custom))setCustom(s.custom.filter(valid).slice(0,40));if(Array.isArray(s?.comparison))setComparison(s.comparison.filter((v:unknown)=>typeof v==='string'&&SYMBOL.test(v)).slice(0,3))}catch{}setLoaded(true)},[]);
 useEffect(()=>{if(!loaded)return;try{localStorage.setItem(STORE,JSON.stringify({favorites,custom,comparison}))}catch{setToast('此瀏覽器無法儲存自選清單；本次仍可使用。')}},[favorites,custom,comparison,loaded]);
 useEffect(()=>{if(!toast)return;const id=setTimeout(()=>setToast(''),3200);return()=>clearTimeout(id)},[toast]);
 useEffect(()=>{const d=addRef.current;if(addOpen&&!d?.open)d?.showModal();if(!addOpen&&d?.open)d.close()},[addOpen]);
 useEffect(()=>{const d=infoRef.current;if(infoOpen&&!d?.open)d?.showModal();if(!infoOpen&&d?.open)d.close()},[infoOpen]);

 // 台股收盤、市場總覽、基金基本資料
 useEffect(()=>{let active=true;const c=new AbortController();const t=setTimeout(()=>c.abort(),14000);setFeed('loading');
  fetch('/api/taiwan',{signal:c.signal}).then(async r=>{if(!r.ok)throw Error();const d=await r.json() as {quotes:Quote[];retrievedAt:string};if(!d.quotes?.length)throw Error();if(active){setQuotes(d.quotes);setRetrievedAt(d.retrievedAt);setFeed('ready')}}).catch(()=>{if(active)setFeed('error')});
  fetch('/api/market-overview',{signal:c.signal}).then(async r=>{if(!r.ok)throw Error();const d=await r.json() as typeof overviewSeed;if(active){setOverview(d);setOverviewStale(false)}}).catch(()=>{if(active)setOverviewStale(true)});
  fetch('/api/funds',{signal:c.signal}).then(async r=>{if(!r.ok)throw Error();const d=await r.json() as {funds:Fund[]};if(active&&d.funds?.length)setFunds(d.funds)}).catch(()=>{});
  return()=>{active=false;c.abort();clearTimeout(t)}},[refresh]);
 // 國際商品報價（美股、美國 ETF、期貨、原油）：精選 + 自訂 + 自選
 const globalSymbols=useMemo(()=>[...new Set([...curated,...custom,...favorites].map(a=>a.symbol).filter(s=>yahooSymbol(s)))].slice(0,40).sort().join(','),[custom,favorites]);
 useEffect(()=>{if(!globalSymbols)return;let active=true;const c=new AbortController();const t=setTimeout(()=>c.abort(),14000);setGlobalState('loading');
  fetch(`/api/global-quotes?symbols=${encodeURIComponent(globalSymbols)}`,{signal:c.signal}).then(async r=>{if(!r.ok)throw Error();const d=await r.json() as {quotes:GlobalQuote[]};if(active){setGlobal(old=>{const m=new Map(old.map(q=>[q.symbol,q]));for(const q of d.quotes)m.set(q.symbol,q);return [...m.values()]});setGlobalState('ready')}}).catch(()=>{if(active)setGlobalState('error')}).finally(()=>clearTimeout(t));
  return()=>{active=false;c.abort();clearTimeout(t)}},[globalSymbols,refresh]);

 const quoteMap=useMemo(()=>new Map(quotes.map(q=>[q.code,q])),[quotes]);const globalMap=useMemo(()=>new Map(global.map(q=>[q.symbol,q])),[global]);const fundMap=useMemo(()=>new Map(funds.map(f=>[f.code,f])),[funds]);
 const rowFor=useCallback((a:Asset):Row|undefined=>{if(isTW(a)){const q=quoteMap.get(short(a.symbol));return q?{close:q.close,change:q.change,percent:q.percent,volume:q.volume,date:q.date,currency:fundMap.get(q.code)?.currency??'TWD'}:undefined}const g=globalMap.get(a.symbol);return g?{close:g.close,change:g.change,percent:g.percent,volume:g.volume,date:g.date,currency:g.currency}:undefined},[quoteMap,globalMap,fundMap]);

 const all=useMemo(()=>{const map=new Map(curated.map(a=>[a.symbol,a]));for(const a of custom)map.set(a.symbol,a);for(const f of funds){const s=`TWSE:${f.code}`;if(!map.has(s))map.set(s,{symbol:s,name:f.name,category:'etf',tag:f.type.includes('債券')?'台灣・債券 ETF':f.type.includes('反向')||f.type.includes('槓桿')?'台灣・槓桿／反向':f.type.includes('主動')?'台灣・主動式 ETF':'台灣・上市 ETF'})}for(const q of quotes){const s=`TWSE:${q.code}`;if(!map.has(s)&&/^[1-9]\d{3}$/.test(q.code))map.set(s,{symbol:s,name:q.name,category:'tw',tag:'台灣・上市股票'})}return [...map.values()]},[quotes,custom,funds]);
 const directory=useMemo(()=>{const s=query.trim().toLowerCase();let list=s?all:all.filter(a=>a.category===category);if(onlyFav)list=list.filter(a=>favorites.some(f=>f.symbol===a.symbol));if(category==='etf'&&!s&&etfMarket!=='all')list=list.filter(a=>etfMarket==='tw'?isTW(a):!isTW(a));if(s)list=list.filter(a=>`${a.symbol} ${a.name} ${a.tag} ${fundMap.get(short(a.symbol))?.index??''}`.toLowerCase().includes(s));if(sort!=='featured')list=[...list].sort((a,b)=>sort==='name'?a.name.localeCompare(b.name,'zh-TW'):((rowFor(b)?.[sort==='volume'?'volume':'percent'])??-Infinity)-((rowFor(a)?.[sort==='volume'?'volume':'percent'])??-Infinity));return list},[all,query,category,onlyFav,favorites,etfMarket,sort,rowFor,fundMap]);
 useEffect(()=>{setLimit(40)},[category,query,onlyFav,etfMarket,sort]);

 const saved=(a:Asset)=>favorites.some(f=>f.symbol===a.symbol);
 function toggleFav(a:Asset){if(saved(a)){setFavorites(f=>f.filter(x=>x.symbol!==a.symbol));setToast('已從自選清單移除')}else if(favorites.length>=40)setToast('最多收藏 40 個標的。');else{setFavorites(f=>[...f,a]);setToast('已加入自選清單')}}
 function pick(a:Asset){setSelected(a);setCategory(a.category);if(a.category==='etf')setEtfMarket(isTW(a)?'tw':'us');setQuery('');setChartMode('native');setLatest({})}
 function switchCategory(c:Category){setCategory(c);const first=curated.find(a=>a.category===c)!;setSelected(first);setQuery('');setEtfMarket('tw');setOnlyFav(false);setSort('featured');setChartMode('native');setLatest({})}
 function changeEtfMarket(v:string){setEtfMarket(v);const first=curated.find(a=>a.category==='etf'&&(v==='all'||(v==='tw')===isTW(a)));if(first)pick(first);setEtfMarket(v)}
 function toggleCompare(symbol:string){if(comparison.includes(symbol))setComparison(c=>c.filter(s=>s!==symbol));else if(comparison.length<3)setComparison(c=>[...c,symbol]);else setToast('最多比較 3 檔 ETF，請先移除其中一檔。')}
 function add(){const s=newSymbol.trim().toUpperCase();if(!SYMBOL.test(s)){setToast('請輸入「交易所:代碼」，例如 NASDAQ:AMD。');return}const existing=all.find(a=>a.symbol===s);const a=existing??{symbol:s,name:newName.trim()||short(s),category,tag:'自訂標的'};if(!existing){if(custom.length>=40){setToast('最多新增 40 個自訂標的。');return}setCustom(c=>[...c,a])}if(!saved(a)&&favorites.length<40)setFavorites(f=>[...f,a]);pick(a);setAddOpen(false);setNewName('');setNewSymbol('');setToast(yahooSymbol(s)||isTW(a)?'已新增標的':'已新增；此交易所改用 TradingView 圖表')}

 const market=markets.find(m=>m.id===category)!;
 const taifex=taifexProducts[selected.symbol];const native=isTW(selected);const yahoo=!native&&!taifex?yahooSymbol(selected.symbol):null;
 const useTV=!native&&!taifex&&(!yahoo||chartMode==='tv');
 const row=rowFor(selected);const tq=native?quoteMap.get(short(selected.symbol)):undefined;const gq=globalMap.get(selected.symbol);
 const head:Row|undefined=taifex?(latest.last?{close:latest.last.close,change:latest.previous?latest.last.close-latest.previous.close:null,percent:latest.previous?(latest.last.close/latest.previous.close-1)*100:null,volume:latest.last.volume,date:latest.last.date,currency:taifex.currency}:undefined):row;
 const valuation=overview.valuations.find(v=>v.code===short(selected.symbol));
 const proxy=chartProxies[selected.symbol];
 const tvConfig={autosize:true,symbol:proxy?.symbol??selected.symbol,interval:tvInterval,timezone:'Asia/Taipei',theme:'dark',style:'1',locale:'zh_TW',backgroundColor:'#0a0d13',gridColor:'rgba(148,163,184,0.06)',allow_symbol_change:false,hide_top_toolbar:false,hide_side_toolbar:true,save_image:false,calendar:false,details:false,withdateranges:true,support_host:'https://www.tradingview.com'};
 const stockQuotes=quotes.filter(q=>/^[1-9]\d{3}$/.test(q.code)&&q.change!==null);const adv=stockQuotes.filter(q=>q.change!>0).length,dec=stockQuotes.filter(q=>q.change!<0).length,unch=stockQuotes.filter(q=>q.change===0).length;
 const quoteDate=quotes.find(q=>q.date)?.date??'—';
 const sourceName=native?'證交所':taifex?'期交所':yahoo?'Yahoo Finance':'TradingView';
 const dataState=native?feed:taifex?'ready':yahoo?globalState:'ready';
 const onLatest=useCallback((last?:HistoryPoint,previous?:HistoryPoint)=>setLatest({last,previous}),[]);
 const stats:[string,React.ReactNode][]=native?[
  ['開盤',fmt(tq?.open)],['最高',fmt(tq?.high)],['最低',fmt(tq?.low)],['前一參考價',tq?.close!=null&&tq.change!=null?fmt(tq.close-tq.change):'—'],
  ['成交量（股）',compact(tq?.volume)],['成交金額（元）',compact(tq?.value)],...(category!=='etf'?[['本益比',fmt(valuation?.pe)],['股價淨值比',fmt(valuation?.pb)]] as [string,string][]:[['幣別',row?.currency??'TWD'],['資料日期',tq?.date??'—']] as [string,string][])]
  :taifex?[['契約月份',latest.last?.contract??'—'],['開盤',fmt(latest.last?.open)],['最高',fmt(latest.last?.high)],['最低',fmt(latest.last?.low)],['成交量（口）',compact(latest.last?.volume)],['報價單位',taifex.currency],['交易時段','一般（08:45–13:45）'],['交易所','臺灣期交所']]
  :yahoo?[['開盤',fmt(gq?.open)],['最高',fmt(gq?.high)],['最低',fmt(gq?.low)],['前收',gq?.close!=null&&gq.change!=null?fmt(gq.close-gq.change):'—'],[isFutures(selected.symbol)?'成交量（口）':'成交量（股）',compact(gq?.volume)],['幣別',gq?.currency??'USD'],['交易所',gq?.exchange||selected.symbol.split(':')[0]],['合約',isFutures(selected.symbol)?'連續近月':'現貨']]
  :[['交易所',selected.symbol.split(':')[0]],['代碼',short(selected.symbol)],['報價來源','TradingView'],['資料狀態','以圖表為準']];

 return <div>
  <div className="page-head">
   <div><span className="eyebrow">Markets</span><h1>{query?'跨市場搜尋':`${market.name}市場`}</h1><p>{market.subtitle}</p></div>
   <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap'}}><span className="status-line"><span className={`dot ${dataState==='error'?'warn':dataState==='loading'?'idle':''}`}/>{native?`證交所收盤 ${quoteDate}`:taifex?'期交所每日行情':yahoo?'Yahoo Finance 日線・可能延遲':'TradingView 圖表'}{dataState==='error'?' · 更新失敗，顯示已保存資料':dataState==='loading'?' · 更新中':''}</span><button className="btn sm" onClick={()=>setInfoOpen(true)}><Info size={13}/>資料說明</button><button className="btn sm" onClick={()=>setRefresh(r=>r+1)}><RefreshCw size={13} className={feed==='loading'||globalState==='loading'?'spin':''}/>更新行情</button></div>
  </div>
  <div className="market-tabs">
   <div className="seg" role="tablist" aria-label="市場分類">{markets.map(m=><button key={m.id} role="tab" aria-selected={category===m.id&&!query} className={category===m.id&&!query?'active':''} onClick={()=>switchCategory(m.id)}><span style={{display:'inline-flex',alignItems:'center',gap:6}}><m.icon size={13}/>{m.name}</span></button>)}</div>
   {category==='etf'&&!query&&<div className="seg" role="group" aria-label="ETF 掛牌市場">{[['tw','台灣 ETF'],['us','美國 ETF'],['all','全部']].map(([v,label])=><button key={v} className={etfMarket===v?'active':''} onClick={()=>changeEtfMarket(v)}>{label}</button>)}</div>}
  </div>

  <div className="market-layout">
   <aside className="card watch">
    <div className="watch-tools">
     <label className="input"><Search size={14}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="搜尋名稱、代碼或追蹤指數" aria-label="搜尋標的"/>{query&&<button onClick={()=>setQuery('')} aria-label="清除搜尋"><X size={13}/></button>}</label>
     <div className="row"><select className="select sm" value={sort} onChange={e=>setSort(e.target.value)} aria-label="排序"><option value="featured">精選優先</option><option value="change">漲幅排序</option><option value="volume">成交量排序</option><option value="name">名稱排序</option></select><button className={`btn sm ${onlyFav?'on':''}`} onClick={()=>setOnlyFav(f=>!f)}><Star size={13} fill={onlyFav?'currentColor':'none'}/>自選</button><button className="btn sm" onClick={()=>setAddOpen(true)} aria-label="新增標的"><Plus size={13}/></button></div>
    </div>
    <div className="watch-list">
     {directory.slice(0,limit).map(a=>{const r=rowFor(a);return <div key={a.symbol} style={{position:'relative'}}>
      <button className={`watch-row ${selected.symbol===a.symbol?'active':''}`} onClick={()=>pick(a)}>
       <span className="avatar">{short(a.symbol).replace(/[!=].*$/,'').slice(0,4)}</span>
       <span style={{minWidth:0}}><b>{a.name}</b><small>{short(a.symbol)} · {a.tag}</small></span>
       <span className="px num">{r?<><span>{fmt(r.close)}</span><em className={tone(r.percent)}>{signed(r.percent)}%</em></>:<small>{taifexProducts[a.symbol]?'期交所':yahooSymbol(a.symbol)?'—':'圖表'}</small>}</span>
      </button>
      <button className={`star ${saved(a)?'on':''}`} onClick={()=>toggleFav(a)} aria-label={`${saved(a)?'移除':'收藏'} ${a.name}`}><Star size={12} fill={saved(a)?'currentColor':'none'}/></button>
      {a.category==='etf'&&category==='etf'&&<input type="checkbox" className="compare" checked={comparison.includes(a.symbol)} onChange={()=>toggleCompare(a.symbol)} aria-label={`比較 ${a.name}`} title="加入比較"/>}
     </div>})}
     {!directory.length&&<div className="empty"><Search size={24}/><h3>{onlyFav?'這個分類還沒有自選標的':'找不到這個標的'}</h3><p>{onlyFav?'點標的右上角的星號加入收藏。':'可以用「交易所:代碼」新增自訂標的。'}</p><button className="btn sm" onClick={()=>onlyFav?setOnlyFav(false):setAddOpen(true)}>{onlyFav?'查看全部':'新增標的'}</button></div>}
    </div>
    <div className="watch-foot"><span>{Math.min(limit,directory.length)} / {directory.length} 檔{category==='etf'?' · 勾選可比較':''}</span>{limit<directory.length&&<button className="link-btn" onClick={()=>setLimit(n=>n+60)}>顯示更多</button>}</div>
   </aside>

   <div className="detail">
    {category==='tw'&&!query&&<div className="tw-overview">
     <div className="card card-body"><span className="eyebrow" style={{color:'var(--text-3)'}}>TAIEX 加權指數</span><div className="big-stat"><strong className="num">{fmt(overview.index?.close)}</strong></div><div className={`num ${tone(overview.index?.change)}`} style={{fontWeight:600,marginTop:4}}>{signed(overview.index?.change)}（{signed(overview.index?.percent)}%）</div><p className="note" style={{margin:'8px 0 0'}}>收盤 {overview.index?.date??'—'} · {overviewStale?'已保存官方資料，正在嘗試更新':'證交所'}</p></div>
     <div className="card card-body"><span className="eyebrow" style={{color:'var(--text-3)'}}>上市股票漲跌家數</span><div className="breadth"><i style={{flex:adv,background:'var(--up)'}}/><i style={{flex:unch,background:'var(--text-3)'}}/><i style={{flex:dec,background:'var(--down)'}}/></div><div className="breadth-legend num"><span><b className="up">{adv}</b> 上漲</span><span><b>{unch}</b> 平盤</span><span><b className="down">{dec}</b> 下跌</span></div><p className="note" style={{margin:'8px 0 0'}}>{stockQuotes.length} 檔有漲跌資料 · {quoteDate}</p></div>
    </div>}

    <section className="card">
     <div className="quote-head">
      <div>
       <div className="title"><span className="avatar">{short(selected.symbol).replace(/[!=].*$/,'').slice(0,4)}</span><div><h2>{selected.name}</h2><div className="sub"><span className="num">{selected.symbol}</span><span className="tag">{selected.tag}</span>{(taifex||isFutures(selected.symbol))&&<span className="tag accent">連續近月</span>}</div></div></div>
       <div className="price-row num"><strong>{fmt(head?.close)}</strong><span className="ccy">{head?.currency??(native?'TWD':'')}</span><span className={`chg ${tone(head?.change)}`}>{signed(head?.change)}（{signed(head?.percent)}%）</span></div>
       <div className="price-meta">{head?`${native?'收盤':'日線'}日期 ${head.date} · ${sourceName}${yahoo?' · 可能延遲，最後一根可能尚未收盤':''}`:useTV?'價格與時間以下方 TradingView 圖表為準':'正在取得報價…'}</div>
      </div>
      <div className="quote-actions">
       {onNews&&<button className="btn" onClick={()=>onNews(selected.name)}><Newspaper size={14}/>相關新聞</button>}
       <button className={`btn ${saved(selected)?'on':''}`} onClick={()=>toggleFav(selected)}><Star size={14} fill={saved(selected)?'currentColor':'none'}/>{saved(selected)?'已收藏':'收藏'}</button>
       <a className="btn" href={native?'https://mis.twse.com.tw/stock/index.jsp':taifex?'https://mis.taifex.com.tw/futures/':tvLink(selected.symbol)} target="_blank" rel="noopener noreferrer" aria-label="開啟外部完整行情"><ArrowUpRight size={14}/>{native?'證交所':taifex?'期交所':'完整圖表'}</a>
      </div>
     </div>
     <dl className="stats num" style={{margin:0}}>{stats.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
     {yahoo&&<div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,padding:'14px 18px 0',flexWrap:'wrap'}}><div className="seg" role="group" aria-label="圖表來源"><button className={chartMode==='native'?'active':''} onClick={()=>setChartMode('native')}>平台圖表</button><button className={chartMode==='tv'?'active':''} onClick={()=>setChartMode('tv')}>TradingView</button></div>{chartMode==='tv'&&<div className="seg">{[['60','1H'],['D','日'],['W','週'],['M','月']].map(([v,label])=><button key={v} className={tvInterval===v?'active':''} onClick={()=>setTvInterval(v)}>{label}</button>)}</div>}</div>}
     {useTV?<div style={{padding:'0 18px 18px'}}>
      {!yahoo&&<div className="seg" style={{marginTop:14}}>{[['60','1H'],['D','日'],['W','週'],['M','月']].map(([v,label])=><button key={v} className={tvInterval===v?'active':''} onClick={()=>setTvInterval(v)}>{label}</button>)}</div>}
      {proxy&&<div className="callout" style={{marginTop:12}}><Info size={14}/><span>TradingView 不允許內嵌此期貨，圖表改以「{proxy.label}」（{proxy.symbol}）顯示走勢，與期貨有基差、交易時段與換月差異。</span></div>}
      <Widget kind="advanced-chart" config={tvConfig} assetSymbol={selected.symbol} height={500} onRetryVersion={refresh}/>
      <p className="note" style={{margin:'10px 0 0'}}>部分交易所不提供內嵌行情；若圖表顯示不支援，請點右上角「完整圖表」。</p>
     </div>
     :<PriceChart key={selected.symbol} code={native?short(selected.symbol):taifex?taifex.id:selected.symbol} name={selected.name} refresh={refresh} source={native?'twse':taifex?'taifex':'yahoo'} unit={taifex||isFutures(selected.symbol)?'口':'股'} onLatest={taifex?onLatest:undefined}/>}
    </section>

    {category==='etf'&&<><FundFacts asset={selected} funds={funds} refresh={refresh}/><FundCompare selected={comparison} onChange={setComparison} assets={all} funds={funds} quotes={quotes} prices={Object.fromEntries(global.map(g=>[g.symbol,{close:g.close,date:g.date,currency:g.currency}]))} refresh={refresh}/></>}
   </div>
  </div>

  <dialog ref={addRef} className="sheet" onClose={()=>setAddOpen(false)} onClick={e=>{if(e.target===e.currentTarget)setAddOpen(false)}} aria-labelledby="add-title"><div className="sheet-inner" style={{position:'relative'}}>
   <button className="icon-btn sheet-close" onClick={()=>setAddOpen(false)} aria-label="關閉"><X size={16}/></button>
   <div><span className="eyebrow">Watchlist</span><h2 id="add-title">新增觀察標的</h2><p className="muted" style={{margin:'6px 0 0'}}>加入「{market.name}」分類並保存到自選清單。</p></div>
   <form className="modal-form" onSubmit={e=>{e.preventDefault();add()}}>
    <label>交易所與代碼<span className="input"><input autoFocus required value={newSymbol} onChange={e=>setNewSymbol(e.target.value)} placeholder={category==='tw'?'TWSE:2330':category==='oil'?'AMEX:XOP':'NASDAQ:AMD'} maxLength={50}/></span></label>
    <label>顯示名稱（選填）<span className="input"><input value={newName} onChange={e=>setNewName(e.target.value)} placeholder="例如：超微 AMD" maxLength={50}/></span></label>
    <p className="note" style={{margin:0}}>美國交易所（NASDAQ、NYSE、AMEX）使用平台圖表；其他交易所改用 TradingView，僅支援來源允許內嵌的商品。台股提供證交所上市證券。</p>
    <button className="btn primary" type="submit"><Plus size={14}/>新增到自選</button>
   </form>
  </div></dialog>

  <dialog ref={infoRef} className="sheet" onClose={()=>setInfoOpen(false)} onClick={e=>{if(e.target===e.currentTarget)setInfoOpen(false)}} aria-labelledby="info-title"><div className="sheet-inner" style={{position:'relative'}}>
   <button className="icon-btn sheet-close" onClick={()=>setInfoOpen(false)} aria-label="關閉"><X size={16}/></button>
   <div><span className="eyebrow">Data</span><h2 id="info-title">資料來源與時效</h2></div>
   <div className="callout info"><BarChart3 size={14}/><span><b>台股與台灣 ETF</b>：證交所每日收盤與歷史成交資料；K 線依原始成交價計算，未還原除權息與分割。資料交易日期 {quoteDate}，最近取得 {new Date(retrievedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false})}（台北）。</span></div>
   <div className="callout info"><Activity size={14}/><span><b>台灣期貨</b>：期交所每日行情，取一般交易時段最近到期的月契約；收盤為最後成交價，非結算價，不是盤中即時報價。</span></div>
   <div className="callout info"><Globe2 size={14}/><span><b>美股、美國 ETF、國際期貨與原油</b>：Yahoo Finance 日線（非官方端點，可能延遲 15 分鐘以上）；期貨為連續近月合約。Yahoo 無法取得時保留已保存資料，也可切換 TradingView 圖表；CME／ICE 期貨在 TradingView 以差價合約或黃金現貨代替。</span></div>
   <div className="callout"><Info size={14}/><span>自選標的保存在此裝置的瀏覽器，不會跨裝置同步。台灣慣例紅漲綠跌。</span></div>
  </div></dialog>

  {toast&&<div className="toast" role="status"><Check size={15}/>{toast}</div>}
 </div>
}
