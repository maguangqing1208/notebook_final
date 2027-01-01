import React, {useEffect, useId, useRef, useState} from 'react';
import {areas,navigationArea,subviews} from '../services/switcher.mjs';
import {Network,Calendar,FileText,Compass,Archive,FolderGit2,MessageSquare, Activity, BookOpen, Bot, ChevronDown, Sparkles, GripHorizontal, FolderOpen} from 'lucide-react';

export type WorkspaceModule = 'chat'|'discover'|'projects'|'knowledge'|'assets'|'archives'|'models';
export type Destination=WorkspaceModule|'graph'|'timeline';
export const workspaceItems = (zh:boolean) => [
 {mode:'chat' as const,label:zh?'AI 对话':'Chat',hint:zh?'提问与分析':'Ask & analyze',icon:MessageSquare},
 {mode:'knowledge' as const,label:zh?'知识库':'Knowledge',hint:zh?'笔记与关联':'Write & link',icon:BookOpen},
 {mode:'projects' as const,label:zh?'我的项目':'My projects',hint:zh?'文件与智能体':'Files & agents',icon:FolderGit2},
 {mode:'discover' as const,label:zh?'发现':'Explore',hint:zh?'社区与榜单':'Community',icon:Compass},
 {mode:'assets' as const,label:'Bot / Agent',icon:Bot},
 {mode:'archives' as const,label:zh?'压缩归档':'Archives',icon:Archive},
 {mode:'models' as const,label:zh?'模型与额度':'Models & quotas',icon:Activity},
 {mode:'graph' as const,label:zh?'关系图':'Graph',icon:Network},
 {mode:'timeline' as const,label:zh?'任务进度':'Tasks',icon:Calendar},
];
export function WorkspaceTabs({zh,active,onSelect}:{zh:boolean;active:Destination;onSelect:(mode:Destination)=>void}){
 const area=navigationArea(active);
 if(area!=='knowledge'&&area!=='projects')return null;
 const all=workspaceItems(zh);
 const title=area==='projects'?(zh?'我的项目':'My projects'):(zh?'知识库':'Knowledge');
 return <nav className="category-tabs" aria-label={title}>
  {subviews[area].map((id:Destination)=>{
   const item=all.find(m=>m.mode===id)!;
   const Icon=id==='knowledge'?FileText:item.icon;
   const label=id==='knowledge'?(zh?'笔记与文件':'Notes & files'):id==='projects'?(zh?'项目文件':'Files'):item.label;
   return <button key={id} type="button" aria-current={active===id?'page':undefined} onClick={()=>onSelect(id)}>
    <Icon size={16}/>{label}
   </button>
  })}
 </nav>;
}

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

export default function WorkspaceDrawer({zh,active,onSelect,compact=false}:{compact?:boolean;zh:boolean;active:Destination;onSelect:(mode:WorkspaceModule)=>void}){
 const all=workspaceItems(zh),area=navigationArea(active);
 return <nav aria-label={zh?'主导航':'Navigation'} className={compact?'rail-nav':'ath-drawer-nav simple-nav'}>
  {areas.map((mode:WorkspaceModule)=>{
   const m=all.find(item=>item.mode===mode)!;
   return <button key={mode} type="button" aria-label={m.label} title={compact?m.label:undefined}
    className="ath-drawer-item" aria-current={area===mode?'page':undefined} data-active={area===mode} onClick={()=>onSelect(mode)}>
    <m.icon size={compact?19:17}/>{!compact&&<><span>{m.label}</span><small>{m.hint}</small></>}
   </button>
  })}
 </nav>;
}
