import FileKind from './FileKind';
import React,{useEffect,useMemo,useRef,useState,useReducer} from 'react';
import {ArrowUp,BookOpen,Check,Copy,Files,ListChecks,Paperclip,Search,Square,SquarePen,X} from 'lucide-react';
import type {Folder,Notebook,Note,ProjectTask} from '../types';
import type {LiveModels} from './useLiveModels';
import {folderLabel} from './KnowledgeLibrary';
import BrandMark from './BrandMark';
import {demoModels,type ChatModel} from '../services/dialogLink';
import {allowedResources,collaborate,localDemo,pastTurns,prepareSources} from '../services/dialogCore.mjs';
import {registryResources,resources,type Resource} from '../services/dialogResources';
import {beginBrandActivity} from '../services/brandActivity';
import {LOCAL_IMPORT_ACCEPT,readLocalImport} from '../services/localImport';
import {createPortal} from 'react-dom';
import ChatShelf from './ChatShelf';
import {startDesk,threadReducer,mergeReferences} from '../services/chatThreads.mjs';
import './WorkspaceChat.css';

export type ChatRequest={ids:string[];prompt:string;text:string};
type Props={panel?:{pane:'files'|'threads'}|null;shelf:HTMLDivElement|null;onReturn:()=>void;onTitle:(title:string)=>void;active:boolean;request:ChatRequest|null;live:LiveModels;notes:Note[];tasks:ProjectTask[];folders:Folder[];notebooks:Notebook[];
 current:string|null;onModels:()=>void;onCapture:(draft:{title:string;body:string;source_url:string;folderId:string})=>string|false;
 onOpenNote:(id:string)=>void;onOpenAsset:(id:string)=>void};
type Scope='none'|'picked'|'whole';
type RefItem=Pick<Resource,'id'|'title'|'kind'|'text'|'metadata'>&{clipped:boolean};
type Plan={primary:ChatModel;reviewer?:ChatModel;question:string;sources:RefItem[];omitted:number;scopeKey:string;history:{question:string;answer:string}[]};
type Turn=Omit<Plan,'history'>&{text:string;partial?:string;draft?:string;saved?:string};
const message=(e:unknown)=>e instanceof Error?e.message:'无法完成操作，请重试。';
const localFile=(title:string,text:string,kind='本地文件'):Resource=>({id:'file:'+crypto.randomUUID(),title,text,kind,folder:'仅本次对话',temporary:true});
const empty={assets:[],archives:[],error:''};
function Sheet({title,close,children}:{title:string;close:()=>void;children:React.ReactNode}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{const d=ref.current!;d.showModal();return()=>d.close();},[]);
 return <dialog className="ath-sheet" ref={ref} aria-label={title} onCancel={close} onClick={e=>{if(e.target===ref.current)close();}}>
  <div><header><h2>{title}</h2><button aria-label="关闭" onClick={close}><X size={18}/></button></header>{children}</div>
 </dialog>;
}
function References({data,open}:{data:Plan|Turn;open?:(source:RefItem)=>void}){
 return <div className="ath-refs">
  {data.omitted>0&&<p>按相关性省略了 {data.omitted} 份资料，可缩小范围再提问。</p>}
  {data.sources.map((s,i)=><details key={s.id}>
   <summary>[{i+1}] {s.title} · {s.kind}{s.metadata?' · 仅元信息':s.clipped?' · 节选':''}</summary>
   <div className="chat-text">{s.text}</div>
   {open&&/^(note|asset):/.test(s.id)&&<button className="chat-link" onClick={()=>open(s)}>打开原文</button>}
  </details>)}
 </div>;
}
type Seed=ChatRequest&{extra:Resource[]};
type Thread={id:number;seed:Seed;title:string;empty:boolean;busy:boolean};
type DeskProps=Props&{thread:Thread;threads:Thread[];dispatch:React.Dispatch<any>;shared:Resource[];loading:boolean;
 remote:Awaited<ReturnType<typeof registryResources>>;refresh:()=>void;pane:'files'|'threads';setPane:(value:'files'|'threads')=>void};

