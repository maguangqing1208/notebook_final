// Only current, freshly checked readings enter the live UI. Historical data never enters this path.
export const FEED_TTL=150000;
export const API_TTL=420000;
export const API_INTERVAL=300000;
const allowed=new Set(['openai','anthropic','gemini','xai','deepseek']);
const fresh=(at,now,ttl)=>typeof at==='string'&&Date.parse(at)<=now+30000&&Date.parse(at)>now-ttl;
const short=(s,n)=>typeof s==='string'?s.trim().slice(0,n):'';
export function liveReading(raw,now,ttl=FEED_TTL){
  if(!raw||!allowed.has(raw.provider)||!fresh(raw.checkedAt,now,ttl))return null;
  const api=raw.source==='provider-api';
  if(!api&&!(raw.provider==='openai'&&raw.source==='codex-cli'&&raw.schema==='athelenena.usage/v1'))return null;
  const models=Array.isArray(raw.models)?[...new Set(raw.models.slice(0,500).map(v=>short(v,150)).filter(Boolean))]:[];
  const balances=api&&raw.provider==='deepseek'&&Array.isArray(raw.balances)?raw.balances
    .filter(b=>['CNY','USD'].includes(b?.currency)&&typeof b.total==='string'&&/^\d{1,20}(\.\d{1,15})?$/.test(b.total))
    .slice(0,4).map(({currency,total})=>({currency,total})):[];
  const windows=!api&&Array.isArray(raw.windows)?raw.windows.slice(0,8).filter(w=>
    short(w?.label,48)&&Number.isFinite(w.usedPercent)&&w.usedPercent>=0&&w.usedPercent<=100&&
    (w.resetsAt==null||typeof w.resetsAt==='string'&&Date.parse(w.resetsAt)>now)
  ).map(w=>({label:short(w.label,48),usedPercent:w.usedPercent,resetsAt:w.resetsAt||null})):[];
  if(api&&!models.length&&!balances.length)return null;
  if(!api&&(!Array.isArray(raw.windows)||(!windows.length&&!models.length)))return null;
  return {provider:raw.provider,source:raw.source,...(!api?{schema:raw.schema}:{}),checkedAt:raw.checkedAt,models,partial:!!raw.partial,
    defaultModel:models.includes(raw.defaultModel)?raw.defaultModel:'',plan:api?'':short(raw.plan,80),
    windows,balances};
}
export function readFeed(doc,now=Date.now()){
  if(doc?.schema!=='athelenena.live/v1'||!Array.isArray(doc.readings)||doc.readings.length>12||!Number.isFinite(Date.parse(doc.checkedAt)))
    throw Error('请选择连接工具生成的 athelenena-live.json。普通快照请在历史记录中导入。');
  if(doc.stopped||!fresh(doc.checkedAt,now,FEED_TTL))return {readings:[],message:'本地连接工具已停止或数据过期，恢复运行后将自动重连。'};
  const seen=new Set(),readings=[];
  for(const row of doc.readings){
    const value=liveReading(row,now);
    if(!value)continue;
    const key=value.provider+'/'+value.source;
    if(!seen.has(key)){readings.push(value);seen.add(key);}
  }
  return {readings,message:!readings.length?'没有检测到有效连接，正在等待本机更新。':doc.failed>0?'部分连接未通过验证，稍后自动重试。':''};
}
export function summarize(readings,now){
  const grouped=new Map();
  for(const reading of readings){
    if(!reading)continue;
    const key=reading.provider;
    let item=grouped.get(key);
    if(!item){
      item={id:key,models:[],windows:[],balances:[],sources:[],defaultModel:'',plan:'',partial:false,checkedAt:reading.checkedAt};
      grouped.set(key,item);
    }
    item.sources.push(reading);
    item.models=[...new Set([...item.models,...reading.models])];
    item.windows.push(...reading.windows.filter(w=>!w.resetsAt||Date.parse(w.resetsAt)>now));
    item.balances.push(...reading.balances);
    item.plan=reading.plan||item.plan;
    item.defaultModel=reading.defaultModel||item.defaultModel;
    item.partial=item.partial||reading.partial;
    if(Date.parse(reading.checkedAt)>Date.parse(item.checkedAt))item.checkedAt=reading.checkedAt;
  }
  return [...grouped.values()];
}
export function remaining(w){return Math.round((100-w.usedPercent)*10)/10;}
export function demoReading(start,now){
  const step=Math.max(0,Math.floor((now-start)/10000));
  const date=ms=>new Date(ms).toISOString();
  return {provider:'openai',source:'demo',checkedAt:date(start+step*10000),plan:'体验计划',models:['demo-chat','demo-reasoning'],defaultModel:'demo-chat',partial:false,
    balances:[],windows:[{label:'5 小时',usedPercent:32+step%32,resetsAt:date(start+7200000+Math.floor((now-start)/7200000)*7200000)},
    {label:'每周',usedPercent:82,resetsAt:date(start+259200000+Math.floor((now-start)/259200000)*259200000)}]};
}
