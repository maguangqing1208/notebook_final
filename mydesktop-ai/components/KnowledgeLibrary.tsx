import FileKind from './FileKind';
import React,{useEffect,useMemo,useState} from 'react';
import {Archive,Book,BookOpen,ChevronDown,ChevronRight,FileText,Folder,FolderPlus,Link2,PenLine,Plus,Search,Share2,Tag,Upload,RefreshCw,X} from 'lucide-react';
import type {Folder as NoteFolder,Notebook,Note} from '../types';

export type KnowledgeScope={notebookId:string;folderId:string;includeChildren:boolean;query:string;tag:string;noteType:'all'|Note['type'];sort:'recent'|'title'};
export const DEFAULT_SCOPE:KnowledgeScope={notebookId:'',folderId:'',includeChildren:true,query:'',tag:'',noteType:'all',sort:'recent'};
export const typeLabel={text:'文本笔记',mindmap:'思维导图',handwriting:'手写笔记'};
const icons={text:FileText,mindmap:Share2,handwriting:PenLine};
export function folderTrail(folders:NoteFolder[],id:string):NoteFolder[]{
 const byId=new Map(folders.map(f=>[f.id,f])),seen=new Set<string>(),path:NoteFolder[]=[];
 let current=byId.get(id);while(current&&!seen.has(current.id)){seen.add(current.id);path.unshift(current);current=current.parentId?byId.get(current.parentId):undefined;}return path;
}
export function folderLabel(folders:NoteFolder[],notebooks:Notebook[],id:string){
 const path=folderTrail(folders,id);return [notebooks.find(n=>n.id===path[0]?.notebookId)?.name,...path.map(x=>x.name)].filter(Boolean).join(' / ')||'未分类';
}
export function descendants(folders:NoteFolder[],id:string){
 const found=new Set([id]);let changed=true;while(changed){changed=false;for(const f of folders)if(f.parentId&&found.has(f.parentId)&&!found.has(f.id)){found.add(f.id);changed=true;}}return found;
}
export function noteText(n:Note){
 const doc=new DOMParser().parseFromString(n.content||'','text/html');doc.querySelectorAll('script,style').forEach(x=>x.remove());
 return (doc.body.textContent||'')+' '+(n.mindMapData?.nodes||[]).map(x=>x.text).join(' ');
}
export function knowledgeNotes(notes:Note[],folders:NoteFolder[],s:KnowledgeScope){
 const ids=s.folderId?(s.includeChildren?descendants(folders,s.folderId):new Set([s.folderId])):s.notebookId?new Set(folders.filter(f=>f.notebookId===s.notebookId).map(f=>f.id)):null;
 const query=s.query.trim().toLocaleLowerCase();
 return notes.filter(n=>(!ids||ids.has(n.parentId))&&(!s.tag||n.tags.includes(s.tag))&&(s.noteType==='all'||n.type===s.noteType)&&(!query||(n.title+' '+n.tags.join(' ')+' '+noteText(n)).toLocaleLowerCase().includes(query))).sort((a,b)=>s.sort==='title'?a.title.localeCompare(b.title,'zh-CN'):b.updatedAt-a.updatedAt);
}
function linkedIds(n:Note,notes:Note[]){
 const found=new Set<string>(),doc=new DOMParser().parseFromString(n.content||'','text/html');
 const addTitle=(title:string)=>{const choices=notes.filter(x=>x.id!==n.id&&x.title===title.trim());const nearest=choices.filter(x=>x.parentId===n.parentId);if(nearest.length===1)found.add(nearest[0].id);else if(choices.length===1)found.add(choices[0].id);};
 doc.querySelectorAll('[data-note-title]').forEach(x=>addTitle(x.getAttribute('data-note-title')||''));
 for(const match of (doc.body.textContent||'').matchAll(/\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g))addTitle(match[1]);
 for(const node of [...(n.mindMapData?.nodes||[]),...(n.blocks||[]).filter(b=>b.type==='mindmap').flatMap(b=>b.data?.nodes||[])])if(node.linkedNoteId&&notes.some(x=>x.id===node.linkedNoteId&&x.id!==n.id))found.add(node.linkedNoteId);
 return found;
}
type AssetRef={id:string;name:string;kind:string};
type LinkRef={note_id:string;agent_id:string};
type ArchiveRef={id:string;note_id:string|null;filename:string};
type Props={notes:Note[];folders:NoteFolder[];notebooks:Notebook[];scope:KnowledgeScope;setScope:(s:KnowledgeScope)=>void;visibleNotes:Note[];selectedId:string;onSelect:(id:string)=>void;assets:AssetRef[];links:LinkRef[];archives:ArchiveRef[];onOpenNote:(id:string)=>void;onOpenAsset:(id:string)=>void;onSummarize:(id:string)=>void;onAsk:(id:string)=>void;onCreateNotebook:(name:string)=>string|null;onCreateCategory:(notebookId:string,parentId:string|null,name:string)=>string|null;onUpdateNoteMeta:(id:string,patch:{parentId?:string;tags?:string[]})=>boolean;onCapture:()=>void;onUpload:(file:File)=>void;uploadAccept:string;onExport:()=>void;onRefresh:()=>void;onLink:(noteId:string,agentId:string,remove?:boolean)=>void;busy:boolean;capturePanel?:React.ReactNode;searchPanel?:React.ReactNode};
const palette=['#8f79ce','#75a7a2','#c69c73','#83a0cb','#d0919d','#8ba680'];
export default function KnowledgeLibrary(p:Props){
 const {notes,folders,notebooks,scope,setScope,visibleNotes,selectedId,onSelect}=p;
 const [collapsed,setCollapsed]=useState<Set<string>>(new Set());
 const [creator,setCreator]=useState<'notebook'|'folder'|null>(null),[name,setName]=useState(''),[targetNb,setTargetNb]=useState(''),[createError,setCreateError]=useState('');
 const [moveTo,setMoveTo]=useState(''),[tags,setTags]=useState(''),[agentId,setAgentId]=useState(''),[metaStatus,setMetaStatus]=useState('');
 const chosen=visibleNotes.find(n=>n.id===selectedId);
 const activeNb=notebooks.find(n=>n.id===scope.notebookId);
 const trail=folderTrail(folders,scope.folderId);
 const childFolders=scope.notebookId?folders.filter(f=>f.notebookId===scope.notebookId&&(scope.folderId?f.parentId===scope.folderId:!f.parentId)):[]; 
 const rootFolders=(id:string)=>folders.filter(f=>f.notebookId===id&&!f.parentId);
 const patch=(s:Partial<KnowledgeScope>)=>setScope({...scope,...s});
 const navigate=(nb:string,folder='')=>{setScope({...scope,notebookId:nb,folderId:folder});onSelect('');setCollapsed(prev=>{const next=new Set(prev);next.delete(nb);for(const f of folderTrail(folders,folder))next.delete(f.id);return next;});};
 const toggle=(id:string)=>setCollapsed(prev=>{const next=new Set(prev);if(next.has(id))next.delete(id);else next.add(id);return next;});
 const count=(f:NoteFolder)=>{const ids=descendants(folders,f.id);return notes.filter(n=>ids.has(n.parentId)).length;};
 const notebookCount=(id:string)=>{const ids=new Set(folders.filter(f=>f.notebookId===id).map(f=>f.id));return notes.filter(n=>ids.has(n.parentId)).length;};
 const tagsAll=useMemo(()=>Array.from(new Set(notes.flatMap(n=>n.tags))).sort((a,b)=>a.localeCompare(b,'zh-CN')),[notes]);
 const relations=useMemo(()=>{if(!chosen)return {out:[],back:[]};const out=linkedIds(chosen,notes);return {out:notes.filter(n=>out.has(n.id)),back:notes.filter(n=>n.id!==chosen.id&&linkedIds(n,notes).has(chosen.id))};},[chosen,notes]);
 useEffect(()=>{setMoveTo(chosen?.parentId||'');setTags(chosen?.tags.join(', ')||'');setAgentId('');setMetaStatus('');},[chosen?.id,chosen?.parentId,chosen?.tags.join(', ')]);
 useEffect(()=>{if(selectedId&&!chosen)onSelect('');},[selectedId,chosen?.id]);
 const treeFolder=(f:NoteFolder,depth:number,ancestors:Set<string>):React.ReactNode=>{
  if(ancestors.has(f.id))return null;
  const nextAncestors=new Set([...ancestors,f.id]),children=folders.filter(x=>x.parentId===f.id&&x.notebookId===f.notebookId),open=!collapsed.has(f.id);
  return <div key={f.id}><div className="kb-tree-line" style={{paddingLeft:Math.min(depth,10)*12}}><button type="button" className="kb-tree-toggle" aria-label={(open?'收起 ':'展开 ')+f.name} aria-expanded={children.length?open:undefined} disabled={!children.length} onClick={()=>toggle(f.id)}>{children.length?(open?<ChevronDown size={14}/>:<ChevronRight size={14}/>):<span/>}</button><button type="button" className="kb-tree-select" data-active={scope.folderId===f.id} aria-current={scope.folderId===f.id?'location':undefined} onClick={()=>navigate(f.notebookId,f.id)}><Folder size={15}/><span>{f.name}</span><small>{count(f)}</small></button></div>{open&&children.map(c=>treeFolder(c,depth+1,nextAncestors))}</div>;
 };
 const openCreator=(kind:'notebook'|'folder')=>{setCreator(kind);setName('');setCreateError('');setTargetNb(scope.notebookId||notebooks[0]?.id||'');};
 const submitCreate=(e:React.FormEvent)=>{e.preventDefault();if(!name.trim())return;let id:string|null;if(creator==='notebook'){id=p.onCreateNotebook(name);if(id){navigate(id);setCreator(null);return;}}else{id=p.onCreateCategory(targetNb,scope.notebookId===targetNb?scope.folderId||null:null,name);if(id){navigate(targetNb,id);setCreator(null);return;}}setCreateError('无法保存，请检查分类名称和剩余空间。');};
 const attached=chosen?p.links.filter(l=>l.note_id===chosen.id):[];
 return <div className="kb">
  <header className="kb-header"><div><h1>个人知识库</h1><p>{notebooks.length} 个书柜 · {notes.length} 篇笔记</p></div><div className="kb-actions"><button className="kb-button kb-primary" onClick={p.onCapture}><Plus size={16}/>收集 AI 内容</button><label className="kb-button kb-upload"><Upload size={15}/>本地上传<input aria-label="本地上传知识资料" type="file" accept={p.uploadAccept} disabled={p.busy} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)p.onUpload(file);}}/></label><button className="kb-button" disabled={p.busy} onClick={p.onExport}><Archive size={15}/>导出 ZIP</button><button className="kb-button kb-icon" title="刷新资料" aria-label="刷新资料" onClick={p.onRefresh} disabled={p.busy}><RefreshCw size={16}/></button></div></header>
  {p.capturePanel}
  <div className="kb-layout">
   <aside className="kb-tree"><div className="kb-tree-header"><strong>我的书柜</strong><button className="kb-icon" title="新建书柜" aria-label="新建书柜" onClick={()=>openCreator('notebook')}><Plus size={18}/></button></div>
    <button className="kb-tree-select kb-tree-root" data-active={!scope.notebookId&&!scope.folderId} onClick={()=>navigate('')}><BookOpen size={16}/><span>全部书柜</span><small>{notes.length}</small></button>
    {notebooks.map(nb=><div key={nb.id}><div className="kb-tree-line"><button className="kb-tree-toggle" aria-label={(collapsed.has(nb.id)?'展开 ':'收起 ')+nb.name} aria-expanded={!collapsed.has(nb.id)} onClick={()=>toggle(nb.id)}>{collapsed.has(nb.id)?<ChevronRight size={14}/>:<ChevronDown size={14}/>}</button><button className="kb-tree-select" data-active={scope.notebookId===nb.id&&!scope.folderId} aria-current={scope.notebookId===nb.id&&!scope.folderId?'location':undefined} onClick={()=>navigate(nb.id)}><BookOpen size={15}/><span>{nb.name}</span><small>{notebookCount(nb.id)}</small></button></div>{!collapsed.has(nb.id)&&rootFolders(nb.id).map(f=>treeFolder(f,1,new Set()))}</div>)}
    <button className="kb-tree-add" disabled={!notebooks.length} onClick={()=>openCreator('folder')}><FolderPlus size={15}/>{scope.folderId?'新建子分类':'新建分类'}</button>
    {creator&&<form className="kb-create" onSubmit={submitCreate}><strong>{creator==='notebook'?'新建书柜':scope.folderId?'新建子分类':'新建分类'}</strong>{creator==='folder'&&<><label>所属书柜<select value={targetNb} onChange={e=>setTargetNb(e.target.value)}>{notebooks.map(n=><option key={n.id} value={n.id}>{n.name}</option>)}</select></label><small>保存至 {scope.notebookId===targetNb&&scope.folderId?folderLabel(folders,notebooks,scope.folderId):notebooks.find(n=>n.id===targetNb)?.name||'书柜'}</small></>}<input autoFocus aria-label="分类或书柜名称" placeholder="输入名称" maxLength={100} value={name} onChange={e=>setName(e.target.value)}/>{createError&&<p role="alert">{createError}</p>}<div className="kb-actions"><button className="kb-button kb-primary" type="submit" disabled={!name.trim()||(creator==='folder'&&!targetNb)}>创建</button><button type="button" className="kb-button" onClick={()=>setCreator(null)}>取消</button></div></form>}
   </aside>
   <div className="kb-main">
    <nav className="kb-crumb" aria-label="知识库路径"><button onClick={()=>navigate('')}>全部书柜</button>{activeNb&&<><ChevronRight size={14}/><button onClick={()=>navigate(activeNb.id)}>{activeNb.name}</button></>}{trail.map(f=><React.Fragment key={f.id}><ChevronRight size={14}/><button onClick={()=>navigate(f.notebookId,f.id)}>{f.name}</button></React.Fragment>)}</nav>
    {(!scope.notebookId?notebooks.length>0:childFolders.length>0)&&<section className="kb-shelf-section"><div className="kb-section-title"><h2>{!scope.notebookId?'书柜':scope.folderId?'子分类':'分类'}</h2><span>{scope.notebookId?childFolders.length:notebooks.length}</span></div><div className="kb-shelf-items">{!scope.notebookId?notebooks.map(nb=><button className="kb-shelf" key={nb.id} onClick={()=>navigate(nb.id)}><BookOpen size={26}/><strong>{nb.name}</strong><span>{rootFolders(nb.id).length} 个分类 · {notebookCount(nb.id)} 篇笔记</span><ChevronRight className="kb-shelf-arrow" size={16}/></button>):childFolders.map(f=><button className="kb-shelf" key={f.id} onClick={()=>navigate(f.notebookId,f.id)}><Folder size={26}/><strong>{f.name}</strong><span>{folders.filter(c=>c.parentId===f.id).length} 个子分类 · {count(f)} 篇笔记</span><ChevronRight className="kb-shelf-arrow" size={16}/></button>)}</div></section>}
    <section className="kb-note-section"><div className="kb-section-title"><h2>笔记</h2><span>{visibleNotes.length} 篇</span></div>
     <div className="kb-filters"><label className="kb-search"><Search size={16}/><input aria-label="搜索知识库" placeholder="搜索标题、正文、标签…" value={scope.query} onChange={e=>patch({query:e.target.value})}/>{scope.query&&<button aria-label="清除搜索" onClick={()=>patch({query:''})}><X size={14}/></button>}</label><select aria-label="标签筛选" value={scope.tag} onChange={e=>patch({tag:e.target.value})}><option value="">全部标签</option>{tagsAll.map(t=><option key={t} value={t}>{t}</option>)}</select><select aria-label="笔记类型" value={scope.noteType} onChange={e=>patch({noteType:e.target.value as KnowledgeScope['noteType']})}><option value="all">全部类型</option>{Object.entries(typeLabel).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><select aria-label="排序" value={scope.sort} onChange={e=>patch({sort:e.target.value as KnowledgeScope['sort']})}><option value="recent">最近更新</option><option value="title">按名称</option></select></div>
     <div className="kb-filter-line">{scope.folderId&&<label><input type="checkbox" checked={scope.includeChildren} onChange={e=>patch({includeChildren:e.target.checked})}/>包含所有子分类</label>}{(scope.query||scope.tag||scope.noteType!=='all')&&<button onClick={()=>patch({query:'',tag:'',noteType:'all'})}>清除筛选</button>}</div>
     {visibleNotes.length?<div className="kb-books">{visibleNotes.map(n=>{const color=palette[Array.from(n.id).reduce((a,x)=>a+x.charCodeAt(0),0)%palette.length];return <button key={n.id} className="kb-book" data-selected={selectedId===n.id} aria-pressed={selectedId===n.id} onClick={()=>onSelect(n.id)} style={{'--book-spine':color} as React.CSSProperties}><span className="kb-book-type"><FileKind label path={folderLabel(folders,notebooks,n.parentId)+'/'+n.title} kind={n.type==='handwriting'?'手写':n.type==='mindmap'?'导图':''}/></span><strong>{n.title}</strong><span className="kb-book-excerpt">{noteText(n).trim().slice(0,130)||'暂无文本预览'}</span><span className="kb-book-path">{folderLabel(folders,notebooks,n.parentId)}</span><span className="kb-book-tags">{n.tags.slice(0,3).map(t=><span key={t}>#{t}</span>)}</span><small>{new Date(n.updatedAt).toLocaleDateString('zh-CN')}</small></button>})}</div>:<div className="kb-empty"><Book size={28}/><strong>此范围没有笔记</strong><p>{scope.query||scope.tag||scope.noteType!=='all'?'试试清除筛选条件。':'在这里上传资料或收集 AI 内容，建立自己的知识库。'}</p></div>}
    </section>
    {chosen&&<section className="kb-detail" aria-label="选中笔记详情"><header><div><span className="kb-book-type"><FileKind label path={folderLabel(folders,notebooks,chosen.parentId)+'/'+chosen.title} kind={chosen.type==='handwriting'?'手写':chosen.type==='mindmap'?'导图':''}/></span><h2>{chosen.title}</h2><p>{folderLabel(folders,notebooks,chosen.parentId)}</p></div><div className="kb-actions"><button className="kb-button" onClick={()=>p.onAsk(chosen.id)}>就此提问</button><button className="kb-button" onClick={()=>p.onSummarize(chosen.id)}>总结此笔记</button><button className="kb-button kb-primary" onClick={()=>p.onOpenNote(chosen.id)}>打开原笔记</button></div></header><div className="kb-note-preview">{noteText(chosen).trim().slice(0,900)||'打开原笔记查看完整内容。'}</div>
      <div className="kb-meta"><label>移动到分类<select value={moveTo} onChange={e=>setMoveTo(e.target.value)}>{folders.map(f=><option key={f.id} value={f.id}>{folderLabel(folders,notebooks,f.id)}</option>)}</select></label><label><Tag size={14}/> 标签（逗号分隔）<input value={tags} onChange={e=>setTags(e.target.value)} placeholder="例如：研究, 待阅读"/></label><button className="kb-button" onClick={()=>{if(p.onUpdateNoteMeta(chosen.id,{parentId:moveTo,tags:tags.split(/[,，]/).map(x=>x.trim()).filter(Boolean)})){setMetaStatus('已保存');const f=folders.find(x=>x.id===moveTo);if(moveTo!==chosen.parentId&&f){setScope({...scope,notebookId:f.notebookId,folderId:f.id,query:'',tag:'',noteType:'all'});onSelect(chosen.id);}}else setMetaStatus('保存失败，请检查剩余空间。');}}>保存分类与标签</button></div>{metaStatus&&<p role="status" className="kb-meta-status">{metaStatus}</p>}
      <div className="kb-relations"><div><h3><Link2 size={15}/>相关笔记 · 正向链接</h3>{relations.out.length?relations.out.map(n=><button key={n.id} onClick={()=>p.onOpenNote(n.id)}>{n.title}</button>):<p>暂无笔记链接</p>}</div><div><h3><Link2 size={15}/>反向链接</h3>{relations.back.length?relations.back.map(n=><button key={n.id} onClick={()=>p.onOpenNote(n.id)}>{n.title}</button>):<p>暂无引用这篇笔记的内容</p>}</div></div>
      <details className="kb-optional"><summary>关联 Bot / Agent（{attached.length}）</summary><p>将这篇笔记标记为某个 Bot 或 Agent 的参考资料，仅保存关联关系，不自动发送内容、训练或运行智能体。</p>{attached.map(l=><div className="kb-link-row" key={l.agent_id}><button className="asset-linked-name" onClick={()=>p.onOpenAsset(l.agent_id)}>{p.assets.find(a=>a.id===l.agent_id)?.name||'Agent'}</button><button className="kb-button" disabled={p.busy} onClick={()=>p.onLink(chosen.id,l.agent_id,true)}>移除关联</button></div>)}<div className="kb-actions"><select aria-label="选择关联 Bot 或 Agent" value={agentId} onChange={e=>setAgentId(e.target.value)}><option value="">选择 Bot / Agent</option>{p.assets.filter(a=>!attached.some(l=>l.agent_id===a.id)).map(a=><option key={a.id} value={a.id}>{a.name} · {a.kind}</option>)}</select><button className="kb-button" disabled={!agentId||p.busy||attached.some(l=>l.agent_id===agentId)} onClick={()=>{p.onLink(chosen.id,agentId);setAgentId('');}}>建立关联</button></div></details>
      {p.archives.some(a=>a.note_id===chosen.id)&&<div className="kb-attachments"><h3>关联压缩资料</h3>{p.archives.filter(a=>a.note_id===chosen.id).map(a=><p key={a.id}><Archive size={14}/>{a.filename}</p>)}</div>}
    </section>}
    {p.searchPanel}
   </div>
  </div>
 </div>;
}
