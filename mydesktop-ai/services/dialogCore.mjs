// All ranking happens in the browser. Only wireSources() crosses the model boundary.
function terms(question){
 const tokens=question.toLowerCase().match(/[a-z0-9_-]{2,}|[\u3400-\u9fff]+/g)||[];
 return [...new Set(tokens.flatMap(w=>/^[\u3400-\u9fff]/.test(w)&&w.length>1?
   Array.from({length:w.length-1},(_,i)=>w.slice(i,i+2)):[w]))].slice(0,64);
}
function relevance(value,words){
 const lower=value.toLowerCase();
 return words.reduce((s,w)=>s+Number(lower.includes(w)),0);
}
export function allowedResources(pool,scope,ids){
 if(scope==='none')return [];
 if(scope==='whole')return pool.filter(x=>!x.temporary);
 if(scope!=='picked'||!ids.length)throw Error('请先选择资料。');
 const byId=new Map(pool.map(x=>[x.id,x]));
 return [...new Set(ids)].map(id=>{
  const item=byId.get(id);
  if(!item)throw Error('所选资料已不存在或加载失败，请重新选择。');
  return item;
 });
}
export function prepareSources(items,question){
 const words=terms(question);
 const ranked=items.map(item=>({...item,score:relevance(item.title,words)*3+relevance(item.text,words)}))
  .sort((a,b)=>b.score-a.score).slice(0,32);
 let remaining=24000;
 const sources=ranked.map(({id,title,text,kind,metadata},i)=>{
  const cap=Math.min(18000,Math.floor(remaining/(ranked.length-i)));
  const clipped=text.length>cap;
  if(clipped){
   const chunks=text.match(/[\s\S]{1,500}/gu)||[];
   const best=chunks.map((chunk,j)=>({j,score:relevance(chunk,words)})).sort((a,b)=>b.score-a.score)[0].j;
   const start=Math.max(0,Math.min(text.length-cap,chunks.slice(0,best).join('').length-Math.floor((cap-500)/3)));
   text=text.slice(start,start+cap).replace(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/g,'');
  }
  text=text.trim()||'（无可读正文）';remaining-=text.length;
  return {id,title:title.trim().slice(0,240)||'未命名',text,kind,metadata,clipped};
 });
 return {sources,omitted:items.length-sources.length};
}
export const wireSources=refs=>refs.map(({title,text})=>({title,text}));
export function pastTurns(turns,scopeKey){
 const history=[];
 for(let i=turns.length-1;i>=0&&history.length<4;i--){
  const t=turns[i];if(t.scopeKey!==scopeKey||t.partial)break;
  history.unshift({question:t.question.slice(0,1500),answer:t.text.slice(0,2500)});
 }
 return history;
}
export function localDemo(model,{question,sources,draft,role}){
 if(!sources.length)return role==='review'?'本地演示未收到资料，无法复核内容。请选择笔记、任务或其他资料。':
  '这是本地演示，可以从资料中提取原文和核对引用。试试「总结当前笔记」，或到「模型与额度」连接真实模型进行自由问答。';
 if(role==='review'){
  const cited=[...new Set([...draft.matchAll(/\[(\d+)\]/g)].map(x=>+x[1]))].filter(n=>sources[n-1]);
  return '已核对初稿引用，覆盖 '+cited.length+' / '+sources.length+' 份资料。\n\n'+draft+
   '\n\n'+(cited.length<sources.length?'尚未引用的资料可在来源中展开查看。':'所有引用编号都能在本轮资料中找到。')+'本地演示只核对编号，未验证事实。';
 }
 const words=terms(question),tasks=/任务|待办|行动项/.test(question),compare=/比较|对比|异同/.test(question);
 return (compare?'按来源对照':tasks?'与待办相关的原文':'重点摘录')+'\n\n'+sources.slice(0,8).map(({title,text},i)=>{
  const fragments=text.split(/[\n。！？]+/).map(x=>x.trim()).filter(Boolean);
  const score=x=>relevance(x,words)+(tasks&&/需|待办|截止|计划|TODO|未完成/.test(x)?5:0);
  const rows=fragments.sort((a,b)=>score(b)-score(a)).slice(0,2);
  return '['+(i+1)+'] '+title+'\n'+rows.map(x=>'· '+x.slice(0,180)+(x.length>180?'…':'')).join('\n');
 }).join('\n\n');
}
export async function collaborate({primary,reviewer,question,sources,history,invoke,signal,progress}){
 if(reviewer&&reviewer.id===primary.id)throw Error('请选择两个不同的模型。');
 const stop=()=>{if(signal.aborted)throw Error('已停止。');};
 const run=async(model,payload)=>{
  stop();progress(model);
  const value=await invoke(model,payload,signal);
  if(typeof value!=='string'||!value.trim())throw Error('该模型未返回文本。');
  return value;
 };
 const input={question,sources:wireSources(sources),history,consent:true};
 const draft=await run(primary,{...input,role:'answer'});
 if(!reviewer)return {text:draft};
 try{
  const text=await run(reviewer,{...input,role:'review',draft:draft.slice(0,16000)});
  stop();return {text,draft};
 }catch(error){return {text:draft,partial:signal.aborted?'已停止复核，保留初稿。':'复核未完成，仅保留初稿。'+error.message};}
}
