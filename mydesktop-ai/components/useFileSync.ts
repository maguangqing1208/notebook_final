import {useEffect,useRef,useState} from 'react';
import {mergeProjectFiles} from '../services/projectFiles.mjs';
import type {Note,Folder,Notebook} from '../types';
type State={notes:Note[];folders:Folder[];notebooks:Notebook[];apply:(notes:Note[],folders:Folder[])=>boolean;open:(id:string)=>void};
export function useFileSync(state:State){
 const current=useRef(state);current.current=state;
 const [status,setStatus]=useState('');
 useEffect(()=>{
  if(!document.querySelector('[data-project-sync]'))return;
  let alive=true,running=false;
  const query=new URL(location.href),target=query.searchParams.get('file');
  const client=(ids?:string[])=>fetch('/project-files/sync',{method:ids?'POST':'GET',cache:'no-store',redirect:'error',
   headers:{'X-Athelenena-Files':'1','Content-Type':'application/json'},body:ids?JSON.stringify({ids}):undefined});
  const sync=async()=>{
   if(!alive||running||document.hidden)return;
   running=true;
   try{
    const resp=await client();if(!resp.ok)throw Error();
    const {files}=await resp.json();if(!alive)return;
    const view=current.current;
    const {notes,folders,created}=mergeProjectFiles(view,files,()=>crypto.randomUUID(),Date.now());
    if(created.length){
     if(!view.apply(notes,folders)){setStatus('剩余空间不足，文件尚未保存。');return;}
     setStatus('已添加到文件列表 · '+created[0].title);
    }
    if(target&&new URL(location.href).searchParams.has('file')){
     if(notes.some(n=>n.id===target))view.open(target);
     else setStatus('本浏览器未找到此文件，请检查是否已在其他设备接收。');
     query.searchParams.delete('file');history.replaceState(null,'',query.pathname+query.search+query.hash);
    }
    // The preview adapter checks the committed copy, not React state or a pending save.
    const ids=files.map((f:any)=>f.id).filter((id:string)=>notes.some(n=>n.id===id)&&(window as any).athIsStored?.(id));
    if(ids.length)await client(ids);
   }catch{if(alive&&target)setStatus('暂时无法同步，稍后会重试。');}finally{running=false;}
  };
  const timer=window.setInterval(sync,30000);
  const first=window.setTimeout(sync,600);
  window.addEventListener('focus',sync);window.addEventListener('ath-saved',sync);
  return()=>{alive=false;clearTimeout(first);clearInterval(timer);window.removeEventListener('focus',sync);window.removeEventListener('ath-saved',sync);};
 },[]);
 useEffect(()=>{if(!status)return;const t=setTimeout(()=>setStatus(''),5000);return()=>clearTimeout(t)},[status]);
 return status;
}
