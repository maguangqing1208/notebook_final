// The download bundles this entry with the shared probeModel and collect functions.
import {open, lstat} from 'node:fs/promises';
import {constants} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
const vars={openai:'OPENAI_API_KEY',anthropic:'ANTHROPIC_API_KEY',gemini:'GEMINI_API_KEY',xai:'XAI_API_KEY',deepseek:'DEEPSEEK_API_KEY'};
export async function discover({codex=true,apis=false,env=process.env,readCodex=collect,probe=probeModel}={}){
  const tasks=[];
  if(codex)tasks.push(readCodex(true));
  if(apis)for(const [provider,name] of Object.entries(vars)){
    if(env[name])tasks.push(probe(provider,env[name]));
  }
  const outcomes=await Promise.allSettled(tasks);
  const readings=outcomes.filter(x=>x.status==='fulfilled').map(x=>x.value);
  return {schema:'athelenena.live/v1',checkedAt:new Date().toISOString(),readings,failed:tasks.length-readings.length};
}
async function openFeed(file){
  try{return await open(file,'wx+',0o600);}
  catch(err){if(err.code!=='EEXIST')throw err;}
  const info=await lstat(file);
  if(!info.isFile()||info.nlink!==1||info.size>1048576)throw Error('Choose another output file.');
  const handle=await open(file,constants.O_RDWR|(constants.O_NOFOLLOW||0));
  try{
    const stat=await handle.stat();
    if(stat.ino!==info.ino||stat.dev!==info.dev||stat.nlink!==1)throw Error();
    const old=JSON.parse(await handle.readFile('utf8'));
    if(old.schema!=='athelenena.live/v1'||!Array.isArray(old.readings))throw Error();
    if(!old.stopped&&Date.now()-Date.parse(old.checkedAt)<145000)throw Error();
    await handle.chmod(0o600);
    return handle;
  }catch{await handle.close();throw Error('File in use or unrelated. Choose a new path with --file=another.json.');}
}
async function run(){
  const args=process.argv.slice(2);
  if(args.length===1&&args[0].startsWith('--chat='))return runDialog(args[0].slice(7));
  if(args.includes('--help')){
    console.log('Optional: --chat=https://your-site.example to authorize only this origin to pair with your configured API models. Prompts may incur provider charges.');
    console.log('node athelenena-connect.mjs [--apis | --api-only] [--file=athelenena-live.json]\nDefault: signed-in Codex only. --apis also checks official APIs for configured '+Object.values(vars).join(', ')+'. --api-only skips Codex. No tokens are written. Stop with Ctrl+C.');
    return;
  }
  if(args.some(a=>!['--apis','--api-only'].includes(a)&&!/^--file=.+\.json$/i.test(a)))throw Error('Invalid option. Use --help.');
  const file=args.find(a=>a.startsWith('--file='))?.slice(7)||'athelenena-live.json';
  const options={apis:args.includes('--apis')||args.includes('--api-only'),codex:!args.includes('--api-only')};
  if(options.apis&&!options.codex&&!Object.values(vars).some(name=>process.env[name]))throw Error('No supported API keys configured. See --help.');
  const handle=await openFeed(file);
  // Keep one file identity, including on Windows, so a read-only browser handle stays valid.
  const write=async data=>{
    const bytes=Buffer.from(JSON.stringify(data)+'\n');
    await handle.write(bytes,0,bytes.length,0);
    await handle.truncate(bytes.length);
    await handle.sync();
  };
  const stop=new AbortController();
  for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>stop.abort());
  try{
    while(!stop.signal.aborted){
      const report=await discover(options);
      if(stop.signal.aborted)break;
      await write(report);
      console.log(report.checkedAt+' | '+report.readings.length+' connected, '+report.failed+' unavailable | '+file);
      if(!report.readings.length)console.log('Check your Codex login or configured API access. Retrying in 60 seconds.');
      await delay(60000,null,{signal:stop.signal}).catch(()=>{});
    }
  }finally{
    await write({schema:'athelenena.live/v1',checkedAt:new Date().toISOString(),readings:[],stopped:true});
    await handle.close();
  }
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  run().catch(e=>{console.error(e instanceof Error?e.message:'Connection failed');process.exitCode=1;});
}
