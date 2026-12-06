const metricMap={shop:['orders','units','gmv'],shopee:['orders','units','gmv'],gmvmax:['spend','ad_gmv','ad_orders','product_impressions','product_clicks'],ads:['spend','impressions','views','views_15s','clicks'],organic:['post_views','profile_views','engagements'],shopee_ads:['spend'],fulfillment:['new_orders','pending_orders'],lazada:['orders','units','gmv']};
const money=new Set(['spend','gmv','ad_gmv']);
const json=(obj,status=200)=>Response.json(obj,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const decoder=new TextDecoder();
const bytes=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
let knownKeys;
async function trusted(request,env){
 const issuer=env.NEXIS_ACCESS_ISSUER?.replace(/\/$/,'');
 if(!/^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/.test(issuer||'')||!env.NEXIS_ACCESS_AUD||!env.NEXIS_ALLOWED_EMAIL)return false;
 const token=request.headers.get('Cf-Access-Jwt-Assertion')||'';
 if(!token||token.length>16384)return false;
 try{
  const parts=token.split('.');if(parts.length!==3)return false;
  const [h,p,s]=parts, head=JSON.parse(decoder.decode(bytes(h))), c=JSON.parse(decoder.decode(bytes(p)));
  const now=Date.now()/1000;
  if(head.alg!=='RS256'||typeof head.kid!=='string'||c.iss!==issuer||!Array.isArray(c.aud)||!c.aud.includes(env.NEXIS_ACCESS_AUD)||!Number.isFinite(c.exp)||c.exp<=now||!Number.isFinite(c.iat)||c.iat>now+30||(c.nbf!==undefined&&(!Number.isFinite(c.nbf)||c.nbf>now))||typeof c.email!=='string'||c.email.toLowerCase()!==env.NEXIS_ALLOWED_EMAIL.trim().toLowerCase())return false;
  if(!knownKeys||knownKeys.issuer!==issuer||knownKeys.exp<now){
   const r=await fetch(issuer+'/cdn-cgi/access/certs',{redirect:'error',signal:AbortSignal.timeout(5000)});if(!r.ok)return false;
   const k=await r.json();if(!Array.isArray(k.keys))return false;
   knownKeys={issuer,exp:now+300,keys:k.keys};
  }
  const pub=knownKeys.keys.find(k=>k.kid===head.kid&&k.kty==='RSA'&&(!k.alg||k.alg==='RS256'));
  if(!pub)return false;
  const key=await crypto.subtle.importKey('jwk',pub,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
  return await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,bytes(s),new TextEncoder().encode(h+'.'+p));
 }catch{return false;}
}
function allowed(s,src){
 if(s==='own_l')return ['lazada','fulfillment'].includes(src);
 if(s==='own_s')return ['shopee','shopee_ads','fulfillment'].includes(src);
 if(s==='own_t')return ['shop','gmvmax','ads','organic','fulfillment'].includes(src);
 if(s.startsWith('b'))return ['ads','organic'].includes(src);
 return ['shop','shopee','gmvmax','ads','organic'].includes(src);
}
function valid(r){
 if(!r||typeof r!=='object'||typeof r.slot!=='string'||!/^(s[1-5]|b[1-2]|own_[stl])$/.test(r.slot)||typeof r.src!=='string'||!Object.hasOwn(metricMap,r.src)||!allowed(r.slot,r.src))return false;
 if(typeof r.day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.day)||typeof r.v!=='object'||!r.v||Array.isArray(r.v))return false;
 const d=new Date(r.day+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==r.day)return false;
 const kv=Object.entries(r.v);return kv.length>0&&kv.every(([k,v])=>metricMap[r.src].includes(k)&&typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=1e12&&(money.has(k)||Number.isInteger(v)));
}
export async function onRequest({request,env}){
 if(!env.NEXIS_DB)return json({error:'Cloud storage is not configured.'},503);
 if(!await trusted(request,env))return json({error:'Access denied.'},403);
 try{
  if(request.method==='GET'){
   const {results}=await env.NEXIS_DB.prepare('SELECT slot, day, src, metrics FROM daily_summary ORDER BY day DESC, slot, src').all();
   return json({rows:results.map(x=>({slot:x.slot,day:x.day,src:x.src,v:JSON.parse(x.metrics)}))});
  }
  if(request.method!=='POST')return json({error:'Method not allowed.'},405);
  if(request.headers.get('origin')!==new URL(request.url).origin||!/^application\/json(?:;|$)/i.test(request.headers.get('content-type')||''))return json({error:'Invalid request origin or format.'},403);
  let size=0;const rd=request.body?.getReader();if(!rd)return json({error:'Missing body.'},400);
  const chunks=[];for(;;){const {done,value}=await rd.read();if(done)break;size+=value.length;if(size>128000){await rd.cancel();return json({error:'Payload too large.'},413);}chunks.push(value);}
  let rows;try{const data=new Uint8Array(size);let p=0;for(const x of chunks){data.set(x,p);p+=x.length;}rows=JSON.parse(decoder.decode(data)).rows;}catch{return json({error:'Invalid JSON.'},400);}
  if(!Array.isArray(rows)||rows.length===0||rows.length>365||!rows.every(valid)||new Set(rows.map(r=>[r.slot,r.day,r.src].join('|'))).size!==rows.length)return json({error:'Invalid daily summaries.'},400);
  const sql='INSERT INTO daily_summary (slot, day, src, metrics) VALUES (?1, ?2, ?3, ?4) ON CONFLICT (slot, day, src) DO UPDATE SET metrics=excluded.metrics';
  await env.NEXIS_DB.batch(rows.map(r=>env.NEXIS_DB.prepare(sql).bind(r.slot,r.day,r.src,JSON.stringify(r.v))));
  return json({saved:rows.length});
 }catch{return json({error:'Cloud storage unavailable.'},503);}
}
