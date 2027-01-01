import React,{useState} from 'react';
import {apiPost} from '../services/apiClient';
import BrandMark from './BrandMark';
import {X,Check,HardDrive} from 'lucide-react';
export const FREE_STORAGE_BYTES=30000000;
export type StorageStatus={workspace_bytes:number;agent_bytes:number;archive_bytes:number;used_bytes:number;limit_bytes:number;free_bytes:number;plan:'free'|'paid';checkout_available:boolean;paid_capacity_bytes:number|null;demo?:boolean};
const fmt=(n:number)=>n>=1e9?(n/1e9).toFixed(1)+' GB':n>=1e6?(n/1e6).toFixed(1)+' MB':n>=1000?(n/1000).toFixed(1)+' KB':n+' B';
export default function StorageUpgrade({lang,status,loading,statusError,localUsedBytes,onRefresh,onClose}:{lang:string;status:StorageStatus|null;loading:boolean;statusError:string;localUsedBytes:number;onRefresh:()=>Promise<void>;onClose:()=>void}){
 const zh=lang.startsWith('zh'),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 const paid=status?.plan==='paid',capacity=status?.limit_bytes||FREE_STORAGE_BYTES,used=Math.max(status?.used_bytes||0,localUsedBytes);
 const upgrade=async()=>{setBusy(true);setError('');setMessage('');try{
   const result=await apiPost<{url?:string;demo?:boolean}>(paid?'/api/billing/portal':'/api/billing/checkout',{},true);
   if(result.demo){await onRefresh();setMessage(zh?(paid?'模拟订阅已更新，不发生扣费。':'模拟升级成功，不发生扣费。'):'Demo subscription updated. No charge.');return;}
   if(result.url){const u=new URL(result.url);if(u.protocol!=='https:'||!['checkout.stripe.com','billing.stripe.com'].includes(u.hostname))throw Error('Invalid billing destination');window.location.assign(u.href);return;}
   throw Error('Billing destination unavailable');
 }catch(e){setError(e instanceof Error?e.message:String(e));}finally{setBusy(false);}};
 return <div className="fixed inset-0 z-[240] bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={zh?'存储空间升级':'Storage upgrade'}>
 <section className="w-full max-w-xl max-h-[92dvh] overflow-y-auto bg-slate-950 border border-slate-700 rounded-3xl p-6 space-y-5 shadow-2xl">
 <header className="flex items-start gap-3"><BrandMark size={48}/><div className="flex-1"><h2 className="text-xl font-black">{zh?'athelenena 存储升级':'athelenena Storage'}</h2><p className="text-sm text-slate-400">{zh?'所有 AI 工作台功能免费。仅为额外存储空间付费。':'All AI Workspace features are free. Pay only for extra storage.'}</p></div><button onClick={onClose} aria-label={zh?'关闭':'Close'} className="p-2 rounded-lg hover:bg-slate-800"><X size={18}/></button></header>
 {status?.demo&&<div className="rounded-lg border border-amber-600/40 bg-amber-900/20 text-amber-200 text-xs p-2">{zh?'模拟计费：不请求付款、不产生订阅，不连接 Stripe。':'Billing simulation — no payment or subscription is created.'}</div>}
 <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-4 space-y-2"><div className="flex items-center gap-2"><HardDrive size={16}/><strong>{zh?'已使用空间':'Used storage'}</strong><span className="ml-auto text-xs text-indigo-200">{fmt(used)} / {fmt(capacity)}</span></div><div className="rounded-full h-2 bg-slate-800 overflow-hidden"><div className="h-full bg-indigo-400" style={{width:Math.min(100,used/capacity*100)+'%'}}/></div>{status&&<div className="grid grid-cols-3 gap-2 text-xs text-slate-400"><span>{zh?'笔记':'Notes'} {fmt(Math.max(status.workspace_bytes,localUsedBytes-status.agent_bytes-status.archive_bytes))}</span><span>Agent {fmt(status.agent_bytes)}</span><span>{zh?'归档':'Archives'} {fmt(status.archive_bytes)}</span></div>}</div>
 <div className="grid md:grid-cols-2 gap-3">
 <div className="rounded-2xl p-4 border border-slate-700 bg-slate-900/30"><h3 className="font-bold">{zh?'免费方案':'Free'}</h3><p className="text-2xl font-black my-2">30 MB</p><p className="text-sm text-slate-300 flex items-center gap-1"><Check size={15}/>{zh?'全部 AI 工作台功能':'All AI Workspace features'}</p>{!paid&&<p className="text-xs text-emerald-300 mt-2">{zh?'当前方案':'Current plan'}</p>}</div>
 <div className="rounded-2xl p-4 border border-indigo-400/50 bg-indigo-700/10"><h3 className="font-bold text-indigo-200">{zh?'存储升级':'Expanded Storage'}</h3><p className="text-2xl font-black my-2">{status?.paid_capacity_bytes?fmt(status.paid_capacity_bytes):(zh?'更大空间':'More storage')}</p><p className="text-xs text-slate-300">{zh?'正式容量及价格由 Stripe 方案配置；支付前显示实际金额。':'Capacity and price are configured by Stripe and shown before payment.'}</p>{paid&&<p className="text-xs text-emerald-300 mt-2">{zh?'当前方案':'Current plan'}</p>}</div>
 </div>
 {statusError&&<p className="text-xs text-amber-300">{zh?'无法读取计费状态，暂按免费额度处理。':'Billing status unavailable; free limit applies.'}</p>}
 {error&&<p className="text-sm text-red-300" role="alert">{error}</p>}{message&&<p className="text-sm text-green-300" role="status">{message}</p>}
 <div className="flex gap-2"><button type="button" disabled={busy||loading||!status?.checkout_available} onClick={()=>void upgrade()} className="flex-1 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 py-3 text-sm font-bold text-white">{busy?(zh?'处理中…':'Working…'):status?.demo?(paid?(zh?'模拟管理订阅':'Demo manage'):(zh?'模拟升级':'Simulate upgrade')):paid?(zh?'管理订阅':'Manage subscription'):(zh?'付费升级空间':'Upgrade storage')}</button><button onClick={()=>void onRefresh()} disabled={loading} className="rounded-xl border border-slate-700 px-4 text-sm">{zh?'刷新状态':'Refresh'}</button></div>
 {!status?.checkout_available&&!loading&&<p className="text-xs text-slate-400">{zh?'支付尚未配置。免费工作台仍可使用。':'Billing not configured. Free tools remain available.'}</p>}
 <p className="text-xs text-slate-500">{zh?'超过额度时暂停新增存储；可继续读取、导出和删除既有内容。':'When over quota, new retained data is paused; existing content remains readable, exportable and removable.'}</p>
 </section></div>;
}
