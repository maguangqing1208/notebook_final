import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {startDesk,threadReducer,groupFiles,panelWidth,mergeReferences} from '../services/chatThreads.mjs';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const files=[{id:'note:1',title:'项目',kind:'笔记',folderId:'a',folder:'案例',text:'发布清单'},
 {id:'asset:1',title:'Test assistant',kind:'Bot',folderId:'b',folder:'案例',text:'版本'},
 {id:'archive:1',title:'进度',kind:'归档',folderId:'a',folder:'案例',text:'记录'}];
test('new chat receives the exact chosen resources, never sibling content or prior drafts',()=>{
 const a=threadReducer(startDesk(),{type:'update',id:1,title:'old draft',empty:false,busy:true});
 const selected=['note:1','file:7','note:1'];
 const b=threadReducer(a,{type:'new',seed:{ids:selected,extra:[{id:'file:7',text:'selected'},{id:'file:8',text:'hidden'}]}});
 selected.push('asset:1');
 assert.deepEqual(b.threads[0].seed,{ids:['note:1','file:7'],prompt:'',text:'',extra:[{id:'file:7',text:'selected'}]});
 assert.equal(b.current,2);assert.equal(b.threads[1],a.threads[0]);
 assert.equal(threadReducer(b,{type:'close',id:1}),b);
 const c=threadReducer(b,{type:'update',id:1,title:'reviewed earlier answer',busy:false,empty:false});
 assert.equal(c.current,2);assert.equal(c.threads[0],b.threads[0]);
 assert.equal(threadReducer(c,{type:'switch',id:1}).current,1);
 assert.equal(threadReducer(c,{type:'switch',id:999}),c);
 const blank=threadReducer(c,{type:'new'});
 assert.equal(blank.current,3);assert.deepEqual(blank.threads[0].seed.ids,[]);assert.deepEqual(blank.threads[0].seed.extra,[]);
});
test('closing a thread never reuses its key or leaves an empty desk',()=>{
 const b=threadReducer(startDesk(),{type:'new'});
 const c=threadReducer(b,{type:'close',id:2});
 assert.equal(c.current,1);
 const d=threadReducer(c,{type:'close',id:1});
 assert.equal(d.current,3);assert.equal(d.threads.length,1);assert.ok(d.threads[0].empty);
});
test('sidebar grouping preserves duplicate folder names and scopes search to local resources',()=>{
 const groups=groupFiles(files);assert.equal(groups.length,2);
 assert.deepEqual(groups[0].items.map(x=>x.id),['note:1','archive:1']);
 assert.equal(groupFiles(files,'发布')[0].items[0].id,'note:1');
 assert.equal(groupFiles(files,'TEST')[0].items[0].id,'asset:1');
 assert.equal(groupFiles(files,'不存在').length,0);
 assert.deepEqual(mergeReferences(['note:1'],['archive:1','note:1','old'],files),['note:1','archive:1']);
});
test('resizable drawer uses bounded widths and the black-eyed star has no mouth or blush',()=>{
 assert.equal(panelWidth(440),422);assert.equal(panelWidth(198),262);assert.equal(panelWidth(null),298);
 const icon=read('public/athelenena.svg'),base=read('public/athelenena-star.svg');
 for(const svg of [icon,base])assert.doesNotMatch(svg,/#ffb2d2|#f9adc9|#472a70|fill="white"/i);
 assert.match(icon,/fill="#000"/);assert.match(icon,/rx="7.68" ry="15.36"/);assert.equal(icon.match(/<ellipse/g).length,2);
 assert.match(read('public/athelenena-brand.css'),/\.ath-dot-eye\{position:absolute;width:12%;height:24%;[^}]*background:#000;/);
 assert.match(read('components/WorkspaceChat.tsx'),/ChatSession key=\{thread.id\}/);
});
