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
 if(!q){
  const priority=commands.filter(c=>c.quick).sort((a,b)=>a.quick-b.quick);
  return (priority.length?priority:commands).slice(0,3);
 }
 const term=q.replace(/^>/,'').trim().toLowerCase();
 return commands.filter(c=>(c.title+' '+(c.group||'')+' '+c.keywords).toLowerCase().includes(term));
}
// Global navigation is grouped by the job, never by storage location.
export const areas = ['chat','knowledge','projects','discover'];
export const subviews = {
 knowledge:['knowledge','graph','archives'],
 projects:['projects','assets','timeline'],
};
export function navigationArea(mode){
 if(mode==='models'||mode==='chat'||mode==='discover')return mode;
 return subviews.projects.includes(mode)?'projects':'knowledge';
}
export const discoveryGroups=[
 {label:'搜索',items:[['all','公开项目'],['users','用户']]},
 {label:'排行榜',items:[['starTop','点星榜'],['saveTop','收藏榜']]},
 {label:'个人清单',items:[['stars','我的点星'],['saved','我的收藏']]},
];
