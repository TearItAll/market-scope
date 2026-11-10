'use client';
import {useEffect,useState} from 'react';
import {ArrowUpRight,Layers3,X} from 'lucide-react';
import type {Asset} from '@/lib/market-catalog';import type {Quote} from '@/lib/market-data';import type {Fund,FundDetail} from '@/lib/etf-data';import detailSeed from '@/lib/fund-detail-seed.json';
import {assetName,tagName,useLang} from '@/lib/i18n';
export const usFunds:Record<string,{issuer:string;index:string;indexEn?:string;type:string;typeEn:string;url:string}>={
'VOO':{issuer:'Vanguard',index:'S&P 500 Index',type:'美國大型股票',typeEn:'US large-cap equity',url:'https://investor.vanguard.com/investment-products/etfs/profile/voo'},
'QQQ':{issuer:'Invesco',index:'Nasdaq-100 Index',type:'美國非金融大型股票',typeEn:'US large-cap non-financial equity',url:'https://www.invesco.com/qqq-etf/en/home.html'},
'SPY':{issuer:'State Street',index:'S&P 500 Index',type:'美國大型股票',typeEn:'US large-cap equity',url:'https://www.ssga.com/us/en/intermediary/etfs/state-street-spdr-sp-500-etf-trust-spy'},
'TLT':{issuer:'iShares / BlackRock',index:'20 年期以上美國公債',indexEn:'US Treasuries, 20+ years',type:'美國長天期公債',typeEn:'Long-term US Treasuries',url:'https://www.ishares.com/us/products/239454/ishares-20%20-year-treasury-bond-etf'}};
const fmt=(n:number|null|undefined,d=2)=>n==null?'—':n.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d});
const stored=detailSeed as Record<string,FundDetail>;
const live=new Map<string,{data:FundDetail;expiry:number}>();
function useDetails(codes:string[],refresh:number){const [values,setValues]=useState<Record<string,FundDetail>>({...stored}),[loading,setLoading]=useState(false),[failed,setFailed]=useState<string[]>([]);const key=codes.filter(c=>/^\d/.test(c)).sort().join('|');useEffect(()=>{if(!key)return;let active=true;const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),14000);setLoading(true);setFailed([]);Promise.all(key.split('|').map(async code=>{const old=live.get(code);if(old&&old.expiry>Date.now()&&refresh===0){if(active)setValues(s=>({...s,[code]:old.data}));return;}try{const r=await fetch(`/api/etf?code=${code}`,{signal:controller.signal});if(!r.ok)throw Error();const d=await r.json() as FundDetail;if(!d.code)throw Error();live.set(code,{data:d,expiry:Date.now()+600000});if(active)setValues(s=>({...s,[code]:d}));}catch{if(active)setFailed(s=>[...s,code])}})).finally(()=>{clearTimeout(timer);if(active)setLoading(false)});return()=>{active=false;controller.abort();clearTimeout(timer)}},[key,refresh]);return {values,loading,failed};}
type Price={close:number|null;date:string;currency:string};
const officialURL=(asset:Asset,code:string,native:boolean,en:boolean)=>native?`https://www.twse.com.tw/zh/ETFortune/etfInfo/${code}`:usFunds[code]?.url??`https://${en?'www':'tw'}.tradingview.com/symbols/${asset.symbol.replace(':','-')}/`;

