import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFile,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {allowedResources,prepareSources,collaborate,pastTurns,wireSources,localDemo} from '../services/dialogCore.mjs';
import {chatInput,generateChat} from '../dialog-models.mjs';
import {buildMonitor} from '../scripts/build-monitor.mjs';
import {handleRegistry} from '../registry.mjs';
const primary={id:'a'},reviewer={id:'b'};
const a={id:'note:a',title:'资料',text:'本周更新。待办清单',secret:'never-share'},b={id:'asset:b',title:'机器人',text:'private'};
const task={primary,reviewer,question:'本周',history:[],sources:[a],signal:new AbortController().signal,progress:()=>{}};
test('scoped chat never widens an empty or stale selection, or imports session files globally',()=>{
 const pool=[a,b,{...a,id:'file',temporary:true}];
 assert.deepEqual(allowedResources(pool,'none',[a.id]),[]);
 assert.deepEqual(allowedResources(pool,'whole',[]),[a,b]);
 assert.deepEqual(allowedResources(pool,'picked',[a.id,a.id]),[a]);
 assert.throws(()=>allowedResources(pool,'picked',['deleted']));
 assert.throws(()=>allowedResources(pool,'picked',[]));
 assert.deepEqual(wireSources([a]),[{title:a.title,text:a.text}]);
 assert.deepEqual(pastTurns([{...task,scopeKey:'x',text:'no'}],'y'),[]);
 assert.equal(pastTurns(Array(7).fill({...task,scopeKey:'x',text:'ok'}),'x').length,4);
});
test('whole-workspace ranking, relevant excerpts and transparent limits',()=>{
 const many=Array.from({length:35},(_,i)=>({...a,id:String(i),text:'无'.repeat(2500)}));
 many.push({...b,text:'无'.repeat(52000)+'量化交易策略'});
 const {sources,omitted}=prepareSources(many,'量化交易策略');
 assert.equal(sources[0].id,b.id);assert.ok(sources[0].text.includes('量化交易策略'));assert.ok(sources[0].clipped);
 assert.equal(omitted,4);assert.equal(sources.length,32);
 assert.doesNotThrow(()=>chatInput({consent:true,sources,question:'test'}));
});
test('two different models receive only approved text and the reviewer sees the real draft',async()=>{
 const calls=[];
 const value=await collaborate({...task,invoke:async(m,p)=>{calls.push([m.id,p]);return m===primary?'第一稿':'核对后';}});
 assert.deepEqual(value,{text:'核对后',draft:'第一稿'});
 assert.equal(calls.length,2);assert.equal(calls[1][1].draft,'第一稿');assert.equal(calls[1][1].role,'review');
 assert.doesNotMatch(JSON.stringify(calls),/never-share|note:a/);
 await assert.rejects(collaborate({...task,reviewer:primary}),/不同/);
 const local=await collaborate({...task,invoke:localDemo});
 assert.match(local.text,/1 \/ 1/);assert.ok(local.text.includes(a.text.split('。')[0]));
});
test('stopping suppresses subsequent calls, failed review leaves an explicit first draft',async()=>{
 const ctl=new AbortController();let sent=0;
 const canceled=await collaborate({...task,signal:ctl.signal,invoke:async()=>{sent++;ctl.abort();return 'one';}});
 assert.equal(sent,1);assert.match(canceled.partial,/停止/);
 const partial=await collaborate({...task,invoke:async m=>{if(m===reviewer)throw Error('failed');return 'one';}});
 assert.equal(partial.text,'one');assert.match(partial.partial,/未完成/);
 await assert.rejects(collaborate({...task,signal:ctl.signal}),/停止/);
});
test('all five text providers use fixed HTTPS destinations and safe error handling',async()=>{
 const key='test-only-key',body={question:'问题',sources:[a],consent:true};
 for(const [provider,model,host,json] of [
  ['openai','gpt-example','api.openai.com',{output:[{type:'message',content:[{type:'output_text',text:'ok'}]}]}],
  ['xai','grok-example','api.x.ai',{output_text:'ok'}],
  ['deepseek','deepseek-test','api.deepseek.com',{choices:[{message:{content:'ok'}}]}],
  ['gemini','models/gemini-test','generativelanguage.googleapis.com',{candidates:[{content:{parts:[{text:'ok'}]}}]}],
  ['anthropic','claude-test','api.anthropic.com',{content:[{type:'text',text:'ok'}]}]
 ]){
  const out=await generateChat({...body,provider,model},key,async(url,o)=>{
   assert.equal(new URL(url).origin,'https://'+host);assert.equal(o.redirect,'error');assert.doesNotMatch(o.body,/never-share|test-only-key/);
   return Response.json(json);
  });
  assert.equal(out.text,'ok');
 }
 assert.throws(()=>chatInput({...body,consent:false}));
 assert.throws(()=>chatInput({...body,sources:[{title:'t',text:'x'.repeat(18001)}]}));
 await assert.rejects(generateChat({...body,provider:'openai',model:'../gpt-x'},key),/文字模型/);
 await assert.rejects(generateChat({...body,provider:'openai',model:'gpt-test'},key,async()=>new Response(key,{status:401})),/授权/);
});
test('workspace endpoint requires authentication, consent and a configured model',async()=>{
 const req=(body)=>new Request('https://work.test/api/registry/dialog',{method:'POST',body:JSON.stringify(body)});
 const input={provider:'workspace',model:'demo',question:'q',consent:true};
 const h={json:(_,x)=>x,requireUser:async()=>({user:{id:'owner'},token:'t'}),getAnon:()=>({}),getUserClient:()=>({}),model:()=>input.model,ai:()=>({models:{generateContent:async()=>({text:'done'})}})};
 assert.deepEqual(await handleRegistry(req(input),{},h),{text:'done'});
 await assert.rejects(handleRegistry(req(input),{},{...h,requireUser:async()=>{throw Error('login');}}),/login/);
 await assert.rejects(handleRegistry(req({...input,model:'other'}),{},h),/未连接/);
 await assert.rejects(handleRegistry(req({...input,consent:false}),{},h),/确认/);
});
test('generated loopback helper checks web origin, session, advertised model and consent',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'ath-dialog-'));let server;
 try{
  const dest=join(dir,'helper.mjs');await writeFile(dest,buildMonitor());
  const {createDialogBridge}=await import(pathToFileURL(dest).href);
  const origin='https://test.invalid',key='fake-example-key';let count=0;
  const link=await createDialogBridge(origin,{env:{OPENAI_API_KEY:key},probe:async()=>({provider:'openai',models:['gpt-demo','text-embedding-small']}),generate:async(_,k)=>{assert.equal(k,key);count++;return {text:'ok'};}});
  server=link.server;
  const [port,token]=link.code.split('.');
  const post=(body,from=origin,ticket=token)=>fetch('http://127.0.0.1:'+port+'/dialog',{method:'POST',headers:{Origin:from,'Content-Type':'application/json','X-Athelenena-Session':ticket},body:JSON.stringify(body)});
  const input={action:'generate',provider:'openai',model:'gpt-demo',consent:true,question:'q'};
  assert.equal((await post(input,'https://else.test')).status,403);
  assert.equal((await post(input,origin,'invalid')).status,403);
  assert.deepEqual(await (await post({action:'list'})).json(),{models:[{provider:'openai',model:'gpt-demo'}]});
  assert.equal((await post({...input,consent:false})).status,403);
  assert.equal((await post({...input,model:'gpt-other'})).status,403);
  assert.deepEqual(await (await post(input)).json(),{text:'ok'});assert.equal(count,1);
 }finally{server?.close();server?.closeAllConnections();await rm(dir,{recursive:true,force:true});}
});