export default function WorkspaceChat(p:Props){
 const {active,request,notes,folders,notebooks,tasks}=p;
 const [desk,dispatch]=useReducer(threadReducer,undefined,startDesk);
 const [pane,setPane]=useState<'files'|'threads'>('files');
 const [remote,setRemote]=useState<Awaited<ReturnType<typeof registryResources>>>(empty);
 const [loading,setLoading]=useState(false),[refresh,setRefresh]=useState(0);
 const handled=useRef<ChatRequest|null>(null);
 useEffect(()=>{if(p.panel)setPane(p.panel.pane)},[p.panel]);
 useEffect(()=>{
  if(!active)return;
  let alive=true;setLoading(true);
  void registryResources().then(value=>{if(alive){setRemote(value);setLoading(false);}});
  return()=>{alive=false;};
 },[active,refresh]);
 const shared=useMemo(()=>active?resources(notes,tasks,folders,notebooks,remote):[],[notes,tasks,folders,notebooks,active,remote]);
 useEffect(()=>{
  if(!request||request===handled.current)return;
  handled.current=request;
  const snippet=request.text?localFile('选中的文字',request.text,'选段'):null;
  dispatch({type:'new',seed:snippet?{ids:[snippet.id],extra:[snippet],prompt:request.prompt}:request});
  setPane('files');
 },[request]);
 return <>{desk.threads.map((thread:Thread)=><ChatSession key={thread.id} {...p} active={active&&thread.id===desk.current}
   thread={thread} threads={desk.threads} dispatch={dispatch} shared={shared} loading={loading}
   remote={remote} refresh={()=>setRefresh(n=>n+1)} pane={pane} setPane={setPane}/>)}</>;
}

