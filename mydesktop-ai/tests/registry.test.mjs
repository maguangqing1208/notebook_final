import test from 'node:test';
import assert from 'node:assert/strict';
import { manifest,retrieve } from '../registry.mjs';
test('portable manifest only',()=>{
 const a=manifest({name:'Test',kind:'bot',version:'1.1.0',tools:['search'],collection:'Lab'});
 assert.equal(a.schema,'mydesktop.agent/v1');assert.equal(a.collection,'Lab');assert.equal(a.kind,'bot');
 assert.throws(()=>manifest({name:'Test',api_key:'secret'}));assert.throws(()=>manifest({name:'Test',source_url:'javascript:alert(1)'}));assert.throws(()=>manifest({name:'Test',version:'../bad'}));
});
test('retrieval scope and sources',()=>{
 const notes=[{id:'a',parentId:'folder1',title:'SMC',content:'<div>Particle filtering</div>'},{id:'b',parentId:'folder2',title:'Secret',content:'Particle filtering'}];
 const result=retrieve(notes,'particle filtering',new Set(['folder1']));assert.deepEqual(result.map(x=>x.note_id),['a']);assert.equal(retrieve(notes,'unmatched',null).length,0);
});
