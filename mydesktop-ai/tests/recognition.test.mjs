import test from 'node:test';
import assert from 'node:assert/strict';
import {configuredModel, recognitionStatus, mediaData, limitedJson, runRecognition, AI_ROUTES} from '../recognition.mjs';
const ai={models:{generateContent:async x=>({text:x.config?.responseMimeType?'[{"title":"Task","start":"2026-01-01","end":"2026-01-01","status":"todo"}]':'recognized'})}};
test('configuration is explicit and status never pretends to have tested provider',()=>{
 assert.equal(configuredModel({}), '');assert.equal(recognitionStatus({key:'yes',model:'',backend:'node'}).configured,false);
 assert.equal(recognitionStatus({key:'yes',model:'x',backend:'worker'}).connection,'not_tested');
 assert.equal(Object.keys(AI_ROUTES).length,6);
});
test('strict media and supported formats',()=>{
 assert.deepEqual(mediaData('data:image/png;base64,YQ==','image'),{mimeType:'image/png',data:'YQ=='});
 assert.equal(mediaData('data:audio/webm;codecs=opus;base64,YQ==','audio').mimeType,'audio/webm');
 assert.throws(()=>mediaData('data:text/html;base64,YQ==','image'),/Unsupported/);
 assert.throws(()=>mediaData('data:audio/wav,YQ==','audio'),/Invalid/);
 assert.throws(()=>mediaData('data:application/pdf;base64,YQ==','pdf'),/signature/);
});
test('authenticated route layer uses shared recognizer with explicit consent for probe and PDF',async()=>{
 await assert.rejects(runRecognition('/api/ai/probe',{}, {genai:ai,model:'x'}),/Confirm/);
 await assert.rejects(runRecognition('/api/ai/ocr-document',{base64Document:'x'}, {genai:ai,model:'x'}),/Confirm/);
 await assert.rejects(runRecognition('/api/ai/refine-markdown',{text:'x'}, {genai:ai,model:''}),/not configured/);
 assert.equal((await runRecognition('/api/ai/refine-markdown',{text:'x'}, {genai:ai,model:'x'})).text,'recognized');
 assert.equal((await runRecognition('/api/ai/generate-timeline',{content:'x'}, {genai:ai,model:'x'})).items.length,1);
 assert.equal((await runRecognition('/api/ai/ocr-document',{base64Document:'data:application/pdf;base64,JVBERi0=',consent:true}, {genai:ai,model:'x'})).text,'recognized');
});
test('oversize and invalid JSON are rejected',async()=>{
 await assert.rejects(limitedJson(new Request('https://example.com',{method:'POST',body:'abcdef'}),4),/too large/);
 await assert.rejects(limitedJson(new Request('https://example.com',{method:'POST',body:'bad'})),/Invalid JSON/);
});
