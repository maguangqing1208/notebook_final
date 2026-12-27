// Global reference-counted activity, including concurrent and rejected AI calls.
let pending=0;
const listeners=new Set<()=>void>();
export const subscribeBrandActivity=(fn:()=>void)=>{listeners.add(fn);return()=>{listeners.delete(fn);};};
export const brandIsRunning=()=>pending>0;
const emit=()=>{for(const f of listeners)f();};
export function beginBrandActivity(){pending++;emit();let ended=false;return()=>{if(ended)return;ended=true;pending=Math.max(0,pending-1);emit();};}
export async function withBrandActivity<T>(fn:()=>Promise<T>):Promise<T>{const done=beginBrandActivity();try{return await fn();}finally{done();}}
