import test from 'node:test';
import assert from 'node:assert/strict';
import {probeModel} from '../model-probe.mjs';
import {snapshotFromLimits} from '../public/athelenena-codex-quota.mjs';
import {handleRegistry} from '../registry.mjs';
test('model API checks are read-only, fixed destinations, never expose the key or invent membership quotas',async()=>{
 const key='test-key-example';
 const result=await probeModel('deepseek',key,async(url,opts)=>{
  if(url==='https://api.deepseek.com/models')return Response.json({data:[{id:'deepseek-example'}]});
  assert.equal(url,'https://api.deepseek.com/user/balance');assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.headers.Authorization,'Bearer '+key);
  return Response.json({balance_infos:[{currency:'CNY',total_balance:'18.50',secret:key}],is_available:true});
 });
 assert.deepEqual(result.models,['deepseek-example']);assert.deepEqual(result.balances,[{currency:'CNY',total:'18.50'}]);assert.doesNotMatch(JSON.stringify(result),/test-key-example|membership|usedPercent/);
 await assert.rejects(probeModel('https://evil.invalid',key,()=>{throw Error('must not call')}),/Unsupported/);
 await assert.rejects(probeModel('openai',key,async()=>new Response('secret '+key,{status:401})),/rejected/);
});
test('model listing is not a quota and only returns names',async()=>{
 const result=await probeModel('gemini','test-key-123',async(url,opts)=>{
  assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models?pageSize=100');assert.equal(opts.headers['x-goog-api-key'],'test-key-123');return Response.json({models:[{name:'models/example',private:'hidden'}],nextPageToken:'not-returned'});
 });
 assert.deepEqual(result.models,['models/example']);assert.equal(result.partial,true);assert.doesNotMatch(JSON.stringify(result),/hidden|not-returned|usedPercent/);
});
test('Codex local quota snapshot omits credentials, unrelated buckets and reset credits',()=>{
 const data={rateLimitsByLimitId:{codex:{planType:'plus',primary:{usedPercent:32,windowDurationMins:300,resetsAt:1798556400},secondary:{usedPercent:81,windowDurationMins:10080},credits:{secret:'never export'},token:'never export'},other:{primary:{usedPercent:99}}}};
 const out=snapshotFromLimits(data,new Date('2026-12-28T00:00:00Z'));
 assert.equal(out.provider,'openai');assert.deepEqual(out.windows.map(w=>w.usedPercent),[32,81]);assert.equal(out.windows[1].resetsAt,null);assert.doesNotMatch(JSON.stringify(out),/secret|token|never export/);
 assert.throws(()=>snapshotFromLimits({rateLimits:{primary:{}}}),/No usage/);
});
test('API probe requires an authenticated account and explicit consent',async()=>{
 const helpers={json:(status,data)=>({status,data}),getAnon:()=>({}),getUserClient:()=>({}),requireUser:async()=>({user:{id:'owner'},token:'mock'})};
 const req=new Request('https://test.invalid/api/registry/model-probe',{method:'POST',body:JSON.stringify({provider:'openai',api_key:'not-a-real-key'})});
 await assert.rejects(handleRegistry(req,{},helpers),/consent/);
});
