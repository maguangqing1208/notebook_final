import {fileKind} from './projectFiles.mjs';
import type {Folder,Notebook,Note,ProjectTask} from '../types';
import {folderLabel} from '../components/KnowledgeLibrary';
import {apiGet} from './apiClient';
import {readLocalImport} from './localImport';
export type Resource={id:string;title:string;kind:string;folderId?:string;folder:string;text:string;temporary?:boolean;metadata?:boolean;load?:(explicit:boolean)=>Promise<string>};
type Archive={id:string;filename:string;media_type:string;original_bytes:number;folder_id?:string};
type Asset={id:string;folder_id?:string;md_agent_versions:{created_at:string;manifest:any}[]};
export async function registryResources(){
 const [a,b]=await Promise.allSettled([apiGet<{assets:Asset[]}>('/api/registry/assets',true),apiGet<{archives:Archive[]}>('/api/registry/archives',true)]);
 return {assets:a.status==='fulfilled'?a.value.assets:[],archives:b.status==='fulfilled'?b.value.archives:[],
  error:[a.status==='rejected'?'Bot / Agent':'',b.status==='rejected'?'归档':''].filter(Boolean).join('、')};
}
function noteBody(n:Note){
 const tpl=document.createElement('template');tpl.innerHTML=n.content||'';
 tpl.content.querySelectorAll('script,style,button,iframe,svg').forEach(x=>x.remove());
 // Preserve indentation and consecutive blank lines in plain imported source files.
 const div=tpl.content.firstElementChild;
 if(div?.tagName==='DIV'&&tpl.content.childNodes.length===1&&!div.querySelector(':not(br)')&&!(n.blocks||[]).length&&!n.mindMapData&&!div.attributes.length){
  div.querySelectorAll('br').forEach(el=>el.replaceWith('\n'));
  return div.textContent||'';
 }
 const parts:string[]=[];
 tpl.content.querySelectorAll('[data-photo-ocr],[data-audio-transcript]').forEach(x=>{
  for(const attr of ['data-photo-ocr','data-audio-transcript']){const v=x.getAttribute(attr);if(v)parts.push(v);}
 });
 tpl.content.querySelectorAll('br,p,div,li,h1,h2,h3,tr').forEach(x=>x.after('\n'));
 parts.unshift((tpl.content.textContent||'').trim());
 for(const node of n.mindMapData?.nodes||[])parts.push(node.text);
 for(const b of n.blocks||[]){
  const data:any=b.data;
  if(b.type==='mindmap'&&Array.isArray(data?.nodes))for(const node of data.nodes)parts.push(node.text);
  if(b.type==='excel'&&data)parts.push(JSON.stringify(data,(_k,v)=>typeof v==='string'&&/^data:/.test(v)?undefined:v));
 }
 return [...new Set(parts.filter(Boolean))].join('\n').replace(/\n{3,}/g,'\n\n').trim();
}
async function unpack(a:Archive,plain:boolean){
 const {data}=await apiGet<{data:string}>('/api/registry/archives/'+encodeURIComponent(a.id),true);
 const blob=new Blob([Uint8Array.from(atob(data),x=>x.charCodeAt(0))]);
 const reader=blob.stream().pipeThrough(new DecompressionStream('gzip')).getReader();
 const chunks:BlobPart[]=[];let bytes=0;
 for(;;){
  const {done,value}=await reader.read();if(done)break;
  bytes+=value.byteLength;if(bytes>10000000){await reader.cancel();throw Error('归档超过 10 MB。');}
  chunks.push(new Uint8Array(value));
 }
 const file=new File(chunks,a.filename,{type:a.media_type});
 return plain?file.text():readLocalImport(file);
}
export function resources(notes:Note[],tasks:ProjectTask[],folders:Folder[],notebooks:Notebook[],remote:Awaited<ReturnType<typeof registryResources>>){
 const label=(id?:string)=>folderLabel(folders,notebooks,id||'');
 const pool:Resource[]=notes.map(n=>{
  const text=noteBody(n),ink=n.inkData;
  return {id:'note:'+n.id,title:n.title,folderId:n.parentId,folder:label(n.parentId),kind:n.type==='handwriting'?'手写':n.type==='mindmap'?'导图':fileKind(label(n.parentId)+'/'+n.title),
   text:text||'仅有标题，暂无可读正文。',metadata:!text,
   load:!text&&typeof ink==='string'&&ink.startsWith('data:image/')?async explicit=>{
    if(!explicit)return '';
    const blob=await (await fetch(ink)).blob();return readLocalImport(new File([blob],n.title+'.png',{type:blob.type}));
   }:undefined};
 });
 for(const t of tasks)pool.push({id:'task:'+t.id,title:t.title,folder:'时间线',kind:'任务',
  text:[t.status==='done'?'已完成':'待办',t.start,t.end,t.content].filter(Boolean).join('\n')});
 for(const a of remote.assets){
  const m=[...a.md_agent_versions].sort((x,y)=>Date.parse(y.created_at)-Date.parse(x.created_at))[0]?.manifest;
  if(!m)continue;
  const entries=[m.description,m.instructions,m.model,m.collection,...(m.tags||[]),...(m.tools||[])].filter(x=>typeof x==='string'&&x);
  const kind=m.kind==='bot'?'Bot':'Agent';
  pool.push({id:'asset:'+a.id,title:m.name,folderId:a.folder_id||undefined,folder:label(a.folder_id),kind,text:[kind,...entries].join('\n')});
 }
 for(const a of remote.archives){
  const plain=/\.(md|markdown|txt|csv|tsv|json|log)$/i.test(a.filename)||/^text\//.test(a.media_type);
  const media=/^(audio\/|image\/(png|jpeg|webp)|application\/pdf)/.test(a.media_type)||/\.pdf$/i.test(a.filename);
  pool.push({id:'archive:'+a.id,title:a.filename,folderId:a.folder_id||undefined,folder:label(a.folder_id),kind:'归档',metadata:!plain,
   text:'归档文件 · '+a.original_bytes+' 字节，未读取正文。',
   load:async explicit=>plain||(media&&explicit)?unpack(a,plain):''});
 }
 return pool;
}
