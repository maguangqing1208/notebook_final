import { geminiService } from './geminiService';
import { recognizeImage } from './imageRecognition';
export const LOCAL_IMPORT_ACCEPT = '.txt,.md,.markdown,.csv,.tsv,.json,.log,.pdf,image/png,image/jpeg,image/webp,audio/*';
export async function localDataUrl(file:File):Promise<string>{
 if(!file.size||file.size>8000000)throw Error('文件大小必须在 8 MB 以内 / Max 8 MB');
 return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=()=>reject(Error('Could not read file'));r.readAsDataURL(file);});
}
export async function readLocalImport(file:File,lang='zh-CN'):Promise<string>{
 if(!file.size||file.size>8000000)throw Error('文件大小必须在 8 MB 以内 / Max 8 MB');
 let value:string;
 if(/\.(txt|md|markdown|csv|tsv|json|log|py|ts|tsx|js|jsx|mjs|yaml|yml|sql|css|html|rs|go|java|cpp|r)$/i.test(file.name)||file.type.startsWith('text/'))value=await file.text();
 else{
  const pdf=file.type==='application/pdf'||/\.pdf$/i.test(file.name),image=/^image\/(png|jpeg|webp)$/.test(file.type),audio=file.type.startsWith('audio/');
  if(!pdf&&!image&&!audio)throw Error('该格式可在压缩归档中保存；文本导入支持 TXT/MD/CSV/JSON/PDF/图片/音频');
  if(!window.confirm(lang.startsWith('zh')?'允许将此文件发送给配置的 AI 服务识别？':'Allow the configured AI service to process this file?'))throw Error(lang.startsWith('zh')?'已取消识别':'Cancelled');
  const src=await localDataUrl(pdf&&file.type!=='application/pdf'?new File([file],file.name,{type:'application/pdf'}):file);
  value=pdf?await geminiService.extractDocument(src):image?(await recognizeImage(src,lang)).text:await geminiService.transcribeAudio(src);
 }
 if(!value.trim())throw Error('文件没有可读文本 / No readable text');
 return value;
}
