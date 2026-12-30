// Convert an incoming text file to the ordinary workspace note representation.
export function mergeProjectFiles(workspace,items,uuid,now){
 const notes=[...workspace.notes],folders=[...workspace.folders],created=[];
 const root=workspace.notebooks[0];
 const escape=value=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 const same=(a,b)=>a.trim().toLocaleLowerCase()===b.trim().toLocaleLowerCase();
 for(const item of items){
  if(!root||notes.some(x=>x.id===item.id))continue;
  if(!/^[\da-f-]{36}$/i.test(item.id)||typeof item.body!=='string'||!item.body.trim()||item.body.length>120000)continue;
  const parts=item.path.split('/'),name=parts.pop();
  if(!name||parts.length>8||[name,...parts].some(v=>!v.trim()||v==='.'||v==='..'))continue;
  const book=parts.length>1&&workspace.notebooks.find(b=>same(b.name,parts[0]));
  if(book)parts.shift();
  let parent=null;
  const notebookId=book?book.id:root.id;
  if(!parts.length)parent=folders.find(f=>f.notebookId===notebookId&&!f.parentId)?.id||null;
  if(!parts.length&&!parent)parts.push('文件');
  for(const part of parts){
   let folder=folders.find(f=>f.notebookId===notebookId&&(f.parentId||null)===parent&&same(f.name,part));
   if(!folder){
    folder={id:uuid(),name:part,notebookId,parentId:parent,color:'#6366f1'};folders.push(folder);
   }
   parent=folder.id;
  }
  const title=uniqueProjectTitle(name,notes.filter(n=>n.parentId===parent).map(n=>n.title));
  const note={id:item.id,parentId:parent,title,type:'text',content:'<div>'+escape(item.body).replace(/\r?\n/g,'<br />')+'</div>',tags:[],updatedAt:now,blocks:[]};
  notes.unshift(note);created.push(note);
 }
 return {notes,folders,created};
}
export const projectFolders=['agents','bots','skills','src','docs'];
export function fileKind(path,kind=''){
 if(kind==='agent'||kind==='Agent')return 'Agent';
 if(kind==='bot'||kind==='Bot')return 'Bot';
 if(['归档','任务','手写','导图','Skill','代码','文档'].includes(kind))return kind;
 const parts=String(path).toLowerCase().split('/').map(x=>x.trim()).filter(Boolean);
 const name=(parts.pop()||'').replace(/ \(\d+\)(?=\.[^.]+$)/,'');
 if(/^(skill\.md|.+\.skill\.(json|ya?ml))$/.test(name))return 'Skill';
 if(/(^|[._-])agent\.(json|ya?ml|md)$/.test(name))return 'Agent';
 if(/(^|[._-])bot\.(json|ya?ml|md)$/.test(name))return 'Bot';
 if(/\.(py|tsx?|jsx?|[cm]js|java|h|cpp|rs|go|c|cs|r|rb|php|sh|html|css|sql|vue|ipynb|swift|kt)$/.test(name))return '代码';
 for(const folder of parts.reverse()){
  const match=({agents:'Agent',agent:'Agent',bots:'Bot',bot:'Bot',skill:'Skill',skills:'Skill',src:'代码',code:'代码',代码:'代码',docs:'文档',文档:'文档'})[folder];
  if(typeof match==='string')return match;
 }
 return /\.(json|ya?ml|toml|xml)$/.test(name)?'代码':'文档';
}
export function templateFolders(bookId,name,parentId,uuid){
 const id=uuid();
 return [{id,notebookId:bookId,parentId,name,color:'#6355cb'},...projectFolders.map((sub,i)=>({
  id:uuid(),parentId:id,notebookId:bookId,name:sub,color:['#785ed5','#258490','#ad6a23','#2566b7','#697083'][i]
 }))];
}

export function uniqueProjectTitle(name,siblings){
 const used=new Set(siblings.map(n=>n.trim().toLowerCase()));
 const ext=name.lastIndexOf('.'),stem=ext>0?name.slice(0,ext):name,suffix=ext>0?name.slice(ext):'';
 let title=name,num=2;
 while(used.has(title.toLowerCase()))title=stem+' ('+(num++)+')'+suffix;
 return title;
}

// Build a detached workspace tree in memory, then let the caller check the whole quota before saving.
export function forkTree(snapshot,bookId,raw,uuid,now){
 const name=raw.trim();
 if(!name||name.length>120||/[\\/\x00-\x1f]/.test(name)||['.','..'].includes(name))throw Error('请使用不含斜线的仓库名称。');
 const root={id:uuid(),notebookId:bookId,parentId:null,name,color:'#6650c5'};
 const folders=[root],notes=[],dirs=new Map([['',root.id]]);
 const escape=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
 for(const f of snapshot.files){
  const parts=f.path.split('/'),title=parts.pop();
  if(!title||parts.length>24||parts.some(x=>!x||x==='.'||x==='..'))throw Error('文件路径无效或超过 24 层。');
  let path='',parentId=root.id;
  for(const part of parts){
   path+='/'+part;
   if(!dirs.has(path)){
    const folder={id:uuid(),parentId,notebookId:bookId,name:part,color:'#7765ce'};
    folders.push(folder);dirs.set(path,folder.id);
   }
   parentId=dirs.get(path);
  }
  notes.push({id:uuid(),parentId,title,type:'text',content:'<div>'+escape(f.text).replace(/\r?\n/g,'<br />')+'</div>',tags:[],updatedAt:now,blocks:[]});
 }
 return {id:root.id,folders,notes};
}
