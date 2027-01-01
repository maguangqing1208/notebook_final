import {discoveryGroups} from '../services/switcher.mjs';
import {createPortal} from 'react-dom';
import {Compass,RefreshCw,FolderGit2} from 'lucide-react';
import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Star,Bookmark,Search,Users,GitFork,Trophy,ChevronRight,Copy,Download,Eye,Folder as FolderIcon,FolderPlus,GitBranch,Globe,Lock,Plus,Upload,X} from 'lucide-react';
import type {Folder,Notebook,Note} from '../types';
import {folderTrail,folderLabel} from './KnowledgeLibrary';
import {latest,type Asset} from './AssetCatalog';
import FileKind from './FileKind';
import {apiGet,apiPost} from '../services/apiClient';
import {fileKind,projectFolders,forkTree} from '../services/projectFiles.mjs';
import {checkProject,groupCreators,searchDirectory,projectKinds} from '../services/publicProject.mjs';
import {readLocalImport} from '../services/localImport';
import {resources} from '../services/dialogResources';
import './ProjectBrowser.css';

type Props={panel?:{section:string}|null;onPanelUsed:()=>void;explore:boolean;dock:HTMLElement|null;onBrowse:(other:boolean)=>void;notes:Note[];folders:Folder[];notebooks:Notebook[];onCreate:(book:string,name:string)=>string;
 onImport:(batch:{id:string;notes:Note[];folders:Folder[]},commit:boolean)=>void;
 onFolder:(book:string,parent:string|null,name:string)=>string|null;onAsk:(ids:string[])=>void;onOpen:(id:string)=>void;onAsset:(id:string)=>void;
 onAdd:(x:{title:string;body:string;folderId:string;source_url:string})=>string|false};
