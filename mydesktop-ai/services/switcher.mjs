// Quick navigation stays on the device, and does not change the active chat scope.
export function quickSearch(items,query){
 const tokens=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 if(!tokens.length)return items.slice(0,12);
 const matching=[];
 for(const f of items){
  const title=f.title.toLowerCase(),tags=f.tags.map(t=>t.toLowerCase()),details=(f.path+' '+f.text+' '+tags.join(' ')).toLowerCase();
  if(!tokens.every(t=>t.startsWith('#')?tags.some(x=>x===t.slice(1)):title.includes(t)||details.includes(t)))continue;
  const score=tokens.reduce((n,t)=>n+(title===t?6:title.startsWith(t)?4:title.includes(t)?2:0),0);
  matching.push({f,score});
 }
 return matching.sort((a,b)=>b.score-a.score).map(x=>x.f);
}
export function quickCommands(commands,query){
 const q=query.trim();
 if(!q)return commands.slice(0,3);
 const term=q.replace(/^>/,'').trim().toLowerCase();
 return commands.filter(c=>(c.title+' '+c.keywords).toLowerCase().includes(term));
}
export function navigationArea(mode){
 if(mode==='discover'||mode==='chat'||mode==='models')return mode;
 return 'knowledge';
}
