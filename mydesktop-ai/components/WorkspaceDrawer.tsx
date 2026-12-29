import React, {useEffect, useId, useRef, useState} from 'react';
import {FolderGit2,MessageSquare, Activity, BookOpen, Bot, ChevronDown, Sparkles, GripHorizontal, FolderOpen} from 'lucide-react';

export type WorkspaceModule = 'chat'|'projects'|'knowledge'|'assets'|'archives'|'models';
export const workspaceItems = (zh:boolean) => [
 {mode:'chat' as const, label:zh?'AI 对话':'AI Chat', icon:MessageSquare},
 {mode:'projects' as const, label:zh?'项目仓库':'Projects', icon:FolderGit2},
 {mode:'knowledge' as const, label:zh?'个人知识库':'Knowledge base', icon:BookOpen},
 {mode:'assets' as const, label:zh?'Bot / Agent 资产库':'Bot / Agent', icon:Bot},
 {mode:'models' as const, label:zh?'模型与额度':'Models & quotas', icon:Activity},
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

export default function WorkspaceDrawer({zh,active,onSelect}:{zh:boolean;active:WorkspaceModule|null;onSelect:(mode:WorkspaceModule)=>void}) {
 return <SlidingDrawer title={zh?'AI 工作台':'AI Workspace'} storeKey="athelenena-workspace-drawer" zh={zh}>
  <nav className="ath-drawer-nav" aria-label={zh?'AI 功能':'AI tools'}>
   {workspaceItems(zh).map(({mode,label,icon:Icon})=><button key={mode} className="ath-drawer-item" aria-current={(active===mode||(mode==='knowledge'&&(active==='archives')))?'page':undefined} data-active={(active===mode||(mode==='knowledge'&&(active==='archives')))} onClick={()=>onSelect(mode)} type="button"><Icon size={16}/><span>{label}</span></button>)}
  </nav>
 </SlidingDrawer>;
}
