// Opt-in, loopback-only connection. No data or tokens are written to disk.
import {createServer as serveLocalChat} from 'node:http';
import {randomBytes as chatRandom} from 'node:crypto';
export async function createDialogBridge(origin,{env=process.env,probe=probeModel,generate=generateChat}={}){
 const site=new URL(origin);
 if(site.origin!==origin||site.username||site.password||!(site.protocol==='https:'||site.protocol==='http:'&&['localhost','127.0.0.1'].includes(site.hostname)))throw Error('Use the exact website origin, with no path.');
 const entries=Object.entries(vars).filter(([,name])=>env[name]);
 if(!entries.length)throw Error('No API credentials configured. See --help.');
 const ticket=chatRandom(24).toString('hex');
 let active=false,expiry=0,models=[],pending=null;
 const refresh=async()=>{
  if(Date.now()<expiry)return models;
  if(!pending)pending=(async()=>{
   const reports=await Promise.allSettled(entries.map(([provider,name])=>probe(provider,env[name])));
   const choices=reports.filter(r=>r.status==='fulfilled').flatMap(r=>(r.value.models||[]).filter(id=>textCapable(r.value.provider,id)).map(model=>({model,provider:r.value.provider})));
   models=choices;expiry=Date.now()+300000;return choices;
  })().finally(()=>{pending=null;});
  return pending;
 };
 const server=serveLocalChat(async(req,res)=>{
  const finish=(status,data)=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(data));};
  if(req.headers.host!=='127.0.0.1:'+server.address().port||req.headers.origin!==origin||req.url!=='/dialog')return finish(403,{error:'Forbidden'});
  res.setHeader('Access-Control-Allow-Origin',origin);
  res.setHeader('Vary','Origin');
  if(req.method==='OPTIONS'){
    res.setHeader('Access-Control-Allow-Methods','POST');
    res.setHeader('Access-Control-Allow-Headers','Content-Type, X-Athelenena-Session');
    res.setHeader('Access-Control-Allow-Private-Network','true');
    return finish(204,{});
  }
  if(req.method!=='POST'||req.headers['x-athelenena-session']!==ticket||req.headers['content-type']!=='application/json')return finish(403,{error:'本机配对已失效。'});
  const data=[];let size=0;
  try{
   for await(const c of req){size+=c.length;if(size>320000)return finish(413,{error:'请求过大。'});data.push(c);}
   const body=JSON.parse(Buffer.concat(data).toString('utf8'));
   if(body?.action==='list')return finish(200,{models:await refresh()});
   if(body?.action!=='generate'||body.consent!==true||!(await refresh()).some(x=>x.provider===body.provider&&x.model===body.model))return finish(403,{error:'模型未接入或未确认发送。'});
   if(active)return finish(429,{error:'本机有进行中的请求。'});
   active=true;
   const ctrl=new AbortController();
   res.once('close',()=>{if(!res.writableFinished)ctrl.abort();});
   try{
    const result=await generate(body,env[vars[body.provider]],fetch,ctrl.signal);
    return finish(200,{text:result.text});
   }finally{active=false;}
  }catch(e){return finish(400,{error:e.statusCode?e.message:'本机请求失败。'});}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
 return {server,code:server.address().port+'.'+ticket};
}
async function runDialog(origin){
 const {server,code}=await createDialogBridge(origin);
 console.log('Local chat for '+origin+' only. Pair in Models with this temporary code:\n'+code+'\nApproved prompts use your configured provider APIs and may incur charges. Press Ctrl+C to stop.');
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>{server.close();server.closeAllConnections();});
}
