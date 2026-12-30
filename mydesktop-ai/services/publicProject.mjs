export const projectKinds=['Agent','Bot','Skill','代码','文档','导图','手写','归档','任务'];
const reject=message=>Object.assign(Error(message),{statusCode:400,safe:true});
export function checkProject(data){
 const {folder,name,files}=data||{};
 if(data?.consent!==true||typeof folder!=='string'||!/^[-a-zA-Z0-9_]{1,128}$/.test(folder)||typeof name!=='string'||!name.trim()||name.length>120)throw reject('请确认项目名称与发布范围。');
 if(!Array.isArray(files)||!files.length||files.length>100)throw reject('每个公开版本请选择 1 至 100 份文件。');
 const seen=new Set();
 const clean=files.map(({path,text,kind})=>{
  if(typeof path!=='string'||path.length>500||path.split('/').some(x=>!x.trim()||x==='..'||x==='.'||/[\\\x00-\x1f]/.test(x))||seen.has(path)||!projectKinds.includes(kind))throw reject('请检查重复的文件名和路径。');
  seen.add(path);
  if(typeof text!=='string'||!text.trim()||text.length>180000)throw reject('仅支持非空文本文件，每份最多 18 万字符。');
  if(/(^|\/)\.env(?:\.|$)|\.(pem|p12|pfx|key)$|(^|\/)(\.git|\.ssh|credentials)(\/|$)/i.test(path)||/-----BEGIN [A-Z ]*PRIVATE KEY-----|\b(sk-|ghp_|github_pat_)[\w-]{16,}|(?:password|api[_-]?key|secret|access[_-]?token)["']?\s*[:=]\s*["']?[^\s"',]{5,}/i.test(text))throw reject('检测到疑似敏感信息，请取消选择或先移除密钥。');
  return {path,kind,text};
 });
 const snapshot={folder,name:name.trim(),files:clean};
 if(new TextEncoder().encode(JSON.stringify(snapshot)).byteLength>420000)throw reject('公开版本最多 420 KB，请减少文件。');
 return snapshot;
}

export function projectMark(a){
 if(!['star','bookmark'].includes(a?.kind)||typeof a.value!=='boolean')throw reject('请指定点星或收藏状态。');
 return {kind:a.kind,value:a.value};
}
export function searchDirectory(rows,query,section='all',sort='recent',kind=''){
 const words=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 return rows.filter(row=>{
  if(section==='saved'&&!row.bookmarked||section==='stars'&&!row.starred)return false;
  const entries=row.entries||[];
  if(kind&&!entries.some(f=>f.kind===kind))return false;
  const index=[row.name,row.author,'@'+row.handle,...entries.flatMap(f=>[f.path,f.kind])].join(' ').toLowerCase();
  return words.every(w=>index.includes(w));
 }).sort((a,b)=>(sort==='stars'?b.stars-a.stars:sort==='bookmarks'?b.bookmarks-a.bookmarks:0)||b.updated-a.updated||a.id.localeCompare(b.id));
}
export function publicAlias(raw){
 if(raw==null||raw==='')return '';
 if(typeof raw!=='string'||!raw.trim()||raw.trim().length>32||/[<>@\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(raw))throw reject('公开昵称限 32 字，请勿使用邮箱或特殊控制符。');
 return raw.trim();
}
export function groupCreators(rows,query,kind=''){
 const result=new Map();
 const words=query.trim().replace(/^@/,'').toLowerCase().split(/\s+/);
 for(const r of rows){
  if(!words.every(w=>(r.author+' '+r.handle).toLowerCase().includes(w)))continue;
  if(kind&&!r.entries.some(f=>f.kind===kind))continue;
  if(!result.has(r.handle))result.set(r.handle,{handle:r.handle,author:r.author,sample:r.sample,count:0,stars:0,bookmarks:0});
  const c=result.get(r.handle);c.count++;c.stars+=Number(r.stars);c.bookmarks+=Number(r.bookmarks);
 }
 return [...result.values()].sort((a,b)=>b.count-a.count||a.author.localeCompare(b.author,'zh'));
}
