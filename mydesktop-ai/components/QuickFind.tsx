import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Search,CornerDownLeft,LayoutGrid,Link2,X,Network,Tag} from 'lucide-react';
import {quickSearch,quickCommands} from '../services/switcher.mjs';
import {folderLabel,linkedIds} from './KnowledgeLibrary';
import type {Note,Folder,Notebook} from '../types';
import FileKind from './FileKind';
type Command={group:string;quick?:number;title:string;keywords:string;go:()=>void};
type Props={notes:Note[];folders:Folder[];notebooks:Notebook[];close:()=>void;open:(id:string)=>void;commands:Command[];initial?:string};
function searchable(n:Note){
 const t=document.createElement('template');t.innerHTML=n.content||'';
 t.content.querySelectorAll('style,script,button,iframe,svg').forEach(x=>x.remove());
 t.content.querySelectorAll('div,p,br,li').forEach(x=>x.after(' '));
 return [t.content.textContent,...(n.mindMapData?.nodes||[]).map(x=>x.text),...(n.blocks||[]).filter(b=>b.type==='mindmap').flatMap(b=>(b.data?.nodes||[]).map((x:any)=>x.text))].join(' ').replace(/\s+/g,' ').trim();
}
export function QuickFind(p:Props){
 const [q,setQ]=useState(p.initial||''),[cursor,setCursor]=useState(0),ref=useRef<HTMLDialogElement>(null);
 const byFunction=q.startsWith('>');
 const items=useMemo(()=>byFunction?[]:p.notes.slice().sort((a,b)=>b.updatedAt-a.updatedAt).map(n=>({id:n.id,title:n.title||'未命名',path:folderLabel(p.folders,p.notebooks,n.parentId),tags:n.tags||[],text:searchable(n),kind:n.type==='mindmap'?'导图':n.type==='handwriting'?'手写':''})),[p.notes,p.folders,p.notebooks,byFunction]);
 const results=useMemo(()=>quickSearch(items,q.startsWith('>')?'':q),[items,q]);
 const commands:Command[]=quickCommands(p.commands,q);
 const groups=Array.from(new Set(commands.map(c=>c.group)));
 const switchSearch=(val:string)=>{setQ(val);setCursor(0);ref.current?.querySelector('input')?.focus()};
 const matches=q.startsWith('>')?[]:q.trim()?results:results.slice(0,5);
 const list=[...commands.map(c=>({title:c.title,go:c.go})),...matches.map((n:any)=>({title:n.title,go:()=>p.open(n.id)}))];
 const run=(i:number)=>{if(list[i]){p.close();list[i].go();}};
 useEffect(()=>{const el=ref.current!;el.showModal();el.querySelector('input')?.focus();return()=>el.close()},[]);
 useEffect(()=>{ref.current?.querySelector('[data-focus=true]')?.scrollIntoView({block:'nearest'})},[cursor,q]);
 return <dialog className="simple-dialog" ref={ref} aria-label={byFunction?'功能导航':'快速查找'} data-menu={byFunction} onCancel={p.close}
  onClick={e=>{if(e.target===ref.current)p.close()}}><div className="quick-inner">
  <label><Search size={18}/><input value={byFunction?q.slice(1):q} aria-label="查找文件或操作" placeholder={byFunction?'搜索功能，如收藏、智能体、上传…':'搜索笔记、路径、#标签或功能…'} onChange={e=>{setQ((byFunction?'>':'')+e.target.value);setCursor(0)}}
   onKeyDown={e=>{if(e.nativeEvent.isComposing)return;
    if(e.key==='Backspace'&&q==='>'){e.preventDefault();switchSearch('');return;}
    if(e.key==='Enter'){e.preventDefault();run(cursor)}
    if(list.length&&(e.key==='ArrowUp'||e.key==='ArrowDown')){e.preventDefault();setCursor(i=>(i+(e.key==='ArrowDown'?1:-1)+list.length)%list.length)}
   }}/><button type="button" className="find-switch" onClick={()=>switchSearch(byFunction?'':'>')}><LayoutGrid size={15}/>{byFunction?'找资料':'功能导航'}</button><button aria-label="关闭快速查找" onClick={p.close}><X size={17}/></button></label>
  <div className="quick-results">
   {byFunction?groups.map(group=><section key={group} className="feature-group">
     <h4>{group}</h4><div>{commands.filter(c=>c.group===group).map(c=>{
      const i=commands.indexOf(c);
      return <button key={c.title} type="button" data-focus={i===cursor} onPointerMove={()=>setCursor(i)} onClick={()=>run(i)}>{c.title}</button>
     })}</div>
    </section>):<>
     {!!commands.length&&<h4>快捷操作</h4>}
     {commands.map((c,i)=><button key={c.title} onPointerMove={()=>setCursor(i)} data-focus={i===cursor} onClick={()=>run(i)}><LayoutGrid size={15}/>{c.title}<small className="quick-category">{c.group}</small></button>)}
    </>}
   {!!matches.length&&<h4>{q.trim()?'笔记和文件':'最近更新'}</h4>}
   {matches.map((n:any,i:number)=>{
    const pos=n.text.toLowerCase().indexOf(q.trim().toLowerCase());
    return <button key={n.id} onPointerMove={()=>setCursor(i+commands.length)} data-focus={cursor===i+commands.length} onClick={()=>run(i+commands.length)}>
     <FileKind path={n.path+'/'+n.title} kind={n.kind}/><span>{n.title}<small>{q&&pos>=0?n.text.slice(Math.max(0,pos-14),pos+50)+' · ':''}{n.path}</small></span>
    </button>})}
   {!list.length&&<p>没有找到匹配内容</p>}
  </div><footer>↑ ↓ 选择　<CornerDownLeft size={13}/> 打开　 Esc 关闭</footer></div>
 </dialog>;
}
export function NoteLinks({note,notes,open,search,graph}:{note:Note;notes:Note[];open:(id:string)=>void;search:(tag:string)=>void;graph:()=>void}){
 const [visible,setVisible]=useState(false);
 const dialog=useRef<HTMLDialogElement>(null);
 const {out,back}=useMemo(()=>{
  if(!visible)return {out:[],back:[]};
  const links=linkedIds(note,notes);
  return {out:notes.filter(n=>links.has(n.id)),back:notes.filter(n=>n.id!==note.id&&linkedIds(n,notes).has(note.id))};
 },[visible,note,notes]);
 const close=()=>{dialog.current?.close();setVisible(false)};
 return <><button className="note-tool" aria-label="笔记关联" title="双向链接与标签" onClick={()=>{setVisible(true);dialog.current?.showModal()}}><Link2 size={16}/>关联</button>
  <dialog ref={dialog} className="simple-dialog" aria-label="双向链接与标签" onCancel={close} onClick={e=>{if(e.target===dialog.current)close()}}>
   <div className="link-panel"><header><strong>{note.title}</strong><button aria-label="关闭关联" onClick={close}><X size={17}/></button></header>
    <div>{note.tags.map(t=><button key={t} onClick={()=>{close();search('#'+t)}}><Tag size={14}/>{t}</button>)}</div>
    {[{title:'链接到',rows:out},{title:'反向链接',rows:back}].map(g=><section key={g.title}>
     <h4>{g.title} · {g.rows.length}</h4>
     {g.rows.map(n=><button key={n.id} onClick={()=>{close();open(n.id)}}><Link2 size={15}/>{n.title}</button>)}
     {!g.rows.length&&<p>{g.title==='链接到'?'在正文输入 [[笔记标题]]，即可关联已有笔记。':'还没有笔记引用此页。'}</p>}
    </section>)}
    <button onClick={()=>{close();graph()}}><Network size={16}/>打开关系图</button>
   </div>
  </dialog></>;
}
