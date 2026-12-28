import {readFeed} from './liveModels.mjs';
// Persist the file handle only if explicitly requested. Never ask for write permission.
export async function fileLink(user,action,file){
  if(!user||!globalThis.indexedDB)return;
  const db=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('athelenena-live-models',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('readers');
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
  });
  try{return await new Promise((resolve,reject)=>{
    const tx=db.transaction('readers',action==='get'?'readonly':'readwrite');
    const readers=tx.objectStore('readers');
    const result=action==='set'?readers.put(file,user):action==='clear'?readers.delete(user):readers.get(user);
    tx.oncomplete=()=>resolve(result.result);
    tx.onabort=()=>reject(tx.error);
  });}finally{db.close();}
}
export async function readModelFile(handle){
  const file=await handle.getFile();
  if(file.size>1048576)throw Error('状态文件过大。');
  if(!file.size)throw Error('状态文件尚未写入。');
  let doc;
  try{doc=JSON.parse(await file.text());}catch{throw Error('无法解析状态文件。');}
  return readFeed(doc);
}
