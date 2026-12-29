import React,{useMemo,useState} from 'react';
import {Bot,Check,ChevronDown,File,FileText,Folder,FolderOpen,History,ListChecks,MessageSquare,Plus,Search,SquarePen,X} from 'lucide-react';
import {groupFiles} from '../services/chatThreads.mjs';
import type {Resource} from '../services/dialogResources';
type ShelfThread={id:number;title:string;busy:boolean;empty:boolean};
type Group={key:string;label:string;items:Resource[]};
type Props={pool:Resource[];threads:ShelfThread[];current:number;busy:boolean;loading:boolean;attached:string[];
 onNew:(ids:string[])=>void;onAttach:(ids:string[])=>void;onSwitch:(id:number)=>void;onClose:(id:number)=>void;
 pane:'files'|'threads';setPane:(mode:'files'|'threads')=>void};
export default function ChatShelf(p:Props){
 const [search,setSearch]=useState(''),[selection,setSelection]=useState<string[]>([]);
 const [collapsed,setCollapsed]=useState(new Set<string>());
 const groups:Group[]=useMemo(()=>groupFiles(p.pool,search),[p.pool,search]);
 const ids=selection.filter(id=>p.pool.some(item=>item.id===id));
 const toggle=(id:string)=>setSelection(ids.includes(id)?ids.filter(x=>x!==id):[...ids,id]);
 const files=p.pane==='files';
 const go=(fresh:boolean)=>{if(!ids.length)return;if(fresh)p.onNew(ids);else p.onAttach(ids);setSelection([]);};
 return <section aria-label="对话资料与记录" className="chat-shelf">
  <div className="shelf-controls">
  <div className="shelf-tabs">
   <button aria-pressed={files} onClick={()=>p.setPane('files')}><FolderOpen size={15}/>文件</button>
   <button aria-pressed={!files} onClick={()=>p.setPane('threads')}><History size={15}/>对话 <small>{p.threads.length}</small></button>
  </div>
  {files&&<><label className="shelf-search"><Search size={15}/><input type="search" aria-label="搜索左侧文件" placeholder="搜索文件或内容" value={search} onChange={e=>{setSearch(e.target.value);setCollapsed(new Set());}}/></label>
   {ids.length>0&&<div className="shelf-choices">
    <button disabled={p.busy} onClick={()=>go(false)} title="将选中文件添加到当前对话">加入当前</button>
    <button onClick={()=>go(true)} className="shelf-create"><Plus size={14}/>新建对话 ({ids.length})</button>
    <button onClick={()=>setSelection([])} aria-label="取消文件选择"><X size={14}/></button>
   </div>}
  </>}
  </div>
  {files?<>
   <div className="shelf-list">
    {!groups.length&&<p>{p.loading?'正在读取文件…':search?'没有匹配的文件':'可从知识库添加资料'}</p>}
    {groups.map(g=>{
     const open=!collapsed.has(g.key);
     const name=g.label.replace(/^My Desktop \/ /i,'');
     return <div key={g.key} className="shelf-group">
      <button className="shelf-folder" title={g.label} aria-expanded={open} onClick={()=>{
       const next=new Set(collapsed);if(next.has(g.key))next.delete(g.key);else next.add(g.key);setCollapsed(next);
      }}><ChevronDown size={13}/><Folder size={15}/><span>{name}</span><small>{g.items.length}</small></button>
      {open&&g.items.map(f=>{
       const checked=ids.includes(f.id),attached=p.attached.includes(f.id);
       const Icon=f.id.startsWith('asset:')?Bot:f.id.startsWith('task:')?ListChecks:f.id.startsWith('note:')?FileText:File;
       return <div key={f.id} className="shelf-file" data-on={checked} data-attached={attached}>
        <label title={f.kind+' · '+f.title}>
         <input type="checkbox" aria-label={'选择文件 '+f.title} checked={checked} onChange={()=>toggle(f.id)}/>
         <i>{checked?<Check size={12}/>:<Icon size={15}/>}</i><span>{f.title||'未命名'}</span>
         {attached&&!checked&&<em title="本轮已引用" aria-label="本轮已引用"/>}
        </label>
        <button aria-label={'用「'+f.title+'」新建对话'} title="用此文件新建对话" onClick={()=>p.onNew([f.id])}><SquarePen size={14}/></button>
       </div>;
      })}
     </div>;
    })}
   </div>
   {!ids.length&&<p className="shelf-caption">勾选文件，可加入当前或新建对话</p>}
  </>:<>
   <div className="shelf-list">{p.threads.map(t=><div className="shelf-thread" key={t.id} data-active={t.id===p.current}>
    <button aria-current={t.id===p.current?'page':undefined} title={t.title} onClick={()=>p.onSwitch(t.id)}>
     <MessageSquare size={15}/><span>{t.title}</span>{t.busy&&<em aria-label="处理中"/>}
    </button>
    <button disabled={t.busy} aria-label={'关闭「'+t.title+'」'} title="关闭对话" onClick={()=>{
     if(t.empty||window.confirm('关闭后会清除本对话的草稿和消息，已存笔记会保留。确认关闭？'))p.onClose(t.id);
    }}><X size={14}/></button>
   </div>)}</div>
   <p className="shelf-caption">刷新后对话会清空，重要回答可存为笔记</p>
  </>}
 </section>;
}
