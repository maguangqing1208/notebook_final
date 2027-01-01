import test from 'node:test';
import assert from 'node:assert/strict';
import {quickSearch,quickCommands,navigationArea,areas,subviews,discoveryGroups} from '../services/switcher.mjs';
const documents=[
 {id:'a',title:'纪录',tags:['草稿'],path:'项目 / 笔记',text:'alpha code'},
 {id:'b',title:'Alpha',tags:['草稿','review'],path:'项目 / 会议',text:'2026'},
 {id:'c',title:'Alpha code',tags:['reviewed'],path:'其他',text:''},
];
test('navigation groups private records without mixing in public discovery',()=>{
 assert.deepEqual(areas,['chat','knowledge','projects','discover']);
 assert.deepEqual(subviews.knowledge,['knowledge','graph','archives']);
 assert.deepEqual(subviews.projects,['projects','assets','timeline']);
 for(const mode of ['projects','assets','timeline'])assert.equal(navigationArea(mode),'projects');
 for(const mode of ['knowledge','notes','archives','graph',null])assert.equal(navigationArea(mode),'knowledge');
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

test('discovery sections have unique destinations with separate personal lists',()=>{
 assert.deepEqual(discoveryGroups.map(g=>g.items.map(([key])=>key)),[['all','users'],['starTop','saveTop'],['stars','saved']]);
});
test('find by feature name and group, preserving command order within an area',()=>{
 const commands=[
  {group:'AI 对话',title:'新建对话',quick:2},
  {group:'知识库',title:'关系图',keywords:'双向链接'},
  {group:'知识库',title:'新建笔记',quick:1},
  {group:'我的项目',title:'项目文件',quick:3},
  {group:'我的项目',title:'Bot / Agent',keywords:'智能体'},
 ];
 const titles=q=>quickCommands(commands,q).map(c=>c.title);
 assert.deepEqual(titles(''),['新建笔记','新建对话','项目文件']);
 assert.deepEqual(titles('>知识库'),['关系图','新建笔记']);
 assert.deepEqual(titles('>我的项目'),['项目文件','Bot / Agent']);
 assert.deepEqual(titles('智能体'),['Bot / Agent']);
 assert.deepEqual(titles('>双向链接'),['关系图']);
});
