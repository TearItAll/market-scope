'use client';
import {useEffect,useMemo,useState} from 'react';
import {CandlestickChart,Download,LineChart,RefreshCw,ZoomIn,ZoomOut} from 'lucide-react';
import {aggregate,historyStats,movingAverage} from '@/lib/market-analytics';
import type {HistoryPoint} from '@/lib/market-data';
import {useLang} from '@/lib/i18n';
import histories from '@/lib/market-histories.json';
import futuresHistories from '@/lib/futures-histories.json';
import globalHistories from '@/lib/global-histories.json';

export type ChartSource='twse'|'taifex'|'yahoo';
type Snapshot={points:HistoryPoint[];partial:boolean;received?:number};
type Loaded={points:HistoryPoint[];partial:boolean;received:number;requested:number;expiry:number};
const snapshotsBy:Record<ChartSource,Record<string,Snapshot>>={twse:histories as Record<string,Snapshot>,taifex:futuresHistories as Record<string,Snapshot>,yahoo:globalHistories as Record<string,Snapshot>};
const memory=new Map<string,Loaded>();
const fmt=(n:number|null|undefined,d=2)=>n==null?'—':n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const sign=(n:number|null|undefined)=>n==null?'—':`${n>0?'+':''}${fmt(n)}`;
const sourceLabel:Record<ChartSource,[string,string]>={twse:['證交所歷史成交資料','TWSE trading history'],taifex:['期交所每日行情・近月一般時段','TAIFEX daily · front month, regular session'],yahoo:['Yahoo Finance 日線・可能延遲','Yahoo Finance daily · may be delayed']};
const method:Record<ChartSource,[string,string]>={
 twse:['區間以所選月份的月初起算。原始成交價，未還原除權息或分割；區間變化為首末交易日收盤價差，不含配息。週／月線依已取得交易日彙整，當期可能尚未結束。','Ranges start at the beginning of the first selected month. Raw traded prices, not adjusted for dividends or splits; the range change compares the first and last closes and excludes distributions. Weekly and monthly bars are built from the days received, so the current period may not be complete.'],
 taifex:['區間以所選月份的月初起算。每日取一般交易時段（08:45–13:45）最近到期的月契約，不含盤後時段、週契約與價差；換月時價格會跳到下一個契約，未做價差調整。收盤價為最後成交價，不是結算價。','Ranges start at the beginning of the first selected month. Each day uses the nearest monthly contract in the regular session (08:45–13:45), excluding after-hours, weekly contracts and spreads. Prices jump to the next contract at rollover with no adjustment. The close is the last trade, not the settlement price.'],
 yahoo:['資料來源 Yahoo Finance（非官方端點，可能延遲 15 分鐘以上）；最後一根可能是尚未收盤的當日資料。股價未調整股利；期貨為連續近月合約，換月時價格會跳動。日期為交易所當地交易日。','Data from Yahoo Finance (unofficial endpoint, may be delayed 15+ minutes); the last bar may be today’s unfinished session. Stock prices aren’t adjusted for dividends; futures are continuous front-month contracts and jump at rollover. Dates are the exchange’s local trading days.']};

// 讀取一個區間的日線：台股、台指期按月份端點分批；Yahoo 一次取一年後在前端篩選。
async function load(source:ChartSource,code:string,range:number,signal:AbortSignal):Promise<Omit<Loaded,'expiry'>>{
 if(source==='yahoo'){const r=await fetch(`/api/global-history?symbol=${encodeURIComponent(code)}`,{signal});if(!r.ok)throw Error();const d=await r.json() as {points:HistoryPoint[]};return {points:d.points,partial:false,received:12,requested:12};}
 const months=range===12?6:range,offsets=range===12?[0,6]:[0];
 const results=await Promise.allSettled(offsets.map(async offset=>{const r=await fetch(`/api/${source==='taifex'?'futures-history':'history'}?code=${code}&months=${months}&offset=${offset}`,{signal});if(!r.ok)throw Error();return await r.json() as {points:HistoryPoint[];monthsReceived:number}}));
 const ok=results.flatMap(r=>r.status==='fulfilled'?[r.value]:[]);const points=[...new Map(ok.flatMap(r=>r.points).map(p=>[p.date,p])).values()].sort((a,b)=>a.date.localeCompare(b.date));
 if(!points.length)throw Error();const requested=months*offsets.length,received=ok.reduce((s,r)=>s+r.monthsReceived,0);return {points,partial:received<requested,received,requested};
}

