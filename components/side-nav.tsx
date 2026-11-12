'use client';
import {useCallback,useEffect,useLayoutEffect,useRef} from 'react';
import gsap from 'gsap';
import {TrendingUp,type LucideIcon} from 'lucide-react';

export type NavItem={id:string;label:string;icon:LucideIcon;badge?:number};
type Box={horizontal:boolean;a:number;b:number;crossStart:number;crossSize:number};

// 左側圖示欄（手機改為底部分頁列）。選取指示器是一顆「膠囊」，切換時先伸長再跟上：
// 前緣（移動方向那一端）0.36 秒 power3.out 快速到位，後緣 0.55 秒 power3.inOut 跟上。
export default function SideNav({items,active,onSelect,onHome,label,homeLabel}:{items:NavItem[];active:string;onSelect:(id:string)=>void;onHome:()=>void;label:string;homeLabel:string}){
 const listRef=useRef<HTMLDivElement>(null);const pillRef=useRef<HTMLSpanElement>(null);
 const edges=useRef<{a:number;b:number}|null>(null);const box=useRef<Box|null>(null);const tweens=useRef<gsap.core.Tween[]>([]);

 const measure=useCallback(():Box|null=>{const list=listRef.current;const btn=list?.querySelector<HTMLElement>(`[data-nav="${active}"]`);if(!list||!btn)return null;
  const horizontal=getComputedStyle(list).flexDirection.startsWith('row');const lr=list.getBoundingClientRect(),br=btn.getBoundingClientRect();
  return horizontal?{horizontal,a:br.left-lr.left,b:br.right-lr.left,crossStart:br.top-lr.top,crossSize:br.height}:{horizontal,a:br.top-lr.top,b:br.bottom-lr.top,crossStart:br.left-lr.left,crossSize:br.width}},[active]);

 const paint=useCallback(()=>{const p=pillRef.current,e=edges.current,m=box.current;if(!p||!e||!m)return;const size=Math.max(0,e.b-e.a);
  if(m.horizontal)Object.assign(p.style,{left:`${e.a}px`,width:`${size}px`,top:`${m.crossStart}px`,height:`${m.crossSize}px`});
  else Object.assign(p.style,{top:`${e.a}px`,height:`${size}px`,left:`${m.crossStart}px`,width:`${m.crossSize}px`});
  p.style.opacity='1'},[]);

 // 直接定位（第一次顯示、版面改變、或使用者偏好減少動態）
 const snap=useCallback(()=>{const m=measure();if(!m)return;tweens.current.forEach(t=>t.kill());tweens.current=[];box.current=m;edges.current={a:m.a,b:m.b};paint()},[measure,paint]);

 // 頁面剛載入時（網址指定的頁面在掛載後才套用）直接定位，不播放動畫
 const mountedAt=useRef(0);
 useLayoutEffect(()=>{const m=measure();if(!m)return;const e=edges.current;const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(!mountedAt.current)mountedAt.current=performance.now();
  if(!e||reduce||box.current?.horizontal!==m.horizontal||performance.now()-mountedAt.current<600){snap();return}
  box.current=m;tweens.current.forEach(t=>t.kill());
  const forward=m.a>e.a;const lead=forward?'b':'a',trail=forward?'a':'b';
  tweens.current=[gsap.to(e,{[lead]:m[lead],duration:0.36,ease:'power3.out',onUpdate:paint,overwrite:false}),gsap.to(e,{[trail]:m[trail],duration:0.55,ease:'power3.inOut',onUpdate:paint,overwrite:false})];
 },[active,items.length,measure,paint,snap]);

 // 版面尺寸改變時直接定位。只訂閱一次：若隨 active 重新訂閱，ResizeObserver 的首次回呼會打斷動畫。
 const snapRef=useRef(snap);useLayoutEffect(()=>{snapRef.current=snap},[snap]);
 useEffect(()=>{const list=listRef.current;if(!list)return;let first=true;const ro=new ResizeObserver(()=>{if(first){first=false;return}snapRef.current()});ro.observe(list);const onResize=()=>snapRef.current();window.addEventListener('resize',onResize);
  return()=>{ro.disconnect();window.removeEventListener('resize',onResize);tweens.current.forEach(t=>t.kill())}},[]);

 return <nav className="rail" aria-label={label}>
  <button className="rail-brand" onClick={onHome} aria-label={homeLabel} title="Market Scope"><TrendingUp size={18} strokeWidth={2.6}/></button>
  <div className="rail-list" ref={listRef}>
   <span className="rail-pill" ref={pillRef} aria-hidden="true"/>
   {items.map(n=><button key={n.id} data-nav={n.id} className={`rail-item ${active===n.id?'active':''}`} onClick={()=>onSelect(n.id)} aria-current={active===n.id?'page':undefined} aria-label={n.label}>
    <n.icon size={19} strokeWidth={2}/>
    <span className="rail-label">{n.label}</span>
    {!!n.badge&&<span className="rail-badge num">{n.badge>99?'99+':n.badge}</span>}
   </button>)}
  </div>
 </nav>
}
