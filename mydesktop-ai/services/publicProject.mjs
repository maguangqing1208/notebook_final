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
