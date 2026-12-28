import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {handleRegistry} from '../registry.mjs';
const load=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('original AI Workspace contains V2 modules without a separate vault or recognition navigation',()=>{
 const app=load('App.tsx'),vault=load('components/AgentVault.tsx');
 assert.match(app,/viewMode === 'settings'/);
 const drawer=load('components/WorkspaceDrawer.tsx');
 for(const mode of ['knowledge','assets','models'])assert.ok(drawer.includes("mode:'"+mode+"'"));
 assert.ok(!drawer.includes("mode:'summary'")&&!drawer.includes("mode:'archives'"));
 assert.match(vault,/knowledge-tabs/);
 assert.match(app,/viewMode==='notes'&&<div className="ath-desktop-tree"/);
 assert.match(app,/ModelQuotaStrip/);
 assert.match(vault,/onOpenAsset/);
 assert.match(load('components/AssetCatalog.tsx'),/关联知识笔记/);
 assert.doesNotMatch(app,/setViewMode\('vault'\)/);
 assert.doesNotMatch(vault,/RecognitionPanel|识别接口/);
 assert.doesNotMatch(app,/aiWorkspaceUnlocked/);
 assert.doesNotMatch(app,/aiWorkspaceModule !== 'home'|ath-home-hero|ath-module-card/);
 assert.match(app,/<SlidingDrawer title="My Desktop"/);
 assert.match(app,/onCreateCategory=\{createKnowledgeCategory\}/);
 assert.match(vault,/note_ids:visibleNotes.map/);
 const library=load('components/KnowledgeLibrary.tsx');
 for(const term of ['新建书柜','新建子分类','包含所有子分类','标签筛选','反向链接','关联 Bot / Agent'])assert.ok(library.includes(term));
 assert.match(app,/空间超过30M/);
 assert.ok(app.indexOf('<WorkspaceDrawer')<app.indexOf('{notebooks.map(nb'));
 assert.match(drawer,/aria-expanded=/);
 assert.match(drawer,/setPointerCapture/);
 // Re-entering the original editor after switching workspace views must hydrate the note.
 assert.match(app,/\[activeNoteId, viewMode, activeNote\?\.type\]/);
 assert.match(load('public/athelenena-brand.css'),/grid-template-rows:1fr/);
 assert.match(vault,/登记原平台链接/);
 assert.match(vault,/本地上传标准 JSON/);
 assert.match(app,/hash\.startsWith\('#mdclip='\) \? 'knowledge' : 'assets'/);
});
test('original recognition controls use the intended service while local export remains local',()=>{
 const app=load('App.tsx'),ink=load('components/HandwritingCanvas.tsx'),shared=load('services/imageRecognition.ts'),timeline=load('components/ProjectTimeline.tsx'),gemini=load('services/geminiService.ts');
 assert.match(app,/await recognizeImage\(src, lang\)/);
 assert.match(ink,/await recognizeImage\(src, uiLang\)/);
 assert.match(shared,/tesseractService\.recognizeWithConfidence/);
 assert.match(shared,/geminiService\.ocrHandwriting/);
 assert.match(shared,/confidence:null,engine:'ai'/);
 assert.match(app,/geminiService\.transcribeAudio\(src\)/);
 assert.match(app,/geminiService\.transcribeAudio\(base64Audio\)/);
 assert.match(app,/geminiService\.convertToLatex\(plain\)/);
 assert.match(app,/convertHtmlToMarkdown\(getCleanContent\(\)\)/);
 assert.match(app,/convertHtmlToLatex\(getCleanContent\(\)\)/);
 assert.match(app,/geminiService\.refineMarkdown\(previewContent\)/);
 assert.match(app,/geminiService\.extractDocument\(data\)/);
 assert.match(timeline,/geminiService\.generateTimelineFromNote/);
 assert.match(timeline,/onImportTasks\(aiDraft\)/);
 assert.match(gemini,/apiPost<T>\(path,body,true\)/);
});
test('summary only sends selected owner-scoped synced note after consent',async()=>{
 const notes=[{id:'note-a',title:'A',content:'<p>selected material</p>'},{id:'note-b',title:'B',content:'other private material'}];
 const db={from(table){assert.equal(table,'workspaces');return {select(){return this},eq(k,v){assert.equal(k,'user_id');assert.equal(v,'owner-a');return this},async maybeSingle(){return {data:{data:{notes}}}}}}};
 let sent='';
 const helpers={json:(status,data)=>({status,data}),getAnon:()=>({}),requireUser:async()=>({user:{id:'owner-a'},token:'test'}),getUserClient:()=>db,ai:()=>({models:{generateContent:async ({contents})=>{sent=contents;return {text:'summary'}}}}),model:()=> 'test-model'};
 const req=b=>new Request('https://test.invalid/api/registry/search',{method:'POST',body:JSON.stringify(b)});
 await assert.rejects(handleRegistry(req({summary:true,ask:true,note_id:'note-a'}),{},helpers),/consent/);
 await assert.rejects(handleRegistry(req({summary:true,ask:true,consent:true,note_id:'not-owned'}),{},helpers),/not found/);
 const res=await handleRegistry(req({summary:true,ask:true,consent:true,note_id:'note-a'}),{},helpers);
 assert.equal(res.status,200);assert.equal(res.data.sources[0].note_id,'note-a');assert.match(sent,/selected material/);assert.doesNotMatch(sent,/other private material/);
});