export function FundFacts({asset,funds,refresh}:{asset:Asset;funds:Fund[];refresh:number}){
 const {lang,en,t}=useLang();
 const code=asset.symbol.split(':')[1],native=asset.symbol.startsWith('TWSE:');const {values,loading,failed}=useDetails(native?[code]:[],refresh);
 const d=values[code],basic=funds.find(f=>f.code===code),us=usFunds[code],ccy=native?basic?.currency??'TWD':'USD';
 return <section className="card">
  <div className="card-head"><h2><Layers3 size={15}/>{t('基金資訊與配息','Fund profile and distributions')}</h2><a className="link-btn" href={officialURL(asset,code,native,en)} target="_blank" rel="noopener noreferrer">{t('官方資料','Official page')}<ArrowUpRight size={13}/></a></div>
  <div className="fund-grid" style={{marginTop:12,borderTop:'1px solid var(--line)'}}>
   <section><h4>Profile</h4><dl className="kv">
    <div><dt>{t('基金名稱','Fund name')}</dt><dd>{en?assetName(asset,lang):basic?.fullName||d?.name||asset.name}</dd></div>
    <div><dt>{t('掛牌市場／幣別','Market / currency')}</dt><dd>{native?t(`台灣 / ${ccy}`,`Taiwan / ${ccy}`):t('美國 / USD','US / USD')}</dd></div>
    <div><dt>{t('基金類別','Fund type')}</dt><dd>{basic?.type??d?.assetClass??(us?(en?us.typeEn:us.type):tagName(asset.tag,lang))}</dd></div>
    <div><dt>{t('追蹤指數／投資範圍','Index / scope')}</dt><dd>{basic?.index??d?.index??(us?(en?us.indexEn??us.index:us.index):t('請查官方基金頁','See the official fund page'))}</dd></div>
    {(d?.issuer||us?.issuer)&&<div><dt>{t('發行／管理機構','Issuer')}</dt><dd>{d?.issuer??us?.issuer}</dd></div>}
    {basic?.listedAt&&<div><dt>{t('上市日期','Listed')}</dt><dd className="num">{basic.listedAt}</dd></div>}
    {basic?.manager&&<div><dt>{t('基金經理人','Fund manager')}</dt><dd>{basic.manager}</dd></div>}
   </dl><p className="note" style={{marginBottom:0}}>{native?t(`基本資料日期 ${basic?.date??'來源未提供'} · 證交所`,`Profile date ${basic?.date??'not provided'} · TWSE${en?' (fund details are in Chinese)':''}`):t('指數與產品資料取自發行機構官方頁；費用與持股以官方最新公告為準。','Index and product details come from the issuer’s official page; check it for current fees and holdings.')}</p></section>
   <section><h4>Valuation</h4>
    <div className="metric"><span>{t('每單位淨值','NAV per unit')}</span><b className="num">{native?fmt(d?.nav?.value):t('查看官方','See issuer')} <small className="muted" style={{fontSize:12}}>{native?ccy:'USD'}</small></b><em>{d?.nav?.date??(native?t('尚未取得淨值','NAV not available yet'):t('美國 ETF 淨值請查官方','See the issuer for US ETF NAV'))}</em></div>
    <div className="metric"><span>{t('來源公布折溢價','Reported premium/discount')}</span><b className={`num ${d?.nav?.premium!=null?(d.nav.premium>0?'up':'down'):''}`}>{d?.nav?.premium!=null?`${d.nav.premium>0?'+':''}${fmt(d.nav.premium)}%`:'—'}</b><em>{d?.nav?.date??t('無數值時請查看官方','See the issuer if no value is shown')}</em></div>
    <div className="metric" style={{marginBottom:0}}><span>{t('資產規模','Assets under management')}</span><b className="num">{native?(en?`${fmt(d?.aumBillion!=null?d.aumBillion/10:null)}B`:`${fmt(d?.aumBillion)} 億`):'—'}</b><em>{native?t(`TWD · e添富資料日期 ${d?.dataDate??'未提供'}`,`TWD · ETF data date ${d?.dataDate??'not provided'}`):t('請查基金官方頁','See the official fund page')}</em></div>
    {native&&<p className="note" style={{marginBottom:0}}>{loading?t('正在更新…','Updating… '):failed.length?t('更新未完成，保留已保存資料。','Update incomplete; showing saved data. '):''}{t('淨值與收盤價日期可能不同，折溢價採來源直接公布值。','NAV and closing-price dates may differ; the premium/discount is the value the source publishes.')}</p>}
   </section>
   <section><h4>Distributions</h4>
    {native&&d?.dividends.length?<table className="data"><thead><tr><th>{t('發放日期','Pay date')}</th><th className="r">{t('每單位金額','Per unit')}</th></tr></thead><tbody>{d.dividends.slice(0,5).map(p=><tr key={p.date}><td className="num">{p.date}</td><td className="r num">{fmt(p.amount)} <small style={{display:'inline'}}>{ccy}</small></td></tr>)}</tbody></table>
     :<div className="empty" style={{padding:'24px 8px'}}><p>{loading?t('正在讀取配息紀錄…','Loading distributions…'):native?t('來源尚無可用配息紀錄','The source has no distribution records yet'):t('請至官方基金頁的 Distributions 查看配息紀錄。','See Distributions on the official fund page.')}</p></div>}
    <p className="note" style={{marginBottom:0}}>{native?t('來源最近公告的發放紀錄；單次配息金額不是殖利率。','The most recent payouts the source published; a single payout is not a yield.'):t('不以其他商品的數據替代。','Data from other products is never substituted.')}</p>
   </section>
  </div>
 </section>
}

