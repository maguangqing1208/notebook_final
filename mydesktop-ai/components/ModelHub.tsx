import BrandMark from './BrandMark';
import {remaining} from '../services/liveModels.mjs';
import type {LiveModels} from './useLiveModels';
import React,{useEffect,useState} from 'react';
import {Activity,Check,Clock3,ExternalLink,KeyRound,Plus,RefreshCw,Upload,Download,AlertCircle,X} from 'lucide-react';
import {apiGet} from '../services/apiClient';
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
function localInput(isoValue:string|null){if(!isoValue)return '';const d=new Date(isoValue);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
type EditWindow={label:string;used:string;reset:string};
const blankWindow=():EditWindow=>({label:'5 小时',used:'',reset:''});
type HistoryProps={data:HubData;onChange:(data:HubData)=>void};
function Records({data,onChange}:HistoryProps){
 const [selected,setSelected]=useState<Id>(()=>providers.find(v=>data.memberships[v.id]||data.api[v.id])?.id||'openai');
 const [editing,setEditing]=useState(false),[plan,setPlan]=useState(''),[wins,setWins]=useState<EditWindow[]>([blankWindow()]),[error,setError]=useState(''),[info,setInfo]=useState('');
 const now=useClock(),m=data.memberships[selected],a=data.api[selected];
 const choose=(id:Id)=>{setSelected(id);setEditing(false);setError('');setInfo('');};
 const openEdit=()=>{setPlan(m?.plan||'');setWins(m?.windows.length?m.windows.map(w=>({label:w.label,used:String(w.usedPercent),reset:localInput(w.resetsAt)})):[blankWindow(),{label:'每周',used:'',reset:''}]);setEditing(true);setError('');};
 const save=()=>{try{const windows=wins.filter(w=>w.used.trim()!=='').map(w=>({label:w.label,usedPercent:Number(w.used),resetsAt:w.reset?new Date(w.reset).toISOString():null}));const record=normalize({schema:'athelenena.usage/v1',provider:selected,plan,checkedAt:new Date().toISOString(),source:'manual',windows});onChange({...data,memberships:{...data.memberships,[selected]:record}});setEditing(false);setError('');setInfo('已保存手动记录，不代表实时连接。');}catch(e){setError(e instanceof Error?e.message:'保存失败')}};
 const importFile=async(file:File)=>{try{if(file.size>50000)throw Error('额度快照最大 50 KB');const record=normalize(JSON.parse(await file.text()),true);const previous=data.memberships[record.provider];if(previous&&Date.parse(previous.checkedAt)>Date.parse(record.checkedAt)&&!confirm('这份快照比当前记录更旧，是否仍要替换？'))return;onChange({...data,memberships:{...data.memberships,[record.provider]:record}});choose(record.provider);setInfo('已导入额度快照。该数据是上次采集值，不是实时同步。');}catch(e){setError(e instanceof Error?e.message:'导入失败')}};
 return <div className="hub-panel hub-records">
  <div className="hub-panel-heading">
   <label>本机历史记录<select aria-label="历史记录平台" value={selected} onChange={e=>choose(e.target.value as Id)}>{providers.map(v=><option key={v.id} value={v.id}>{v.name}{data.memberships[v.id]||data.api[v.id]?' · 有记录':''}</option>)}</select></label>
   <div className="kb-actions"><label className="kb-button kb-upload"><Upload size={15}/>导入快照<input type="file" aria-label="导入额度快照" accept=".json,application/json" onChange={e=>{const f=e.currentTarget.files?.[0];e.currentTarget.value='';if(f)void importFile(f)}}/></label>
   <button className="kb-button" onClick={editing?()=>setEditing(false):openEdit}>{editing?'取消':'手动记录'}</button></div>
  </div>
  <p className="hub-muted">仅保存在当前浏览器。手动记录和普通快照不会建立连接，也不会显示在左下角。</p>
  {m&&<p className="hub-source">{m.plan} · {src(m)} · {formatTime(m.checkedAt)}</p>}
   {editing?<div className="hub-edit"><label>会员计划（可选）<input placeholder="如 Plus / Pro / Max" value={plan} maxLength={80} onChange={e=>setPlan(e.target.value)}/></label>{wins.map((w,i)=><div className="hub-edit-window" key={i}><label>额度窗口<input aria-label={'窗口 '+(i+1)} maxLength={48} value={w.label} onChange={e=>setWins(prev=>prev.map((x,j)=>j===i?{...x,label:e.target.value}:x))}/></label><label>已使用 %<input type="number" min="0" max="100" step="any" aria-label={'已使用百分比 '+(i+1)} value={w.used} placeholder="未知" onChange={e=>setWins(prev=>prev.map((x,j)=>j===i?{...x,used:e.target.value}:x))}/></label><label>重置时间<input type="datetime-local" aria-label={'重置时间 '+(i+1)} value={w.reset} onChange={e=>setWins(prev=>prev.map((x,j)=>j===i?{...x,reset:e.target.value}:x))}/></label><button type="button" title="移除窗口" className="kb-icon" onClick={()=>setWins(prev=>prev.filter((_,j)=>j!==i))}><X size={16}/></button></div>)}<div className="kb-actions"><button className="kb-button" disabled={wins.length>=8} onClick={()=>setWins(prev=>[...prev,{label:'每日',used:'',reset:''}])}><Plus size={15}/>添加窗口</button><button className="kb-button kb-primary" onClick={save}>保存记录</button></div></div>:m?.windows.map((w,i)=><p className="hub-muted" key={i}>{w.label} · 上次剩余 {remaining(w)}% · {expired(m,w,now)?'已过期':resetText(w,now)}</p>)}
 {a&&<p className="hub-muted">上次 API 检查 · {formatTime(a.checkedAt)} {a.models?.join(' · ')} {a.balances?.map(b=>b.total+' '+b.currency).join(' / ')}</p>}
 {error&&<p role="alert" className="hub-feedback error">{error}</p>}{info&&<p role="status" className="hub-feedback">{info}</p>}
 {(m||a)&&<div><button className="kb-button" onClick={()=>{
  const memberships={...data.memberships},api={...data.api};
  delete memberships[selected];delete api[selected];onChange({memberships,api});setEditing(false);setInfo('已清除所选记录。');
 }}>清除该平台的历史记录</button></div>}
 </div>;
}

type Row=LiveModels['rows'][number];
const lookup=(id:string)=>providers.find(p=>p.id===id)!;
const title=(row:Row)=>row.id==='openai'?(row.sources.some(s=>s.source==='codex-cli'||s.source==='demo')?'Codex':'OpenAI API'):lookup(row.id).name.split(' / ')[0];
const balance=(row:Row)=>row.balances.map(b=>b.total+' '+b.currency).join(' · ');
const updated=(s:string)=>new Date(s).toLocaleTimeString('zh-CN',{hour12:false});
function Gauge({window:win,platform,mini=false}:{window:WindowLimit;platform:string;mini?:boolean}){
  const pct=remaining(win);
  return <span className={mini?'hub-strip-line':'hub-progress'} role="progressbar" aria-valuemin={0}
    aria-valuemax={100} aria-valuenow={pct} aria-label={platform+' '+win.label+' 剩余额度'}>
    <i data-warning={pct<=20} style={{width:pct+'%'}}/>
  </span>;
}
export function ModelQuotaStrip({live,onOpen}:{live:LiveModels;onOpen:()=>void}){
  if(!live.rows.length)return null;
  return <section className="hub-strip" aria-label="模型额度">
    <button type="button" className="live-strip-heading" onClick={onOpen}><Activity size={15}/><strong>剩余额度</strong><span>{live.sample?'模拟 · ':''}管理</span></button>
    <div className="live-strip-list">{live.rows.map(row=><button type="button" key={row.id}
     className="live-strip-item" onClick={()=>{live.setFocus(row.id);onOpen();}}>
      {row.windows.length?row.windows.map((w,i)=><span key={i} className="hub-strip-row" title={resetText(w,live.now)}>
        <span>{title(row)} · {w.label}</span><span data-warning={remaining(w)<=20}>{remaining(w)}%</span>
        <Gauge window={w} platform={title(row)} mini/>
      </span>):<span className="hub-strip-row"><span>{title(row)}</span><span>{balance(row)||row.models.length+' 个模型'}</span></span>}
    </button>)}</div>
  </section>;
}

function ConnectPanel({live}:{live:LiveModels}){
  const [remember,setRemember]=useState(false),[code,setCode]=useState('');
  const [probe,setProbe]=useState<Id[]>([]);
  const [selected,setSelected]=useState<Id|' ' >(' ');
  const [key,setKey]=useState(''),[consent,setConsent]=useState(false);
  useEffect(()=>{
    if(live.demo)return;
    let stop=false;
    apiGet<{enabled:boolean;providers:Id[]}>('/api/registry/model-probe',true)
      .then(r=>{if(!stop&&r.enabled&&Array.isArray(r.providers))setProbe(r.providers.filter(isProvider));}).catch(()=>{});
    return()=>{stop=true;};
  },[live.demo]);
  const available=probe.filter(id=>!live.sessions.includes(id)&&!live.rows.some(row=>row.id===id&&row.sources.some(s=>s.source==='provider-api')));
  return <div className="live-connect">
    {!live.dialog.local.length&&<article className="hub-panel">
      <div className="hub-panel-heading"><h3><KeyRound size={17}/>连接可对话的模型</h3><a className="kb-button" href="/athelenena-connect.mjs" download="athelenena-connect.mjs"><Download size={15}/>下载连接工具</a></div>
      <p>在已配置模型 API 密钥的电脑上，用 Node.js 18 或更高版本运行下方命令，输入终端显示的临时配对码。密钥留在本机。</p>
      <pre>node athelenena-connect.mjs --chat={location.origin}</pre>
      <div className="dialog-pair"><input aria-label="本机配对码" type="password" autoComplete="off" placeholder="临时配对码" value={code} onChange={e=>setCode(e.target.value)}/>
      <button className="kb-button kb-primary" disabled={live.dialog.connecting||!code.trim()} onClick={()=>{void live.dialog.connect(code);setCode('')}}>{live.dialog.connecting?'连接中…':'配对并识别模型'}</button></div>
      <details className="live-more"><summary>支持的平台与权限</summary><p>只检查已设置的 OPENAI_API_KEY、ANTHROPIC_API_KEY、GEMINI_API_KEY、XAI_API_KEY 和 DEEPSEEK_API_KEY。允许本页连接本机网络后才能配对。对话前可预览将发送给对应平台的文字，调用可能产生 API 费用。关闭工具即停止连接。</p></details>
      {live.dialog.message&&<p role="alert" className="hub-feedback error">{live.dialog.message}</p>}
    </article>}
    <article className="hub-panel">
      <div className="hub-panel-heading"><h3><Activity size={18}/>仅读取本机额度和模型列表</h3>
        <a className="kb-button" href="/athelenena-connect.mjs" download="athelenena-connect.mjs"><Download size={16}/>下载连接工具</a>
      </div>
      <p>在已登录 Codex 的电脑上，用 Node.js 18 或更高版本运行以下命令。保持工具运行，选择生成的 <code>athelenena-live.json</code> 即可。</p>
      <pre>node athelenena-connect.mjs</pre>
      <div className="kb-actions">
       {live.supported?<button className="kb-button kb-primary" disabled={live.localBusy} onClick={()=>void live.chooseFile(remember)}>{live.linked?'更换状态文件':'选择状态文件'}</button>:<span className="hub-muted">请在支持文件授权的桌面版 Chrome 或 Edge 中独立打开此网站。</span>}
       {live.supported&&!live.demo&&<label className="hub-consent"><input type="checkbox" checked={remember} onChange={e=>setRemember(e.target.checked)}/>在这台设备记住文件授权</label>}
      </div>
      <p className="hub-muted">本机约每分钟更新一次，网页仅读取所选状态文件。关闭工具即可停止采集。</p>
      <details className="live-more"><summary>同时识别本机配置的模型 API</summary>
        <p>加上 <code>--apis</code> 后，工具只使用已设置的环境变量向对应官方平台发送只读请求。单独检测 API 可改用 <code>--api-only</code>。</p>
        <pre>node athelenena-connect.mjs --apis</pre>
        <p>支持 OPENAI_API_KEY、ANTHROPIC_API_KEY、GEMINI_API_KEY、XAI_API_KEY 和 DEEPSEEK_API_KEY。密钥不写入状态文件。API 模型列表或余额与个人会员额度分开显示。</p>
      </details>
    </article>
    {!live.demo&&available.length>0&&<article className="hub-panel"><div className="hub-panel-heading"><h3><KeyRound size={17}/>本标签页接入 API</h3></div>
      <select aria-label="选择 API 平台" value={selected} onChange={e=>{setSelected(e.target.value as Id);setConsent(false);setKey('');}}>
        <option value=" ">选择 API 平台</option>
        {available.map(id=><option key={id} value={id}>{lookup(id).name}</option>)}
      </select>
      {selected!==' '&&available.includes(selected)&&<div className="hub-key">
        <label>API Key<input type="password" autoComplete="off" placeholder="仅在此标签页内存中保留" value={key} onChange={e=>setKey(e.target.value)}/></label>
        <label className="hub-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/>允许后端每 5 分钟向所选平台查询模型。对话另行确认，可能产生 API 费用。断开、刷新页面或退出后清除密钥。</label>
        <button className="kb-button kb-primary" disabled={!key.trim()||!consent||live.busy} onClick={()=>{
          const id=selected;const value=key.trim();setKey('');setConsent(false);setSelected(' ');
          void live.connectAPI(id,value);
        }}>验证并接入</button>
      </div>}
    </article>}
  </div>;
}
function LiveDetails({live,row}:{live:LiveModels;row:Row}){
  const p=lookup(row.id),[q,setQ]=useState('');
  const found=row.models.filter(id=>id.toLowerCase().includes(q.trim().toLowerCase()));
  const isSession=live.sessions.includes(row.id);
  return <article className="hub-panel live-details">
    <header className="hub-provider-title">
      <span className="hub-provider-icon big" style={{color:p.accent,background:p.accent+'13'}}>{p.letter}</span>
      <div><h2>{title(row)}{row.plan?' · '+row.plan:''}</h2>
        <p>{live.sample?'模拟连接 · 每 10 秒更新':row.sources.map(s=>s.source==='codex-cli'?'本地 Codex':s.source==='bridge'?'本机对话':isSession?'本页 API':'本机 API').join(' / ')} · {updated(row.checkedAt)} 更新</p>
      </div>
      {!live.sample&&<a className="kb-button" href={row.windows.length?p.portal:p.api} target="_blank" rel="noreferrer">官方账户 <ExternalLink size={14}/></a>}
    </header>
    {row.windows.length>0&&<><h3>会员剩余额度</h3><div className="hub-windows">{row.windows.map((w,i)=>
      <div className="hub-meter" key={i}><div><strong>{w.label}</strong><span data-warning={remaining(w)<=20}>{remaining(w)}%</span></div>
        <Gauge window={w} platform={title(row)}/><small><Clock3 size={14}/>{resetText(w,live.now)}</small>
      </div>)}</div></>}
    {row.balances.length>0&&<div className="hub-api-result">API 余额 <strong>{balance(row)}</strong></div>}
    {row.models.length>0&&<div className="live-inventory">
      <div className="hub-panel-heading"><h3>可用模型 · {row.models.length}{row.partial?'（部分）':''}</h3>
        {row.models.length>8&&<input aria-label="筛选已接入模型" placeholder="搜索模型名称" value={q} onChange={e=>setQ(e.target.value)}/>}
      </div>
      <div className="hub-model-names">{found.map(name=><span key={name}>{name}{row.defaultModel===name?' · 默认':''}</span>)}
        {!found.length&&<p className="hub-muted">没有匹配的模型</p>}
      </div>
    </div>}
    {!row.windows.length&&<p className="hub-muted">当前连接没有返回会员额度百分比。</p>}
    {isSession&&<div><button className="kb-button" onClick={()=>live.removeAPI(row.id)}>断开此 API</button></div>}
  </article>;
}

export default function ModelHub({live,data,onChange}:HistoryProps&{live:LiveModels}){
  const {rows}=live;
  const active=rows.find(row=>row.id===live.focus)||rows[0];
  const [adding,setAdding]=useState(false),[history,setHistory]=useState(false);
  useEffect(()=>{if(rows.length)setAdding(false);},[rows.length]);
  const empty=!rows.length;
  const [refreshMessage,setRefreshMessage]=useState('');
  return <section className="hub-page">
    <header className="kb-header">
      <div><h1>模型与额度</h1>{!empty&&<p>{live.sample?'模拟数据，仅用于预览':rows.length+' 个平台已接入 · 自动更新'}</p>}</div>
      <div className="kb-actions">
        {!empty&&!live.sample&&<button className="kb-button" disabled={live.busy||live.localBusy} onClick={()=>{live.refresh();setRefreshMessage('已请求刷新 · '+updated(new Date().toISOString()));}}><RefreshCw size={15}/>刷新</button>}
        {live.demo&&(live.sample||(!live.linked&&empty))&&<button className="kb-button" onClick={live.toggleSample}>{live.sample?'结束模拟':'体验模拟接入'}</button>}
        {(!empty||adding||live.linked)&&!live.sample&&<button className="kb-button kb-primary" onClick={()=>setAdding(!adding)}>{!adding&&<Plus size={15}/>}{adding?'收起':'接入模型'}</button>}
      </div>
    </header>
    {live.dialog.local.length>0&&<div className="live-link"><span>已配对本机 · {live.dialog.local.length} 个可对话模型</span><button className="kb-button" onClick={live.dialog.disconnect}>断开对话连接</button></div>}
    {live.dialog.workspace&&<p className="hub-muted">工作区已配置 · {live.dialog.workspace}</p>}
    {!adding&&live.dialog.message&&<p className="hub-feedback error" role="alert">{live.dialog.message}</p>}
    {live.linked&&<div className="live-link">
      <span>{live.needsPermission?'状态文件需要读取权限':'已选择本机状态文件'}</span>
      {live.needsPermission&&<button className="kb-button" onClick={()=>void live.resume()}>授权重连</button>}
      <button className="kb-button" onClick={live.forget}>断开本机连接</button>
    </div>}
    {(live.localStatus||live.apiStatus)&&<p role="status" className="hub-feedback error">{live.localStatus||live.apiStatus}</p>}
    {live.apiStatus&&live.sessions.filter(id=>!rows.some(row=>row.id===id)).map(id=><button className="kb-button" key={id} onClick={()=>live.removeAPI(id)}>停止重试并清除密钥</button>)}
    {live.busy&&<p role="status" className="hub-feedback">正在验证连接…</p>}
    {empty&&!adding&&!live.linked&&!live.busy&&<div className="live-empty">
      <BrandMark size={78}/>
      <h2>{live.dialog.workspace?'工作区对话已启用':'还没有接入模型'}</h2>
      <p>接入后，可用模型和剩余额度会自动更新。</p>
      <button className="kb-button kb-primary" onClick={()=>setAdding(true)}><Plus size={17}/>接入模型</button>
    </div>}
    {adding&&!live.sample&&<ConnectPanel live={live}/>}
    {active&&<div className="hub-layout">
      <aside className="hub-providers"><h2>{live.sample?'模拟连接':'已接入'}</h2>{rows.map(row=>{
        const v=lookup(row.id);
        return <button key={row.id} data-active={active.id===row.id} onClick={()=>live.setFocus(row.id)}>
          <span className="hub-provider-icon" style={{color:v.accent,background:v.accent+'13'}}>{v.letter}</span>
          <div><strong>{title(row)}</strong><small>{row.models.length?row.models.length+' 个模型':row.balances.length?'API 余额':'会员额度'}</small></div>
          {row.windows.some(w=>remaining(w)<=20)&&<AlertCircle size={17} color="#b96b1b"/>}
        </button>;
      })}</aside>
      <LiveDetails key={active.id} live={live} row={active}/>
    </div>}
    {refreshMessage&&!empty&&!live.sample&&<p role="status" className="hub-muted">{refreshMessage}</p>}
    <details className="live-history" onToggle={e=>setHistory(e.currentTarget.open)}>
      <summary>历史记录与快照</summary>
      {history&&<Records data={data} onChange={onChange}/>}
    </details>
  </section>;
}
