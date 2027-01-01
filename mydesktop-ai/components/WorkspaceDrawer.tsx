import React, {useEffect, useId, useRef, useState} from 'react';
import {navigationArea} from '../services/switcher.mjs';
import {Compass,Archive,FolderGit2,MessageSquare, Activity, BookOpen, Bot, ChevronDown, Sparkles, GripHorizontal, FolderOpen} from 'lucide-react';

export type WorkspaceModule = 'chat'|'discover'|'projects'|'knowledge'|'assets'|'archives'|'models';
export const workspaceItems = (zh:boolean) => [
 {mode:'chat' as const,label:zh?'AI 对话':'Chat',icon:MessageSquare},
 {mode:'knowledge' as const,label:zh?'资料库':'Library',icon:BookOpen},
 {mode:'discover' as const,label:zh?'发现':'Explore',icon:Compass},
 {mode:'projects' as const,label:zh?'我的项目':'My projects',icon:FolderGit2},
 {mode:'assets' as const,label:zh?'Bot / Agent':'Bots & agents',icon:Bot},
 {mode:'archives' as const,label:zh?'压缩归档':'Archives',icon:Archive},
 {mode:'models' as const,label:zh?'模型与额度':'Models & quotas',icon:Activity},
];

export function SlidingDrawer({title,storeKey,zh,kind='ai',defaultOpen=true,children}:{title:string;storeKey:string;zh:boolean;kind?:'ai'|'desktop';defaultOpen?:boolean;children:React.ReactNode}){
 const [open,setOpen]=useState(()=>{try{const saved=localStorage.getItem(storeKey);return saved===null?defaultOpen:saved!=='closed'}catch{return defaultOpen}});
 const id=useId();
 const gesture=useRef<{start:number;pointer:number}|null>(null);
 const clip=useRef<HTMLDivElement>(null);
 const update=(next:boolean)=>{setOpen(next);try{localStorage.setItem(storeKey,next?'open':'closed')}catch{}};
 useEffect(()=>{const el=clip.current;if(el){if(open)el.removeAttribute('inert');else el.setAttribute('inert','');}},[open]);
 return <section className="ath-workspace-drawer" aria-label={title} data-open={open} data-kind={kind}>
  <button className="ath-drawer-title" type="button" aria-expanded={open} aria-controls={id} onClick={()=>update(!open)}>
   <span className="ath-drawer-title-icon">{kind==='ai'?<Sparkles size={18}/>:<FolderOpen size={18}/>}</span>
   <strong>{title}</strong><ChevronDown className="ath-drawer-chevron" size={17}/>
  </button>
  <div id={id} className="ath-drawer-slide" aria-hidden={!open}>
   <div className="ath-drawer-clip" ref={clip}>{children}</div>
  </div>
  <button className="ath-drawer-grip" type="button" title={zh?'上下推拉或点击，展开与收起':'Drag up/down or click to open or close'} aria-label={(open?(zh?'收起 ':'Collapse '):(zh?'展开 ':'Expand '))+title}
   onPointerDown={e=>{gesture.current={start:e.clientY,pointer:e.pointerId};e.currentTarget.setPointerCapture(e.pointerId);}}
   onPointerUp={e=>{const start=gesture.current;gesture.current=null;if(!start)return;const delta=e.clientY-start.start;update(Math.abs(delta)>9?delta>0:!open);}}
   onPointerCancel={()=>{gesture.current=null}}
   onClick={e=>{if(e.detail===0)update(!open);}}><GripHorizontal size={17}/></button>
 </section>;
}

export default function WorkspaceDrawer({zh,active,onSelect,compact=false}:{compact?:boolean;zh:boolean;active:WorkspaceModule|null;onSelect:(mode:WorkspaceModule)=>void}) {
 const all=workspaceItems(zh),area=navigationArea(active);
 const menu=(m:typeof all[number],selected:boolean,alias?:string)=><button type="button" key={m.mode} aria-label={compact?m.label:undefined} title={compact?m.label:undefined} className="ath-drawer-item" aria-current={selected?'page':undefined} data-active={selected} onClick={()=>onSelect(m.mode)}>
  <m.icon size={compact?19:17}/>{!compact&&<span>{alias||m.label}</span>}</button>;
 return <>
  <nav aria-label={zh?'主导航':'Navigation'} className={compact?"rail-nav":"ath-drawer-nav simple-nav"}>{all.slice(0,3).map(m=>menu(m,area===m.mode))}</nav>
  {!compact&&area==='knowledge'&&<nav aria-label={zh?'资料库视图':'Library views'} className="ath-drawer-nav simple-secondary">
   {menu(all[1],active==='knowledge'||active===null,zh?'笔记':'Notes')}
   {all.slice(3,6).map(m=>menu(m,m.mode===active))}
  </nav>}
 </>;
}
