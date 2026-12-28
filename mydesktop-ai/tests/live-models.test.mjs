import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {buildMonitor} from '../scripts/build-monitor.mjs';
import {FEED_TTL,liveReading,readFeed,summarize,remaining,demoReading} from '../services/liveModels.mjs';
import {readModelFile} from '../services/modelFile.mjs';
import {probeModel} from '../model-probe.mjs';
const now=Date.now(),at=ms=>new Date(now+ms).toISOString();
const usage={source:'codex-cli',schema:'athelenena.usage/v1',provider:'openai',plan:'plus',checkedAt:at(0),
  windows:[{label:'5 小时',usedPercent:32,resetsAt:at(20000)},{label:'每周',usedPercent:89,resetsAt:at(50000)}],
  models:['alpha','beta'],defaultModel:'beta'};
const api={provider:'anthropic',source:'provider-api',models:['a','b'],checkedAt:at(0)};
const feed={schema:'athelenena.live/v1',readings:[usage,api],checkedAt:at(0)};
test('only current connections surface, neither cached imports nor unsupported data become live',()=>{
  const readings=['manual','demo','imported'].map(source=>({...usage,source})).concat([{...api,models:[]},{...api,provider:'unknown'},usage,usage,api]);
  const r=readFeed({...feed,readings},now);
  assert.equal(r.readings.length,2);
  assert.equal(readFeed(feed,now+FEED_TTL).readings.length,0);
  assert.equal(readFeed({...feed,stopped:true},now).readings.length,0);
  assert.throws(()=>readFeed(usage),/状态|连接工具/);
  assert.equal(liveReading({...api,checkedAt:at(65000)},now),null);
  assert.deepEqual(liveReading({...api,windows:usage.windows,plan:'fake',balances:[{currency:'USD',total:'15'}]},now).windows,[]);
  assert.equal(liveReading({...usage,windows:[{label:'x',usedPercent:-5}],models:[]},now),null);
});
test('sidebar reflects remaining amount, expired windows disappear, API names are deduplicated',()=>{
  const read=readFeed(feed,now);
  const rows=summarize([...read.readings.map(r=>liveReading(r,now)),liveReading({...api,provider:'openai',models:['beta','gamma']},now)],now);
  assert.equal(rows.length,2);assert.equal(rows[0].defaultModel,'beta');
  assert.deepEqual(rows[0].models,['alpha','beta','gamma']);
  assert.deepEqual(rows[0].windows.map(remaining),[68,11]);
  assert.deepEqual(rows[1].windows,[]);
  assert.deepEqual(summarize(read.readings,now+20000)[0].windows.map(remaining),[11]);
  assert.deepEqual([0,99.6,100].map(usedPercent=>remaining({usedPercent})),[100,.4,0]);
  assert.notEqual(demoReading(now,now).windows[0].usedPercent,demoReading(now,now+11000).windows[0].usedPercent);
});
test('fresh file reads discover model changes, removals and shutdown without leaking extra fields',async()=>{
  let report=feed;
  const handle={getFile:async()=>new Blob([JSON.stringify(report)])};
  assert.equal((await readModelFile(handle)).readings.length,2);
  report={...feed,readings:[{...api,models:['changed'],api_key:'not-for-display'}]};
  const next=await readModelFile(handle);
  assert.deepEqual(next.readings[0].models,['changed']);assert.doesNotMatch(JSON.stringify(next),/not-for-display/);
  report={...feed,stopped:true};assert.deepEqual((await readModelFile(handle)).readings,[]);
  await assert.rejects(readModelFile({getFile:async()=>new Blob(['x'.repeat(1048577)])}),/过大/);
});
test('downloadable monitor requires opt-in to probe only configured APIs, isolates failures',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'ath-models-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const path=join(dir,'ath.mjs');await writeFile(path,buildMonitor());
  const {discover}=await import(pathToFileURL(path));
  const seen=[];
  const options={env:{OPENAI_API_KEY:'key1-hidden',GEMINI_API_KEY:'key2-hidden',OTHER_KEY:'unrelated'},readCodex:async()=>usage,
    probe:async id=>{seen.push(id);if(id==='openai')throw Error('key1-hidden');return {...api,provider:id};}};
  assert.equal((await discover(options)).readings.length,1);assert.deepEqual(seen,[]);
  const result=await discover({...options,apis:true});
  assert.deepEqual(seen,['openai','gemini']);assert.equal(result.failed,1);
  assert.equal(result.readings.length,2);assert.doesNotMatch(JSON.stringify(result),/hidden|unrelated/);
  await assert.rejects(probeModel('openai','123456789',async()=>Response.json({data:[]})),/No accessible/);
});
test('downloaded connector uses read-only Codex RPC, yields a fresh feed, clears it on stop and protects unrelated files',{skip:process.platform==='win32',timeout:10000},async t=>{
  const dir=await mkdtemp(join(tmpdir(),'ath-feed-'));t.after(()=>rm(dir,{recursive:true,force:true}));
  const path=join(dir,'connector.mjs'),output=join(dir,'athelenena-live.json');
  await writeFile(path,buildMonitor());
  await writeFile(join(dir,'codex'),`#!/usr/bin/env node
    const rl=require('node:readline').createInterface({input:process.stdin});
    rl.on('line',line=>{
      const msg=JSON.parse(line);
      if(msg.method==='initialized')return;
      const result={
        initialize:{},
        'model/list':{data:[{id:'demo-alpha',isDefault:true},{id:'private-model',hidden:true}],token:'secret-should-not-leak'},
        'account/rateLimits/read':{rateLimits:{planType:'test',primary:{usedPercent:23,windowDurationMins:300},token:'secret-should-not-leak'}}
      }[msg.method];
      if(!result)process.exit(2);
      console.log(JSON.stringify({id:msg.id,result}));
    });
  `,{mode:0o700});
  const launch=()=>spawn(process.execPath,[path],{cwd:dir,env:{PATH:dir+':'+process.env.PATH},stdio:['ignore','pipe','pipe']});
  const child=launch();t.after(()=>{if(child.exitCode===null)child.kill('SIGKILL')});
  await once(child.stdout,'data');
  const raw=await readFile(output,'utf8');assert.doesNotMatch(raw,/secret-should-not-leak|private-model/);
  const [r]=readFeed(JSON.parse(raw)).readings;
  assert.equal(r.defaultModel,'demo-alpha');assert.equal(remaining(r.windows[0]),77);
  const exit=once(child,'close');child.kill('SIGTERM');await exit;
  assert.equal(JSON.parse(await readFile(output,'utf8')).stopped,true);
  await writeFile(output,'unrelated');const blocked=launch();const [code]=await once(blocked,'close');
  assert.notEqual(code,0);assert.equal(await readFile(output,'utf8'),'unrelated');
});
