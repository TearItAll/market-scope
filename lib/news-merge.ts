import {feeds} from './news-catalog';
import type {Article,NewsResult,SourceStatus} from './news-types';
// Google 新聞與直接來源報導同一標題時，保留直接來源（連結直達媒體、通常附摘要）。
const titleKey=(t:string)=>t.replace(/[\s「」『』"'“”‘’、，。！？!?:：|｜\-–—()（）[\]【】〈〉《》]/g,'').toLowerCase();
const aggregators=new Set(feeds.filter(f=>f.aggregator).map(f=>f.id));
export function dropAggregatorDuplicates(articles:Article[]):Article[]{const direct=new Set(articles.filter(a=>!aggregators.has(a.sourceId)).map(a=>titleKey(a.title)));const seen=new Set<string>();return articles.filter(a=>{if(!aggregators.has(a.sourceId))return true;const k=titleKey(a.title);if(direct.has(k)||seen.has(k))return false;seen.add(k);return true})}
export function combineNewsResults(base:NewsResult,parts:NewsResult[]):NewsResult{
 const active=new Set(feeds.map(f=>f.id));const sources=new Map(base.sources.filter(s=>active.has(s.id)).map(s=>[s.id,s]));let articles=base.articles.filter(a=>active.has(a.sourceId));
 for(const part of parts){const fresh=new Set(part.sources.filter(s=>s.status==='ok').map(s=>s.id));articles=articles.filter(a=>!fresh.has(a.sourceId));articles.push(...part.articles);for(const s of part.sources){const old=sources.get(s.id);sources.set(s.id,s.status==='error'&&old?.count?{...old,status:'stale'}:s)}}
 const map=new Map<string,Article>();for(const a of articles){const old=map.get(a.url);if(old)map.set(a.url,{...a,topics:[...new Set([...old.topics,...a.topics])],symbols:[...new Set([...old.symbols,...a.symbols])]});else map.set(a.url,{...a})}
 const ordered=feeds.map(f=>sources.get(f.id)??({id:f.id,name:f.name,publisher:f.publisher,url:f.home,status:'error',count:0,retrievedAt:null} as SourceStatus));
 return {articles:dropAggregatorDuplicates([...map.values()]).sort((a,b)=>(Date.parse(b.publishedAt??'')||0)-(Date.parse(a.publishedAt??'')||0)),sources:ordered,retrievedAt:ordered.map(s=>s.retrievedAt).filter((d):d is string=>!!d).sort().at(-1)??base.retrievedAt,stale:ordered.some(s=>s.status!=='ok')};
}
