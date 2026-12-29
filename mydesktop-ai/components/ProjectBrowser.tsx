import React,{useEffect,useMemo,useRef,useState} from 'react';
import {ChevronRight,Copy,Download,Eye,Folder as FolderIcon,FolderPlus,GitBranch,Globe,Lock,Plus,Upload,X} from 'lucide-react';
import type {Folder,Notebook,Note} from '../types';
import {folderTrail,folderLabel} from './KnowledgeLibrary';
import {latest,type Asset} from './AssetCatalog';
import FileKind from './FileKind';
import {apiGet,apiPost} from '../services/apiClient';
import {fileKind,projectFolders} from '../services/projectFiles.mjs';
import {checkProject} from '../services/publicProject.mjs';
import {readLocalImport} from '../services/localImport';
import {resources} from '../services/dialogResources';
import './ProjectBrowser.css';

type Props={notes:Note[];folders:Folder[];notebooks:Notebook[];onCreate:(book:string,name:string)=>string;
 onFolder:(book:string,parent:string|null,name:string)=>string|null;onAsk:(ids:string[])=>void;onOpen:(id:string)=>void;onAsset:(id:string)=>void;
 onAdd:(x:{title:string;body:string;folderId:string;source_url:string})=>string|false};
type Row={id:string;path:string;text:string;kind:string;folder?:string;metadata?:boolean};
type Summary={id:string;name:string;updated:number;folder?:string};
type Snapshot=Summary&{files:Row[]};
const demo=()=>!!document.querySelector('[data-project-sync]');
async function request(data:Record<string,unknown>):Promise<any>{
 if(!demo())return apiPost('/api/registry/projects',data,true);
 const r=await fetch('/project-files/repos',{method:'POST',headers:{'Content-Type':'application/json','X-Athelenena-Files':'1'},cache:'no-store',redirect:'error',body:JSON.stringify(data)});
 const out=await r.json();if(!r.ok)throw Error(out.error||'暂时无法读取公开项目');return out;
}
function Pop({title,close,children}:{title:string;close:()=>void;children:React.ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const el=ref.current!;el.showModal();return()=>el.close();},[]);
 return <dialog ref={ref} onCancel={close} className="repo-pop" aria-label={title}><header><h2>{title}</h2><button aria-label="关闭" onClick={close}><X size={17}/></button></header>{children}</dialog>;
}
const shareUrl=(id:string)=>location.origin+location.pathname+'#project='+encodeURIComponent(id);
function download(f:Row){
 const a=document.createElement('a'),url=URL.createObjectURL(new Blob([f.text],{type:'text/plain;charset=utf-8'}));
 a.href=url;a.download=f.path.split('/').pop()||'file.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
const format=(e:unknown)=>e instanceof Error?e.message:'请检查文件或连接后重试。';
export default function ProjectBrowser(p:Props){
 const {folders,notebooks,notes}=p;
 const roots=folders.filter(f=>!f.parentId);
 const [dir,setDir]=useState(roots[0]?.id||''),trail=folderTrail(folders,dir),root=trail[0],current=trail[trail.length-1];
 const [modal,setModal]=useState(''),[name,setName]=useState(''),[body,setBody]=useState(''),[book,setBook]=useState(notebooks[0]?.id||'');
 const [repoList,setRepoList]=useState<Summary[]>([]),[publicView,setPublicView]=useState(location.hash.startsWith('#project='));
 const [opened,setOpened]=useState<Snapshot|null>(null),[show,setShow]=useState<Row|null>(null);
 const preview=useRef<HTMLElement>(null);
 useEffect(()=>{if(show)preview.current?.scrollIntoView({block:'nearest'});},[show]);
 const [picked,setPicked]=useState<string[]>([]),[review,setReview]=useState<Row[]>([]);
 const [assets,setAssets]=useState<Asset[]>([]),[archives,setArchives]=useState<any[]>([]);
 const [busy,setBusy]=useState(false),[known,setKnown]=useState(false),[message,setMessage]=useState('');
 const [error,setError]=useState(''),[filter,setFilter]=useState('');
 const run=async(fn:()=>Promise<void>)=>{setError('');setMessage('');setBusy(true);try{await fn();}catch(e){setError(format(e));}finally{setBusy(false);}};
 const refresh=async()=>{
  setKnown(false);
  const all=new Map<string,Summary>();
  for(let offset=0;;offset+=200){
   const r=await request({action:'list',offset});
   for(const row of r.projects)all.set(row.id,row);
   if(!r.partial||!r.projects.length)break;
  }
  setRepoList([...all.values()]);setKnown(true);
 };
 const read=async(id:string)=>{setShow(null);setOpened(null);setPublicView(true);const r=await request({action:'read',id});setOpened({...r,files:r.files.map((x:Row,i:number)=>({...x,id:String(i)}))});};
 useEffect(()=>{
  let ok=true;
  const target=location.hash.startsWith('#project=')?location.hash.slice(9):'';
  const load=async()=>{
   try{const results=await Promise.all([apiGet<{assets:Asset[]}>('/api/registry/assets',true),apiGet<{archives:any[]}>('/api/registry/archives',true)]);
    if(ok){setAssets(results[0].assets);setArchives(results[1].archives);}
   }catch{if(ok)setError('部分资产或归档暂时无法读取。');}
  };
  void load();void run(async()=>{await refresh();if(ok&&target)await read(target);});
  if(target)queueMicrotask(()=>{if(ok)history.replaceState(null,'',location.pathname+location.search)});
  return()=>{ok=false};
 },[]);
 const items:Row[]=useMemo(()=>{
  if(!root)return [];
  const list:Row[]=[];
  const pathFor=(folder:string)=>{
   const chain=folderTrail(folders,folder);
   return chain[0]?.id===root.id?chain.slice(1).map(f=>f.name):null;
  };
  const entries=resources(notes.filter(n=>pathFor(n.parentId)),[],folders,notebooks,{assets:[],archives:[],error:''});
  const refs=new Map(notes.map(n=>[n.id,n.parentId]));
  for(const item of entries){
   const folder=refs.get(item.id.slice(5))!,path=[...pathFor(folder)!,item.title].join('/');
   list.push({...item,folder,path,kind:fileKind(root.name+'/'+path,item.kind)});
  }
  for(const asset of assets){
   const folder=asset.folder_id||'',parts=pathFor(folder),manifest=latest(asset);
   if(!parts||!manifest)continue;
   const {schema,name,kind,version,description,instructions,model,tools,tags,collection,source_platform}=manifest;
   list.push({id:'asset:'+asset.id,folder,path:[...parts,name+'.'+kind+'.json'].join('/'),kind:fileKind('',kind),
    text:JSON.stringify({schema,name,kind,version,description,instructions,model,tools,tags,collection,source_platform},null,2)});
  }
  for(const a of archives){
   const folder=a.folder_id||'',parts=pathFor(folder);if(!parts)continue;
   list.push({id:'archive:'+a.id,folder,path:[...parts,a.filename].join('/'),kind:'归档',metadata:true,text:'压缩归档 · '+a.original_bytes+' 字节。可在个人知识库还原或加入对话。'});
  }
  return list;
 },[notes,folders,notebooks,root,assets,archives]);
 const live=root&&repoList.find(r=>r.folder===root.id);
 const goto=(id:string)=>{setDir(id);setShow(null);setFilter('');setMessage('');setError('');};
 const tab=(other:boolean)=>{setPublicView(other);setOpened(null);setShow(null);setFilter('');void run(refresh);};
 const add=(type:string)=>{setError('');setName('');setBody('');setModal(type);};
 const mine=!publicView;
 const listing=mine?items:opened?.files||[];
 const q=filter.trim().toLowerCase();
 const visible=listing.filter(f=>q?f.path.toLowerCase().includes(q):!mine||f.folder===dir);
 const subdirs=mine&&!q&&dir?folders.filter(f=>f.parentId===dir):[];
 const selected=review.filter(f=>picked.includes(f.id));
 const create=()=>{
  setError('');
  if(!name.trim()||/[\\/\x00-\x1f]/.test(name)||['.','..'].includes(name.trim())){setError('请填写有效名称。');return;}
  if(modal==='新建仓库'||modal==='新建文件夹'){
   const id=modal==='新建仓库'?p.onCreate(book,name):p.onFolder(root.notebookId,dir,name);
   if(!id){setError('请检查同名目录或剩余空间。');return;}goto(id);
  }else{
   if(!body.trim()||body.length>180000){setError('请输入不超过 18 万字符的文本。');return;}
   const id=p.onAdd({title:name,body,source_url:'',folderId:dir});
   if(!id){setError('未保存，请检查空间。');return;}setMessage('已添加到当前目录。');setFilter('');setShow(null);
  }
  setModal('');
 };
 const publish=()=>void run(async()=>{
  const payload={action:'publish',consent:true,name:root.name,folder:root.id,files:selected.map(({kind,path,text})=>({kind,path,text}))};
  checkProject(payload);
  await request(payload);setModal('');await refresh();setMessage('已发布所选文件。后续更改需再次发布。');
 });
 const copy=async(id:string)=>{const url=shareUrl(id);try{await navigator.clipboard.writeText(url);setMessage('已复制项目链接。');}catch{window.prompt('项目链接',url);}};
 return <section className="ath-repos" aria-label="项目仓库">
  <header className="repo-head"><h1><GitBranch size={22}/>项目仓库</h1><button className="primary" onClick={()=>add('新建仓库')}><Plus size={16}/>新建仓库</button></header>
  <div className="repo-tabs"><button aria-pressed={mine} onClick={()=>tab(false)}>我的文件</button><button aria-pressed={publicView} onClick={()=>tab(true)}>平台公开</button>
   <button onClick={()=>void run(refresh)} disabled={busy}>刷新</button></div>
  {message&&<p role="status">{message}</p>}{error&&!modal&&<p role="alert">{error}</p>}
  {!mine&&!opened?<div className="repo-box">
   {demo()&&<p>当前测试站仅所有者可访问。公开版本仅对有访问权且已登录的成员可见。</p>}
   {!busy&&known&&!repoList.length&&<p>还没有公开项目。</p>}
   {repoList.map(r=><div className="repo-entry" key={r.id}><button onClick={()=>void run(()=>read(r.id))}><Globe size={16}/>{r.name}</button><small>{new Date(r.updated).toLocaleDateString()}</small>
    {r.folder&&<button onClick={()=>{if(confirm('撤回这个公开版本？原文件会保留。'))void run(async()=>{await request({action:'private',id:r.id});await refresh();})}}>撤回</button>}</div>)}
  </div>:<>
  <div className="repo-tools">
   {mine?<select aria-label="切换仓库" value={root?.id||''} onChange={e=>goto(e.target.value)}>{roots.map(f=><option key={f.id} value={f.id}>{folderLabel(folders,notebooks,f.id)}</option>)}</select>:
    <button onClick={()=>{setOpened(null);setShow(null);setFilter('')}}>全部公开项目</button>}
   {(!mine||live)?<span className="repo-state"><Globe size={13}/>已发布快照</span>:<span className="repo-state"><Lock size={13}/>{known?'私有':'未确认状态'}</span>}
   {(opened||live)&&<button onClick={()=>copy((opened||live)!.id)}><Copy size={14}/>复制链接</button>}
   {mine&&root&&<><button disabled={!known||busy||!items.length} onClick={()=>{setReview(items);setPicked([]);add('选择公开文件')}}><Eye size={15}/>{live?'更新公开版本':'发布项目'}</button>
    {live&&<button onClick={()=>add('转为私有')}><Lock size={14}/>转为私有</button>}</>}
  </div>
  {mine&&!!root&&<div className="repo-tools path">
   {trail.map(f=><React.Fragment key={f.id}><button onClick={()=>goto(f.id)}>{f.name}</button><ChevronRight size={13}/></React.Fragment>)}
   <button onClick={()=>add('新建文件夹')}><FolderPlus size={15}/>新建文件夹</button>
   <button onClick={()=>add('新建文件')}><Plus size={14}/>新建文件</button>
   <label><Upload size={14}/>上传文件<input aria-label="上传到当前文件夹" type="file" disabled={busy} onChange={e=>{
    const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(!file)return;
    void run(async()=>{let text:string;if(/\.(txt|md|markdown|csv|tsv|log|rst|[cm]?jsx?|tsx?|py|ya?ml|json|toml|rs|go|sql|java|cpp|h|c|r|rb|sh|html|css|xml|vue|ipynb)$/i.test(file.name)){
     if(file.size>800000)throw Error('文本文件过大。');text=await file.text();
    }else text=await readLocalImport(file);
    add('上传文件');setName(file.name);setBody(text);
    });
   }}/></label>
  </div>}
  {opened&&<h2>{opened.name}</h2>}
  <div className="repo-box">
   <div className="repo-tools"><input type="search" placeholder="在此仓库搜索文件" aria-label="在此仓库搜索文件" value={filter} onChange={e=>setFilter(e.target.value)}/><small>{visible.length} 份文件</small></div>
   {subdirs.map(f=><div className="repo-entry" key={f.id}>
    <button onClick={()=>goto(f.id)}><FolderIcon size={17}/>{f.name}</button>
    {projectFolders.includes(f.name)&&<FileKind path={f.name+'/item'} label/>}
   </div>)}
   {visible.map(f=><div className="repo-entry" key={f.id}>
    <button aria-expanded={f.id===show?.id} onClick={()=>setShow(show?.id===f.id?null:f)}><FileKind path={f.path} kind={f.kind}/>{mine&&!q?f.path.split('/').pop():f.path}</button>
    <small>{f.kind}</small>{mine&&<button onClick={()=>p.onAsk([f.id])}>问 AI</button>}
   </div>)}
   {!visible.length&&!subdirs.length&&<p>{q?'没有匹配文件。':'此目录为空，可以新建或上传文件。'}</p>}
  </div>
  {show&&<article ref={preview} className="repo-box"><div className="repo-tools"><FileKind label path={show.path} kind={show.kind}/><strong>{show.path}</strong>
   {mine&&show.id.startsWith('note:')&&<button onClick={()=>p.onOpen(show.id.slice(5))}>打开编辑器</button>}
   {mine&&show.id.startsWith('asset:')&&<button onClick={()=>p.onAsset(show.id.slice(6))}>打开资产</button>}
   {!show.metadata&&<button onClick={()=>download(show)}><Download size={14}/>下载</button>}
   <button aria-label="关闭文件预览" onClick={()=>setShow(null)}><X size={15}/></button>
  </div><pre>{show.text}</pre></article>}
  </>}
  {modal&&<Pop title={modal} close={()=>{setModal('');setError('')}}>
   {modal==='选择公开文件'?<>
    <p>仅发布本次勾选的文本快照，登录平台且有访问权限的成员可查看和下载。请先展开检查内容。更新会替换先前公开的版本。</p>
    {demo()&&<p>私有 Demo 目前仅你可访问，站点权限保持不变。</p>}
    <div className="repo-review">{review.map(f=><div key={f.id}>
     <label><input type="checkbox" disabled={f.metadata||busy} checked={picked.includes(f.id)} onChange={e=>setPicked(e.target.checked?[...picked,f.id]:picked.filter(x=>x!==f.id))}/><FileKind path={f.path} kind={f.kind}/>{f.path}{f.metadata?'（无法公开正文）':''}</label>
     <details><summary>查看内容</summary><pre>{f.text}</pre></details></div>)}</div>
    <button disabled={busy||!selected.length} className="primary" onClick={publish}>确认公开 {selected.length} 份文件</button>
   </>:modal==='转为私有'?<>
    <p>将撤回平台上的公开版本，旧链接失效。原文件保留，其他成员已下载的副本无法收回。</p>
    <button disabled={busy} className="primary" onClick={()=>live&&void run(async()=>{await request({action:'private',id:live.id});setModal('');await refresh();setMessage('已转为私有。')})}>确认转为私有</button>
   </>:<>
    {modal==='新建仓库'&&<><p>在现有书柜中创建私有文件夹，包含 agents、bots、skills、src 和 docs。</p>
     <select aria-label="选择书柜" value={book} onChange={e=>setBook(e.target.value)}>{notebooks.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></>}
    <input aria-label="名称" placeholder={modal==='新建仓库'?'项目名称':'名称'} value={name} maxLength={100} onChange={e=>setName(e.target.value)}/>
    {['上传文件','新建文件'].includes(modal)&&<><FileKind path={trail.map(f=>f.name).join('/')+'/'+name} label/><textarea aria-label="文件正文" rows={10} value={body} placeholder="文件正文" onChange={e=>setBody(e.target.value)}/></>}
    <button className="primary" disabled={busy||!name.trim()} onClick={()=>{if(modal==='新建仓库')setPublicView(false);setOpened(null);create()}}>保存</button>
   </>}
   {error&&<p role="alert">{error}</p>}
  </Pop>}
 </section>;
}