type Row={id:string;path:string;text:string;kind:string;folder?:string;metadata?:boolean};
type Summary={id:string;name:string;updated:number;folder?:string;author:string;handle:string;sample?:boolean;entries:{path:string;kind:string}[];stars:number;bookmarks:number;starred:boolean;bookmarked:boolean};
type Backup={id:string;name:string;created:number};
type Target={id:string;name:string;restore?:boolean;updated?:number};
type Creator={handle:string;author:string;sample:boolean;count:number;stars:number;bookmarks:number};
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
 const [repoList,setRepoList]=useState<Summary[]>([]);
 const publicView=p.explore,setPublicView=p.onBrowse;
 const [copies,setCopies]=useState<Backup[]>([]),[targetRepo,setTarget]=useState<Target|null>(null);
 const [query,setQuery]=useState(''),[section,setSection]=useState('all'),[type,setType]=useState(''),[alias,setAlias]=useState('');
 const latestImport=useRef(p.onImport);latestImport.current=p.onImport;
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
  for(let offset=0;;offset+=50){
   const r=await request({action:'list',offset});
   if(offset===0)setCopies(r.copies||[]);
   for(const row of r.projects)all.set(row.id,row);
   if(!r.partial||!r.projects.length)break;
  }
  setRepoList([...all.values()]);setKnown(true);
  setOpened(last=>last&&all.get(last.id)?.updated===last.updated?last:null);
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
   list.push({id:'archive:'+a.id,folder,path:[...parts,a.filename].join('/'),kind:'归档',metadata:true,text:'压缩归档 · '+a.original_bytes+' 字节。可在知识库还原或加入对话。'});
  }
  return list;
 },[notes,folders,notebooks,root,assets,archives]);
 const live=root&&repoList.find(r=>r.folder===root.id);
 const goto=(id:string)=>{setDir(id);setShow(null);setFilter('');setMessage('');setError('');};
 useEffect(()=>{setShow(null);setOpened(null);setFilter('');if(!publicView){setSection('all');setQuery('');setType('');}},[publicView]);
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
  if(modal==='新建项目'||modal==='新建文件夹'){
   const id=modal==='新建项目'?p.onCreate(book,name):p.onFolder(root.notebookId,dir,name);
   if(!id){setError('请检查同名目录或剩余空间。');return;}goto(id);
  }else{
   if(!body.trim()||body.length>180000){setError('请输入不超过 18 万字符的文本。');return;}
   const id=p.onAdd({title:name,body,source_url:'',folderId:dir});
   if(!id){setError('未保存，请检查空间。');return;}setMessage('已添加到当前目录。');setFilter('');setShow(null);
  }
  setModal('');
 };
 const publish=()=>void run(async()=>{
  const payload={action:'publish',consent:true,alias,name:root.name,folder:root.id,files:selected.map(({kind,path,text})=>({kind,path,text}))};
  checkProject(payload);
  await request(payload);setModal('');await refresh();setMessage('已发布所选文件。后续更改需再次发布。');
 });
 const copy=async(id:string)=>{const url=shareUrl(id);try{await navigator.clipboard.writeText(url);setMessage('已复制项目链接。');}catch{window.prompt('项目链接',url);}};
 const profile=(handle:string)=>{setSection('all');setQuery('@'+handle.slice(0,8));setOpened(null);setShow(null);setFilter('');};
 const mark=(r:Summary,kind:'star'|'bookmark')=>void run(async()=>{
  const value=!(kind==='star'?r.starred:r.bookmarked);
  await request({action:'mark',id:r.id,kind,value});await refresh();
 });
 const suggestName=(source:string,bookId:string)=>{
  const base=source.replace(/[\\/]/g,'-').trim().slice(0,100)||'项目副本';
  const taken=new Set(roots.filter(f=>f.notebookId===bookId).map(f=>f.name.trim().toLowerCase()));
  let n=base,i=2;while(taken.has(n.toLowerCase()))n=base+' ('+(i++)+')';return n;
 };
 const startCopy=(r:Target)=>{
  setError('');setTarget(r);setName(suggestName(r.name,book));setModal(r.restore?'从账户副本恢复':'复制到我的项目');
 };
 const fork=()=>void run(async()=>{
  const r=targetRepo!;
  const src=await request({action:r.restore?'restore':'read',id:r.id});
  if(!r.restore&&src.updated!==r.updated)throw Error('原项目版本已变更，请刷新后重新选择。');
  const clean=checkProject({consent:true,folder:'copy',name:src.name,files:src.files});
  const batch=forkTree(clean,book,name,()=>crypto.randomUUID(),Date.now());
  latestImport.current(batch,false);
  if(demo()&&!r.restore)await request({action:'fork',id:r.id,updated:r.updated,name:name.trim(),receipt:batch.id});
  latestImport.current(batch,true);setModal('');setOpened(null);setPublicView(false);goto(batch.id);
  setMessage('已保存为私有项目 · '+batch.notes.length+' 份文件。原项目更新或撤回不影响此副本。');
  await refresh();
 });
 const actions=(r:Summary)=><div className="community-actions">
  <button disabled={busy} className="star" aria-pressed={!!r.starred} aria-label={(r.starred?'取消点星 ':'点星 ')+r.name} title={r.starred?'取消点星':'点星'} onClick={()=>mark(r,'star')}><Star size={15} fill={r.starred?'currentColor':'none'}/>{r.stars}</button>
  <button disabled={busy} className="bookmark" aria-pressed={!!r.bookmarked} aria-label={(r.bookmarked?'取消收藏 ':'收藏 ')+r.name} title={r.bookmarked?'取消收藏':'收藏'} onClick={()=>mark(r,'bookmark')}><Bookmark size={15} fill={r.bookmarked?'currentColor':'none'}/>{r.bookmarks}</button>
  <button disabled={busy} aria-label={'复制到我的项目 '+r.name} onClick={()=>startCopy(r)}><GitFork size={15}/>复制项目</button>
 </div>;
 const ranking=section==='starTop'||section==='saveTop';
 const rows:Summary[]=searchDirectory(repoList,query,section,section==='starTop'?'stars':section==='saveTop'?'bookmarks':'recent',type);
 const creators:Creator[]=section==='users'?groupCreators(repoList,query,type):[];
 const currentPublic=opened&&repoList.find(r=>r.id===opened.id);
 const filters=discoveryGroups.flatMap(group=>group.items);
 const chooseSection=(key:string)=>{
   setOpened(null);setShow(null);setSection(key);setFilter('');setError('');setMessage('');
 };
 useEffect(()=>{
  if(!publicView||!p.panel)return;
  chooseSection(p.panel.section);setQuery('');setType('');p.onPanelUsed();
 },[publicView,p.panel]);
 const categoryList=projectKinds.filter(x=>repoList.some(r=>r.entries.some(e=>e.kind===x))||['Agent','Bot','Skill','代码','文档'].includes(x));
 const sections=<nav className="simple-explore ath-drawer-nav" aria-label="发现公开项目">
  {discoveryGroups.map((group,groupIndex)=><div role="group" aria-label={group.label} key={group.label}>
   {p.dock&&<h3>{group.label}</h3>}
   {group.items.map(([key,label]:string[],index:number)=>{
    const Icon=[Compass,Users,Trophy,Trophy,Star,Bookmark][groupIndex*2+index];
    return <button className="ath-drawer-item" key={key} aria-pressed={key===section} data-active={key===section} onClick={()=>chooseSection(key)}><Icon size={16}/>{label}</button>
   })}
  </div>)}
 </nav>;
 return <section className="ath-repos" aria-label={mine?'我的项目':'发现公开项目'}>
  {!mine&&(p.dock?createPortal(sections,p.dock):sections)}
  <header className="repo-head"><h1>{mine?<><FolderGit2 size={20}/>项目文件</>:opened?'项目详情':section==='all'?'公开项目':section==='users'?'公开作者':filters.find(x=>x[0]===section)?.[1]}</h1>
   <button title="刷新" aria-label="刷新" onClick={()=>void run(refresh)} disabled={busy}><RefreshCw size={15}/></button>
   {mine&&<button className="primary" onClick={()=>add('新建项目')}><Plus size={16}/>新建项目</button>}
  </header>
  {mine&&<p className="shared-folder-note">项目与知识库共用文件夹。发布时，只分享你勾选的文件。</p>}
  {message&&<p role="status">{message}</p>}{error&&!modal&&<p role="alert">{error}</p>}
  {mine&&copies.length>0&&<details className="repo-copies"><summary>账户副本 · {copies.length}</summary>
   <p>复制时的初始版本，可在此账户的其他浏览器恢复。之后的本地编辑仅保存在当前浏览器。</p>
   {copies.map(c=><div className="repo-entry" key={c.id}><strong>{c.name}</strong><small>{new Date(c.created).toLocaleDateString()}</small>
    <button disabled={busy} onClick={()=>startCopy({...c,restore:true})}>恢复到文件夹</button>
    <button disabled={busy} onClick={()=>{if(confirm('移除账户中的初始副本？本地文件夹会保留，其他浏览器将无法再恢复这份副本。'))void run(async()=>{await request({action:'forget',id:c.id});await refresh()})}}>移除副本</button>
   </div>)}
  </details>}
  {!mine&&!opened?<div className="community">
   <div className="community-search"><label><Search size={17}/><input type="search" aria-label="搜索项目或用户" placeholder={section==='users'?'搜索公开昵称或作者编号':'搜索项目、作者、文件名或类型'} value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <select aria-label="文件类型" value={type} onChange={e=>setType(e.target.value)}><option value="">全部文件类型</option>{categoryList.map(k=><option key={k}>{k}</option>)}</select>
   </div>
   <div className="community-count"><span>{section==='users'?creators.length+' 位公开作者':rows.length+' 个项目'} · {section==='users'?'仅展示公开昵称':ranking?(section==='starTop'?'按点星总数':'按收藏总数')+'排序，同数按更新时间排序':'最近更新'}</span>
    {(type||query)&&<button onClick={()=>{setType('');setQuery('')}}>清除筛选</button>}</div>
   {section==='users'?creators.map(c=><div className="community-card" key={c.handle}>
    <div><button className="community-title" onClick={()=>profile(c.handle)}>{c.author}</button><small>@{c.handle.slice(0,8)} · {c.count} 个项目</small></div>
    <button onClick={()=>profile(c.handle)}>查看项目 <ChevronRight size={14}/></button>
   </div>):rows.map((r,i)=><article className="community-card" key={r.id}>
    {ranking&&<strong className="rank">{i+1}</strong>}
    <div className="community-info">
     <div><button className="community-title" onClick={()=>void run(()=>read(r.id))}>{r.name}</button>{r.sample&&<small className="sample">示例</small>}</div>
     <div><button className="author" onClick={()=>profile(r.handle)}>{r.author} <small>@{r.handle.slice(0,8)}</small></button><small> · {r.entries.length} 份文件 · {new Date(r.updated).toLocaleDateString('zh-CN')}</small></div>
     <div className="community-kinds">{[...new Set(r.entries.map(x=>x.kind))].map(k=><FileKind key={k} path="" kind={k} size={13} label/>)}</div>
    </div>
    <div>{actions(r)}
     {r.folder&&<button className="withdraw" disabled={busy} onClick={()=>{if(confirm('撤回这个公开版本？原文件会保留。'))void run(async()=>{await request({action:'private',id:r.id});await refresh();})}}>撤回</button>}
    </div>
   </article>)}
   {known&&!(section==='users'?creators.length:rows.length)&&<p className="empty">{query||type?'没有匹配结果，请调整搜索词或文件类型。':section==='saved'?'点击书签图标，将项目加入我的收藏。':section==='stars'?'点击星形图标，为喜欢的项目点星。':'暂时没有公开项目。'}</p>}
   <p>{demo()?'私有演示 · ':''}星数和收藏总数公开，个人清单仅自己可见。</p>
  </div>:<>
  <div className="repo-tools">
   {mine?<select aria-label="切换项目" value={root?.id||''} onChange={e=>goto(e.target.value)}>{roots.map(f=><option key={f.id} value={f.id}>{folderLabel(folders,notebooks,f.id)}</option>)}</select>:
    <button onClick={()=>{setOpened(null);setShow(null);setFilter('')}}>返回列表</button>}
   {(!mine||live)?<span className="repo-state"><Globe size={13}/>已发布快照</span>:<span className="repo-state"><Lock size={13}/>{known?'私有':'未确认状态'}</span>}
   {(opened||live)&&<button onClick={()=>copy((opened||live)!.id)}><Copy size={14}/>复制链接</button>}
   {mine&&root&&<><button disabled={!known||busy||!items.length} onClick={()=>{setReview(items);setPicked([]);setAlias('');add('选择公开文件')}}><Eye size={15}/>{live?'更新公开版本':'发布项目'}</button>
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
  {opened&&<div className="community-card"><h2>{opened.name}</h2>{currentPublic&&actions(currentPublic)}</div>}
  <div className="repo-box">
   <div className="repo-tools"><input type="search" placeholder="搜索当前项目中的文件" aria-label="搜索当前项目中的文件" value={filter} onChange={e=>setFilter(e.target.value)}/><small>{visible.length} 份文件</small></div>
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
   {mine&&show.id.startsWith('asset:')&&<button onClick={()=>p.onAsset(show.id.slice(6))}>打开 Bot / Agent</button>}
   {!show.metadata&&<button onClick={()=>download(show)}><Download size={14}/>下载</button>}
   <button aria-label="关闭文件预览" onClick={()=>setShow(null)}><X size={15}/></button>
  </div><pre>{show.text}</pre></article>}
  </>}
  {modal&&<Pop title={modal} close={()=>{setModal('');setError('')}}>
   {(modal==='复制到我的项目'||modal==='从账户副本恢复')&&targetRepo?<>
    <p>将「{targetRepo.name}」的文件和目录复制到自己的私有项目。不会执行代码，也不会自动同步原项目的后续更新。</p>
    {demo()&&!targetRepo.restore&&<p>初始副本保存在当前测试账户，可跨浏览器恢复。之后的编辑只保存在本浏览器。</p>}
    <label>目标书柜</label><select aria-label="目标书柜" disabled={busy} value={book} onChange={e=>{setBook(e.target.value);setName(suggestName(targetRepo.name,e.target.value))}}>{notebooks.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select>
    <label>项目名称</label><input aria-label="副本名称" maxLength={120} value={name} disabled={busy} onChange={e=>setName(e.target.value)}/>
    <button className="primary" disabled={busy||!name.trim()||!book} onClick={fork}><Lock size={14}/>{busy?'正在复制…':'确认保存私有副本'}</button>
   </>:modal==='选择公开文件'?<>
    <p>仅发布本次勾选的文本快照，登录平台且有访问权限的成员可查看和下载。请先展开检查内容。更新会替换先前公开的版本。</p>
    {demo()&&<p>私有 Demo 目前仅你可访问，站点权限保持不变。</p>}
    <label>公开昵称（选填）</label>
    <input aria-label="公开昵称" maxLength={32} placeholder="留空保留现有昵称或生成匿名昵称" value={alias} onChange={e=>setAlias(e.target.value)}/>
    <small>修改昵称会更新你全部公开项目的作者名。请勿填写邮箱。</small>
    <div className="repo-review">{review.map(f=><div key={f.id}>
     <label><input type="checkbox" disabled={f.metadata||busy} checked={picked.includes(f.id)} onChange={e=>setPicked(e.target.checked?[...picked,f.id]:picked.filter(x=>x!==f.id))}/><FileKind path={f.path} kind={f.kind}/>{f.path}{f.metadata?'（无法公开正文）':''}</label>
     <details><summary>查看内容</summary><pre>{f.text}</pre></details></div>)}</div>
    <button disabled={busy||!selected.length} className="primary" onClick={publish}>确认公开 {selected.length} 份文件</button>
   </>:modal==='转为私有'?<>
    <p>将撤回平台上的公开版本，旧链接失效。原文件保留，其他成员已下载的副本无法收回。</p>
    <button disabled={busy} className="primary" onClick={()=>live&&void run(async()=>{await request({action:'private',id:live.id});setModal('');await refresh();setMessage('已转为私有。')})}>确认转为私有</button>
   </>:<>
    {modal==='新建项目'&&<><p>在知识库中创建一个私有项目文件夹，包含 agents、bots、skills、src 和 docs。</p>
     <select aria-label="选择书柜" value={book} onChange={e=>setBook(e.target.value)}>{notebooks.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></>}
    <input aria-label="名称" placeholder={modal==='新建项目'?'项目名称':'名称'} value={name} maxLength={100} onChange={e=>setName(e.target.value)}/>
    {['上传文件','新建文件'].includes(modal)&&<><FileKind path={trail.map(f=>f.name).join('/')+'/'+name} label/><textarea aria-label="文件正文" rows={10} value={body} placeholder="文件正文" onChange={e=>setBody(e.target.value)}/></>}
    <button className="primary" disabled={busy||!name.trim()} onClick={()=>{if(modal==='新建项目')setPublicView(false);setOpened(null);create()}}>保存</button>
   </>}
   {error&&<p role="alert">{error}</p>}
  </Pop>}
 </section>;
}
