import {number,type HistoryPoint} from './market-data';
// 期交所每日行情 CSV（MS950）。只比對 ASCII 欄位與「一般」交易時段的 Big5 位元組，不需在 Workers 端解碼 Big5。
export const taifexProducts:Record<string,{id:string;unit:string;currency:string}>={'TAIFEX:TXF1!':{id:'TX',unit:'口',currency:'點'},'TAIFEX:MXF1!':{id:'MTX',unit:'口',currency:'點'},'TAIFEX:BRF1!':{id:'BRF',unit:'口',currency:'TWD'}};
export const taifexIds=new Set(Object.values(taifexProducts).map(p=>p.id));
const REGULAR='\xa4@\xaf\xeb';
export function latin1(bytes:Uint8Array):string{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return s}
// 每個交易日取「一般交易時段」中最近到期的月契約（排除週契約與價差），近似 TradingView 的 1! 連續合約。
export function parseTaifex(text:string,id:string):HistoryPoint[]{const byDate=new Map<string,HistoryPoint>();for(const line of text.split(/\r?\n/).slice(1)){const c=line.split(',');if(c.length<18||c[1]!==id||c[17]!==REGULAR)continue;const contract=c[2].trim();if(!/^\d{6}$/.test(contract)||!/^\d{4}\/\d{2}\/\d{2}$/.test(c[0]))continue;const close=number(c[6]);if(close===null)continue;const date=c[0].replace(/\//g,'-');const old=byDate.get(date);if(old&&old.contract!<=contract)continue;byDate.set(date,{date,contract,open:number(c[3]),high:number(c[4]),low:number(c[5]),close,volume:number(c[9])})}return [...byDate.values()].sort((a,b)=>a.date.localeCompare(b.date))}
// monthKeys 產生 YYYYMM01；期交所單次查詢最多一個月，所以每個月各查一次。
export function monthWindow(key:string,now=new Date()):[string,string]{const y=Number(key.slice(0,4)),m=Number(key.slice(4,6));const last=new Date(Date.UTC(y,m,0)).getUTCDate();const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Taipei'}).format(now).replace(/-/g,'/');const end=`${y}/${String(m).padStart(2,'0')}/${String(last).padStart(2,'0')}`;return [`${y}/${String(m).padStart(2,'0')}/01`,end>today?today:end]}