// A keyed panel keeps its own draft, history, upload list and pending model calls.
function ChatSession(p:DeskProps){
 const {live,active,notes,folders,notebooks,tasks,thread,dispatch,remote,loading}=p;
 const extra=thread.seed.extra;
 const [ids,setIds]=useState<string[]>(thread.seed.ids);
 const [incoming,setIncoming]=useState<Resource|null>(null);
 const [scope,setScope]=useState<Scope>(ids.length?'picked':'none'),[question,setQuestion]=useState(thread.seed.prompt);
 const [first,setFirst]=useState(''),[second,setSecond]=useState(''),[duo,setDuo]=useState(false);
 const [turns,setTurns]=useState<Turn[]>([]),[status,setStatus]=useState(''),[error,setError]=useState('');
 const [plan,setPlan]=useState<Plan|null>(null),[choose,setChoose]=useState<string[]|null>(null);
 const [filter,setFilter]=useState(''),[cat,setCat]=useState(''),[path,setPath]=useState('');
 const [save,setSave]=useState(-1),[dest,setDest]=useState(''),[copied,setCopied]=useState(-1);
 const ctrl=useRef<AbortController|null>(null),input=useRef<HTMLTextAreaElement>(null),last=useRef<HTMLDivElement>(null);
 const version=useRef(0);
 useEffect(()=>{
  if(!active){setPlan(null);setChoose(null);setSave(-1);setIncoming(null);return;}
  if(window.innerWidth>=768&&thread.id>1)input.current?.focus({preventScroll:true});
 },[active,thread.id]);
 useEffect(()=>()=>ctrl.current?.abort(),[]);
 const pool=useMemo(()=>active?[...extra,...p.shared]:[],[active,p.shared,extra]);
 const current=pool.find(x=>x.id==='note:'+p.current);
 const models=live.dialog.models.length?live.dialog.models:live.demo?demoModels:[];
 const primary=models.find(x=>x.id===first)||models[0];
 const other=models.filter(x=>x.id!==primary?.id);
 const reviewer=duo?(other.find(x=>x.id===second)||other[0]):undefined;
 const demo=primary?.kind==='demo';
 const apply=(list:string[],mode:Scope=list.length?'picked':'none')=>{
  version.current++;setIds([...new Set(list)]);setScope(mode);setChoose(null);setError('');setPlan(null);
 };
 const pick=(prompt?:string)=>{
  setChoose(ids);setFilter('');setCat('');setPath('');if(prompt)setQuestion(prompt);
 };
 const shortcut=(list:string[],prompt:string)=>{
  apply(list);setQuestion(prompt);requestAnimationFrame(()=>input.current?.focus());
 };
 const fileTitle=ids.length?(pool.find(x=>x.id===ids[0])?.title||'已选资料')+(ids.length>1?' 等 '+ids.length+' 项':''):'';
 const title=(turns[0]?.question||fileTitle||question.trim()).replace(/\s+/g,' ').slice(0,50);
 const pristine=!turns.length&&!question&&!ids.length&&!extra.length&&scope==='none';
 useEffect(()=>{
  if(active)p.onTitle(turns.length||ids.length?title:"");
  dispatch({type:'update',id:thread.id,title:active?title:turns[0]?.question.slice(0,50)||thread.title,busy:!!status,empty:pristine});
 },[active,title,turns.length,thread.id,pristine,status,dispatch,p.onTitle]);
 useEffect(()=>{if(active&&turns.length)last.current?.scrollIntoView({block:'nearest'});},[active,turns.length,status]);
 if(!active)return null;
 const newWith=(chosen:string[])=>{
  dispatch({type:'new',seed:{ids:chosen,extra:extra.filter(x=>chosen.includes(x.id))}});
  p.onReturn();
 };
 const shelf=p.shelf&&createPortal(<ChatShelf pool={pool} threads={p.threads} current={thread.id} attached={ids} busy={!!status}
  loading={loading} onNew={newWith} pane={p.pane} setPane={p.setPane}
  onSwitch={id=>{dispatch({type:'switch',id});p.onReturn();}} onClose={id=>dispatch({type:'close',id})}
  onAttach={list=>{apply(mergeReferences(ids,list,pool));p.onReturn();requestAnimationFrame(()=>input.current?.focus());}}
 />,p.shelf);
 const send=async(task:Plan)=>{
  setPlan(null);setError('');
  const owner=new AbortController();ctrl.current=owner;const done=beginBrandActivity();
  const simulated=task.primary.kind==='demo';
  const invoke=async(m:ChatModel,payload:any,signal:AbortSignal)=>{
   if(!simulated)return live.dialog.invoke(m,payload,signal);
   await new Promise(ok=>setTimeout(ok,380));
   if(signal.aborted)throw Error('已停止。');
   return localDemo(m,payload);
  };
  try{
   const result=await collaborate({...task,invoke,signal:owner.signal,progress:(m:ChatModel)=>setStatus(m.name+(m.id===task.primary.id?(task.reviewer?' 正在起草…':' 正在整理…'):' 正在复核…'))});
   if(ctrl.current!==owner)return;
   const {history,...record}=task;
   setTurns(old=>[...old,{...record,...result}]);setQuestion('');
  }catch(e){if(ctrl.current===owner)setError(owner.signal.aborted?'已停止。':message(e));}
  finally{done();if(ctrl.current===owner){ctrl.current=null;setStatus('');}}
 };
 const prepare=async()=>{
  if(!primary||status||!question.trim()||loading)return;
  setError('');setStatus('正在整理资料…');
  const owner=new AbortController();ctrl.current=owner;
  try{
   if(duo&&!reviewer)throw Error('请再连接一个可对话的模型，或关闭协作。');
   if(scope==='whole'&&remote.error)throw Error(remote.error+' 暂时无法读取，请刷新或选择特定资料。');
   const items:Resource[]=allowedResources(pool,scope,ids);
   if(scope==='whole'&&!items.length)throw Error('工作区没有资料，请先添加笔记或文件。');
   const prepared:Resource[]=[];
   for(const item of items){
    if(owner.signal.aborted)return;
    if(!item.load){prepared.push(item);continue;}
    const text=await item.load(scope==='picked');
    if(owner.signal.aborted)return;
    prepared.push(text.trim()?{...item,text,metadata:false}:{...item,metadata:true});
   }
   const {sources,omitted}=prepareSources(prepared,question);
   const scopeKey=JSON.stringify([version.current,scope,primary.id,reviewer?.id,sources.map((s:RefItem)=>[s.id,s.title,s.text])]);
   const task={question:question.trim(),primary,reviewer,sources,omitted,scopeKey,history:pastTurns(turns,scopeKey)};
   if(!demo||scope==='whole'||omitted||sources.some((s:RefItem)=>s.clipped||s.metadata))setPlan(task);
   else void send(task);
  }catch(e){if(ctrl.current===owner)setError(message(e));}
  finally{if(ctrl.current===owner){ctrl.current=null;setStatus('');}}
 };
 const upload=async(file:File)=>{
  setStatus('正在读取文件…');setError('');const v=version.current;
  try{
   const item=localFile(file.name,await readLocalImport(file));
   if(v===version.current){setIncoming(item);setDest(notes.find(n=>n.id===p.current)?.parentId||folders[0]?.id||'');}
  }catch(e){if(v===version.current)setError(message(e));}
  finally{if(v===version.current||!ctrl.current)setStatus('');}
 };
 const store=()=>{
  const t=turns[save];
  const id=p.onCapture({title:t.question.slice(0,65),folderId:dest,source_url:'',
   body:t.question+'\n\n'+t.text+'\n\n'+(t.primary.kind==='demo'?'本地演示 · ':'')+t.primary.name+(t.reviewer&&!t.partial?' → '+t.reviewer.name:'')+
    (t.sources.length?'\n\n参考资料\n'+t.sources.map((s,i)=>'['+(i+1)+'] '+s.title).join('\n'):'')});
  if(id)setTurns(list=>list.map((x,i)=>i===save?{...x,saved:id}:x));
  else setError('未保存，请检查分类和剩余空间。');
  setSave(-1);
 };
 const filtered=choose?pool.filter(x=>(!cat||cat===x.kind)&&(!path||path===x.folder)&&
  (!filter||[x.title,x.folder,x.text].join(' ').toLocaleLowerCase().includes(filter.toLocaleLowerCase()))):[];
 const busy=!!status;
 const noHistory=turns.length===0;
 const compose=<div className="chat-bottom">
  <div className="chat-compose">
   <fieldset disabled={busy}>
    {scope==='picked'&&<div className="chat-chips">
     {ids.slice(0,4).map(id=><button key={id} title="移除此资料" onClick={()=>apply(ids.filter(x=>x!==id))}>
      <FileKind size={14} path={pool.find(x=>x.id===id)?.title||''} kind={pool.find(x=>x.id===id)?.kind}/><span>{pool.find(x=>x.id===id)?.title||(loading?'读取中…':'资料不可用')}</span><X size={13}/></button>)}
     {ids.length>4&&<button onClick={()=>pick()}>另有 {ids.length-4} 份</button>}
     <button className="chat-branch" title="用这些资料新建对话" aria-label="用这些资料新建对话" onClick={()=>newWith(ids)}><SquarePen size={13}/>另开对话</button>
    </div>}
    <textarea aria-label="对话问题" ref={input} maxLength={5000} rows={noHistory?3:2} value={question} placeholder={scope==='none'?'输入问题，或引用资料…':'希望我怎样处理这些资料？'}
     onChange={e=>setQuestion(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.keyCode!==229){e.preventDefault();void prepare();}}}/>
   </fieldset>
   <div className="chat-actions">
    <label title="上传本地文件"><Paperclip size={17}/><input type="file" aria-label="上传本地文件" disabled={busy} accept={LOCAL_IMPORT_ACCEPT+',.py,.ts,.tsx,.js,.jsx,.mjs,.yaml,.yml,.sql,.css,.html,.rs,.go,.java,.cpp,.r'} onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(f)void upload(f);}}/></label>
    <div className="simple-scope">
     <select disabled={busy} aria-label="资料范围" value={scope} onChange={e=>{if(e.target.value==='picked')pick();else if(e.target.value==='current')apply([current!.id]);else apply([],e.target.value as Scope);}}>
      <option value="none">{scope==='none'?'引用资料':'不引用资料'}</option>
      <option value="picked">{scope==='picked'?'已选 '+ids.length+' 份':'选择文件…'}</option>
      {current&&<option value="current">当前笔记</option>}<option value="whole">全工作区</option>
     </select>
     {scope==='picked'&&<button disabled={busy} title="调整资料" aria-label="调整资料" onClick={()=>pick()}><Files size={15}/></button>}
    </div>
    <div className="chat-row" data-duo={duo}>
     <select aria-label="主模型" value={primary?.id||''} onChange={e=>setFirst(e.target.value)} disabled={busy||!models.length}>
      {!models.length&&<option value="">请连接模型</option>}
      {models.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
     </select>
     <button disabled={busy} className="chat-duo" type="button" aria-pressed={duo} onClick={()=>setDuo(!duo)}><span/>双模型协作</button>
     {duo&&<select disabled={busy} aria-label="复核模型" value={reviewer?.id||''} onChange={e=>setSecond(e.target.value)}>
      {!other.length&&<option value="">需再连接一个模型</option>}
      {other.map(m=><option key={m.id} value={m.id}>复核 · {m.name}</option>)}</select>}
    </div>
    {busy?<button className="chat-send" aria-label="停止" onClick={()=>ctrl.current?.abort()}><Square size={14}/></button>:
     primary?<button className="chat-send" aria-label={demo&&scope!=='whole'?'发送':'预览并发送'} disabled={!question.trim()||loading||duo&&!reviewer} onClick={prepare}><ArrowUp size={21}/></button>:
      <button className="chat-link" onClick={p.onModels}>连接模型</button>}
   </div>
  </div>
  {status&&<p role="status">{status}</p>}{error&&<p role="alert">{error}</p>}
  {remote.error&&<p>{remote.error} 加载失败 <button className="chat-link" onClick={p.refresh}>重试</button></p>}
  <p className="chat-disclosure">{demo?'本地演示 · 仅摘录原文，未调用大模型':!primary?'连接模型后即可提问':'发送前可预览内容 · '+(duo?'两次模型调用':'一次模型调用')}
   {scope==='whole'?' · 本地检索后选取相关片段':''}</p>
 </div>;
 return <section className="ath-chat" aria-label="AI 对话">
  {shelf}
  {noHistory?<div className="chat-scroll chat-start"><div className="chat-center">
   <BrandMark size={66}/><h1>{ids.length===1?'想了解这份资料的什么内容？':ids.length?'想怎样处理这些资料？':'今天想做什么？'}</h1>
   {compose}
   <div className="chat-quick">
    {ids.length>0?<button onClick={()=>shortcut(ids,'请总结所选资料，列出重点并标明出处。')}><BookOpen size={16}/>总结所选资料</button>:current&&<button onClick={()=>shortcut([current.id],'请总结这篇笔记，列出重点和下一步。')}><BookOpen size={16}/>总结当前笔记</button>}
    <button onClick={()=>{if(ids.length)return shortcut(ids,'请从所选资料中提取待办，标明负责人及时间。');const list=tasks.filter(t=>t.status!=='done').map(t=>'task:'+t.id);if(list.length)shortcut(list,'请按优先级和截止日期梳理待办。');else pick('请从资料中提取待办，标明负责人及时间。')}}><ListChecks size={17}/>梳理待办</button>
    <button onClick={()=>ids.length>1?shortcut(ids,'请对比所选资料，列出相同点、差异和需要核实的内容。'):pick('请对比所选资料，列出相同点、差异和需要核实的内容。')}><Files size={16}/>对比资料</button>
   </div>
  </div></div>:<>
   <div className="chat-scroll"><div className="chat-center" aria-live="polite">
    {turns.map((t,i)=><article className="chat-turn" key={i}>
     <div className="chat-question chat-text">{t.question}</div>
     <div className="chat-by"><BrandMark size={30}/>{t.primary.kind==='demo'?'本地演示 · ':''}{t.primary.name}{t.reviewer&&!t.partial?' → '+t.reviewer.name+' 复核':''}</div>
     {t.partial&&<p role="alert">{t.partial}</p>}
     {t.draft&&<details><summary>查看初稿</summary><div className="chat-text">{t.draft}</div></details>}
     <div className="chat-text">{t.text}</div>
     {!!t.sources.length&&<details><summary>来源 · {t.sources.length} 份</summary><References data={t} open={s=>s.id.startsWith('note:')?p.onOpenNote(s.id.slice(5)):p.onOpenAsset(s.id.slice(6))}/></details>}
     <div className="chat-tools"><button onClick={async()=>{try{await navigator.clipboard.writeText(t.text);setCopied(i);}catch{setError('无法访问剪贴板，可选中原文复制。')}}}>{copied===i?<Check size={14}/>:<Copy size={14}/>}{copied===i?'已复制':'复制'}</button>
      {t.saved&&notes.some(n=>n.id===t.saved)?<button onClick={()=>p.onOpenNote(t.saved!)}>打开已存笔记</button>:<button onClick={()=>{setSave(i);setDest(notes.find(n=>n.id===p.current)?.parentId||folders[0]?.id||'')}}><BookOpen size={14}/>存为笔记</button>}</div>
    </article>)}<div ref={last}/>
   </div></div>{compose}
  </>}
  {choose&&<Sheet title="选择资料" close={()=>setChoose(null)}>
   <div className="chat-filters"><label><Search size={16}/><input placeholder="搜索标题、正文或分类" aria-label="搜索资料" value={filter} onChange={e=>setFilter(e.target.value)}/></label>
    <select aria-label="资料类型" value={cat} onChange={e=>setCat(e.target.value)}><option value="">所有类型</option>{[...new Set(pool.map(x=>x.kind))].map(k=><option key={k}>{k}</option>)}</select>
    <select aria-label="资料分类" value={path} onChange={e=>setPath(e.target.value)}><option value="">全部分类</option>{[...new Set(pool.map(x=>x.folder))].map(k=><option key={k}>{k}</option>)}</select>
   </div>
   <div className="chat-list">
    {!filtered.length&&<p>{loading?'正在读取…':'没有匹配的资料'}</p>}
    {filtered.map(item=><label key={item.id}><input type="checkbox" checked={choose.includes(item.id)} onChange={e=>setChoose(e.target.checked?[...choose,item.id]:choose.filter(id=>id!==item.id))}/>
     <span><strong><FileKind path={item.folder+'/'+item.title} kind={item.kind}/> {item.title}</strong><small>{item.kind} · {item.folder}{item.metadata?(item.load?' · 需另行确认识别':' · 仅元信息'):''}</small></span></label>)}
   </div>
   <p>只引用勾选的资料。Bot / Agent 配置按文本读取，不执行指令。</p>
   <footer><button onClick={()=>setChoose([])}>清空</button><button onClick={()=>setChoose([...new Set([...choose,...filtered.map(x=>x.id)])])}>全选当前结果</button><button className="confirm" onClick={()=>apply(choose)}>确定（{choose.length}）</button></footer>
  </Sheet>}
  {plan&&<Sheet title={plan.primary.kind==='demo'?'预览本地资料':'确认发送内容'} close={()=>setPlan(null)}>
   <div className="chat-preview">
    <strong>{plan.primary.name}{plan.reviewer?' → '+plan.reviewer.name:''}</strong>
    <p>{plan.primary.kind==='demo'?'本次仅在浏览器演示。':'将向以上模型发送下列文字，预计调用 '+(plan.reviewer?2:1)+' 次，可能产生 API 费用。'}{plan.reviewer?'复核模型还会收到第一份初稿。':''}</p>
    <div className="chat-text">{plan.question}</div>
    {!!plan.history.length&&<details><summary>附带同一范围的最近 {plan.history.length} 轮对话</summary>{plan.history.map((h,i)=><div key={i} className="chat-text">{h.question+'\n'+h.answer}</div>)}</details>}
    <h3>本轮资料 · {plan.sources.length} 份</h3><References data={plan}/>
   </div>
   <footer><button onClick={()=>setPlan(null)}>返回调整</button><button className="confirm" onClick={()=>void send(plan)}>{plan.primary.kind==='demo'?'开始演示':'确认发送'}</button></footer>
  </Sheet>}
  {incoming&&<Sheet title="添加到项目并引用" close={()=>setIncoming(null)}>
   <strong><FileKind path={incoming.title} label/> {incoming.title}</strong><p>保存后可在文件树和知识库中继续使用。</p>
   <select aria-label="保存到文件夹" value={dest} onChange={e=>setDest(e.target.value)}>{folders.map(f=><option key={f.id} value={f.id}>{folderLabel(folders,notebooks,f.id)}</option>)}</select>
   <footer><button onClick={()=>setIncoming(null)}>取消</button><button className="confirm" disabled={!dest} onClick={()=>{
    const id=p.onCapture({title:incoming.title,body:incoming.text,source_url:'',folderId:dest});
    setIncoming(null);if(id)apply([...ids,'note:'+id]);else setError('未保存，请检查分类和空间。');
   }}>保存并引用</button></footer>
  </Sheet>}
  {save>=0&&<Sheet title="存为新笔记" close={()=>setSave(-1)}>
   <p>保存本轮问题、回答和引用标题，保留原笔记。</p>
   <select aria-label="笔记保存位置" value={dest} onChange={e=>setDest(e.target.value)}>{folders.map(f=><option key={f.id} value={f.id}>{folderLabel(folders,notebooks,f.id)}</option>)}</select>
   {!folders.length&&<p>请先在知识库新建分类。</p>}
   <footer><button onClick={()=>setSave(-1)}>取消</button><button className="confirm" disabled={!dest} onClick={store}>保存笔记</button></footer>
  </Sheet>}
 </section>;
}
