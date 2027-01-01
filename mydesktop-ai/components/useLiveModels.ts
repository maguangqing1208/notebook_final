import {useEffect,useRef,useState} from 'react';
import {useDialogLink} from '../services/dialogLink';
import {apiPost} from '../services/apiClient';
import {API_INTERVAL,API_TTL,FEED_TTL,demoReading,liveReading,summarize} from '../services/liveModels.mjs';
import {fileLink,readModelFile} from '../services/modelFile.mjs';

type ApiSession={key:string;pending:boolean;due:number;reading:any};
type Reader=FileSystemFileHandle & {queryPermission:()=>Promise<PermissionState>;requestPermission:()=>Promise<PermissionState>};
type LiveRow={id:string;defaultModel:string;plan:string;models:string[];windows:{label:string;usedPercent:number;resetsAt:string|null}[];
  balances:{currency:string;total:string}[];partial:boolean;checkedAt:string;sources:any[]};

export function useLiveModels(ownerId?:string){
  const demo=!!document.getElementById('preview-bar');
  const supported=typeof (window as any).showOpenFilePicker==='function';
  const [now,setNow]=useState(Date.now);
  const [sample,setSample]=useState(0);
  const [local,setLocal]=useState<any[]>([]);
  const [remote,setRemote]=useState<any[]>([]);
  const [linked,setLinked]=useState(false);
  const [needsPermission,setNeedsPermission]=useState(false);
  const [localStatus,setLocalStatus]=useState('');
  const [apiStatus,setApiStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const [localBusy,setLocalBusy]=useState(false);
  const [focus,setFocus]=useState('');
  const sessions=useRef(new Map<string,ApiSession>());
  const dialog=useDialogLink(demo,remote,sessions,ownerId);
  const link=useRef<Reader|null>(null);
  const serial=useRef(0);
  const mounted=useRef(false);
  const lastRead=useRef(0);
  const publish=()=>{
    const values=Array.from(sessions.current.values());
    setRemote(values.map(v=>v.reading).filter(Boolean));
    setBusy(values.some(v=>v.pending));
  };
  const syncAPI=async(id:string,session:ApiSession)=>{
    if(demo||session.pending||!session.key||sessions.current.get(id)!==session)return;
    session.pending=true;publish();
    try{
      const raw=await apiPost<any>('/api/registry/model-probe',{provider:id,api_key:session.key,consent:true},true);
      if(sessions.current.get(id)!==session)return;
      const verified=liveReading(raw,Date.now(),API_TTL);
      if(!verified||verified.provider!==id||verified.source!=='provider-api')throw Error('invalid');
      if(!session.reading)setFocus(id);
      session.reading=verified;session.due=Date.now()+API_INTERVAL;
      setApiStatus('');setSample(0);setNow(Date.now());
    }catch(e:any){
      if(sessions.current.get(id)!==session)return;
      // Never keep displaying a previous result as live after a failed check.
      const retry=!!session.reading&&(!e?.status||e.status>=500||e.status===429);
      session.reading=null;
      if(retry){session.due=Date.now()+API_INTERVAL;setApiStatus('连接中断，已隐藏相关信息，5 分钟后重试。');}
      else{session.key='';sessions.current.delete(id);setApiStatus('连接验证失败，已移除本次密钥。请核对平台、权限或网络后重试。');}
    }finally{session.pending=false;if(mounted.current)publish();}
  };
  const connectAPI=(id:string,key:string)=>{
    if(demo||!key||!ownerId||sessions.current.has(id))return;
    const session={key,pending:false,due:0,reading:null};
    sessions.current.set(id,session);
    return syncAPI(id,session);
  };
  const removeAPI=(id:string)=>{
    const s=sessions.current.get(id);if(s)s.key='';
    sessions.current.delete(id);publish();setApiStatus('');
  };
  const poll=async(handle:Reader,first=false)=>{
    const n=++serial.current;
    lastRead.current=Date.now();setLocalBusy(true);
    try{
      const result=await readModelFile(handle);
      if(n!==serial.current||!mounted.current)return false;
      link.current=handle;setLinked(true);setNeedsPermission(false);
      setLocal(result.readings);setLocalStatus(result.message);setNow(Date.now());
      if(result.readings.length){
        setSample(0);
        if(first)setFocus(result.readings[0].provider);
      }
      return true;
    }catch(e:any){
      if(n!==serial.current)return false;
      if(handle===link.current){
        setLocal([]);
        if(e.name==='NotAllowedError')setNeedsPermission(true);
      }
      setLocalStatus(e.name==='NotAllowedError'?'需要重新授权读取状态文件。':e.name==='NotFoundError'?'找不到状态文件，请重新选择。':e.name==='Error'?e.message:'读取失败，请重新选择状态文件。');
      return false;
    }finally{if(n===serial.current)setLocalBusy(false);}
  };
  const chooseFile=async(remember:boolean)=>{
    if(!supported)return;
    try{
      const [handle]=await (window as any).showOpenFilePicker({multiple:false,types:[{description:'athelenena 本地状态',accept:{'application/json':['.json']}}]});
      if(!mounted.current||!await poll(handle,true)||!mounted.current)return;
      if(!demo)await fileLink(ownerId,remember?'set':'clear',handle).catch(()=>setLocalStatus('本次可用，浏览器未能保存连接权限。'));
    }catch(e:any){if(e.name!=='AbortError')setLocalStatus('无法选择文件，请在支持本地文件权限的浏览器中独立打开网站。');}
  };
  const forget=()=>{
    serial.current++;link.current=null;setLocal([]);setLinked(false);setNeedsPermission(false);setLocalStatus('');setLocalBusy(false);
    if(!demo)void fileLink(ownerId,'clear').catch(()=>setLocalStatus('本次已断开。请在浏览器中撤销文件访问权限。'));
  };
  const resume=async()=>{
    const handle=link.current;
    if(!handle)return;
    try{const permission=await handle.requestPermission();
      if(link.current===handle&&permission==='granted')await poll(handle,true);
    }catch{setLocalStatus('无法恢复读取，请重新选择文件。');}
  };
  const tick=(force=false)=>{
    if(document.visibilityState==='hidden'&&!force)return;
    if(!sample&&!link.current&&!sessions.current.size)return;
    const at=Date.now();setNow(at);
    if(link.current&&!needsPermission&&!localBusy&&(force||at-lastRead.current>=9500))void poll(link.current);
    for(const [id,session] of sessions.current)if(force||at>=session.due)void syncAPI(id,session);
  };
  const ticker=useRef(tick);ticker.current=tick;
  useEffect(()=>{
    mounted.current=true;
    let alive=true;
    if(!demo&&supported&&ownerId){
      const version=serial.current;
      void fileLink(ownerId,'get').then(async (handle:any)=>{
        if(!handle)return;
        const permission=await handle.queryPermission();
        if(!alive||version!==serial.current||link.current)return;
        link.current=handle;setLinked(true);
        if(permission==='granted')await poll(handle);else setNeedsPermission(true);
      }).catch(()=>{});
    }
    const wake=()=>ticker.current();
    const loop=setInterval(wake,5000);
    document.addEventListener('visibilitychange',wake);window.addEventListener('online',wake);
    return()=>{
      alive=false;mounted.current=false;serial.current++;link.current=null;
      for(const session of sessions.current.values())session.key='';
      sessions.current.clear();clearInterval(loop);
      document.removeEventListener('visibilitychange',wake);window.removeEventListener('online',wake);
    };
  },[ownerId,demo,supported]);
  const rows:LiveRow[]=summarize([
    ...local.map(r=>liveReading(r,now,FEED_TTL)),
    ...remote.filter(r=>!local.some(l=>l.source==='provider-api'&&l.provider===r.provider&&liveReading(l,now))).map(r=>liveReading(r,now,API_TTL)),
    ...(demo&&sample?[demoReading(sample,now)]:[])
  ],now);
  for(const item of dialog.local){
    let r=rows.find(x=>x.id===item.provider);
    if(!r){
      r={id:item.provider,defaultModel:'',plan:'',models:[],windows:[],balances:[],partial:false,checkedAt:new Date(now).toISOString(),sources:[{source:'bridge'}]};
      rows.push(r);
    }
    if(!r.models.includes(item.model))r.models.push(item.model);
  }
  return {demo,dialog,supported,rows,now,busy,localBusy,localStatus,apiStatus,linked,needsPermission,
    chooseFile,forget,resume,connectAPI,removeAPI,sessions:[...sessions.current.keys()],focus,setFocus,
    refresh:()=>tick(true),sample,
    toggleSample:()=>{const t=Date.now();setNow(t);setSample(sample?0:t);setFocus('openai');}};
}
export type LiveModels=ReturnType<typeof useLiveModels>;
