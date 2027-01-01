import test from 'node:test';
import assert from 'node:assert/strict';
import {quickSearch,quickCommands,navigationArea} from '../services/switcher.mjs';
const documents=[
 {id:'a',title:'纪录',tags:['草稿'],path:'项目 / 笔记',text:'alpha code'},
 {id:'b',title:'Alpha',tags:['草稿','review'],path:'项目 / 会议',text:'2026'},
 {id:'c',title:'Alpha code',tags:['reviewed'],path:'其他',text:''},
];
test('navigation groups private records without mixing in public discovery',()=>{
 for(const mode of ['knowledge','projects','assets','archives',null])assert.equal(navigationArea(mode),'knowledge');
 for(const mode of ['discover','chat','models'])assert.equal(navigationArea(mode),mode);
});
test('quick find combines path, text and exact tags, prefers titles and keeps source order intact',()=>{
 const ids=q=>quickSearch(documents,q).map(n=>n.id);
 assert.deepEqual(ids('alpha'),['b','c','a']);
 assert.deepEqual(ids('项目 #草稿 code'),['a']);
 assert.deepEqual(ids('#REVIEW'),['b']);
 assert.deepEqual(ids('会议 2026'),['b']);
 assert.deepEqual(ids('missing'),[]);
 assert.deepEqual(ids(''),['a','b','c']);
});
test('empty palette leaves space for recent files and > keeps all commands accessible',()=>{
 const commands=['笔记','新对话','我的项目','关系图'].map(title=>({title,keywords:title==='关系图'?'Graph':''}));
 assert.deepEqual(quickCommands(commands,' '),commands.slice(0,3));
 assert.deepEqual(quickCommands(commands,'>'),commands);
 assert.deepEqual(quickCommands(commands,'> graph'),[commands[3]]);
 assert.deepEqual(quickCommands(commands,'关系'),[commands[3]]);
});
