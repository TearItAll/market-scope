'use client';
import {useEffect,useRef,useState,useSyncExternalStore,type ReactNode} from 'react';
import {ChevronRight,Search} from 'lucide-react';
const noop=()=>()=>{};

// 頂欄：路徑導覽、搜尋（⌘K／Ctrl+K 聚焦）、資料狀態燈號，右側放其他工具按鈕。
export default function TopBar({crumbs,searchPlaceholder,searchLabel,onSearch,status,statusText,onStatus,statusLabel,children}:{crumbs:string[];searchPlaceholder:string;searchLabel:string;onSearch:(q:string)=>void;status:'ready'|'loading'|'error';statusText:string;onStatus:()=>void;statusLabel:string;children?:ReactNode}){
 const inputRef=useRef<HTMLInputElement>(null);const [q,setQ]=useState('');
 // 快捷鍵提示：Mac 顯示 ⌘，其他系統顯示 Ctrl（伺服器端先用 ⌘）
 const mac=useSyncExternalStore(noop,()=>/Mac|iPhone|iPad/.test(navigator.userAgent),()=>true);
 useEffect(()=>{
  const onKey=(e:KeyboardEvent)=>{if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();inputRef.current?.focus();inputRef.current?.select()}else if(e.key==='Escape'&&document.activeElement===inputRef.current)inputRef.current?.blur()};
  window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[]);
 return <header className="topbar">
  <ol className="crumbs" aria-label="Breadcrumb">{crumbs.map((c,i)=><li key={i} aria-current={i===crumbs.length-1?'page':undefined}>{i>0&&<ChevronRight size={13} aria-hidden="true"/>}<span>{c}</span></li>)}</ol>
  <form className="top-search" role="search" onSubmit={e=>{e.preventDefault();const v=q.trim();if(v){onSearch(v);setQ('');inputRef.current?.blur()}}}>
   <Search size={15} aria-hidden="true"/>
   <input ref={inputRef} value={q} onChange={e=>setQ(e.target.value)} placeholder={searchPlaceholder} aria-label={searchLabel} enterKeyHint="search"/>
   <kbd aria-hidden="true">{mac?'⌘':'Ctrl'} K</kbd>
  </form>
  <div className="top-tools">
   <button className={`status-pill ${status}`} onClick={onStatus} aria-label={statusLabel} title={statusLabel}><span className="pulse"/>{statusText}</button>
   {children}
  </div>
 </header>
}
