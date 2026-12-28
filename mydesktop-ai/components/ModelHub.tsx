import React,{useEffect,useState} from 'react';
import {Activity,Check,Clock3,ExternalLink,KeyRound,Plus,RefreshCw,Upload,Download,AlertCircle,X} from 'lucide-react';
import {apiGet,apiPost} from '../services/apiClient';
const providers=[
 {id:'openai',name:'ChatGPT / Codex',letter:'O',accent:'#167d72',portal:'https://chatgpt.com/',api:'https://platform.openai.com/usage',hint:'在 ChatGPT 设置 → Usage 查看共享额度，或使用本地 Codex 快照。'},
 {id:'anthropic',name:'Claude / Claude Code',letter:'C',accent:'#c07b51',portal:'https://claude.ai/settings/usage',api:'https://platform.claude.com/',hint:'Claude 会员用量与 Claude API 账单分别管理。可记录官方 Usage 或 /usage 数据。'},
 {id:'gemini',name:'Gemini / Google AI',letter:'G',accent:'#4377ce',portal:'https://gemini.google.com/',api:'https://aistudio.google.com/usage',hint:'Google AI 会员与 API 项目限额分别查看。'},
 {id:'xai',name:'Grok / xAI',letter:'X',accent:'#323b4a',portal:'https://grok.com/',api:'https://console.x.ai/',hint:'在 Grok 账户查看会员信息；API 独立管理。'},
 {id:'deepseek',name:'DeepSeek',letter:'D',accent:'#426cca',portal:'https://chat.deepseek.com/',api:'https://platform.deepseek.com/',hint:'正式后端可读取 API 余额；不把 API 余额换算成会员额度。'},
 {id:'kimi',name:'Kimi / Kimi Code',letter:'K',accent:'#5966b9',portal:'https://www.kimi.com/',api:'https://platform.moonshot.cn/',hint:'记录个人计划与官方额度。'},
 {id:'minimax',name:'MiniMax',letter:'M',accent:'#a45bd0',portal:'https://www.minimax.io/',api:'https://platform.minimax.io/',hint:'记录 Coding Plan 或会员窗口；实际额度以官方为准。'},
 {id:'qwen',name:'Qwen / 通义',letter:'Q',accent:'#8671cf',portal:'https://chat.qwen.ai/',api:'https://bailian.console.aliyun.com/',hint:'记录会员额度或在控制台查看 API 用量。'},
 {id:'glm',name:'GLM / 智谱',letter:'Z',accent:'#3e76b3',portal:'https://chatglm.cn/',api:'https://open.bigmodel.cn/',hint:'记录个人计划与官方额度。'}
] as const;
type Id=typeof providers[number]['id'];
type WindowLimit={label:string;usedPercent:number;resetsAt:string|null};
type Membership={schema:'athelenena.usage/v1';provider:Id;plan:string;checkedAt:string;source:'manual'|'codex-cli'|'imported'|'demo';windows:WindowLimit[]};
type ApiReading={provider:Id;checkedAt:string;source:'provider-api';models?:string[];count?:number;partial?:boolean;balances?:{currency:string;total:string}[]};
export type HubData={memberships:Partial<Record<Id,Membership>>;api:Partial<Record<Id,ApiReading>>};
const EMPTY:HubData={memberships:{},api:{}};
const isProvider=(x:unknown):x is Id=>providers.some(p=>p.id===x);
function iso(x:unknown){if(typeof x!=='string'||!x.trim()||!Number.isFinite(Date.parse(x)))return null;return new Date(x).toISOString();}
function normalize(input:any,importing=false):Membership{
 if(!input||input.schema!=='athelenena.usage/v1'||!isProvider(input.provider)||!Array.isArray(input.windows)||input.windows.length>8)throw Error('请导入 athelenena.usage/v1 格式的额度快照。');
 const checked=iso(input.checkedAt);if(!checked||Date.parse(checked)>Date.now()+300000)throw Error('快照时间无效。');
 const windows=input.windows.map((w:any)=>{
  if(typeof w?.label!=='string'||!w.label.trim()||!Number.isFinite(w.usedPercent)||w.usedPercent<0||w.usedPercent>100||w.resetsAt&& !iso(w.resetsAt))throw Error('额度窗口格式无效。');
  return {label:w.label.trim().slice(0,48),usedPercent:w.usedPercent,resetsAt:iso(w.resetsAt)};
 });
 const source=importing?(input.source==='codex-cli'&&input.provider==='openai'?'codex-cli':'imported'):['manual','codex-cli','imported','demo'].includes(input.source)?input.source:'imported';
 return {schema:'athelenena.usage/v1',provider:input.provider,plan:typeof input.plan==='string'?input.plan.trim().slice(0,80):'',checkedAt:checked,source,windows};
}
function normalizeApi(r:any):ApiReading{
 if(!r||!isProvider(r.provider)||r.source!=='provider-api'||!iso(r.checkedAt))throw Error('API 回传格式不正确。');
 const result:ApiReading={provider:r.provider,checkedAt:iso(r.checkedAt)!,source:'provider-api'};
 if(Array.isArray(r.models)){result.models=r.models.filter((x:any)=>typeof x==='string').slice(0,100).map((x:string)=>x.slice(0,150));result.count=Number.isInteger(r.count)&&r.count>=0?r.count:result.models.length;result.partial=!!r.partial;}
 if(Array.isArray(r.balances))result.balances=r.balances.filter((x:any)=>['CNY','USD'].includes(x?.currency)&&typeof x.total==='string'&&/^\d+(\.\d+)?$/.test(x.total)).slice(0,4).map((x:any)=>({currency:x.currency,total:x.total}));
 return result;
}
export function loadHub(ownerId:string|undefined):HubData{
 if(!ownerId)return EMPTY;
 try{const raw=JSON.parse(localStorage.getItem('athelenena:model-hub:v1:'+ownerId)||'{}');const m:HubData={memberships:{},api:{}};for(const p of providers){try{if(raw.memberships?.[p.id])m.memberships[p.id]=normalize(raw.memberships[p.id]);}catch{}try{if(raw.api?.[p.id])m.api[p.id]=normalizeApi(raw.api[p.id]);}catch{}}return m;}catch{return EMPTY;}
}
export function storeHub(ownerId:string|undefined,data:HubData){if(!ownerId)return;try{localStorage.setItem('athelenena:model-hub:v1:'+ownerId,JSON.stringify(data))}catch{/* Keep session data available. */}}
const src=(m:Membership)=>({manual:'手动记录', 'codex-cli':'本地 Codex 导入',imported:'文件导入',demo:'虚拟演示'}[m.source]);
const formatTime=(s:string)=>new Date(s).toLocaleString('zh-CN',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
function expired(m:Membership,w:WindowLimit,now:number){return now-Date.parse(m.checkedAt)>86400000||!!w.resetsAt&&Date.parse(w.resetsAt)<=now;}
function resetText(w:WindowLimit,now:number){
 if(!w.resetsAt)return '重置时间未知';
 const mins=Math.ceil((Date.parse(w.resetsAt)-now)/60000);
 if(mins<=0)return '窗口已结束，需更新';
 if(mins>=1440)return Math.floor(mins/1440)+' 天 '+Math.floor((mins%1440)/60)+' 小时后重置';
 if(mins>=60)return Math.floor(mins/60)+' 小时 '+mins%60+' 分钟后重置';
 return mins+' 分钟后重置';
}
function useClock(){const [now,setNow]=useState(Date.now);useEffect(()=>{const i=setInterval(()=>setNow(Date.now()),60000);return()=>clearInterval(i)},[]);return now;}
export function ModelQuotaStrip({data,onOpen}:{data:HubData;onOpen:()=>void}){
 const now=useClock();const readings=providers.map(p=>({p,m:data.memberships[p.id]})).filter(x=>x.m&&x.m.windows.length).slice(0,3);
 return <button type="button" className="hub-strip" onClick={onOpen}><div><Activity size={14}/><strong>模型额度</strong><span>管理</span></div>{!readings.length?<small>尚未记录会员额度</small>:readings.map(({p,m})=>{const w=m!.windows.reduce((a,b)=>b.usedPercent>a.usedPercent?b:a);const stale=expired(m!,w,now);return <div className="hub-strip-row" key={p.id}><span>{p.name.split(' / ')[0]}{m!.source==='demo'?' · 演示':''}</span><span data-warning={!stale&&w.usedPercent>=80}>{stale?'待更新':Math.max(0,Math.round(100-w.usedPercent))+'% 剩余'}</span><span className="hub-strip-line"><i data-warning={w.usedPercent>=80} style={{width:w.usedPercent+'%',opacity:stale ? 0.4 : 1}}/></span></div>})}</button>;
}
function localInput(isoValue:string|null){if(!isoValue)return '';const d=new Date(isoValue);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
type EditWindow={label:string;used:string;reset:string};
const blankWindow=():EditWindow=>({label:'5 小时',used:'',reset:''});
export default function ModelHub({data,onChange}:{data:HubData;onChange:(data:HubData)=>void}){
 const [selected,setSelected]=useState<Id>('openai'),[editing,setEditing]=useState(false),[plan,setPlan]=useState(''),[wins,setWins]=useState<EditWindow[]>([blankWindow()]),[error,setError]=useState(''),[info,setInfo]=useState(''),[key,setKey]=useState(''),[consent,setConsent]=useState(false),[probe,setProbe]=useState<{enabled:boolean;providers:Id[]}|null>(null),[busy,setBusy]=useState(false);
 const now=useClock();const p=providers.find(x=>x.id===selected)!,m=data.memberships[selected],a=data.api[selected];
 const demo=!!document.getElementById('preview-bar');
 useEffect(()=>{apiGet<{enabled:boolean;providers:Id[]}>('/api/registry/model-probe',true).then(setProbe).catch(()=>setProbe({enabled:false,providers:[]}));},[]);
 const choose=(id:Id)=>{setSelected(id);setEditing(false);setKey('');setConsent(false);setError('');setInfo('');};
 const openEdit=()=>{setPlan(m?.plan||'');setWins(m?.windows.length?m.windows.map(w=>({label:w.label,used:String(w.usedPercent),reset:localInput(w.resetsAt)})):[blankWindow(),{label:'每周',used:'',reset:''}]);setEditing(true);setError('');};
 const save=()=>{try{const windows=wins.filter(w=>w.used.trim()!=='').map(w=>({label:w.label,usedPercent:Number(w.used),resetsAt:w.reset?new Date(w.reset).toISOString():null}));const record=normalize({schema:'athelenena.usage/v1',provider:selected,plan,checkedAt:new Date().toISOString(),source:'manual',windows});onChange({...data,memberships:{...data.memberships,[selected]:record}});setEditing(false);setError('');setInfo('已保存手动记录，不代表实时连接。');}catch(e){setError(e instanceof Error?e.message:'保存失败')}};
 const importFile=async(file:File)=>{try{if(file.size>50000)throw Error('额度快照最大 50 KB');const record=normalize(JSON.parse(await file.text()),true);const previous=data.memberships[record.provider];if(previous&&Date.parse(previous.checkedAt)>Date.parse(record.checkedAt)&&!confirm('这份快照比当前记录更旧，是否仍要替换？'))return;onChange({...data,memberships:{...data.memberships,[record.provider]:record}});choose(record.provider);setInfo('已导入额度快照。该数据是上次采集值，不是实时同步。');}catch(e){setError(e instanceof Error?e.message:'导入失败')}};
 const check=async()=>{if(!key||!consent||demo||!probe?.enabled||!probe.providers.includes(selected))return;const provider=selected,ephemeral=key.trim();setKey('');setConsent(false);setBusy(true);setError('');setInfo('');try{const reading=normalizeApi(await apiPost('/api/registry/model-probe',{provider,api_key:ephemeral,consent:true},true));if(reading.provider!==provider)throw Error('模型平台返回不匹配');onChange({...data,api:{...data.api,[provider]:reading}});setInfo('API 只读检查成功。已移除页面中的密钥。');}catch(e){setError(e instanceof Error?e.message:'连接检查失败');}finally{setBusy(false);}};
 const sample=()=>{const record:Membership={schema:'athelenena.usage/v1',provider:'openai',plan:'示例计划（非你的会员）',checkedAt:new Date().toISOString(),source:'demo',windows:[{label:'5 小时',usedPercent:36,resetsAt:new Date(Date.now()+2*3600000).toISOString()},{label:'每周',usedPercent:82,resetsAt:new Date(Date.now()+3*86400000).toISOString()}]};if(data.memberships.openai&&!confirm('覆盖当前 OpenAI 本机记录为虚拟示例？'))return;onChange({...data,memberships:{...data.memberships,openai:record}});choose('openai');};
 return <section className="hub-page"><header className="kb-header"><div><h1>模型与额度</h1><p>会员使用情况 · API 连接 · 重置时间</p></div><div className="kb-actions"><label className="kb-button kb-upload"><Upload size={15}/>导入额度快照<input type="file" aria-label="导入额度快照" accept=".json,application/json" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(f)void importFile(f)}}/></label>{demo&&<button className="kb-button" onClick={sample}>查看虚拟示例</button>}</div></header>
  <div className="hub-layout"><aside className="hub-providers"><h2>模型平台</h2>{providers.map(v=>{const reading=data.memberships[v.id],api=data.api[v.id];const warning=reading?.windows.some(w=>w.usedPercent>=80&&!expired(reading,w,now));return <button key={v.id} disabled={busy} data-active={selected===v.id} onClick={()=>choose(v.id)}><span className="hub-provider-icon" style={{color:v.accent,background:v.accent+'13'}}>{v.letter}</span><div><strong>{v.name}</strong><small>{reading?reading.source==='demo'?'虚拟示例':src(reading):api?'API 已检查':'未记录'}</small></div>{warning&&<AlertCircle size={16} color="#bc7a28"/>}</button>})}</aside>
  <div className="hub-content"><article className="hub-panel"><header className="hub-provider-title"><span className="hub-provider-icon big" style={{color:p.accent,background:p.accent+'13'}}>{p.letter}</span><div><h2>{p.name}</h2><p>{m?.plan||'未记录会员计划'}</p></div><a className="kb-button" href={p.portal} target="_blank" rel="noreferrer">官方账户 <ExternalLink size={14}/></a></header>
   <div className="hub-panel-heading"><h3><Activity size={17}/>个人会员额度</h3><button className="kb-button" disabled={busy} onClick={editing?()=>setEditing(false):openEdit}>{editing?'取消':'记录 / 更新'}</button></div>
   {m&&<p className="hub-source">{src(m)} · {formatTime(m.checkedAt)}{m.source==='demo'?' · 不代表实际会员数据':''}</p>}
   {editing?<div className="hub-edit"><label>会员计划（可选）<input placeholder="如 Plus / Pro / Max" value={plan} maxLength={80} onChange={e=>setPlan(e.target.value)}/></label>{wins.map((w,i)=><div className="hub-edit-window" key={i}><label>额度窗口<input aria-label={'窗口 '+(i+1)} maxLength={48} value={w.label} onChange={e=>setWins(prev=>prev.map((x,j)=>j===i?{...x,label:e.target.value}:x))}/></label><label>已使用 %<input type="number" min="0" max="100" step="any" aria-label={'已使用百分比 '+(i+1)} value={w.used} placeholder="未知" onChange={e=>setWins(prev=>prev.map((x,j)=>j===i?{...x,used:e.target.value}:x))}/></label><label>重置时间<input type="datetime-local" aria-label={'重置时间 '+(i+1)} value={w.reset} onChange={e=>setWins(prev=>prev.map((x,j)=>j===i?{...x,reset:e.target.value}:x))}/></label><button type="button" title="移除窗口" className="kb-icon" onClick={()=>setWins(prev=>prev.filter((_,j)=>j!==i))}><X size={16}/></button></div>)}<div className="kb-actions"><button className="kb-button" disabled={wins.length>=8} onClick={()=>setWins(prev=>[...prev,{label:'每日',used:'',reset:''}])}><Plus size={15}/>添加窗口</button><button className="kb-button kb-primary" onClick={save}>保存记录</button></div></div>:m?.windows.length?<div className="hub-windows">{m.windows.map((w,i)=>{const stale=expired(m,w,now);return <div className="hub-meter" key={i} data-stale={stale}><div><strong>{w.label}</strong><span data-warning={!stale&&w.usedPercent>=80}>{stale?'待更新':(100-w.usedPercent).toFixed(w.usedPercent%1?1:0)+'% 剩余'}</span></div><div className="hub-progress"><i data-warning={w.usedPercent>=80} style={{width:w.usedPercent+'%'}}/></div><small><Clock3 size={13}/>{resetText(w,now)} · 上次使用 {w.usedPercent}%</small>{!stale&&w.usedPercent>=80&&<small className="hub-warning">已接近额度上限</small>}</div>})}</div>:<div className="hub-empty"><Activity size={25}/><strong>尚未读取额度</strong><p>从官方账户查看，手动记录或导入快照。未知不等于 0%。</p></div>}
   {selected==='openai'&&<details className="kb-optional"><summary>读取已登录的本地 Codex 会员额度</summary><p>在安装并登录 Codex CLI 的电脑运行下方脚本。脚本仅调用官方只读 account/rateLimits/read，不读取或上传登录凭据；生成的 JSON 文件可在本页导入。</p><a className="kb-button" href="/athelenena-codex-quota.mjs" download><Download size={14}/>下载本地读取脚本</a><pre>node athelenena-codex-quota.mjs</pre><p>生成 athelenena-codex-quota.json；如文件已存在，请指定一个新文件名。需 Node.js 18+ 和 PATH 中的 Codex CLI。</p></details>}
   <p className="hub-muted">{p.hint}</p>
  </article><article className="hub-panel"><div className="hub-panel-heading"><h3><KeyRound size={17}/>API 连接与余额</h3><a className="kb-button" href={p.api} target="_blank" rel="noreferrer">API 控制台 <ExternalLink size={14}/></a></div>
   {a?<div className="hub-api-result"><p><Check size={15}/> API 只读检查 · {formatTime(a.checkedAt)}（历史结果）</p>{a.balances?.map(b=><p key={b.currency}>API 余额：<strong>{b.total} {b.currency}</strong></p>)}{a.models&&<details><summary>已返回 {a.count} 个模型{a.partial?'（本页）':''}</summary><div className="hub-model-names">{a.models.map((n,i)=><span key={i}>{n}</span>)}</div></details>}</div>:<p className="hub-muted">未检查 API。API 余额和会员额度相互独立。</p>}
   {!demo&&probe?.enabled&&probe.providers.includes(selected)?<div className="hub-key"><label>临时 API Key<input autoComplete="off" type="password" placeholder="仅用于本次只读检查" value={key} onChange={e=>setKey(e.target.value)}/></label><label className="hub-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>同意本站后端仅将此密钥发送到所选官方 API，进行只读检查；不保存密钥。</label><button className="kb-button kb-primary" disabled={!key.trim()||!consent||busy} onClick={()=>void check()}><RefreshCw size={15}/>{busy?'检查中…':'检查 API'}</button></div>:<p className="hub-muted">{demo?'Demo 不接收真实密钥。正式部署可使用支持的平台进行只读 API 检查。':'此平台暂无内置 API 检查适配器，请使用官方控制台。'}</p>}
  </article>{error&&<div className="hub-feedback error" role="alert">{error}</div>}{info&&<p className="hub-feedback" role="status">{info}</p>}<p className="hub-muted">个人额度快照和 API 检查结果仅保存于当前用户的本机浏览器，不同步登录信息。过期快照不会自动归零。{m&&<button type="button" onClick={()=>{const membership={...data.memberships};delete membership[selected];onChange({...data,memberships:membership});setEditing(false);setInfo('已清除本机额度记录。')}}>清除该会员记录</button>}</p></div></div>
 </section>;
}
