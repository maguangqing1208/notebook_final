// Thread metadata stays in the current tab. The keyed chat panel owns its private messages.
function thread(id,{ids=[],prompt='',text='',extra=[],label=''}={}){
 return {id,seed:{ids:[...new Set(ids)],prompt,text,extra:extra.filter(x=>ids.includes(x.id))},
  title:label||prompt||('新对话 '+id),busy:false,empty:!ids.length&&!prompt&&!text};
}
export const startDesk=()=>({current:1,next:2,threads:[thread(1)]});
export function threadReducer(state,event){
 const {current,threads,next}=state;
 switch(event.type){
  case 'new':{
   const item=thread(next,event.seed);
   return {current:next,next:next+1,threads:[item,...threads]};
  }
  case 'switch':
   return threads.some(t=>t.id===event.id)?{...state,current:event.id}:state;
  case 'update':{
   const item=threads.find(t=>t.id===event.id);
   if(!item)return state;
   const title=event.title||'新对话 '+item.id;
   if(item.title===title&&item.busy===event.busy&&item.empty===event.empty)return state;
   return {...state,threads:threads.map(t=>t===item?{...item,title,busy:event.busy,empty:event.empty}:t)};
  }
  case 'close':{
   if(!threads.some(t=>t.id===event.id&&!t.busy))return state;
   const rest=threads.filter(t=>t.id!==event.id);
   if(!rest.length)return {current:next,next:next+1,threads:[thread(next)]};
   return {...state,current:current===event.id?rest[0].id:current,threads:rest};
  }
  default:return state;
 }
}
export function mergeReferences(old,picked,pool){
 const allowed=new Set(pool.map(x=>x.id));
 return [...new Set([...old,...picked.filter(id=>allowed.has(id))])];
}
// Use stable folder IDs, so identical display names in different notebooks never collide.
export function groupFiles(items,query=''){
 const q=query.trim().toLocaleLowerCase();
 const groups=new Map();
 for(const item of items){
  if(q&&![item.title,item.folder,item.kind,item.text].some(x=>x?.toLocaleLowerCase().includes(q)))continue;
  const key=item.folderId||item.folder;
  if(!groups.has(key))groups.set(key,{key,label:item.folder,items:[]});
  groups.get(key).items.push(item);
 }
 return [...groups.values()].sort((a,b)=>a.label.localeCompare(b.label,'zh'));
}
export function panelWidth(value){
 return Math.max(262,Math.min(422,Math.round(Number(value)||298)));
}
