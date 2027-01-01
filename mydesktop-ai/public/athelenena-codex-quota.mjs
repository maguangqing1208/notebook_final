// Local, read-only membership snapshot. Requires Node 18+ and an already signed-in Codex CLI.
// Usage: node athelenena-codex-quota.mjs [output.json] (never uploads or reads auth files).
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
export function snapshotFromLimits(data,now=new Date()){
 const bucket=data?.rateLimitsByLimitId?.codex||data?.rateLimits;
 if(!bucket||typeof bucket!=='object')throw Error('Codex did not return an account usage bucket.');
 const windows=[];
 for(const [n,w] of [['主要额度',bucket.primary],['次级额度',bucket.secondary]]){
  if(!w||!Number.isFinite(w.usedPercent)||w.usedPercent<0||w.usedPercent>100)continue;
  const mins=w.windowDurationMins;
  const label=mins===300?'5 小时':mins===10080?'每周':mins===1440?'每日':Number.isFinite(mins)&&mins>0?mins+' 分钟':n;
  const resetsAt=Number.isFinite(w.resetsAt)&&w.resetsAt>0&&w.resetsAt<253402300799?new Date(w.resetsAt*1000).toISOString():null;
  windows.push({label,usedPercent:w.usedPercent,resetsAt});
 }
 if(!windows.length)throw Error('No usage percentage was returned. Check the signed-in Codex account.');
 return {schema:'athelenena.usage/v1',provider:'openai',plan:typeof bucket.planType==='string'?bucket.planType.slice(0,80):'',source:'codex-cli',checkedAt:now.toISOString(),windows};
}
export async function collect(withModels=false){
 // No token read, no login or reset operations. Windows npm CLI shims require a fixed shell command.
 const child=process.platform==='win32'?spawn('codex app-server --listen stdio://',{shell:true,stdio:['pipe','pipe','ignore'],windowsHide:true}):spawn('codex',['app-server','--listen','stdio://'],{stdio:['pipe','pipe','ignore'],windowsHide:true});
 const rl=createInterface({input:child.stdout,crlfDelay:Infinity});
 const send=x=>child.stdin.write(JSON.stringify(x)+'\n');
 try{return await new Promise((resolve,reject)=>{
  let usage, catalog, finished=false;
  const finish=()=>{if(usage&&catalog)stop(null,{...usage,...catalog});};
  const timer=setTimeout(()=>usage?stop(null,usage):stop(Error('Codex usage request timed out. Run codex login first if needed.')),20000);
  const stop=(err,value)=>{if(finished)return;finished=true;clearTimeout(timer);err?reject(err):resolve(value);};
  child.on('error',()=>stop(Error('Codex CLI not found in PATH.')));
  child.stdin.on('error',()=>stop(Error('Codex CLI closed the connection.')));
  child.on('close',()=>usage?stop(null,usage):stop(Error('Codex closed before returning usage.')));
  rl.on('line',line=>{let msg;try{msg=JSON.parse(line)}catch{return}
   if(msg.id===1){if(msg.error)return stop(Error('Codex initialization failed.'));send({method:'initialized'});send({id:2,method:'account/rateLimits/read'});if(withModels)send({id:3,method:'model/list',params:{limit:100,includeHidden:false}});}
   if(msg.id===2){if(msg.error)return stop(Error('Codex usage unavailable for this login.'));try{usage=snapshotFromLimits(msg.result);if(!withModels)stop(null,usage);else finish();}catch(e){stop(e)}}
   if(msg.id===3){
    const rows=Array.isArray(msg.result?.data)?msg.result.data.filter(row=>row&&!row.hidden&&typeof row.id==='string'&&row.id.trim()).slice(0,100):[];
    catalog={models:[...new Set(rows.map(row=>row.id.slice(0,150)))],partial:!!msg.result?.nextCursor};
    const preferred=rows.find(row=>row.isDefault);
    if(preferred)catalog.defaultModel=preferred.id.slice(0,150);
    finish();
   }
  });
  send({id:1,method:'initialize',params:{clientInfo:{name:'athelenena-quota',title:'Athelenena quota snapshot',version:'1.0.0'}}});
 });}finally{rl.close();child.stdin.end();child.kill();}
}
// SINGLE_SNAPSHOT_ENTRY
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{const snapshot=await collect();const output=process.argv[2]||'athelenena-codex-quota.json';await writeFile(output,JSON.stringify(snapshot,null,2)+'\n',{encoding:'utf8',flag:'wx'});console.log('Saved usage-only snapshot: '+output);}catch(e){console.error(e instanceof Error?e.message:'Unable to read quota');process.exitCode=1;}
}