test('local summary requires explicit consent and does not query or save the workspace',async()=>{let sent='';const helpers={json:(status,data)=>({status,data}),getAnon:()=>({}),requireUser:async()=>({user:{id:'owner-a'},token:'test'}),getUserClient:()=>({from(){throw Error('Unexpected workspace access')}}),ai:()=>({models:{generateContent:async({contents})=>{sent=contents;return {text:'summary'}}}}),model:()=> 'test-model'};const req=b=>new Request('https://test.invalid/api/registry/search',{method:'POST',body:JSON.stringify(b)});await assert.rejects(handleRegistry(req({summary:true,ask:true,local_text:'local content'}),{},helpers),/consent/);const res=await handleRegistry(req({summary:true,ask:true,consent:true,local_text:'local content',local_title:'test.txt'}),{},helpers);assert.equal(res.status,200);assert.deepEqual(res.data.sources,[]);assert.match(sent,/local content/);});

test('filtered knowledge retrieval never searches notes outside the explicit owner scope',async()=>{
 const notes=[{id:'note-a',parentId:'folder-a',title:'A',content:'keyword selected material'},{id:'note-b',parentId:'folder-b',title:'B',content:'keyword other private material'}];
 const db={from(table){assert.equal(table,'workspaces');return {select(){return this},eq(k,v){assert.equal(k,'user_id');assert.equal(v,'owner-a');return this},async maybeSingle(){return {data:{data:{notes}}}}}}};
 let sent='';
 const helpers={json:(status,data)=>({status,data}),getAnon:()=>({}),requireUser:async()=>({user:{id:'owner-a'},token:'test'}),getUserClient:()=>db,ai:()=>({models:{generateContent:async({contents})=>{sent=contents;return {text:'answer'}}}}),model:()=> 'test-model'};
 const req=b=>new Request('https://test.invalid/api/registry/search',{method:'POST',body:JSON.stringify({question:'keyword',...b})});
 const res=await handleRegistry(req({note_ids:['note-a','not-owned'],ask:true,consent:true}),{},helpers);
 assert.deepEqual(res.data.sources.map(s=>s.note_id),['note-a']);assert.match(sent,/selected material/);assert.doesNotMatch(sent,/other private material/);
 const empty=await handleRegistry(req({note_ids:[]}),{},helpers);assert.deepEqual(empty.data.sources,[]);
});
