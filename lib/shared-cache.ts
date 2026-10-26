// 跨請求、跨執行個體共用的快取（Cloudflare KV 綁定 CACHE）。
// 排程（lib/refresh.ts）寫入，API 只讀取，避免一般請求消耗 KV 每日寫入額度。
// 不在 Workers 執行環境（例如 node 測試）時沒有 KV，所有讀取回傳 null、寫入略過。
type Store={get(key:string,options:{type:'json'}):Promise<unknown>;put(key:string,value:string):Promise<void>};
export type Shared<T>={savedAt:string;data:T};

export const KEYS={
 newsBatch:(batch:number)=>`news:batch:${batch}`,
 taiwan:'taiwan:quotes',
 overview:'taiwan:overview',
 globalQuotes:'global:quotes',
 globalHistories:'global:histories',
} as const;

let override:Store|null|undefined;
/** 測試用：指定假的 KV；傳 undefined 恢復使用 Workers 綁定。 */
export function setSharedStore(store:Store|null|undefined){override=store}

async function store():Promise<Store|null>{
 if(override!==undefined)return override;
 try{const m=await import('cloudflare:workers') as unknown as {env?:{CACHE?:Store}};return m.env?.CACHE??null}catch{return null}
}

export async function readShared<T>(key:string):Promise<Shared<T>|null>{
 const kv=await store();if(!kv)return null;
 try{const value=await kv.get(key,{type:'json'}) as Shared<T>|null;return value&&typeof value.savedAt==='string'&&'data' in value?value:null}catch{return null}
}

export async function writeShared<T>(key:string,data:T,savedAt=new Date().toISOString()):Promise<boolean>{
 const kv=await store();if(!kv)return false;
 try{await kv.put(key,JSON.stringify({savedAt,data}));return true}catch{return false}
}

export const ageMinutes=(value:Shared<unknown>|null,now=Date.now())=>value?(now-Date.parse(value.savedAt))/60000:Infinity;
