import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {projectService} from '../site-files/service.mjs';
import {mergeProjectFiles,templateFolders,fileKind} from '../services/projectFiles.mjs';
import {checkProject} from '../services/publicProject.mjs';
const uuid=()=>crypto.randomUUID();
const origin='https://demo.test';
function mock(){
 const db=new DatabaseSync(':memory:');
 for(const file of ['0001_transfers','0002_projects'])db.exec(readFileSync(new URL('../site-files/'+file+'.sql',import.meta.url),'utf8'));
 function wrap(sql,values=[]){const stmt=db.prepare(sql);return {bind:(...v)=>wrap(sql,v),first:()=>stmt.get(...values),all:()=>({results:stmt.all(...values)}),run:()=>({meta:stmt.run(...values)})}}
 const env={DB:{prepare:wrap,batch:statements=>statements.map(s=>s.run())}};
 async function call(user,path,data,source=origin){
  const headers={'Content-Type':'application/json','X-Athelenena-Files':'1',Origin:source};
  if(user)headers['oai-authenticated-user-id']=user;
  const r=await projectService(new Request(origin+path,{method:data?'POST':'GET',headers,body:data?JSON.stringify(data):undefined}),env,origin);
  return {status:r.status,...await r.json()};
 }
 const rpc=async(user,name,args)=>(await call(user,'/mcp',{id:1,jsonrpc:'2.0',method:'tools/call',params:{name,arguments:args}})).result;
 return {db,rpc,call,repo:(u,d)=>call(u,'/project-files/repos',d)};
}
const unwrap=r=>JSON.parse(r.content[0].text);
test('file heads respect explicit manifests, source extensions and closest category',()=>{
 for(const [path,type] of Object.entries({'skills/agent.yaml':'Agent','bot.json':'Bot','SKILL (2).md':'Skill','example.bot (2).json':'Bot','nested/SKILL.md':'Skill','agents/x/main.py':'代码','docs/notes.md':'文档','bots/sub/config.yaml':'Bot','src/helpers/data.json':'代码','src/docs/a.md':'文档'}))assert.equal(fileKind(path),type);
 assert.equal(fileKind('other.md','bot'),'Bot');
});
test('existing shelf, standard folders, literal text, same path and receipt dedup',()=>{
 const folders=templateFolders('b','示例',null,uuid);
 assert.deepEqual(folders.slice(1).map(x=>x.name),['agents','bots','skills','src','docs']);
 const workspace={notebooks:[{name:'书架',id:'b'}],notes:[],folders};
 const file={id:uuid(),path:'书架/示例/src/a.py',body:'  <script>x</script>\n& test'};
 const merged=mergeProjectFiles(workspace,[file,file,{...file,id:uuid()}],uuid,100);
 assert.equal(merged.folders.length,6);assert.equal(merged.notes.length,2);
 assert.equal(merged.notes[0].title,'a (2).py');assert.equal(merged.notes[1].parentId,folders[4].id);
 assert.match(merged.notes[0].content,/  &lt;script&gt;/);assert.equal(workspace.notes.length,0);
});
test('MCP delivery read and acknowledgement are per user and the text is erased',async()=>{
 const {db,rpc,call}=mock(),sync='/project-files/sync';
 const args={path:'演示资料/ChatGPT-test.md',content:'ATH-4826'};
 for(const path of ['../file','/absolute','f//g','f/..','folder\\x'])assert.equal((await rpc('A','push_project_file',{...args,path})).isError,true);
 assert.equal((await rpc('','push_project_file',args)).isError,true);
 const r=unwrap(await rpc('A','push_project_file',args));assert.equal(r.state,'pending');
 const state=async user=>unwrap(await rpc(user,'project_file_status',{id:r.id})).state;
 assert.equal(await state('B'),'unknown');assert.equal((await call('',sync)).status,401);
 assert.equal((await call('A',sync,null,'https://other.test')).status,403);
 assert.deepEqual((await call('B',sync)).files,[]);
 await call('B',sync,{ids:[r.id]});assert.equal(await state('A'),'pending');
 assert.deepEqual((await call('A',sync)).files,[{id:r.id,path:args.path,body:args.content}]);
 await call('A',sync,{ids:[r.id]});assert.equal(await state('A'),'saved');
 assert.deepEqual((await call('A',sync)).files,[]);
 assert.equal(db.prepare('select body from ath_file_delivery').get().body,null);
});
test('publishing requires consent and rejects secret or unsafe files',()=>{
 const a={consent:true,name:'demo',folder:'x',files:[{kind:'代码',text:'pass',path:'src/ok.py'}]};
 for(const path of ['.env','x/.env.local','../private','a.key','x/.git/config'])assert.throws(()=>checkProject({...a,files:[{...a.files[0],path}]}));
 assert.throws(()=>checkProject({...a,consent:false}));
 assert.throws(()=>checkProject({...a,files:[{...a.files[0],text:'api_key = "abcdefghi"'}]}));
 assert.throws(()=>checkProject({...a,files:[...a.files,...a.files]}));
});
test('reviewed snapshots are read-only to another signed-in member and can be revoked',async()=>{
 const {repo}=mock();
 const pub={action:'publish',consent:true,name:'示例',folder:'private-id',files:[{path:'docs/file.md',kind:'文档',text:'only chosen'}]};
 assert.equal((await repo('B',{action:'list'})).projects.length,0);
 const {id}=await repo('A',{...pub,other:'not chosen'});assert.ok(id);
 const read={action:'read',id},remove={action:'private',id};
 assert.equal((await repo('',read)).status,401);
 assert.equal((await repo('B',{action:'list'})).projects[0].folder,null);
 const other=await repo('B',read);assert.equal(other.folder,undefined);assert.equal(other.other,undefined);
 assert.deepEqual(other.files,pub.files);assert.equal((await repo('B',remove)).status,403);
 assert.equal((await repo('A',{...pub,files:[{...pub.files[0],text:'revision'}]})).id,id);
 assert.equal((await repo('B',read)).files[0].text,'revision');
 assert.equal((await repo('A',remove)).ok,true);assert.equal((await repo('B',read)).status,404);
 assert.notEqual((await repo('A',pub)).id,id);
});