export function FundCompare({selected,onChange,assets,funds,quotes,prices={},refresh}:{selected:string[];onChange:(s:string[])=>void;assets:Asset[];funds:Fund[];quotes:Quote[];prices?:Record<string,Price>;refresh:number}){
 const {lang,en,t}=useLang();
 const etfs=assets.filter(a=>a.category==='etf');const {values,loading,failed}=useDetails(selected.filter(s=>s.startsWith('TWSE:')).map(s=>s.split(':')[1]),refresh);
 const columns=selected.map(symbol=>{const code=symbol.split(':')[1],native=symbol.startsWith('TWSE:'),asset=etfs.find(a=>a.symbol===symbol),q=native?quotes.find(q=>q.code===code):undefined,b=funds.find(f=>f.code===code);const price:Price|undefined=q?{close:q.close,date:q.date,currency:b?.currency??'TWD'}:prices[symbol];return {symbol,code,native,asset,d:values[code],b,price,us:usFunds[code]}});
 const seeIssuer=t('請查官方基金頁','See issuer');
 const fields:{name:string;value:(c:typeof columns[number])=>React.ReactNode}[]=[
  {name:t('掛牌市場／幣別','Market / currency'),value:c=>c.native?t(`台灣 / ${c.b?.currency??'TWD'}`,`Taiwan / ${c.b?.currency??'TWD'}`):t('美國 / USD','US / USD')},
  {name:t('基金類別','Fund type'),value:c=>c.b?.type??(c.us?(en?c.us.typeEn:c.us.type):c.asset?tagName(c.asset.tag,lang):'—')},
  {name:t('追蹤指數／投資範圍','Index / scope'),value:c=>c.b?.index??c.d?.index??(c.us?(en?c.us.indexEn??c.us.index:c.us.index):'—')},
  {name:t('最近收盤價','Last close'),value:c=>c.price?.close!=null?<span className="num">{fmt(c.price.close)} {c.price.currency}</span>:'—'},
  {name:t('收盤資料日期','Close date'),value:c=>c.price?.date?<span className="num">{c.price.date}</span>:'—'},
  {name:t('每單位淨值','NAV per unit'),value:c=>c.native?<span className="num">{fmt(c.d?.nav?.value)} {c.b?.currency??'TWD'}</span>:seeIssuer},
  {name:t('淨值資料日期','NAV date'),value:c=>c.d?.nav?.date??'—'},
  {name:t('來源公布折溢價','Reported premium/discount'),value:c=>c.d?.nav?.premium!=null?<span className={`num ${c.d.nav.premium>0?'up':'down'}`}>{fmt(c.d.nav.premium)}%</span>:'—'},
  {name:t('資產規模','AUM'),value:c=>c.d?.aumBillion!=null?<span className="num">{en?`${fmt(c.d.aumBillion/10)}B TWD`:`${fmt(c.d.aumBillion)} 億 TWD`}</span>:seeIssuer},
  {name:t('最新配息紀錄','Latest distribution'),value:c=>c.d?.dividends[0]?<span className="num">{fmt(c.d.dividends[0].amount)} {c.b?.currency??'TWD'}<small>{c.d.dividends[0].date}</small></span>:seeIssuer},
  {name:t('基金基本資料日期','Profile date'),value:c=>c.b?.date??'—'},
  {name:t('補充資料頁日期','Supplementary data date'),value:c=>c.d?.dataDate??'—'}];
 return <section className="card" id="fund-comparison">
  <div className="card-head"><h2>{t('ETF 並排比較','Compare ETFs')} <span className="tag">{t('最多 3 檔','Up to 3')}</span></h2><span className="meta">{loading?t('補充資料載入中','Loading details'):failed.length?t('部分資料顯示已保存快照','Some data is from a saved snapshot'):t('不同市場與幣別分別標示','Markets and currencies are labeled separately')}</span></div>
  <div className="pickers">{[0,1,2].map(slot=><label key={slot}><span>{t(`比較標的 ${slot+1}`,`ETF ${slot+1}`)}</span><select className="select sm" value={selected[slot]??''} onChange={e=>{const next=[...selected];if(e.target.value){next[slot]=e.target.value;onChange([...new Set(next.filter(Boolean))])}else onChange(next.filter((_,i)=>i!==slot))}}><option value="">{t('選擇 ETF','Choose an ETF')}</option>{etfs.filter(a=>!selected.includes(a.symbol)||a.symbol===selected[slot]).map(a=><option value={a.symbol} key={a.symbol}>{a.symbol.split(':')[1]}　{assetName(a,lang)}</option>)}</select></label>)}</div>
  {columns.length?<div className="table-wrap" style={{marginTop:10}}><table className="data"><thead><tr><th>{t('比較項目','Field')}</th>{columns.map(c=><th key={c.symbol}><span style={{color:'var(--text)'}}>{c.asset?assetName(c.asset,lang):c.code}</span><button className="x-btn" onClick={()=>onChange(selected.filter(s=>s!==c.symbol))} aria-label={t(`移除比較 ${c.code}`,`Remove ${c.code} from comparison`)}><X size={12}/></button><small>{c.code}</small></th>)}</tr></thead><tbody>{fields.map(f=><tr key={f.name}><th style={{fontWeight:400}}>{f.name}</th>{columns.map(c=><td key={c.symbol}>{f.value(c)}</td>)}</tr>)}</tbody></table></div>
   :<div className="empty"><p>{t('選擇 ETF 後，可在這裡比較基金屬性、淨值與配息。','Choose ETFs to compare their profile, NAV and distributions here.')}</p></div>}
  <p className="note" style={{padding:'0 18px 16px',margin:0}}>{t('比較表不做跨幣別報酬排名；各欄資料日期分別列示。來源：證交所基金基本資料、e添富、Yahoo Finance（美國 ETF 收盤）、各美國基金發行機構。','The table doesn’t rank returns across currencies; each field shows its own data date. Sources: TWSE fund profiles, TWSE ETF e-Rich, Yahoo Finance (US ETF closes) and each US fund issuer.')}</p>
 </section>
}
