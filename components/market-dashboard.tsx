'use client';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {Activity,ArrowUpRight,BarChart3,Check,Download,Droplets,Globe2,Info,Layers3,Newspaper,Plus,RefreshCw,Search,Star,X} from 'lucide-react';
import {downloadCsv} from '@/lib/csv';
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
import {assetName,tagName,useLang} from '@/lib/i18n';
import type {Fund} from '@/lib/etf-data';
import type {HistoryPoint,Quote} from '@/lib/market-data';
export {curated};
export type {Asset,Category};

const markets:{id:Category;name:[string,string];icon:typeof BarChart3;subtitle:[string,string]}[]=[
 {id:'tw',name:['台股','Taiwan'],icon:BarChart3,subtitle:['證交所每日收盤、大盤廣度與個股估值','TWSE daily closes, market breadth and stock valuations']},
 {id:'us',name:['美股','US'],icon:Globe2,subtitle:['美國科技與龍頭企業，日線可能延遲','US tech and market leaders; daily bars may be delayed']},
 {id:'etf',name:['ETF','ETFs'],icon:Layers3,subtitle:['台灣與美國 ETF，淨值、配息與並排比較','Taiwan and US ETFs: NAV, distributions and side-by-side comparison']},
 {id:'futures',name:['期貨','Futures'],icon:Activity,subtitle:['台指期與美國指數、黃金連續近月合約','TAIEX futures, US index and gold front-month contracts']},
 {id:'oil',name:['石油','Oil'],icon:Droplets,subtitle:['WTI、Brent 原油期貨與能源 ETF','WTI and Brent crude futures and energy ETFs']}];
const STORE='market-scope-v1';
const SYMBOL=/^[A-Z0-9_]+:[A-Z0-9._!-]+$/;
const fmt=(n:number|null|undefined,d=2)=>n==null?'—':n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const signed=(n:number|null|undefined,d=2)=>n==null?'—':`${n>0?'+':''}${fmt(n,d)}`;
const tone=(n:number|null|undefined)=>n==null?'flat':n>0?'up':n<0?'down':'flat';
// 膠囊徽章：↑ 2.80%／↓ 1.20%
const badge=(n:number|null|undefined)=>n==null?'—':`${n>0?'↑ ':n<0?'↓ ':''}${fmt(Math.abs(n))}%`;
const short=(s:string)=>s.split(':')[1]??s;
const isTW=(a:Asset)=>a.symbol.startsWith('TWSE:');
const compact=(n:number|null|undefined,en=false)=>n==null?'—':en?(n>=1e9?`${fmt(n/1e9)}B`:n>=1e6?`${fmt(n/1e6)}M`:n>=1e4?`${fmt(n/1e3)}K`:fmt(n,0)):n>=1e8?`${fmt(n/1e8)} 億`:n>=1e4?`${fmt(n/1e4)} 萬`:fmt(n,0);

type Row={close:number|null;change:number|null;percent:number|null;volume:number|null;date:string;currency:string};
type Seed={quotes:Quote[];retrievedAt:string};

