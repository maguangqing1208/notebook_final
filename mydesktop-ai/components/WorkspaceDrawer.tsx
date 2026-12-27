import React, {useRef, useState} from 'react';
import {Archive, BookOpen, Bot, ChevronDown, LayoutGrid, Sparkles, GripHorizontal} from 'lucide-react';

export type WorkspaceModule = 'home'|'knowledge'|'summary'|'assets'|'archives';
export const workspaceItems = (zh:boolean) => [
 {mode:'knowledge' as const, label:zh?'个人知识库':'Knowledge base', description:zh?'笔记、资料、关联与检索':'Notes, sources, links and search', icon:BookOpen},
 {mode:'summary' as const, label:zh?'魔法总结助手':'Summary assistant', description:zh?'从文件或笔记生成总结':'Summarize files or notes', icon:Sparkles},
 {mode:'assets' as const, label:'Bot / Agent', description:zh?'收藏、版本管理、迁移与分享':'Collect, version, migrate and share', icon:Bot},
 {mode:'archives' as const, label:zh?'压缩资料归档':'Compressed archives', description:zh?'本地上传、压缩存储、导出':'Upload, compress and export', icon:Archive},
];

export default function WorkspaceDrawer({zh,active,onSelect}:{zh:boolean;active:WorkspaceModule|null;onSelect:(mode:WorkspaceModule)=>void}) {
 const [open,setOpen]=useState(()=>{try{return localStorage.getItem('athelenena-workspace-drawer')!=='closed'}catch{return true}});
 const gesture=useRef<{start:number;pointer:number}|null>(null);
 const update=(next:boolean)=>{setOpen(next);try{localStorage.setItem('athelenena-workspace-drawer',next?'open':'closed')}catch{}};
 return <section className="ath-workspace-drawer" aria-label={zh?'AI 工作台':'AI Workspace'} data-open={open}>
   <button className="ath-drawer-title" type="button" aria-expanded={open} aria-controls="ath-drawer-content" onClick={()=>update(!open)}>
    <span className="ath-drawer-title-icon"><Sparkles size={18}/></span>
    <strong>{zh?'AI 工作台':'AI Workspace'}</strong><ChevronDown className="ath-drawer-chevron" size={17}/>
   </button>
   <div id="ath-drawer-content" className="ath-drawer-slide" aria-hidden={!open}>
    <div className="ath-drawer-clip">
     <nav className="ath-drawer-nav" aria-label={zh?'AI 功能':'AI tools'}>
      <button tabIndex={open?0:-1} className="ath-drawer-item" data-active={active==='home'} onClick={()=>onSelect('home')} type="button"><LayoutGrid size={16}/><span>{zh?'工作台概览':'Overview'}</span></button>
      {workspaceItems(zh).map(({mode,label,icon:Icon})=><button key={mode} tabIndex={open?0:-1} className="ath-drawer-item" data-active={active===mode} aria-current={active===mode?'page':undefined} onClick={()=>onSelect(mode)} type="button"><Icon size={16}/><span>{label}</span></button>)}
     </nav>
    </div>
   </div>
   <button className="ath-drawer-grip" type="button" title={zh?'上下推拉或点击，展开与收起 AI 工作台':'Drag up/down or click to open or close'} aria-label={open?(zh?'收起 AI 工作台':'Collapse AI Workspace'):(zh?'展开 AI 工作台':'Expand AI Workspace')}
    onPointerDown={e=>{gesture.current={start:e.clientY,pointer:e.pointerId};e.currentTarget.setPointerCapture(e.pointerId);}}
    onPointerUp={e=>{const start=gesture.current;gesture.current=null;if(!start)return;const delta=e.clientY-start.start;update(Math.abs(delta)>9?delta>0:!open);}}
    onPointerCancel={()=>{gesture.current=null}}
    onClick={e=>{if(e.detail===0)update(!open);}}><GripHorizontal size={17}/></button>
 </section>;
}
