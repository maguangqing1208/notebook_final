import React,{useEffect,useState} from 'react';
import {apiGet,apiPost} from '../services/apiClient';
import {tesseractService} from '../services/tesseractService';
type Status={backend:string;model:string|null;configured:boolean;connection:string;routes:{path:string;method:string;input:string;type:string;output:string}[];limits:{text_chars:number;media_bytes:number}};
const style='px-3 py-2 rounded-lg border border-slate-700 bg-slate-900 text-slate-100 text-sm disabled:opacity-50';
const field='w-full bg-slate-950 text-slate-100 border border-slate-700 rounded-lg p-2';
const panel='p-4 rounded-2xl border border-slate-800 bg-slate-900/40';
const labels:Record<string,string>={'/api/ai/ocr-handwriting':'手写 / 图片识别','/api/ai/transcribe-audio':'语音转写','/api/ai/ocr-document':'PDF 内容提取','/api/ai/refine-markdown':'Markdown 整理','/api/ai/convert-to-latex':'公式 / LaTeX','/api/ai/generate-timeline':'时间线提取'};
const dataUrl=(file:File)=>new Promise<string>((resolve,reject)=>{if(!file.size||file.size>8_000_000){reject(Error('文件最大 8 MB'));return;}const r=new FileReader();r.onerror=()=>reject(Error('读取失败'));r.onload=()=>resolve(String(r.result));r.readAsDataURL(file);});
export default function RecognitionPanel(){
 const [status,setStatus]=useState<Status|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[route,setRoute]=useState('/api/ai/ocr-handwriting'),[file,setFile]=useState<File|null>(null),[text,setText]=useState(''),[result,setResult]=useState(''),[consent,setConsent]=useState(false),[lang,setLang]=useState('zh-CN'),[probe,setProbe]=useState('');
 const run=async(fn:()=>Promise<void>)=>{setBusy(true);setError('');try{await fn();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false)}};
 const refresh=()=>run(async()=>{setStatus(await apiGet<Status>('/api/ai/status',true));setProbe('')});
 useEffect(()=>{void refresh()},[]);
 const selected=status?.routes.find(r=>r.path===route);
 const local=route==='local-ocr';
 async function test(){
  setResult('');
  if(local){if(!file)throw Error('请选择图片');const r=await tesseractService.recognizeWithConfidence(await dataUrl(file),lang);setResult(r.text+'\n\n识别置信度：'+r.confidence.toFixed(1));return;}
  if(!consent)throw Error('请确认发送资料到配置的模型服务');if(!selected)throw Error('接口尚未加载');
  const payload:Record<string,unknown>={consent:true};payload[selected.input]=selected.type==='text'?text:file?await dataUrl(file):'';
  const reply=await apiPost<{text?:string;items?:unknown[]}>(route,payload,true);setResult(reply.text??JSON.stringify(reply.items,null,2));
 }
 return <div className="space-y-4"><div className={panel+' space-y-2'}>
  <h2 className="text-lg font-bold">识别服务与 API 检测</h2>
  <p className="text-slate-400 text-sm">此页区分配置状态和真实请求结果。测试不会自动发送文件。请勿上传凭证或敏感信息。</p>
  <div className="flex flex-wrap gap-2 items-center text-sm"><span className="rounded bg-slate-800 px-2 py-1">后端：{status?.backend||'待检测'}</span><span className="rounded bg-slate-800 px-2 py-1">模型：{status?.model||'未配置'}</span><span className="rounded bg-slate-800 px-2 py-1">{status?.configured?'配置存在，待实际验证':'识别服务待配置'}</span></div>
  <button className={style} disabled={busy} onClick={()=>void refresh()}>刷新状态</button>{status?.configured&&<button className={style} disabled={busy} onClick={()=>{if(confirm('调用已配置模型执行一个短请求，可能消耗少量 API 配额，确认测试？'))void run(async()=>{const p=await apiPost<{ok:boolean;model:string;latency_ms:number}>('/api/ai/probe',{confirm:true},true);setProbe(p.ok?'模型测试通过 · '+p.model+' · '+p.latency_ms+' ms':'测试未通过')});}}>测试模型连接</button>}{probe&&<p className="text-emerald-300">{probe}</p>}
 </div>{error&&<p role="alert" className="text-red-300">{error}</p>}
 <div className={panel+' space-y-3'}><h2 className="font-bold">手动测试识别</h2>
 <select className={field} value={route} onChange={e=>{setRoute(e.target.value);setFile(null);setText('');setResult('');setConsent(false)}}><option value="local-ocr">浏览器 OCR · Tesseract.js</option>{Object.entries(labels).map(([path,label])=><option key={path} value={path}>{label}</option>)}</select>
 {local?<><label className="text-sm">OCR 语言<select className={field} value={lang} onChange={e=>setLang(e.target.value)}><option value="zh-CN">简体中文 + English</option><option value="zh-TW">繁体中文 + English</option><option value="en">English</option><option value="ja">日本語</option><option value="fr">Français</option></select></label><p className="text-xs text-slate-400">图像由浏览器 OCR Worker 处理；首次使用可能需要联网获取 OCR 语言资源。</p></>:<p className="text-xs text-slate-400">{route} · Bearer 认证 · {status?.configured?'配置存在':'未配置模型'}</p>}
 {local||selected?.type!=='text'?<input key={route} type="file" className={field} accept={local||selected?.type==='image'?'image/*':selected?.type==='audio'?'audio/*':'application/pdf'} onChange={e=>setFile(e.target.files?.[0]||null)}/>:<textarea className={field} rows={5} placeholder="输入需要处理的文字" value={text} onChange={e=>setText(e.target.value)}/>}
 {!local&&<label className="flex items-center gap-2 text-sm text-slate-300"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>我确认向配置的模型服务发送选定内容</label>}
 <button className={style} disabled={busy||(!local&&(!status?.configured||!consent))||(local||selected?.type!=='text'?!file:!text.trim())} onClick={()=>void run(test)}>{busy?'处理中…':'执行测试'}</button>
 {result&&<><label className="text-xs text-slate-400">识别结果（请核对原始资料）</label><textarea className={field} rows={7} value={result} onChange={e=>setResult(e.target.value)}/></>}
 </div>
 <div className={panel}><h2 className="font-bold mb-2">已登记接口</h2>{(status?.routes||[]).map(r=><div key={r.path} className="border-t border-slate-800 py-2 text-sm"><strong>{labels[r.path]||r.path}</strong><code className="block text-xs text-cyan-300 break-all">{r.method} {r.path}</code><p className="text-xs text-slate-400">输入 {r.input} · 输出 {r.output}</p></div>)}</div></div>
}