export default function MarketDashboard({initialAsset,onNews,updateKey=0}:{initialAsset?:Asset;onNews?:(asset:Asset)=>void;updateKey?:number}){
 const {lang,en,t,locale}=useLang();const L=en?1:0;const name=(a:Asset)=>assetName(a,lang);
 const tvLink=(s:string)=>`https://${en?'www':'tw'}.tradingview.com/chart/?symbol=${encodeURIComponent(s)}`;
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
 useEffect(()=>{if(!loaded)return;try{localStorage.setItem(STORE,JSON.stringify({favorites,custom,comparison}))}catch{setToast(t('此瀏覽器無法儲存自選清單；本次仍可使用。','This browser can’t save your watchlist; it still works for this session.'))}},[favorites,custom,comparison,loaded]);
 useEffect(()=>{if(!toast)return;const id=setTimeout(()=>setToast(''),3200);return()=>clearTimeout(id)},[toast]);
 useEffect(()=>{const d=addRef.current;if(addOpen&&!d?.open)d?.showModal();if(!addOpen&&d?.open)d.close()},[addOpen]);
 useEffect(()=>{const d=infoRef.current;if(infoOpen&&!d?.open)d?.showModal();if(!infoOpen&&d?.open)d.close()},[infoOpen]);

 // 台股收盤、市場總覽、基金基本資料
 useEffect(()=>{let active=true;const c=new AbortController();const tm=setTimeout(()=>c.abort(),14000);setFeed('loading');
  fetch('/api/taiwan',{signal:c.signal}).then(async r=>{if(!r.ok)throw Error();const d=await r.json() as {quotes:Quote[];retrievedAt:string};if(!d.quotes?.length)throw Error();if(active){setQuotes(d.quotes);setRetrievedAt(d.retrievedAt);setFeed('ready')}}).catch(()=>{if(active)setFeed('error')});
  fetch('/api/market-overview',{signal:c.signal}).then(async r=>{if(!r.ok)throw Error();const d=await r.json() as typeof overviewSeed;if(active){setOverview(d);setOverviewStale(false)}}).catch(()=>{if(active)setOverviewStale(true)});
  fetch('/api/funds',{signal:c.signal}).then(async r=>{if(!r.ok)throw Error();const d=await r.json() as {funds:Fund[]};if(active&&d.funds?.length)setFunds(d.funds)}).catch(()=>{});
  return()=>{active=false;c.abort();clearTimeout(tm)}},[refresh]);
 // 國際商品報價（美股、美國 ETF、期貨、原油）：精選 + 自訂 + 自選
 const globalSymbols=useMemo(()=>[...new Set([...curated,...custom,...favorites].map(a=>a.symbol).filter(s=>yahooSymbol(s)))].slice(0,40).sort().join(','),[custom,favorites]);
 useEffect(()=>{if(!globalSymbols)return;let active=true;const c=new AbortController();const tm=setTimeout(()=>c.abort(),14000);setGlobalState('loading');
  fetch(`/api/global-quotes?symbols=${encodeURIComponent(globalSymbols)}`,{signal:c.signal}).then(async r=>{if(!r.ok)throw Error();const d=await r.json() as {quotes:GlobalQuote[]};if(active){setGlobal(old=>{const m=new Map(old.map(q=>[q.symbol,q]));for(const q of d.quotes)m.set(q.symbol,q);return [...m.values()]});setGlobalState('ready')}}).catch(()=>{if(active)setGlobalState('error')}).finally(()=>clearTimeout(tm));
  return()=>{active=false;c.abort();clearTimeout(tm)}},[globalSymbols,refresh]);

 const quoteMap=useMemo(()=>new Map(quotes.map(q=>[q.code,q])),[quotes]);const globalMap=useMemo(()=>new Map(global.map(q=>[q.symbol,q])),[global]);const fundMap=useMemo(()=>new Map(funds.map(f=>[f.code,f])),[funds]);
 const rowFor=useCallback((a:Asset):Row|undefined=>{if(isTW(a)){const q=quoteMap.get(short(a.symbol));return q?{close:q.close,change:q.change,percent:q.percent,volume:q.volume,date:q.date,currency:fundMap.get(q.code)?.currency??'TWD'}:undefined}const g=globalMap.get(a.symbol);return g?{close:g.close,change:g.change,percent:g.percent,volume:g.volume,date:g.date,currency:g.currency}:undefined},[quoteMap,globalMap,fundMap]);

 const all=useMemo(()=>{const map=new Map(curated.map(a=>[a.symbol,a]));for(const a of custom)map.set(a.symbol,a);for(const f of funds){const s=`TWSE:${f.code}`;if(!map.has(s))map.set(s,{symbol:s,name:f.name,category:'etf',tag:f.type.includes('債券')?'台灣・債券 ETF':f.type.includes('反向')||f.type.includes('槓桿')?'台灣・槓桿／反向':f.type.includes('主動')?'台灣・主動式 ETF':'台灣・上市 ETF'})}for(const q of quotes){const s=`TWSE:${q.code}`;if(!map.has(s)&&/^[1-9]\d{3}$/.test(q.code))map.set(s,{symbol:s,name:q.name,category:'tw',tag:'台灣・上市股票'})}return [...map.values()]},[quotes,custom,funds]);
 // 搜尋同時比對中英文名稱與標籤，兩種介面都找得到
 const directory=useMemo(()=>{const s=query.trim().toLowerCase();let list=s?all:all.filter(a=>a.category===category);if(onlyFav)list=list.filter(a=>favorites.some(f=>f.symbol===a.symbol));if(category==='etf'&&!s&&etfMarket!=='all')list=list.filter(a=>etfMarket==='tw'?isTW(a):!isTW(a));if(s)list=list.filter(a=>`${a.symbol} ${a.name} ${assetName(a,'en')} ${a.tag} ${tagName(a.tag,'en')} ${fundMap.get(short(a.symbol))?.index??''}`.toLowerCase().includes(s));if(sort!=='featured')list=[...list].sort((a,b)=>sort==='name'?assetName(a,lang).localeCompare(assetName(b,lang),locale):((rowFor(b)?.[sort==='volume'?'volume':'percent'])??-Infinity)-((rowFor(a)?.[sort==='volume'?'volume':'percent'])??-Infinity));return list},[all,query,category,onlyFav,favorites,etfMarket,sort,rowFor,fundMap,lang,locale]);
 useEffect(()=>{setLimit(40)},[category,query,onlyFav,etfMarket,sort]);

 const saved=(a:Asset)=>favorites.some(f=>f.symbol===a.symbol);
 function toggleFav(a:Asset){if(saved(a)){setFavorites(f=>f.filter(x=>x.symbol!==a.symbol));setToast(t('已從自選清單移除','Removed from watchlist'))}else if(favorites.length>=40)setToast(t('最多收藏 40 個標的。','You can watch up to 40 assets.'));else{setFavorites(f=>[...f,a]);setToast(t('已加入自選清單','Added to watchlist'))}}
 function pick(a:Asset){setSelected(a);setCategory(a.category);if(a.category==='etf')setEtfMarket(isTW(a)?'tw':'us');setQuery('');setChartMode('native');setLatest({})}
 function switchCategory(c:Category){setCategory(c);const first=curated.find(a=>a.category===c)!;setSelected(first);setQuery('');setEtfMarket('tw');setOnlyFav(false);setSort('featured');setChartMode('native');setLatest({})}
 function changeEtfMarket(v:string){setEtfMarket(v);const first=curated.find(a=>a.category==='etf'&&(v==='all'||(v==='tw')===isTW(a)));if(first)pick(first);setEtfMarket(v)}
 function toggleCompare(symbol:string){if(comparison.includes(symbol))setComparison(c=>c.filter(s=>s!==symbol));else if(comparison.length<3)setComparison(c=>[...c,symbol]);else setToast(t('最多比較 3 檔 ETF，請先移除其中一檔。','You can compare up to 3 ETFs. Remove one first.'))}
 function add(){const s=newSymbol.trim().toUpperCase();if(!SYMBOL.test(s)){setToast(t('請輸入「交易所:代碼」，例如 NASDAQ:AMD。','Enter EXCHANGE:SYMBOL, for example NASDAQ:AMD.'));return}const existing=all.find(a=>a.symbol===s);const a=existing??{symbol:s,name:newName.trim()||short(s),category,tag:'自訂標的'};if(!existing){if(custom.length>=40){setToast(t('最多新增 40 個自訂標的。','You can add up to 40 custom assets.'));return}setCustom(c=>[...c,a])}if(!saved(a)&&favorites.length<40)setFavorites(f=>[...f,a]);pick(a);setAddOpen(false);setNewName('');setNewSymbol('');setToast(yahooSymbol(s)||isTW(a)?t('已新增標的','Asset added'):t('已新增；此交易所改用 TradingView 圖表','Added; this exchange uses TradingView charts'))}

 // 自選卡片的當日區間條：只用已取得報價的最高、最低與收盤
 const dayRange=(a:Asset)=>{const q=isTW(a)?quoteMap.get(short(a.symbol)):globalMap.get(a.symbol);if(!q||q.high==null||q.low==null||q.close==null||q.high<=q.low)return null;return Math.min(100,Math.max(0,(q.close-q.low)/(q.high-q.low)*100))};
 // 匯出目前清單（分類、搜尋、自選篩選與排序都套用）
 function exportList(){downloadCsv(`market-scope-${query?'search':category}-${new Date().toISOString().slice(0,10)}.csv`,[[t('代碼','Symbol'),t('名稱','Name'),t('分類','Tag'),t('價格','Price'),t('漲跌','Change'),t('漲跌幅（%）','Change (%)'),t('成交量','Volume'),t('幣別','Currency'),t('資料日期','Date')],...directory.map(a=>{const r=rowFor(a);return [a.symbol,name(a),tagName(a.tag,lang),r?.close,r?.change,r?.percent,r?.volume,r?.currency,r?.date]})]);setToast(t(`已匯出 ${directory.length} 檔`,`Exported ${directory.length} assets`))}
 const market=markets.find(m=>m.id===category)!;
 const taifex=taifexProducts[selected.symbol];const native=isTW(selected);const yahoo=!native&&!taifex?yahooSymbol(selected.symbol):null;
 const useTV=!native&&!taifex&&(!yahoo||chartMode==='tv');
 const row=rowFor(selected);const tq=native?quoteMap.get(short(selected.symbol)):undefined;const gq=globalMap.get(selected.symbol);
 const head:Row|undefined=taifex?(latest.last?{close:latest.last.close,change:latest.previous?latest.last.close-latest.previous.close:null,percent:latest.previous?(latest.last.close/latest.previous.close-1)*100:null,volume:latest.last.volume,date:latest.last.date,currency:taifex.currency}:undefined):row;
 const valuation=overview.valuations.find(v=>v.code===short(selected.symbol));
 const proxy=chartProxies[selected.symbol];
 const tvConfig={autosize:true,symbol:proxy?.symbol??selected.symbol,interval:tvInterval,timezone:'Asia/Taipei',theme:'dark',style:'1',locale:en?'en':'zh_TW',backgroundColor:'#0e1640',gridColor:'rgba(255,255,255,0.06)',allow_symbol_change:false,hide_top_toolbar:false,hide_side_toolbar:true,save_image:false,calendar:false,details:false,withdateranges:true,support_host:'https://www.tradingview.com'};
 const stockQuotes=quotes.filter(q=>/^[1-9]\d{3}$/.test(q.code)&&q.change!==null);const adv=stockQuotes.filter(q=>q.change!>0).length,dec=stockQuotes.filter(q=>q.change!<0).length,unch=stockQuotes.filter(q=>q.change===0).length;
 const quoteDate=quotes.find(q=>q.date)?.date??'—';
 const sourceName=native?t('證交所','TWSE'):taifex?t('期交所','TAIFEX'):yahoo?'Yahoo Finance':'TradingView';
 const dataState=native?feed:taifex?'ready':yahoo?globalState:'ready';
 const onLatest=useCallback((last?:HistoryPoint,previous?:HistoryPoint)=>setLatest({last,previous}),[]);
 const shares=t('成交量（股）','Volume (shares)'),contracts=t('成交量（口）','Volume (contracts)');
 const stats:[string,React.ReactNode][]=native?[
  [t('開盤','Open'),fmt(tq?.open)],[t('最高','High'),fmt(tq?.high)],[t('最低','Low'),fmt(tq?.low)],[t('前一參考價','Prev. reference'),tq?.close!=null&&tq.change!=null?fmt(tq.close-tq.change):'—'],
  [shares,compact(tq?.volume,en)],[t('成交金額（元）','Turnover (TWD)'),compact(tq?.value,en)],...(category!=='etf'?[[t('本益比','P/E'),fmt(valuation?.pe)],[t('股價淨值比','P/B'),fmt(valuation?.pb)]] as [string,string][]:[[t('幣別','Currency'),row?.currency??'TWD'],[t('資料日期','Data date'),tq?.date??'—']] as [string,string][])]
  :taifex?[[t('契約月份','Contract month'),latest.last?.contract??'—'],[t('開盤','Open'),fmt(latest.last?.open)],[t('最高','High'),fmt(latest.last?.high)],[t('最低','Low'),fmt(latest.last?.low)],[contracts,compact(latest.last?.volume,en)],[t('報價單位','Quote currency'),taifex.currency],[t('交易時段','Session'),t('一般（08:45–13:45）','Regular (08:45–13:45)')],[t('交易所','Exchange'),t('臺灣期交所','TAIFEX')]]
  :yahoo?[[t('開盤','Open'),fmt(gq?.open)],[t('最高','High'),fmt(gq?.high)],[t('最低','Low'),fmt(gq?.low)],[t('前收','Prev. close'),gq?.close!=null&&gq.change!=null?fmt(gq.close-gq.change):'—'],[isFutures(selected.symbol)?contracts:shares,compact(gq?.volume,en)],[t('幣別','Currency'),gq?.currency??'USD'],[t('交易所','Exchange'),gq?.exchange||selected.symbol.split(':')[0]],[t('合約','Contract'),isFutures(selected.symbol)?t('連續近月','Front month'):t('現貨','Spot')]]
  :[[t('交易所','Exchange'),selected.symbol.split(':')[0]],[t('代碼','Symbol'),short(selected.symbol)],[t('報價來源','Quote source'),'TradingView'],[t('資料狀態','Data status'),t('以圖表為準','See chart')]];
 const intervals=[['60','1H'],['D',t('日','D')],['W',t('週','W')],['M',t('月','M')]];

 return <div>
  <div className="page-head">
   <div><span className="eyebrow">Markets</span><h1>{query?t('跨市場搜尋','Search all markets'):t(`${market.name[0]}市場`,`${market.name[1]} markets`)}</h1><p>{market.subtitle[L]}</p><span className="status-line"><span className={`dot ${dataState==='error'?'warn':dataState==='loading'?'idle':''}`}/>{native?t(`證交所收盤 ${quoteDate}`,`TWSE close ${quoteDate}`):taifex?t('期交所每日行情','TAIFEX daily data'):yahoo?t('Yahoo Finance 日線・可能延遲','Yahoo Finance daily · may be delayed'):t('TradingView 圖表','TradingView chart')}{dataState==='error'?t(' · 更新失敗，顯示已保存資料',' · update failed, showing saved data'):dataState==='loading'?t(' · 更新中',' · updating'):''}</span></div>
   <div className="head-actions"><button className="btn" onClick={()=>setInfoOpen(true)}><Info size={14}/>{t('資料說明','About the data')}</button><button className="btn" onClick={exportList} disabled={!directory.length}><Download size={14}/>{t('匯出','Export')}</button><button className="btn primary" onClick={()=>setRefresh(r=>r+1)}><RefreshCw size={14} className={feed==='loading'||globalState==='loading'?'spin':''}/>{t('更新行情','Refresh quotes')}</button></div>
  </div>
  <div className="market-tabs">
   <div className="seg" role="tablist" aria-label={t('市場分類','Market')}>{markets.map(m=><button key={m.id} role="tab" aria-selected={category===m.id&&!query} className={category===m.id&&!query?'active':''} onClick={()=>switchCategory(m.id)}><span style={{display:'inline-flex',alignItems:'center',gap:6}}><m.icon size={13}/>{m.name[L]}</span></button>)}</div>
   {category==='etf'&&!query&&<div className="seg" role="group" aria-label={t('ETF 掛牌市場','ETF listing market')}>{[['tw',t('台灣 ETF','Taiwan ETFs')],['us',t('美國 ETF','US ETFs')],['all',t('全部','All')]].map(([v,label])=><button key={v} className={etfMarket===v?'active':''} onClick={()=>changeEtfMarket(v)}>{label}</button>)}</div>}
  </div>

  <div className="market-layout">
   <aside className="card watch">
    <div className="watch-tools">
     <label className="input"><Search size={14}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('搜尋名稱、代碼或追蹤指數','Search name, symbol or index')} aria-label={t('搜尋標的','Search assets')}/>{query&&<button onClick={()=>setQuery('')} aria-label={t('清除搜尋','Clear search')}><X size={13}/></button>}</label>
     <div className="row"><select className="select sm" value={sort} onChange={e=>setSort(e.target.value)} aria-label={t('排序','Sort')}><option value="featured">{t('精選優先','Featured')}</option><option value="change">{t('漲幅排序','% change')}</option><option value="volume">{t('成交量排序','Volume')}</option><option value="name">{t('名稱排序','Name')}</option></select><button className={`btn sm ${onlyFav?'on':''}`} onClick={()=>setOnlyFav(f=>!f)}><Star size={13} fill={onlyFav?'currentColor':'none'}/>{t('自選','Watchlist')}</button><button className="btn sm" onClick={()=>setAddOpen(true)} aria-label={t('新增標的','Add asset')}><Plus size={13}/></button></div>
    </div>
    <div className="watch-list">
     {directory.slice(0,limit).map(a=>{const r=rowFor(a);return <div key={a.symbol} style={{position:'relative'}}>
      <button className={`watch-row ${selected.symbol===a.symbol?'active':''}`} onClick={()=>pick(a)}>
       <span className="avatar">{short(a.symbol).replace(/[!=].*$/,'').slice(0,4)}</span>
       <span style={{minWidth:0}}><b>{name(a)}</b><small>{short(a.symbol)} · {tagName(a.tag,lang)}</small></span>
       <span className="px num">{r?<><span>{fmt(r.close)}</span><em className={`pill ${tone(r.percent)}`}>{badge(r.percent)}</em></>:<small>{taifexProducts[a.symbol]?t('期交所','TAIFEX'):yahooSymbol(a.symbol)?'—':t('圖表','Chart')}</small>}</span>
       {(()=>{const pos=dayRange(a);return pos==null?null:<span className="day-range" title={t('當日區間：最低 → 最高，圓點為收盤','Day range: low → high, dot marks the close')}><i style={{width:`${pos}%`}} className={tone(r?.percent)}/><b style={{left:`${pos}%`}}/></span>})()}
      </button>
      <button className={`star ${saved(a)?'on':''}`} onClick={()=>toggleFav(a)} aria-label={`${saved(a)?t('移除','Unwatch'):t('收藏','Watch')} ${name(a)}`}><Star size={12} fill={saved(a)?'currentColor':'none'}/></button>
      {a.category==='etf'&&category==='etf'&&<input type="checkbox" className="compare" checked={comparison.includes(a.symbol)} onChange={()=>toggleCompare(a.symbol)} aria-label={t(`比較 ${a.name}`,`Compare ${name(a)}`)} title={t('加入比較','Add to comparison')}/>}
     </div>})}
     {!directory.length&&<div className="empty"><Search size={24}/><h3>{onlyFav?t('這個分類還沒有自選標的','No watched assets in this market'):t('找不到這個標的','No matching assets')}</h3><p>{onlyFav?t('點標的右上角的星號加入收藏。','Tap the star on an asset to watch it.'):t('可以用「交易所:代碼」新增自訂標的。','You can add a custom asset as EXCHANGE:SYMBOL.')}</p><button className="btn sm" onClick={()=>onlyFav?setOnlyFav(false):setAddOpen(true)}>{onlyFav?t('查看全部','Show all'):t('新增標的','Add asset')}</button></div>}
    </div>
    <div className="watch-foot"><span>{Math.min(limit,directory.length)} / {directory.length} {t('檔','assets')}{category==='etf'?t(' · 勾選可比較',' · tick to compare'):''}</span>{limit<directory.length&&<button className="link-btn" onClick={()=>setLimit(n=>n+60)}>{t('顯示更多','Show more')}</button>}</div>
   </aside>

   <div className="detail">
    {category==='tw'&&!query&&<div className="tw-overview">
     <div className="card card-body"><span className="eyebrow" style={{color:'var(--text-3)'}}>{t('TAIEX 加權指數','TAIEX index')}</span><div className="big-stat"><strong className="num">{fmt(overview.index?.close)}</strong></div><div className={`num ${tone(overview.index?.change)}`} style={{fontWeight:600,marginTop:4}}>{signed(overview.index?.change)}（{signed(overview.index?.percent)}%）</div><p className="note" style={{margin:'8px 0 0'}}>{t('收盤','Close')} {overview.index?.date??'—'} · {overviewStale?t('已保存官方資料，正在嘗試更新','Saved official data, trying to update'):t('證交所','TWSE')}</p></div>
     <div className="card card-body"><span className="eyebrow" style={{color:'var(--text-3)'}}>{t('上市股票漲跌家數','Listed stocks: advancers vs decliners')}</span><div className="breadth"><i style={{flex:adv,background:'var(--up)'}}/><i style={{flex:unch,background:'var(--text-3)'}}/><i style={{flex:dec,background:'var(--down)'}}/></div><div className="breadth-legend num"><span><b className="up">{adv}</b> {t('上漲','up')}</span><span><b>{unch}</b> {t('平盤','unchanged')}</span><span><b className="down">{dec}</b> {t('下跌','down')}</span></div><p className="note" style={{margin:'8px 0 0'}}>{t(`${stockQuotes.length} 檔有漲跌資料`,`${stockQuotes.length} stocks with price changes`)} · {quoteDate}</p></div>
    </div>}

    <section className="card">
     <div className="quote-head">
      <div>
       <div className="title"><span className="avatar">{short(selected.symbol).replace(/[!=].*$/,'').slice(0,4)}</span><div><h2>{name(selected)}</h2><div className="sub"><span className="num">{selected.symbol}</span><span className="tag">{tagName(selected.tag,lang)}</span>{(taifex||isFutures(selected.symbol))&&<span className="tag accent">{t('連續近月','Front month')}</span>}</div></div></div>
       <div className="price-row num"><strong>{fmt(head?.close)}</strong><span className="ccy">{head?.currency??(native?'TWD':'')}</span><span className={`chg ${tone(head?.change)}`}>{signed(head?.change)}</span><span className={`pill ${tone(head?.percent)}`}>{badge(head?.percent)}</span></div>
       <div className="price-meta">{head?t(`${native?'收盤':'日線'}日期 ${head.date} · ${sourceName}${yahoo?' · 可能延遲，最後一根可能尚未收盤':''}`,`${native?'Close':'Daily bar'} date ${head.date} · ${sourceName}${yahoo?' · may be delayed; the last bar may not be closed yet':''}`):useTV?t('價格與時間以下方 TradingView 圖表為準','See the TradingView chart below for price and time'):t('正在取得報價…','Loading quote…')}</div>
      </div>
      <div className="quote-actions">
       {onNews&&<button className="btn" onClick={()=>onNews(selected)}><Newspaper size={14}/>{t('相關新聞','Related news')}</button>}
       <button className={`btn ${saved(selected)?'on':''}`} onClick={()=>toggleFav(selected)}><Star size={14} fill={saved(selected)?'currentColor':'none'}/>{saved(selected)?t('已收藏','Watching'):t('收藏','Watch')}</button>
       <a className="btn" href={native?'https://mis.twse.com.tw/stock/index.jsp':taifex?'https://mis.taifex.com.tw/futures/':tvLink(selected.symbol)} target="_blank" rel="noopener noreferrer" aria-label={t('開啟外部完整行情','Open full quote on the source site')}><ArrowUpRight size={14}/>{native?t('證交所','TWSE'):taifex?t('期交所','TAIFEX'):t('完整圖表','Full chart')}</a>
      </div>
     </div>
     {yahoo&&<div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:10,padding:'14px 18px 0',flexWrap:'wrap'}}><div className="seg" role="group" aria-label={t('圖表來源','Chart source')}><button className={chartMode==='native'?'active':''} onClick={()=>setChartMode('native')}>{t('平台圖表','Built-in chart')}</button><button className={chartMode==='tv'?'active':''} onClick={()=>setChartMode('tv')}>TradingView</button></div>{chartMode==='tv'&&<div className="seg">{intervals.map(([v,label])=><button key={v} className={tvInterval===v?'active':''} onClick={()=>setTvInterval(v)}>{label}</button>)}</div>}</div>}
     {useTV?<div style={{padding:'0 18px 18px'}}>
      {!yahoo&&<div className="seg" style={{marginTop:14}}>{intervals.map(([v,label])=><button key={v} className={tvInterval===v?'active':''} onClick={()=>setTvInterval(v)}>{label}</button>)}</div>}
      {proxy&&<div className="callout" style={{marginTop:12}}><Info size={14}/><span>{t(`TradingView 不允許內嵌此期貨，圖表改以「${proxy.label}」（${proxy.symbol}）顯示走勢，與期貨有基差、交易時段與換月差異。`,`TradingView doesn’t allow this future to be embedded, so the chart shows ${proxy.labelEn} (${proxy.symbol}) instead. It differs from the future in basis, trading hours and rollovers.`)}</span></div>}
      <Widget kind="advanced-chart" config={tvConfig} assetSymbol={selected.symbol} height={500} onRetryVersion={refresh}/>
      <p className="note" style={{margin:'10px 0 0'}}>{t('部分交易所不提供內嵌行情；若圖表顯示不支援，請點右上角「完整圖表」。','Some exchanges don’t allow embedded quotes. If the chart says it’s unsupported, use “Full chart” at the top right.')}</p>
     </div>
     :<PriceChart key={selected.symbol} code={native?short(selected.symbol):taifex?taifex.id:selected.symbol} name={name(selected)} refresh={refresh} source={native?'twse':taifex?'taifex':'yahoo'} unit={taifex||isFutures(selected.symbol)?'contracts':'shares'} onLatest={taifex?onLatest:undefined}/>}
    </section>

    <dl className="metrics num" aria-label={t('關鍵指標','Key metrics')}>{stats.map(([k,v])=><div key={k} className="card metric-tile"><dt>{k}</dt><dd>{v}</dd></div>)}</dl>

    {category==='etf'&&<><FundFacts asset={selected} funds={funds} refresh={refresh}/><FundCompare selected={comparison} onChange={setComparison} assets={all} funds={funds} quotes={quotes} prices={Object.fromEntries(global.map(g=>[g.symbol,{close:g.close,date:g.date,currency:g.currency}]))} refresh={refresh}/></>}
   </div>
  </div>

  <dialog ref={addRef} className="sheet" onClose={()=>setAddOpen(false)} onClick={e=>{if(e.target===e.currentTarget)setAddOpen(false)}} aria-labelledby="add-title"><div className="sheet-inner" style={{position:'relative'}}>
   <button className="icon-btn sheet-close" onClick={()=>setAddOpen(false)} aria-label={t('關閉','Close')}><X size={16}/></button>
   <div><span className="eyebrow">Watchlist</span><h2 id="add-title">{t('新增觀察標的','Add an asset')}</h2><p className="muted" style={{margin:'6px 0 0'}}>{t(`加入「${market.name[0]}」分類並保存到自選清單。`,`Adds it to ${market.name[1]} and saves it to your watchlist.`)}</p></div>
   <form className="modal-form" onSubmit={e=>{e.preventDefault();add()}}>
    <label>{t('交易所與代碼','Exchange and symbol')}<span className="input"><input autoFocus required value={newSymbol} onChange={e=>setNewSymbol(e.target.value)} placeholder={category==='tw'?'TWSE:2330':category==='oil'?'AMEX:XOP':'NASDAQ:AMD'} maxLength={50}/></span></label>
    <label>{t('顯示名稱（選填）','Display name (optional)')}<span className="input"><input value={newName} onChange={e=>setNewName(e.target.value)} placeholder={t('例如：超微 AMD','e.g. AMD')} maxLength={50}/></span></label>
    <p className="note" style={{margin:0}}>{t('美國交易所（NASDAQ、NYSE、AMEX）使用平台圖表；其他交易所改用 TradingView，僅支援來源允許內嵌的商品。台股提供證交所上市證券。','US exchanges (NASDAQ, NYSE, AMEX) use the built-in chart; other exchanges use TradingView and only work for assets it allows to embed. Taiwan covers TWSE-listed securities.')}</p>
    <button className="btn primary" type="submit"><Plus size={14}/>{t('新增到自選','Add to watchlist')}</button>
   </form>
  </div></dialog>

  <dialog ref={infoRef} className="sheet" onClose={()=>setInfoOpen(false)} onClick={e=>{if(e.target===e.currentTarget)setInfoOpen(false)}} aria-labelledby="info-title"><div className="sheet-inner" style={{position:'relative'}}>
   <button className="icon-btn sheet-close" onClick={()=>setInfoOpen(false)} aria-label={t('關閉','Close')}><X size={16}/></button>
   <div><span className="eyebrow">Data</span><h2 id="info-title">{t('資料來源與時效','Data sources and freshness')}</h2></div>
   <div className="callout info"><BarChart3 size={14}/><span>{en?<><b>Taiwan stocks and ETFs</b>: TWSE daily closes and trading history. Candles use raw traded prices, not adjusted for dividends or splits. Trading date {quoteDate}; last fetched {new Date(retrievedAt).toLocaleString('en-US',{timeZone:'Asia/Taipei',hour12:false})} (Taipei).</>:<><b>台股與台灣 ETF</b>：證交所每日收盤與歷史成交資料；K 線依原始成交價計算，未還原除權息與分割。資料交易日期 {quoteDate}，最近取得 {new Date(retrievedAt).toLocaleString('zh-TW',{timeZone:'Asia/Taipei',hour12:false})}（台北）。</>}</span></div>
   <div className="callout info"><Activity size={14}/><span>{en?<><b>Taiwan futures</b>: TAIFEX daily data for the nearest monthly contract in the regular session. The close is the last trade, not the settlement price, and it isn’t a live intraday quote.</>:<><b>台灣期貨</b>：期交所每日行情，取一般交易時段最近到期的月契約；收盤為最後成交價，非結算價，不是盤中即時報價。</>}</span></div>
   <div className="callout info"><Globe2 size={14}/><span>{en?<><b>US stocks, US ETFs, global futures and oil</b>: Yahoo Finance daily bars (unofficial endpoint, may be delayed 15+ minutes); futures are continuous front-month contracts. When Yahoo is unavailable, saved data stays on screen, and you can switch to the TradingView chart. CME/ICE futures show a CFD or spot gold on TradingView instead.</>:<><b>美股、美國 ETF、國際期貨與原油</b>：Yahoo Finance 日線（非官方端點，可能延遲 15 分鐘以上）；期貨為連續近月合約。Yahoo 無法取得時保留已保存資料，也可切換 TradingView 圖表；CME／ICE 期貨在 TradingView 以差價合約或黃金現貨代替。</>}</span></div>
   <div className="callout"><Info size={14}/><span>{t('自選標的保存在此裝置的瀏覽器，不會跨裝置同步。漲為綠色、跌為紅色。','Your watchlist is saved in this browser and doesn’t sync across devices. Green is up, red is down.')}</span></div>
  </div></dialog>

  {toast&&<div className="toast" role="status"><Check size={15}/>{toast}</div>}
 </div>
}
