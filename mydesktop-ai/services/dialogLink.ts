import {useEffect,useRef,useState} from 'react';
import {textCapable} from '../dialog-models.mjs';
import {apiGet,apiPost} from './apiClient';

export type ChatModel={id:string;name:string;model:string;provider:string;kind:'bridge'|'api'|'workspace'|'demo'};
const names:Record<string,string>={openai:'OpenAI',anthropic:'Claude',xai:'Grok',gemini:'Gemini',deepseek:'DeepSeek'};
const target=(kind:ChatModel['kind'],provider:string,model:string):ChatModel=>({
  id:[kind,provider,model].join('/'),kind,provider,model,
  name:kind==='demo'?model:(kind==='workspace'?'工作区':names[provider])+' · '+model.replace(/^models\//,'')
});
export const demoModels=[target('demo','local','提炼助手'),target('demo','local','核对助手')];
type Ticket={port:number;ticket:string};
async function localRequest(pair:Ticket,payload:any,signal?:AbortSignal){
  const controller=new AbortController(),stop=()=>controller.abort();
  const timer=setTimeout(stop,100000);
  if(signal?.aborted)stop();else signal?.addEventListener('abort',stop,{once:true});
  try{
    const response=await fetch('http://127.0.0.1:'+pair.port+'/dialog',{
      method:'POST',mode:'cors',cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',
      headers:{'Content-Type':'application/json','X-Athelenena-Session':pair.ticket},
      body:JSON.stringify(payload),signal:controller.signal
    });
    const data=await response.json();
    if(!response.ok)throw Error(data.error||'配对无效。');
    return data;
  }catch(e){if(signal?.aborted)throw e;throw Error(e instanceof TypeError?'无法连接本机。请确认工具还在运行，并允许浏览器访问本地网络。':e instanceof Error?e.message:'本机连接失败。');}
  finally{clearTimeout(timer);signal?.removeEventListener('abort',stop);}
}

export function useDialogLink(demo:boolean,remote:any[],sessions:any,ownerId?:string){
  const pair=useRef<Ticket|null>(null),current=useRef(0);
  const [local,setLocal]=useState<ChatModel[]>([]);
  const [workspace,setWorkspace]=useState('');
  const [message,setMessage]=useState(''),[connecting,setConnecting]=useState(false);
  const disconnect=()=>{current.current++;pair.current=null;setLocal([]);setMessage('');setConnecting(false);};
  const link=async(p:Ticket)=>{
    const rev=++current.current;setConnecting(true);setMessage('');
    try{
      const result=await localRequest(p,{action:'list'});
      if(rev!==current.current)return;
      const options:ChatModel[]=result.models.filter((m:any)=>textCapable(m.provider,m.model)).map((m:any)=>target('bridge',m.provider,m.model));
      if(!options.length)throw Error('没有可对话的模型，请检查本机 API 权限。');
      pair.current=p;setLocal(options);
    }catch(e){if(rev===current.current){pair.current=null;setLocal([]);setMessage(e instanceof Error?e.message:'连接失败。');}}
    finally{if(rev===current.current)setConnecting(false);}
  };
  const connect=(code:string)=>{
    const match=/^(\d{1,5})\.([0-9a-f]{48})$/.exec(code.trim());
    if(!match||Number(match[1])<1024||Number(match[1])>65535){setMessage('请输入本机工具显示的临时配对码。');return;}
    return link({port:Number(match[1]),ticket:match[2]});
  };
  useEffect(()=>{
    let alive=true;disconnect();setWorkspace('');
    if(!demo)void apiGet<any>('/api/registry/dialog',true).then(r=>{if(alive&&typeof r.model==='string')setWorkspace(r.model);}).catch(()=>{});
    const timer=setInterval(()=>{if(pair.current&&!document.hidden)void link(pair.current);},60000);
    return()=>{alive=false;current.current++;pair.current=null;clearInterval(timer);};
  },[demo,ownerId]);
  const models:ChatModel[]=[...local];
  if(workspace)models.push(target('workspace','workspace',workspace));
  for(const row of remote){
    const session=sessions.current.get(row.provider);
    if(!session?.reading||Date.now()-Date.parse(row.checkedAt)>420000)continue;
    for(const model of row.models)if(textCapable(row.provider,model)&&!models.some(x=>x.provider===row.provider&&x.model===model))models.push(target('api',row.provider,model));
  }
  const invoke=async(chosen:ChatModel,payload:any,signal:AbortSignal)=>{
    if(signal.aborted)throw Error('已停止。');
    const item=models.find(x=>x.id===chosen.id);
    if(!item||item.kind==='demo')throw Error('所选模型已断开，请重新连接。');
    const body={...payload,provider:item.provider,model:item.model};
    if(item.kind==='bridge'){
      if(!pair.current)throw Error('请重新配对本机。');
      return (await localRequest(pair.current,{...body,action:'generate'},signal)).text;
    }
    if(item.kind==='api'){
      const s=sessions.current.get(item.provider);
      if(!s?.key||!s.reading?.models?.includes(item.model))throw Error('模型已断开。');
      body.api_key=s.key;
    }
    return (await apiPost<{text:string}>('/api/registry/dialog',body,true,signal)).text;
  };
  return {models,local,workspace,connect,disconnect,message,connecting,invoke};
}
