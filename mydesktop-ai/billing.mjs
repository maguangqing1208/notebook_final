// Shared server-side Stripe Checkout and verified subscription entitlement.
const FREE=30000000;
const err=(message,statusCode=400)=>Object.assign(new Error(message),{statusCode});
const uuid=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function billingConfig(e){
 const capacity=Number(e.STRIPE_STORAGE_CAPACITY_BYTES||0);
 const secret=String(e.STRIPE_SECRET_KEY||'');const price=String(e.STRIPE_PRICE_ID||'');
 const webhook=String(e.STRIPE_WEBHOOK_SECRET||'');
 let success='',cancel='';
 try{const a=new URL(e.STRIPE_SUCCESS_URL),b=new URL(e.STRIPE_CANCEL_URL);if(a.protocol==='https:'&&b.protocol==='https:'&&a.origin===b.origin&&!a.username&&!b.username&&!a.password&&!b.password){success=a.href;cancel=b.href;}}catch{}
 return {secret,price,webhook,capacity,success,cancel,configured:!!(/^sk_(test|live)_/.test(secret)&&/^price_/.test(price)&&/^whsec_/.test(webhook)&&Number.isSafeInteger(capacity)&&capacity>FREE&&capacity<=1000000000000&&success&&cancel&&e.SUPABASE_SERVICE_ROLE_KEY)};
}
const check=r=>{if(r.error)throw err('Billing database or migration unavailable',503);return r.data;};
async function stripe(c,path,params,idem){
 const headers={Authorization:'Bearer '+c.secret};
 if(params){headers['Content-Type']='application/x-www-form-urlencoded';if(idem)headers['Idempotency-Key']=idem;}
 const r=await fetch('https://api.stripe.com/v1/'+path,{method:params?'POST':'GET',headers,...(params?{body:new URLSearchParams(params)}:{})});
 if(!r.ok)throw err('Stripe request failed; verify billing configuration',502);return r.json();
}
export async function verifyStripeSignature(raw,header,secret,now=Date.now()){
 if(typeof raw!=='string'||!secret||!header)return false;
 const parts=header.split(',').map(x=>x.split('='));const t=parts.find(x=>x[0]==='t')?.[1];
 if(!t||!/^\d+$/.test(t)||Math.abs(Math.floor(now/1000)-Number(t))>300)return false;
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const sig=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,new TextEncoder().encode(t+'.'+raw))),x=>x.toString(16).padStart(2,'0')).join('');
 return parts.filter(x=>x[0]==='v1').some(x=>{const v=x[1]||'';if(v.length!==sig.length)return false;let diff=0;for(let i=0;i<sig.length;i++)diff|=sig.charCodeAt(i)^v.charCodeAt(i);return diff===0;});
}
export const quotaError=e=>/Storage quota exceeded/i.test(String(e?.message||''));
export async function handleBilling(request,env,h){
 const path=new URL(request.url).pathname,method=request.method,c=billingConfig(env);
 if(path==='/api/billing/stripe/webhook'&&method==='POST'){
  if(!c.configured)throw err('Billing not configured',503);
  const raw=await request.text();if(raw.length>1000000)throw err('Webhook too large',413);
  if(!await verifyStripeSignature(raw,request.headers.get('stripe-signature'),c.webhook))throw err('Invalid Stripe signature',400);
  const event=JSON.parse(raw),obj=event.data?.object;
  if(event.livemode!==c.secret.startsWith('sk_live_'))throw err('Wrong Stripe mode');
  if(!['customer.subscription.created','customer.subscription.updated','customer.subscription.deleted','checkout.session.completed'].includes(event.type))return h.json(200,{ok:true,ignored:true});
  const id=event.type==='checkout.session.completed'?obj?.subscription:obj?.id;if(typeof id!=='string'||!/^sub_[a-zA-Z0-9]+$/.test(id))return h.json(200,{ok:true,ignored:true});
  // Fetch current subscription to avoid stale or reordered event granting access.
  const sub=await stripe(c,'subscriptions/'+encodeURIComponent(id));const userId=sub.metadata?.md_user_id;
  if(!uuid.test(userId||''))return h.json(200,{ok:true,ignored:true});
  const admin=h.getAdmin(env);if(!admin)throw err('Billing DB not configured',503);
  check(await admin.from('md_storage_subscriptions').upsert({subscription_id:sub.id,user_id:userId,customer_id:typeof sub.customer==='string'?sub.customer:sub.customer?.id,status:sub.items?.data?.some(x=>x.price?.id===c.price)?sub.status:'ineligible',quota_bytes:c.capacity,updated_at:new Date().toISOString()},{onConflict:'subscription_id'}));
  return h.json(200,{ok:true});
 }
 const {user,token}=await h.requireUser(request,h.getAnon(env)),db=h.getUserClient(env,token);
 if(path==='/api/billing/status'&&method==='GET'){
   const s=check(await db.rpc('md_storage_status'));
   return h.json(200,{...s,checkout_available:c.configured,paid_capacity_bytes:c.configured?c.capacity:null});
 }
 if(!c.configured)throw err('Storage upgrade is not configured. No payment was made.',503);
 if(path==='/api/billing/checkout'&&method==='POST'){
   const s=check(await db.rpc('md_storage_status'));if(s.plan==='paid')throw err('Manage your existing subscription instead',409);
   const session=await stripe(c,'checkout/sessions',{mode:'subscription','line_items[0][price]':c.price,'line_items[0][quantity]':'1',success_url:c.success,cancel_url:c.cancel,client_reference_id:user.id,'metadata[md_user_id]':user.id,'subscription_data[metadata][md_user_id]':user.id,...(user.email?{customer_email:user.email}:{})},'md-storage-'+user.id+'-'+Math.floor(Date.now()/300000));
   if(typeof session.url!=='string'||new URL(session.url).hostname!=='checkout.stripe.com')throw err('Checkout unavailable',502);
   return h.json(200,{url:session.url});
 }
 if(path==='/api/billing/portal'&&method==='POST'){
   const admin=h.getAdmin(env);if(!admin)throw err('Billing not configured',503);
   const rows=check(await admin.from('md_storage_subscriptions').select('customer_id,status').eq('user_id',user.id).order('updated_at',{ascending:false}).limit(1));
   if(!rows?.[0]?.customer_id)throw err('No billing account',404);
   const portal=await stripe(c,'billing_portal/sessions',{customer:rows[0].customer_id,return_url:c.cancel});
   if(typeof portal.url!=='string'||new URL(portal.url).hostname!=='billing.stripe.com')throw err('Billing portal unavailable',502);
   return h.json(200,{url:portal.url});
 }
 throw err('Billing route not found',404);
}
