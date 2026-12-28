/** Read-only, account-specific API checks. Never persist keys or treat API usage as subscriptions. */
const providers = Object.freeze({
 openai:{url:'https://api.openai.com/v1/models?limit=100',headers:k=>({Authorization:'Bearer '+k}),list:'data'},
 anthropic:{url:'https://api.anthropic.com/v1/models?limit=100',headers:k=>({'x-api-key':k,'anthropic-version':'2023-06-01'}),list:'data'},
 gemini:{url:'https://generativelanguage.googleapis.com/v1beta/models?pageSize=100',headers:k=>({'x-goog-api-key':k}),list:'models'},
 xai:{url:'https://api.x.ai/v1/models',headers:k=>({Authorization:'Bearer '+k}),list:'data'},
 deepseek:{url:'https://api.deepseek.com/user/balance',headers:k=>({Authorization:'Bearer '+k}),balance:true}
});
const bad=(message,statusCode=400)=>Object.assign(new Error(message),{statusCode});
export const probeProviders=Object.keys(providers);
export async function probeModel(provider,key,fetcher=fetch){
 if(typeof provider!=='string'||!Object.hasOwn(providers,provider))throw bad('Unsupported model provider');
 if(typeof key!=='string'||key.length<8||key.length>2048||/[^\x21-\x7e]/.test(key))throw bad('Invalid API key format');
 const p=providers[provider];let r;
 try{r=await fetcher(p.url,{method:'GET',headers:{...p.headers(key),Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(12000)});}catch{throw bad('Provider could not be reached',502);}
 if(!r.ok){throw bad(r.status===401||r.status===403?'Provider rejected this key or permission':r.status===429?'Provider rate limited the check':'Provider did not return usable data',r.status===401||r.status===403?400:502);}
 let data;try{data=await r.json()}catch{throw bad('Invalid provider response',502);}
 const checkedAt=new Date().toISOString();
 if(p.balance){
   if(!Array.isArray(data.balance_infos))throw bad('No balance returned by provider',502);
   const balances=data.balance_infos.filter(x=>x&&['CNY','USD'].includes(x.currency)&&typeof x.total_balance==='string'&&/^\d+(\.\d+)?$/.test(x.total_balance)).slice(0,4).map(x=>({currency:x.currency,total:x.total_balance}));
   if(!balances.length)throw bad('No balance returned by provider',502);
   return {provider,checkedAt,source:'provider-api',balances};
 }
 const rows=data[p.list];if(!Array.isArray(rows))throw bad('No model list returned by provider',502);
 return {provider,checkedAt,source:'provider-api',models:rows.slice(0,100).map(x=>String(x?.id||x?.name||'').slice(0,150)).filter(Boolean),count:rows.length,partial:Boolean(data.has_more||data.nextPageToken)};
}