export default function PriceChart({code,name,refresh,source='twse',unit='shares',onLatest}:{code:string;name:string;refresh:number;source?:ChartSource;unit?:'shares'|'contracts';onLatest?:(last:HistoryPoint|undefined,previous:HistoryPoint|undefined)=>void}){
 const {en,t}=useLang();const L=en?1:0;const unitText=unit==='contracts'?t('口','contracts'):t('股','shares');
 const snapshot=snapshotsBy[source][code];
 const [range,setRange]=useState(3),[interval,setInterval]=useState<'D'|'W'|'M'>('D'),[style,setStyle]=useState<'candle'|'line'>('candle'),[ma5,setMa5]=useState(true),[ma20,setMa20]=useState(true);
 const [points,setPoints]=useState<HistoryPoint[]>(snapshot?.points??[]),[state,setState]=useState<'loading'|'ready'|'stale'|'partial'>('loading'),[coverage,setCoverage]=useState<{received:number;requested:number;cached:boolean}|'snapshot'|null>(null),[hover,setHover]=useState<number|null>(null),[retry,setRetry]=useState(0),[visible,setVisible]=useState<number|null>(null);
 const tf=source==='taifex';
 useEffect(()=>{
  let active=true;const key=`${source}:${code}:${source==='yahoo'?'1y':range}`;const cached=memory.get(key);
  if(cached&&cached.expiry>Date.now()&&refresh===0&&retry===0){setPoints(cached.points);setCoverage({...cached,cached:false});setState(cached.partial?'partial':'ready');return}
  setPoints(cached?.points??snapshot?.points??[]);setCoverage(cached?{...cached,cached:true}:snapshot?'snapshot':null);setState('loading');setHover(null);setVisible(null);
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),16000);
  load(source,code,range,controller.signal).then(d=>{if(!active)return;memory.set(key,{...d,expiry:Date.now()+600000});setPoints(d.points);setCoverage({...d,cached:false});setState(d.partial?'partial':'ready')}).catch(()=>{if(active)setState('stale')}).finally(()=>clearTimeout(timer));
  return()=>{active=false;controller.abort();clearTimeout(timer)};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[code,source,range,refresh,retry]);

 // 最新一根日線回報給上層（例如台指期的價格標頭）。
 useEffect(()=>{onLatest?.(points.at(-1),points.at(-2))},[points,onLatest]);
 const filtered=useMemo(()=>{const now=new Date();const start=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-range+1,1)).toISOString().slice(0,10);return points.filter(p=>p.date>=start)},[points,range]);
 const period=useMemo(()=>aggregate(filtered,interval),[filtered,interval]);
 const data=visible?period.slice(-visible):period;const stats=historyStats(filtered);const avg5=movingAverage(data,5),avg20=movingAverage(data,20);
 const focusIndex=hover??data.length-1;const focus=data[focusIndex];
 const W=1000,H=430,L0=10,R=70,T=16,PRICE_B=300,VOL_T=320,VOL_B=392,X_B=416;
 const ys=data.flatMap(p=>[p.high??p.close,p.low??p.close]);const lo=Math.min(...ys),hi=Math.max(...ys);const pad=(hi-lo)*0.1||hi*0.01||1;const low=lo-pad,high=hi+pad;
 const y=(n:number)=>T+(high-n)/(high-low)*(PRICE_B-T);const span=W-L0-R;const x=(i:number)=>L0+(i+0.5)/Math.max(1,data.length)*span;
 const bar=Math.max(1,Math.min(11,span/Math.max(1,data.length)*0.62));const volMax=Math.max(1,...data.map(p=>p.volume??0));
 const path=(vals:(number|null)[])=>vals.flatMap((n,i)=>n==null?[]:[`${i===0||vals[i-1]==null?'M':'L'}${x(i).toFixed(1)},${y(n).toFixed(1)}`]).join(' ');
 const candles=data.some(p=>p.open!=null&&p.high!=null&&p.low!=null);const lastUp=data.length>1?data.at(-1)!.close>=data[0].close:true;
 const digits=Math.abs(high)>=1000?0:2;
 const barName=interval==='D'?t('日','daily'):interval==='W'?t('週','weekly'):t('月','monthly');
 const coverageText=coverage==='snapshot'?t('已保存快照','saved snapshot'):coverage?`${source==='yahoo'?t('近 12 個月','last 12 months'):t(`${coverage.received}/${coverage.requested} 個月份`,`${coverage.received}/${coverage.requested} months`)}${coverage.cached?t('（快取）',' (cached)'):''}`:t('已保存資料','saved data');
 const status=state==='loading'?t('正在更新歷史資料…','Updating history…'):state==='stale'?t('更新未完成・顯示已保存資料','Update incomplete · showing saved data'):state==='partial'?t('部分月份未提供・顯示已取得資料','Some months unavailable · showing what was received'):sourceLabel[source][L];
 function exportCSV(){const csv=(en?`Date,${tf?'Contract,':''}Open,High,Low,Close,Volume (${unitText})`:`日期,${tf?'契約月份,':''}開盤,最高,最低,收盤,成交量（${unitText}）`)+'\n'+filtered.map(p=>[p.date,...(tf?[p.contract??'']:[]),p.open??'',p.high??'',p.low??'',p.close,p.volume??''].join(',')).join('\n');const url=URL.createObjectURL(new Blob(['﻿'+csv],{type:'text/csv;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=`${code.replace(/[^A-Za-z0-9]/g,'_')}-${filtered[0]?.date??'data'}-${filtered.at(-1)?.date??''}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}

 return <div className="chart">
  <div className="chart-tools">
   <div className="chip-group" role="group" aria-label={t('區間','Range')}>{[[1,'1M'],[3,'3M'],[6,'6M'],[12,'1Y']].map(([v,label])=><button key={v} className={`chip ${range===v?'active':''}`} aria-pressed={range===v} onClick={()=>setRange(Number(v))}>{label}</button>)}</div>
   <div className="group">
    <div className="seg" role="group" aria-label={t('週期','Interval')}>{([['D','日','D'],['W','週','W'],['M','月','M']] as const).map(([v,zh,e])=><button key={v} className={interval===v?'active':''} onClick={()=>{setInterval(v);setHover(null);setVisible(null)}}>{en?e:`${zh}K`}</button>)}</div>
    <div className="seg" role="group" aria-label={t('圖表樣式','Chart style')}><button className={style==='candle'?'active':''} onClick={()=>setStyle('candle')} title={t('K 線','Candles')} aria-label={t('K 線','Candles')}><CandlestickChart size={14}/></button><button className={style==='line'?'active':''} onClick={()=>setStyle('line')} title={t('收盤折線','Close line')} aria-label={t('收盤折線','Close line')}><LineChart size={14}/></button></div>
   </div>
  </div>
  <div className="legend">
   <label><input type="checkbox" checked={ma5} onChange={e=>setMa5(e.target.checked)}/><i style={{background:'var(--ma5)'}}/>MA5{period.length<5?t('（資料不足）',' (not enough data)'):''}</label>
   <label><input type="checkbox" checked={ma20} onChange={e=>setMa20(e.target.checked)}/><i style={{background:'var(--ma20)'}}/>MA20{period.length<20?t('（資料不足）',' (not enough data)'):''}</label>
   <span className="src"><span className={`dot ${state==='stale'||state==='partial'?'warn':state==='loading'?'idle':''}`}/>{status}<button className="icon-btn" style={{width:26,height:26}} onClick={()=>setRetry(r=>r+1)} aria-label={t('重新讀取圖表','Reload chart')}><RefreshCw size={12} className={state==='loading'?'spin':''}/></button></span>
  </div>
  {data.length?<>
   <div className="ohlc num"><b>{focus?.date}</b>{focus?.contract&&<span>{t('契約','Contract')} <em>{focus.contract}</em></span>}<span>{t('開','O')} <em>{fmt(focus?.open)}</em></span><span>{t('高','H')} <em>{fmt(focus?.high)}</em></span><span>{t('低','L')} <em>{fmt(focus?.low)}</em></span><span>{t('收','C')} <em>{fmt(focus?.close)}</em></span><span>{t('量','Vol')} <em>{fmt(focus?.volume,0)}</em> {unitText}</span></div>
   <div className="chart-canvas">
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t(`${name}${barName}線，${data[0].date} 至 ${data.at(-1)!.date}`,`${name} ${barName} chart, ${data[0].date} to ${data.at(-1)!.date}`)} onPointerMove={e=>{const r=e.currentTarget.getBoundingClientRect();const px=(e.clientX-r.left)/r.width*W;setHover(Math.max(0,Math.min(data.length-1,Math.floor((px-L0)/span*data.length))))}} onPointerLeave={()=>setHover(null)}>
     <defs><linearGradient id={`fill-${source}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={lastUp?'var(--up)':'var(--down)'} stopOpacity=".22"/><stop offset="100%" stopColor={lastUp?'var(--up)':'var(--down)'} stopOpacity="0"/></linearGradient></defs>
     {[0,1,2,3,4].map(i=>{const n=low+(high-low)*i/4;return <g key={i}><line className="grid-line" x1={L0} x2={W-R} y1={y(n)} y2={y(n)}/><text className="axis-text num" x={W-R+8} y={y(n)+4}>{fmt(n,digits)}</text></g>})}
     {style==='line'||!candles?<><path d={`${path(data.map(p=>p.close))} L${x(data.length-1)},${PRICE_B} L${x(0)},${PRICE_B} Z`} fill={`url(#fill-${source})`}/><path d={path(data.map(p=>p.close))} fill="none" stroke={lastUp?'var(--up)':'var(--down)'} strokeWidth="1.8"/></>
      :data.map((p,i)=>{if(p.open==null||p.high==null||p.low==null)return null;const c=p.close>=p.open?'var(--up)':'var(--down)';return <g key={p.date}><line x1={x(i)} x2={x(i)} y1={y(p.high)} y2={y(p.low)} stroke={c} strokeWidth="1"/><rect x={x(i)-bar/2} y={Math.min(y(p.open),y(p.close))} width={bar} height={Math.max(1,Math.abs(y(p.open)-y(p.close)))} fill={c} rx="1"/></g>})}
     {ma5&&<path d={path(avg5)} fill="none" stroke="var(--ma5)" strokeWidth="1.4"/>}{ma20&&<path d={path(avg20)} fill="none" stroke="var(--ma20)" strokeWidth="1.4"/>}
     <line className="grid-line" x1={L0} x2={W-R} y1={VOL_B} y2={VOL_B}/>
     {data.map((p,i)=>{const h=(p.volume??0)/volMax*(VOL_B-VOL_T);return <rect key={p.date} x={x(i)-bar/2} width={bar} y={VOL_B-h} height={h} fill={p.close>=(p.open??p.close)?'var(--up)':'var(--down)'} opacity=".38" rx="1"/>})}
     <text className="axis-text" x={W-R+8} y={VOL_T+10}>{t(`量（${unitText}）`,'Vol')}</text>
     {focus&&<g><line className="crosshair" x1={x(focusIndex)} x2={x(focusIndex)} y1={T} y2={VOL_B}/><line className="crosshair" x1={L0} x2={W-R} y1={y(focus.close)} y2={y(focus.close)}/><rect x={W-R+2} y={y(focus.close)-10} width={R-4} height="20" rx="5" fill="var(--panel-3)" stroke="var(--line-2)"/><text className="num" x={W-R+8} y={y(focus.close)+4} fill="var(--text)" fontSize="11.5">{fmt(focus.close,digits)}</text><circle cx={x(focusIndex)} cy={y(focus.close)} r="3.5" fill="var(--text)" stroke="var(--bg)" strokeWidth="2"/></g>}
     {[0,Math.floor((data.length-1)/2),data.length-1].filter((v,i,a)=>a.indexOf(v)===i).map((i,j,a)=><text key={i} className="axis-text num" x={x(i)} y={X_B} textAnchor={a.length>1&&j===0?'start':j===a.length-1&&a.length>1?'end':'middle'}>{data[i].date}</text>)}
    </svg>
   </div>
   <div className="chart-foot"><span>{data[0].date} — {data.at(-1)!.date} · {t(`${data.length} 根${barName}K`,`${data.length} ${barName} bars`)} · {coverageText}{style==='candle'&&!candles?t(' · 此資料僅含收盤價',' · this data has closes only'):''}</span><div className="group"><button className="btn sm" title={t('放大最近資料','Zoom in on recent data')} onClick={()=>{setVisible(n=>Math.max(10,Math.floor((n??period.length)*0.7)));setHover(null)}}><ZoomIn size={13}/></button><button className="btn sm" title={t('顯示全部區間','Show full range')} onClick={()=>{setVisible(null);setHover(null)}}><ZoomOut size={13}/></button><button className="btn sm" onClick={exportCSV}><Download size={13}/>CSV</button></div></div>
   <div className="range-stats"><div><span>{tf?t('區間價格變化','Range price change'):t('區間股價變化','Range price change')}</span><b className={`num ${(stats?.percent??0)>=0?'up':'down'}`}>{sign(stats?.percent)}%</b></div><div><span>{t('區間最高','Range high')}</span><b className="num">{fmt(stats?.high)}</b></div><div><span>{t('區間最低','Range low')}</span><b className="num">{fmt(stats?.low)}</b></div><div><span>{t('交易日數','Trading days')}</span><b className="num">{t(`${stats?.count??0} 日`,`${stats?.count??0}`)}</b></div></div>
  </>:<div className="chart-empty empty"><CandlestickChart size={34}/><h3>{state==='loading'?t('正在讀取歷史 K 線','Loading price history'):t('此區間暫時無法取得行情','Price data for this range is unavailable right now')}</h3><p>{t('可重試、選擇較短區間，或改用 TradingView 圖表。','Try again, pick a shorter range, or switch to the TradingView chart.')}</p><button className="btn" onClick={()=>setRetry(r=>r+1)}><RefreshCw size={13}/>{t('重新讀取','Reload')}</button></div>}
  <p className="note" style={{margin:'14px 0 0'}}>{method[source][L]}</p>
 </div>
}
