import { withBrandActivity } from './brandActivity';
import { tesseractService } from './tesseractService';
import { geminiService } from './geminiService';

type Result = {text:string;confidence:number|null;engine:'local'|'ai'};
export async function recognizeImage(src:string,lang:string):Promise<Result> {
 return withBrandActivity(async()=>{
  let local:Result|null=null;
  let localError:unknown;
  try{
    const result=await tesseractService.recognizeWithConfidence(src,lang);
    local={text:result.text||'',confidence:Number.isFinite(result.confidence)?result.confidence:null,engine:'local'};
    if(local.text.trim().replace(/\s+/g,'').length>=4&&local.confidence!==null&&local.confidence>=66)return local;
  }catch(error){localError=error;}
  try{
    const text=(await geminiService.ocrHandwriting(src)).trim();
    if(text)return {text,confidence:null,engine:'ai'};
  }catch(error){
    if(!local?.text.trim())throw error;
    console.warn('AI OCR fallback unavailable; retaining local result');
  }
  if(local?.text.trim())return local;
  if(localError)throw localError;
  return {text:'',confidence:null,engine:'local'};
 });
}
