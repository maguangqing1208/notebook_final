import {checkProject,projectMark,publicAlias} from '../services/publicProject.mjs';
// Private Site only. Sites supplies the authenticated, Site-scoped user ID.
// The transport holds explicitly pushed text until the ordinary workspace confirms saving it.
const json=(v,status=200)=>Response.json(v,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
const days=7*86400000;
const err=msg=>Object.assign(new Error(msg),{safe:true});
const fileTool={
 name:'push_project_file',
 description:'Create a text file in the user’s existing athelenena project tree. Use only for content that the user explicitly asks to send there. Never send credentials or unrelated conversation history. No overwrite. The file is imported when the user opens the private demo. No code execution.',
 inputSchema:{type:'object',additionalProperties:false,required:['path','content'],properties:{
  path:{type:'string',maxLength:400,description:'Relative path, e.g. Design/brief.md. Use a filename alone for the first project folder.'},
  content:{type:'string',minLength:1,maxLength:120000,description:'Only the approved UTF-8 file text or Markdown. No binary or base64 payloads.'}
 }},
 annotations:{readOnlyHint:false,destructiveHint:false,openWorldHint:false}
};
const statusTool={name:'project_file_status',description:'Check a specific athelenena file delivery by receipt ID. Returns status only, without reading user documents.',
 inputSchema:{type:'object',required:['id'],additionalProperties:false,properties:{id:{type:'string',maxLength:36}}},annotations:{readOnlyHint:true,openWorldHint:false}};
const validId=id=>typeof id==='string'&&/^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(id);
function validate(args){
 if(typeof args?.path!=='string'||typeof args.content!=='string'||Object.keys(args).some(k=>k!=='path'&&k!=='content'))throw err('Provide path and content only.');
 const path=args.path.trim(),parts=path.split('/').map(s=>s.trim());
 if(!path||path.length>400||parts.length>9||parts.some(s=>!s||s.length>120||s==='.'||s==='..'||/[\\<>:|?*"\x00-\x1f]/.test(s)))throw err('Use a relative project path with a file name.');
 if(!args.content.trim()||args.content.length>120000||args.content.includes('\0')||/^data:.+;base64,/i.test(args.content))throw err('Use non-empty text up to 120,000 characters.');
 return {path:parts.join('/'),body:args.content};
}
async function parse(req){
 if(!/^application\/json\b/i.test(req.headers.get('Content-Type')||''))throw err('Expected JSON.');
 const reader=req.body?.getReader();if(!reader)throw err('Missing request.');
 const decoder=new TextDecoder();let size=0,text='';
 for(;;){
  const {value,done}=await reader.read();if(done)break;
  size+=value.byteLength;if(size>600000){await reader.cancel();throw err('Too large.');}
  text+=decoder.decode(value,{stream:true});
 }
 return JSON.parse(text+decoder.decode());
}
async function push(db,owner,args,at){
 const {path,body}=validate(args),id=crypto.randomUUID();
 const result=await db.prepare('INSERT INTO ath_file_delivery(owner_id,id,path,body,created_ms) SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM ath_file_delivery WHERE owner_id=? AND delivered_ms IS NULL AND created_ms>?)<25')
  .bind(owner,id,path,body,at,owner,at-days).run();
 if(result.meta.changes!==1)throw err('Open the workspace to complete previous deliveries first.');
 return {id,path,state:'pending'};
}
const clean=(db,owner,at)=>db.prepare('DELETE FROM ath_file_delivery WHERE owner_id=? AND created_ms<=?').bind(owner,at-days).run();
// These authored demo templates have no user input, network calls or seeded engagement.
const examples=[
 {id:'ac041800-bc80-4ed5-9137-747f30021001',name:'文档整理助手',files:[
  {kind:'文档',path:'README.md',text:'# 文档整理助手\n选取需要整理的文档，先提取要点，再核对每条结论的来源。'},
  {kind:'Agent',path:'agents/agent.yaml',text:'name: 文档整理助手\ngoal: 将指定文档整理为要点和待办\nskills:\n  - summarize'},
  {kind:'Skill',path:'skills/summarize/SKILL.md',text:'# 摘要\n只使用用户选中的材料。提取标题、核心结论和下一步，遇到缺失信息请注明。'}
 ]},
 {id:'ac041800-bc80-4ed5-9137-747f30021002',name:'每日清单 Bot',files:[
  {kind:'文档',path:'README.md',text:'# 每日清单 Bot\n把一段工作记录转换为待办清单。此模板仅展示配置和示例代码。'},
  {kind:'Bot',path:'bots/bot.json',text:JSON.stringify({name:'每日清单',kind:'bot',instructions:'提取未完成的事项，按日期排序，保留原文链接。'},null,2)},
  {kind:'代码',path:'src/checklist.py',text:'def checklist(items):\n    return [f"- [ ] {item}" for item in items]\n'}
 ]}
];
const exampleOwner='__athelenena_sample__';
async function installTemplates(db){
 if(await db.prepare("SELECT 1 AS ok FROM ath_shared_projects WHERE id=?").bind(examples[0].id).first())return;
 await db.batch(examples.map((x,i)=>db.prepare('INSERT OR IGNORE INTO ath_shared_projects(id,owner_id,folder,name,files,updated) VALUES(?,?,?,?,?,?)').bind(x.id,exampleOwner,x.id,x.name,JSON.stringify(x.files),Date.UTC(2026,11,29)-i)));
}
async function directory(db,owner,offset){
 const {results}=await db.prepare(`
 SELECT p.id,p.name,p.updated,CASE WHEN p.owner_id=? THEN p.folder END AS folder,
 p.owner_id=? AS sample,
 COALESCE(c.public_id,p.id) AS handle,c.display_name AS author,
 (SELECT count(*) FROM ath_project_marks m WHERE m.project_id=p.id AND m.kind='bookmark') AS bookmarks,
 (SELECT count(*) FROM ath_project_marks m WHERE m.project_id=p.id AND m.kind='star') AS stars,
 EXISTS(SELECT 1 FROM ath_project_marks m WHERE m.project_id=p.id AND m.kind='star' AND m.user_id=?) AS starred,
 EXISTS(SELECT 1 FROM ath_project_marks m WHERE m.project_id=p.id AND m.kind='bookmark' AND m.user_id=?) AS bookmarked,
 (SELECT json_group_array(json_object('path',json_extract(value,'$.path'),'kind',json_extract(value,'$.kind'))) FROM json_each(p.files)) AS entries
 FROM ath_shared_projects p LEFT JOIN ath_creator_profiles c ON p.owner_id=c.owner_id ORDER BY p.updated DESC,p.id LIMIT 51 OFFSET ?`)
 .bind(owner,exampleOwner,owner,owner,offset).all();
 return {projects:results.slice(0,50).map(r=>({...r,author:r.sample?'athelenena 示例':r.author||'创作者 '+r.handle.slice(0,8),handle:r.sample?'athelenena':r.handle,sample:!!r.sample,starred:!!r.starred,bookmarked:!!r.bookmarked,entries:JSON.parse(r.entries)})),partial:results.length>50};
}
export async function projectService(req,env,origin){
 const url=new URL(req.url),owner=req.headers.get('oai-authenticated-user-id'),db=env.DB,at=Date.now();
 if(url.pathname==='/mcp'){
  if(req.method!=='POST')return json({error:'POST required'},405);
  let rpc;
  try{rpc=await parse(req);}catch{return json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Invalid JSON'}});}
  const reply=result=>json({jsonrpc:'2.0',id:rpc?.id??null,result});
  const report=(data,isError=false)=>reply({content:[{type:'text',text:JSON.stringify(data)}],isError});
  if(rpc?.method==='server/discover')return reply({supportedVersions:['2026-07-28'],capabilities:{tools:{}}});
  if(rpc?.method==='initialize')return reply({protocolVersion:rpc.params?.protocolVersion||'2026-07-28',capabilities:{tools:{}},serverInfo:{name:'athelenena',version:'2.1'}});
  if(rpc?.method==='notifications/initialized')return new Response(null,{status:202});
  if(rpc?.method==='ping')return reply({});
  if(rpc?.method==='tools/list')return reply({tools:[fileTool,statusTool]});
  if(rpc?.method!=='tools/call')return json({jsonrpc:'2.0',id:rpc?.id??null,error:{code:-32601,message:'Unknown method'}});
  if(!owner)return report('A signed-in Site user is required.',true);
  try{
   const args=rpc.params?.arguments;
   if(rpc.params?.name===fileTool.name){
    await clean(db,owner,at);
    const record=await push(db,owner,args,at);
    return report({...record,url:origin+'/?file='+record.id,info:'Open the link within 7 days to add to the existing browser workspace. Pending delivery is not proof of a local save.'});
   }
   if(rpc.params?.name===statusTool.name&&validId(args?.id)){
    const item=await db.prepare('SELECT delivered_ms FROM ath_file_delivery WHERE owner_id=? AND id=? AND created_ms>?').bind(owner,args.id,at-days).first();
    return report({state:item?(item.delivered_ms?'saved':'pending'):'unknown'});
   }
   return report('Invalid tool name or receipt ID.',true);
  }catch(e){return report(e.safe?e.message:'File delivery failed.',true);}
 }
 if(url.pathname==='/project-files/repos'){
  if(!owner)return json({error:'请登录后访问。'},401);
  if(req.headers.get('X-Athelenena-Files')!=='1'||(req.headers.has('Origin')&&req.headers.get('Origin')!==origin))return json({error:'Forbidden'},403);
  if(req.method!=='POST')return json({error:'POST required'},405);
  try{
   const a=await parse(req);
   if(a.action==='list'){
    if(env.DEMO_TEMPLATES&&!a.offset)await installTemplates(db);
    const page=await directory(db,owner,Number.isSafeInteger(a.offset)&&a.offset>0?a.offset:0);
    if(!a.offset)page.copies=(await db.prepare('SELECT id,name,created FROM ath_private_copies WHERE owner_id=? ORDER BY created DESC').bind(owner).all()).results;
    return json(page);
   }
   if(a.action==='mark'&&validId(a.id)){
    const {kind,value}=projectMark(a);
    if(!await db.prepare('SELECT id FROM ath_shared_projects WHERE id=?').bind(a.id).first())return json({error:'项目已撤回。'},404);
    await db.prepare(value?'INSERT OR IGNORE INTO ath_project_marks(project_id,user_id,kind) VALUES(?,?,?)':'DELETE FROM ath_project_marks WHERE project_id=? AND user_id=? AND kind=?').bind(a.id,owner,kind).run();
    return json({ok:true});
   }
   if(a.action==='fork'&&validId(a.id)&&validId(a.receipt)){
    if(typeof a.name!=='string'||!a.name.trim()||a.name.length>120||!Number.isSafeInteger(a.updated))throw err('请检查仓库名和版本。');
    const r=await db.prepare(`INSERT INTO ath_private_copies(id,owner_id,name,files,created)
      SELECT ?,?,?,files,? FROM ath_shared_projects WHERE id=? AND updated=?
      AND (SELECT COALESCE(sum(length(cast(files AS blob))),0) FROM ath_private_copies WHERE owner_id=?)+length(cast(files AS blob))<=30000000
      AND (SELECT count(*) FROM ath_private_copies WHERE owner_id=?)<500`)
      .bind(a.receipt,owner,a.name.trim(),at,a.id,a.updated,owner,owner).run();
    if(!r.meta.changes)return json({error:'公开版本有变化或账户副本空间不足，请刷新或清理账户副本。'},409);
    return json({ok:true});
   }
   if(a.action==='restore'&&validId(a.id)){
    const row=await db.prepare('SELECT id,name,files FROM ath_private_copies WHERE owner_id=? AND id=?').bind(owner,a.id).first();
    return row?json({...row,files:JSON.parse(row.files)}):json({error:'找不到该账户副本。'},404);
   }
   if(a.action==='forget'&&validId(a.id)){
    const r=await db.prepare('DELETE FROM ath_private_copies WHERE owner_id=? AND id=?').bind(owner,a.id).run();
    return r.meta.changes?json({ok:true}):json({error:'找不到该账户副本。'},404);
   }
   if(a.action==='read'&&validId(a.id)){
    const row=await db.prepare('SELECT id,name,updated,files FROM ath_shared_projects WHERE id=?').bind(a.id).first();
    if(!row)return json({error:'项目已转为私有或链接无效。'},404);
    return json({...row,files:JSON.parse(row.files)});
   }
   if(a.action==='private'&&validId(a.id)){
    const r=await db.prepare('DELETE FROM ath_shared_projects WHERE id=? AND owner_id=?').bind(a.id,owner).run();
    return r.meta.changes===1?json({ok:true}):json({error:'仅发布者可撤回。'},403);
   }
   if(a.action==='publish'){
    const {name,folder,files}=checkProject(a);
    const alias=publicAlias(a.alias);
    await db.prepare("INSERT INTO ath_creator_profiles(owner_id,public_id,display_name) VALUES(?,?,?) ON CONFLICT(owner_id) DO UPDATE SET display_name=CASE WHEN excluded.display_name='' THEN display_name ELSE excluded.display_name END").bind(owner,crypto.randomUUID(),alias).run();
    const row=await db.prepare('INSERT INTO ath_shared_projects(id,owner_id,folder,name,files,updated) VALUES(?,?,?,?,?,?) ON CONFLICT(owner_id,folder) DO UPDATE SET name=excluded.name,files=excluded.files,updated=excluded.updated RETURNING id').bind(crypto.randomUUID(),owner,folder,name,JSON.stringify(files),at).first();
    return json({id:row.id});
   }
   return json({error:'无效请求。'},400);
  }catch(e){return json({error:e.safe?e.message:'请检查项目文件与连接。'},400);}
 }
 if(url.pathname!=='/project-files/sync')return null;
 if(!owner)return json({error:'Sign in first'},401);
 if(req.headers.get('X-Athelenena-Files')!=='1'||(req.headers.has('Origin')&&req.headers.get('Origin')!==origin))return json({error:'Forbidden'},403);
 try{
  if(req.method==='GET'){
   const rows=await db.prepare('SELECT id,path,body FROM ath_file_delivery WHERE owner_id=? AND delivered_ms IS NULL AND created_ms>? ORDER BY created_ms LIMIT 25').bind(owner,at-days).all();
   return json({files:rows.results});
  }
  if(req.method==='POST'){
   const {ids}=await parse(req);
   if(!Array.isArray(ids)||!ids.length||ids.length>25||!ids.every(validId))return json({error:'Invalid ids'},400);
   await db.batch(ids.map(id=>db.prepare("UPDATE ath_file_delivery SET delivered_ms=?,body=NULL,path='' WHERE owner_id=? AND id=? AND delivered_ms IS NULL").bind(at,owner,id)));
   await clean(db,owner,at);
   return json({ok:true});
  }
  return json({error:'Unsupported method'},405);
 }catch{return json({error:'Cannot sync files'},503);}
}
