// 測試用載入器：把 TypeScript 模組與它依賴的專案模組（@/lib/...、./...）轉譯成 data: URL 匯入。
// 同一路徑只轉譯一次，所以測試與路由拿到的是同一個模組實例（例如 setSharedStore 會影響路由）。
// 第三方套件用 import.meta.resolve 轉成檔案 URL；cloudflare:workers 在 node 中不存在，讓模組自行處理。
import {readFileSync,existsSync,statSync} from 'node:fs';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import ts from 'typescript';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const urls=new Map();
function locate(spec,from){const base=spec.startsWith('@/')?join(root,spec.slice(2)):resolve(dirname(from),spec);const hit=['','.ts','.tsx','.mts','.mjs','.js'].map(ext=>base+ext).find(p=>existsSync(p)&&statSync(p).isFile());if(!hit)throw new Error(`cannot resolve ${spec} from ${from}`);return hit}
function moduleURL(file,suffix=''){
 const key=file+'\0'+suffix;if(urls.has(key))return urls.get(key);
 const source=readFileSync(file,'utf8');
 let code=/\.(ts|tsx|mts)$/.test(file)?ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ESNext,jsx:ts.JsxEmit.ReactJSX}}).outputText:source;
 code=code.replace(/(from\s*|import\s*\(\s*|import\s+)(['"])([^'"]+)\2/g,(m,lead,q,spec)=>{
  if(spec.startsWith('cloudflare:')||spec.startsWith('node:'))return m;
  if(spec.startsWith('@/')||spec.startsWith('.')){const target=locate(spec,file);return `${lead}${JSON.stringify(/\.json$/.test(target)?pathToFileURL(target).href:moduleURL(target))}`}
  return `${lead}${JSON.stringify(import.meta.resolve(spec))}`});
 const url='data:text/javascript;base64,'+Buffer.from(code+(suffix?`\n//${suffix}`:'')).toString('base64');urls.set(key,url);return url;
}
/** 載入專案檔案（相對專案根目錄）；suffix 不同時，頂層模組是新的實例（依賴仍共用）。 */
export const load=(file,suffix='')=>import(moduleURL(join(root,file),suffix));
