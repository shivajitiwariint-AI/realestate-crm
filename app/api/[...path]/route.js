import {NextResponse} from 'next/server';
import {query,tx,json} from '../../../lib/db.js';
import {modules,moduleKeys,can,validate,nextStatus,validDate} from '../../../lib/catalog.js';
import {access,audit,changeStatus,checkUniqueLeadCustomer,createRecord,effectiveModules,fail,links,q1,related,row,saveLinks} from '../../../lib/records.js';
import {activeHoldSql,approve,convertLead,generateDemand} from '../../../lib/operations.js';
import {collectionsReport,collectionSummary,legacyReportData,stockReport} from '../../../lib/reports.js';
import {dashboardDetails} from '../../../lib/dashboard.js';
import {random,hash,passwordHash,passwordOK,safeEqual} from '../../../lib/security.js';
import legacyData from '../../../lib/legacy-pages.json' with {type:'json'};
import {computeLegacy,isLegacyReport,legacyDraftField,legacyDraftValues,validateLegacy} from '../../../lib/legacy-knowledge.js';
import {SUBSCRIPTION_PLANS,subscriptionPlanList,isSubscriptionPlan,subscriptionState,addMonths,sqlDateTime} from '../../../lib/subscription.js';
import {createHmac} from 'node:crypto';
export const runtime='nodejs'; export const dynamic='force-dynamic';
const respond=(body,status=200,extra={})=>NextResponse.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','Vary':'Cookie',...extra}});
const cookie='crm_session';const DUMMY_HASH='0'.repeat(32)+':'+'0'.repeat(128);
const options={httpOnly:true,sameSite:'strict',secure:(process.env.APP_ORIGIN||'').startsWith('https:')||!!process.env.VERCEL,path:'/',maxAge:8*3600};
const safeId=v=>{const n=Number(v);if(!Number.isSafeInteger(n)||n<1||n>4294967295)fail('Invalid ID');return n};
const emailOf=v=>{const s=String(v||'').trim().toLowerCase();if(s.length>190||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))fail('Invalid email');return s};
const demoAliases=new Set(['platform','admin','maker','checker','viewer']);
const loginEmail=value=>{
  const name=String(value??'').trim().toLowerCase();
  return emailOf(demoAliases.has(name)?name+'@example.test':name);
};
const nameOf=v=>{const s=String(v||'').trim();if(!s||s.length>150)fail('Name required (max 150 characters)');return s};
const companyFields=[['group_name',100,'Group'],['address2',200,'Company Address2'],['address3',200,'Company Address3'],['city',100,'City'],['state',100,'State'],['country',100,'Country'],['pin_code',33,'Pin Code'],['phone',33,'Phone No.'],['fax',15,'Fax No.'],['email',50,'E-Mail'],['website',70,'Website'],['ci_no',50,'C.I.No.'],['service_tax_no',50,'Service Tax No.'],['pan_no',50,'PAN No.'],['vat_no',50,'VAT No.'],['region_state',100,'State'],['payable_at',100,'Payable At'],['logo_url',50000,'Company Logo']];
function companyProfile(body){
  const clean=(key,max,label)=>{const value=String(body[key]??'').trim();if(value.length>max)fail(`${label} is too long (max ${max} characters)`);return value||null;};
  const name=String(body.name??'').trim();if(!name||name.length>200)fail('Company Name is required (max 200 characters)');
  const code=clean('code',4,'Code');if(!code)fail('Code is required');
  const address1=clean('address1',200,'Company Address1');if(!address1)fail('Company Address1 is required');
  const out={name,code,address1};
  for(const [key,max,label] of companyFields)out[key]=clean(key,max,label);
  if(out.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email))fail('Invalid E-mail id.');
  if(out.website&&!/^(https?:\/\/)?[\w.-]+\.[a-z]{2,}(\/\S*)?$/i.test(out.website))fail('Invalid Web-site.');
  if(out.pan_no){if(!/^[A-Za-z]{5}\d{4}[A-Za-z]$/.test(out.pan_no))fail('Invalid PAN no.');out.pan_no=out.pan_no.toUpperCase();}
  if(out.logo_url&&!/^(https?:\/\/|data:image\/)/i.test(out.logo_url))fail('Invalid company logo');
  return out;
}
const slugOf=value=>String(value||'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,80);
async function uniqueSlug(conn,base){
  const stem=base||'company';let slug=stem;
  for(let n=2;;n++){if(!await q1('SELECT id FROM companies WHERE slug=?',[slug],conn))return slug;const suffix='-'+n;slug=stem.slice(0,80-suffix.length)+suffix;}
}
function planFromRow(row){return row?{id:Number(row.id),key:row.plan_key,label:row.label,months:Number(row.months),amountMinor:Number(row.amount_minor),graceDays:Number(row.grace_days??7),active:!!row.active,sortOrder:Number(row.sort_order||0)}:null}
async function resolvePlan(conn,key,{requireActive=false}={}){
  const row=await q1('SELECT * FROM subscription_plans WHERE plan_key=?',[String(key||'')],conn).catch(()=>null);
  const plan=planFromRow(row);
  if(plan){if(requireActive&&!plan.active)return null;return plan;}
  const fb=SUBSCRIPTION_PLANS[key];if(!fb)return null;
  return {...fb,graceDays:7,active:true};
}
async function allPlans(conn){try{const rows=await query('SELECT * FROM subscription_plans ORDER BY sort_order,months,id',[],conn);return rows.length?rows.map(planFromRow):subscriptionPlanList.map(plan=>({...plan,graceDays:7,active:true,id:null}));}catch{return subscriptionPlanList.map(plan=>({...plan,graceDays:7,active:true,id:null}));}}
async function getSettings(conn){try{const rows=await query('SELECT setting_key,setting_value FROM platform_settings',[],conn);return Object.fromEntries(rows.map(r=>[r.setting_key,r.setting_value||'']));}catch{return {};}}
function paymentInstructions(s){return {upiId:s.pay_upi_id||'',bankName:s.pay_bank_name||'',accountName:s.pay_account_name||'',accountNumber:s.pay_account_number||'',ifsc:s.pay_ifsc||'',instructions:s.pay_instructions||'',supportContact:s.pay_support_contact||''};}
async function gatewayConfig(conn){
  const s=await getSettings(conn);
  const keyId=s.razorpay_key_id||process.env.RAZORPAY_KEY_ID||'';
  const secret=s.razorpay_key_secret||process.env.RAZORPAY_KEY_SECRET||'';
  const webhookSecret=s.razorpay_webhook_secret||process.env.RAZORPAY_WEBHOOK_SECRET||'';
  const toggle=s.gateway_enabled==='1'||process.env.RAZORPAY_KEY_ID===keyId&&s.gateway_enabled==='1';
  return {enabled:s.gateway_enabled==='1'&&!!keyId&&!!secret,toggle:s.gateway_enabled==='1',provider:s.gateway_provider||'razorpay',keyId,secret,webhookSecret,configured:!!keyId&&!!secret,testMode:String(keyId).startsWith('rzp_test')};
}
function publicGateway(cfg){return {enabled:cfg.enabled,configured:cfg.configured,provider:cfg.provider,keyId:cfg.enabled?cfg.keyId:'',testMode:cfg.testMode};}
function maskedSettings(s){const out={...paymentInstructions(s),gatewayEnabled:s.gateway_enabled==='1',gatewayProvider:s.gateway_provider||'razorpay'};for(const k of ['razorpay_key_id','razorpay_key_secret','razorpay_webhook_secret']){const v=s[k]||'';out[k]=k==='razorpay_key_id'?v:'';out[k+'_set']=!!v;out[k+'_hint']=v?'••••'+v.slice(-4):'';}return out;}
async function systemActor(conn){return (await q1('SELECT id FROM users WHERE platform_admin=1 ORDER BY id LIMIT 1',[],conn))?.id||null}
async function expireSweep(actor){
  const rows=await query("SELECT id FROM companies WHERE subscription_status='active' AND subscription_ends_at IS NOT NULL AND subscription_ends_at < DATE_SUB(UTC_TIMESTAMP(),INTERVAL COALESCE(subscription_grace_days,7) DAY)");
  const expired=[];
  for(const row of rows){await tx(async c=>{const upd=await query("UPDATE companies SET subscription_status='expired' WHERE id=? AND subscription_status='active'",[row.id],c);if(!upd.affectedRows)return;await query("UPDATE subscriptions SET status='expired' WHERE company_id=? ORDER BY id DESC LIMIT 1",[row.id],c);await query('DELETE FROM sessions WHERE company_id=? AND user_id IN (SELECT id FROM users WHERE platform_admin=0)',[row.id],c);const actorId=actor?.user_id||await systemActor(c);if(actorId)await audit(c,{user_id:actorId,company_id:row.id},'subscription_expire','company',row.id);expired.push(row.id);});}
  return expired;
}
async function applySubscription(conn,companyId,planKey,{startsAt=null,paymentReference=null,notes=null,createdBy=null,stack=false,paymentId=null,requireActive=false}={}){
  const plan=await resolvePlan(conn,planKey,{requireActive});if(!plan)fail('Invalid subscription plan');
  let start=startsAt?new Date(String(startsAt).slice(0,10)+'T00:00:00Z'):new Date();
  if(Number.isNaN(start.getTime()))fail('Invalid subscription start date');
  if(stack&&!startsAt){const cur=await q1('SELECT subscription_ends_at FROM companies WHERE id=?',[companyId],conn);const curEnd=cur?.subscription_ends_at?new Date(cur.subscription_ends_at):null;if(curEnd&&curEnd>start)start=curEnd;}
  const startSql=sqlDateTime(start),endSql=sqlDateTime(addMonths(start,plan.months));
  const inserted=await query('INSERT INTO subscriptions(company_id,plan,plan_label,months,amount_minor,status,starts_at,ends_at,payment_reference,payment_id,notes,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',[companyId,plan.key,plan.label,plan.months,plan.amountMinor,'active',startSql,endSql,paymentReference?String(paymentReference).trim().slice(0,100)||null:null,paymentId||null,notes?String(notes).trim().slice(0,500)||null:null,createdBy||null],conn);
  await query('UPDATE companies SET subscription_plan=?,subscription_status=?,subscription_starts_at=?,subscription_ends_at=?,subscription_amount_minor=?,subscription_grace_days=? WHERE id=?',[plan.key,'active',startSql,endSql,plan.amountMinor,plan.graceDays??7,companyId],conn);
  return {id:inserted.insertId,plan:plan.key,label:plan.label,months:plan.months,amountMinor:plan.amountMinor,graceDays:plan.graceDays??7,status:'active',startsAt:startSql,endsAt:endSql};
}
function razorpaySign(payload,secret){return createHmac('sha256',secret).update(String(payload)).digest('hex')}
async function razorpayOrder(cfg,payment){
  const res=await fetch('https://api.razorpay.com/v1/orders',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Basic '+Buffer.from(cfg.keyId+':'+cfg.secret).toString('base64')},body:JSON.stringify({amount:Number(payment.amountMinor),currency:'INR',receipt:'sub-'+payment.id+'-'+payment.companyId,notes:{payment_id:String(payment.id),company_id:String(payment.companyId),plan:String(payment.planKey)}})});
  const data=await res.json().catch(()=>({}));if(!res.ok)fail('Payment gateway order failed: '+(data?.error?.description||('HTTP '+res.status)),502);return data;
}
async function razorpayPayment(cfg,paymentId){
  const res=await fetch('https://api.razorpay.com/v1/payments/'+encodeURIComponent(paymentId),{headers:{Authorization:'Basic '+Buffer.from(cfg.keyId+':'+cfg.secret).toString('base64')}});
  const data=await res.json().catch(()=>({}));if(!res.ok)fail('Could not verify payment with gateway',502);return data;
}
async function captureGatewayPayment({orderId,gatewayPaymentId,method,actor}){
  return tx(async c=>{
    const payment=(await query('SELECT * FROM subscription_payments WHERE gateway_order_id=? FOR UPDATE',[orderId],c))[0];
    if(!payment)fail('Payment not found',404);
    if(payment.status==='captured'&&payment.subscription_id)return {already:true,payment:payment.id};
    if(payment.status==='failed')fail('Payment failed',400);
    const actorId=actor?.user_id||payment.created_by||await systemActor(c);
    const sub=await applySubscription(c,payment.company_id,payment.plan_key,{stack:true,paymentReference:gatewayPaymentId,paymentId:payment.id,notes:'Online payment via Razorpay',createdBy:actorId});
    await query("UPDATE subscription_payments SET status='captured',gateway_payment_id=?,gateway_method=?,reference_no=?,subscription_id=?,decided_by=?,decided_at=UTC_TIMESTAMP(),paid_at=COALESCE(paid_at,UTC_DATE()) WHERE id=?",[gatewayPaymentId,method||null,gatewayPaymentId,sub.id,actorId,payment.id],c);
    if(actorId)await audit(c,{user_id:actorId,company_id:payment.company_id},'subscription_payment_captured','payment',payment.id,{orderId,gatewayPaymentId,amountMinor:payment.amount_minor});
    return {payment:payment.id,subscription:sub};
  });
}
async function insertCompany(conn,session,{profile,slug,adminName,adminEmail,adminPassword,sourceCompanyId=null,creatorUserId=null,subscriptionPlan='yearly',subscriptionStartsAt=null,subscriptionRequireActive=false}){
  const finalSlug=await uniqueSlug(conn,slugOf(slug)||slugOf(profile.name));
  const columns=Object.keys(profile);
  const inserted=await query(`INSERT INTO companies(${columns.map(column=>'`'+column+'`').join(',')},slug) VALUES (${columns.map(()=> '?').join(',')},?)`,[...columns.map(column=>profile[column]),finalSlug],conn);
  const companyId=inserted.insertId;
  const source=sourceCompanyId?await query('SELECT module,enabled FROM entitlements WHERE company_id=?',[sourceCompanyId],conn):[];
  if(source.length){for(const entry of source)await query('INSERT INTO entitlements VALUES (?,?,?)',[companyId,entry.module,entry.enabled],conn);}
  else{for(const key of moduleKeys)await query('INSERT INTO entitlements VALUES (?,?,1)',[companyId,key],conn);}
  if(creatorUserId)await query('INSERT IGNORE INTO memberships(company_id,user_id,role,role_id,active) VALUES (?,?,?,1,1)',[companyId,creatorUserId,'admin'],conn);
  if(adminEmail){
    const email=emailOf(adminEmail);
    let user=await q1('SELECT id FROM users WHERE email=?',[email],conn);
    if(!user)user={id:(await query('INSERT INTO users(email,name,password_hash) VALUES (?,?,?)',[email,nameOf(adminName),passwordHash(adminPassword)],conn)).insertId};
    await query("INSERT INTO memberships(company_id,user_id,role,role_id,active) VALUES (?,?,?,1,1) ON DUPLICATE KEY UPDATE role=VALUES(role),role_id=VALUES(role_id),active=1",[companyId,user.id,'admin'],conn);
  }
  await applySubscription(conn,companyId,subscriptionPlan||'yearly',{startsAt:subscriptionStartsAt,createdBy:session.user_id||creatorUserId,requireActive:subscriptionRequireActive}).catch(async error=>{if(subscriptionRequireActive){await applySubscription(conn,companyId,'yearly',{startsAt:subscriptionStartsAt,createdBy:session.user_id||creatorUserId});return;}throw error;});
  await audit(conn,{...session,company_id:companyId},'create','company',companyId);
  return companyId;
}
async function session(req){const token=req.cookies.get(cookie)?.value;if(!token)fail('Please sign in',401);const s=await q1('SELECT s.*,u.email,u.name,u.platform_admin,u.active,m.role,m.role_id,r.name role_name,m.active member_active,c.active company_active,c.name company_name,c.subscription_plan,c.subscription_status,c.subscription_starts_at,c.subscription_ends_at,c.subscription_amount_minor,c.subscription_grace_days FROM sessions s JOIN users u ON u.id=s.user_id LEFT JOIN memberships m ON m.company_id=s.company_id AND m.user_id=s.user_id LEFT JOIN roles r ON r.id=m.role_id LEFT JOIN companies c ON c.id=s.company_id WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP()',[hash(token)]);if(!s||!s.active)fail('Session expired',401);if(s.company_id&&(!s.company_active||(!s.platform_admin&&!s.member_active)))fail('Company access removed; sign in again',401);if(s.platform_admin&&s.company_id&&!s.role)s.role='admin';if(s.role_id){s.permissions=await query('SELECT module,action FROM role_permissions WHERE role_id=?',[s.role_id]);s.roleId=s.role_id;s.roleName=s.role_name;}return s;}
async function dashboardFor(companyId){
  const enabled=effectiveModules(await query('SELECT module,enabled FROM entitlements WHERE company_id=?',[companyId]));
  const counts=(await query('SELECT module,status,COUNT(*) count,SUM(amount_minor) total FROM records WHERE company_id=? GROUP BY module,status',[companyId])).filter(item=>enabled.includes(item.module));
  const booked=enabled.includes('units')?Number((await q1('SELECT COUNT(*) n FROM unit_claims WHERE company_id=?',[companyId])).n):0;
  const held=enabled.includes('units')?Number((await q1('SELECT COUNT(*) n FROM records h WHERE h.company_id=? AND '+activeHoldSql,[companyId])).n):0;
  return {counts,booked,held,...await dashboardDetails(companyId,enabled)};
}
async function recordLogin(req,{userId=null,email,companyId=null,success,reason=null,tokenHash=null},conn){
  try{const ip=((req.headers.get('x-forwarded-for')||'').split(',')[0].trim()||req.headers.get('x-real-ip')||null);const ua=(req.headers.get('user-agent')||'').slice(0,300)||null;await query('INSERT INTO login_history(user_id,email,company_id,success,reason,ip_address,user_agent,session_token_hash) VALUES (?,?,?,?,?,?,?,?)',[userId,email,companyId,success?1:0,reason,ip,ua,tokenHash],conn);}catch{}
}
async function handle(req,ctx){try{const {path:p}=await ctx.params;const method=req.method;const mut=method!=='GET';let b={};
if(p[0]==='payments'&&p[1]==='webhook'&&method==='POST'){const cfg=await gatewayConfig();if(!cfg.webhookSecret)fail('Webhook not configured',501);const raw=await req.text();const sig=req.headers.get('x-razorpay-signature')||'';if(!safeEqual(sig,razorpaySign(raw,cfg.webhookSecret)))fail('Invalid signature',400);let ev={};try{ev=JSON.parse(raw);}catch{fail('Invalid webhook payload');}const entity=ev.payload?.payment?.entity;if(entity?.order_id&&(ev.event==='payment.captured'||ev.event==='order.paid')){await captureGatewayPayment({orderId:String(entity.order_id),gatewayPaymentId:String(entity.id||''),method:entity.method||null,actor:null});}else if(entity?.order_id&&ev.event==='payment.failed'){await query("UPDATE subscription_payments SET status='failed',failure_reason=? WHERE gateway_order_id=? AND status='created'",[String(entity.error_description||'Payment failed').slice(0,300),String(entity.order_id)]);}return respond({ok:true});}
if(mut){const origin=process.env.APP_ORIGIN||'http://127.0.0.1:3000';const allowedOrigins=[origin];try{const u=new URL(origin);if(u.hostname==='127.0.0.1'){u.hostname='localhost';allowedOrigins.push(u.origin)}else if(u.hostname==='localhost'){u.hostname='127.0.0.1';allowedOrigins.push(u.origin)}}catch{}if(!allowedOrigins.includes(req.headers.get('origin')))fail('Origin not allowed',403);if(!req.headers.get('content-type')?.includes('application/json'))fail('JSON required',415);const raw=await req.text();if(raw.length>(p[0]==='legacy-entries'?1048576:65536))fail('Request too large',413);try{b=JSON.parse(raw);}catch{fail('Invalid JSON');}if(!b||typeof b!=='object'||Array.isArray(b))fail('Invalid body');}
if(p[0]==='login'&&p.length===1&&method==='POST'){const email=loginEmail(b.email);const bucket=hash(email);const ipBucket=hash('ip:'+((req.headers.get('x-forwarded-for')||'').split(',')[0].trim()||req.headers.get('x-real-ip')||'unknown'));const allowed=await tx(async c=>{await query('INSERT INTO login_limits(bucket,attempts,expires_at) VALUES (?,0,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 15 MINUTE)) ON DUPLICATE KEY UPDATE bucket=bucket',[bucket],c);let l=await q1('SELECT attempts,expires_at<=UTC_TIMESTAMP() expired FROM login_limits WHERE bucket=? FOR UPDATE',[bucket],c);if(l.expired){await query('UPDATE login_limits SET attempts=0,expires_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 15 MINUTE) WHERE bucket=?',[bucket],c);l.attempts=0;}if(l.attempts>=8)return false;await query('INSERT INTO login_limits(bucket,attempts,expires_at) VALUES (?,0,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 15 MINUTE)) ON DUPLICATE KEY UPDATE bucket=bucket',[ipBucket],c);let ip=await q1('SELECT attempts,expires_at<=UTC_TIMESTAMP() expired FROM login_limits WHERE bucket=? FOR UPDATE',[ipBucket],c);if(ip.expired){await query('UPDATE login_limits SET attempts=0,expires_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 15 MINUTE) WHERE bucket=?',[ipBucket],c);ip.attempts=0;}if(ip.attempts>=30)return false;await query('UPDATE login_limits SET attempts=attempts+1 WHERE bucket=?',[bucket],c);await query('UPDATE login_limits SET attempts=attempts+1 WHERE bucket=?',[ipBucket],c);return true;});if(!allowed){await recordLogin(req,{email,success:false,reason:'rate-limited'});fail('Too many attempts; try again in 15 minutes',429);}const u=await q1('SELECT * FROM users WHERE email=? AND active=1',[email]);const passOk=passwordOK(b.password,u?.password_hash||DUMMY_HASH);if(!u||!passOk){const failCo=u?await q1('SELECT company_id FROM memberships WHERE user_id=? AND active=1 ORDER BY company_id LIMIT 1',[u.id]):null;await recordLogin(req,{userId:u?.id||null,email,companyId:failCo?.company_id??null,success:false,reason:'invalid-credentials'});fail('Invalid credentials',401);}const membership=await q1('SELECT m.company_id FROM memberships m JOIN companies c ON c.id=m.company_id WHERE m.user_id=? AND m.active=1 AND c.active=1 ORDER BY m.company_id LIMIT 1',[u.id]);let loginCompanyId=membership?.company_id??null;if(!loginCompanyId&&u.platform_admin){const firstCompany=await q1('SELECT id FROM companies WHERE active=1 ORDER BY id LIMIT 1');loginCompanyId=firstCompany?.id??null;}if(!membership&&!u.platform_admin){await recordLogin(req,{userId:u.id,email,success:false,reason:'no-company-access'});fail('No active company access',403);}const token=random(),csrf=random();await tx(async c=>{const current=await q1('SELECT password_hash FROM users WHERE id=? AND active=1 FOR UPDATE',[u.id],c);if(current?.password_hash!==u.password_hash)fail('Invalid credentials',401);const old=req.cookies.get(cookie)?.value;if(old)await query('DELETE FROM sessions WHERE token_hash=?',[hash(old)],c);await query('INSERT INTO sessions VALUES (?,?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 8 HOUR))',[hash(token),u.id,loginCompanyId,csrf],c);await recordLogin(req,{userId:u.id,email,companyId:loginCompanyId,success:true,tokenHash:hash(token)},c);await query('DELETE FROM login_limits WHERE bucket=?',[bucket],c);});const res=respond({ok:true});res.cookies.set(cookie,token,options);return res;}
if(p[0]==='register'&&p.length===1&&method==='POST'){const profile=companyProfile(b);const adminName=nameOf(b.adminName);const adminEmail=emailOf(b.adminEmail||b.email);if(typeof b.adminPassword!=='string'||b.adminPassword.length<12||b.adminPassword.length>128)fail('Password must be 12–128 characters');if(b.confirmPassword!==undefined&&b.confirmPassword!==b.adminPassword)fail('Passwords must match');const ipBucket=hash('regip:'+((req.headers.get('x-forwarded-for')||'').split(',')[0].trim()||req.headers.get('x-real-ip')||'unknown'));const emailBucket=hash('reg:'+adminEmail);const allowed=await tx(async c=>{for(const [bucket,limit] of [[emailBucket,3],[ipBucket,5]]){await query('INSERT INTO login_limits(bucket,attempts,expires_at) VALUES (?,0,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 15 MINUTE)) ON DUPLICATE KEY UPDATE bucket=bucket',[bucket],c);let l=await q1('SELECT attempts,expires_at<=UTC_TIMESTAMP() expired FROM login_limits WHERE bucket=? FOR UPDATE',[bucket],c);if(l.expired){await query('UPDATE login_limits SET attempts=0,expires_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 15 MINUTE) WHERE bucket=?',[bucket],c);l.attempts=0;}if(l.attempts>=limit)return false;await query('UPDATE login_limits SET attempts=attempts+1 WHERE bucket=?',[bucket],c);}return true;});if(!allowed)fail('Too many registration attempts; try again in 15 minutes',429);const existing=await q1('SELECT id FROM users WHERE email=?',[adminEmail]);if(existing)fail('Email already registered',409);const token=random(),csrf=random();const result=await tx(async c=>{const u=await query('INSERT INTO users(email,name,password_hash) VALUES (?,?,?)',[adminEmail,adminName,passwordHash(b.adminPassword)],c);const newUserId=u.insertId;const companyId=await insertCompany(c,{user_id:newUserId},{profile,slug:b.slug,adminName,adminEmail,adminPassword:b.adminPassword,subscriptionPlan:isSubscriptionPlan(b.subscriptionPlan)?b.subscriptionPlan:'monthly',subscriptionRequireActive:true});await query('INSERT INTO sessions VALUES (?,?,?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 8 HOUR))',[hash(token),newUserId,companyId,csrf],c);await recordLogin(req,{userId:newUserId,email:adminEmail,companyId,success:true,tokenHash:hash(token)},c);await query('DELETE FROM login_limits WHERE bucket=?',[emailBucket],c);return{companyId};});const res=respond({ok:true,companyId:result.companyId},201);res.cookies.set(cookie,token,options);return res;}
if(p[0]==='plans'&&method==='GET'){const plans=(await allPlans()).filter(plan=>plan.active);return respond({plans});}
const s=await session(req);if(mut&&!safeEqual(req.headers.get('x-csrf-token')||'',s.csrf))fail('Invalid CSRF token',403);
if(s.company_id){s.subscription=subscriptionState(s);if(!s.platform_admin&&s.subscription.blocked){const allowedPath=p[0]==='me'||p[0]==='logout'||p[0]==='password'||p[0]==='subscription'||(p[0]==='companies'&&method==='GET')||(p[0]==='login-history'&&method==='GET');if(!allowedPath)fail(s.subscription.status==='expired'?'Subscription expired. Contact Super Admin to renew your company subscription.':s.subscription.status==='none'?'No active subscription for this company. Contact Super Admin.':'Subscription '+s.subscription.status+' for this company. Contact Super Admin.',403);}}
if(p[0]==='password'&&p.length===1&&method==='POST'){
  if(typeof b.newPassword!=='string'||b.newPassword.length<12||b.newPassword.length>128)fail('New password must be 12–128 characters');
  if(b.newPassword!==b.confirmPassword)fail('New passwords must match');
  if(b.newPassword===b.currentPassword)fail('Choose a different password');
  const pwdBucket=hash('pwd:'+s.user_id);await tx(async c=>{await query('INSERT INTO login_limits(bucket,attempts,expires_at) VALUES (?,0,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 15 MINUTE)) ON DUPLICATE KEY UPDATE bucket=bucket',[pwdBucket],c);let l=await q1('SELECT attempts,expires_at<=UTC_TIMESTAMP() expired FROM login_limits WHERE bucket=? FOR UPDATE',[pwdBucket],c);if(l.expired){await query('UPDATE login_limits SET attempts=0,expires_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 15 MINUTE) WHERE bucket=?',[pwdBucket],c);l.attempts=0;}if(l.attempts>=5)fail('Too many attempts; try again in 15 minutes',429);await query('UPDATE login_limits SET attempts=attempts+1 WHERE bucket=?',[pwdBucket],c);});
  await tx(async c=>{
    const user=await q1('SELECT password_hash FROM users WHERE id=? AND active=1 FOR UPDATE',[s.user_id],c);
    if(!passwordOK(b.currentPassword,user?.password_hash))fail('Current password is incorrect');
    await query('UPDATE users SET password_hash=? WHERE id=?',[passwordHash(b.newPassword),s.user_id],c);
    await query('DELETE FROM sessions WHERE user_id=? AND token_hash<>?',[s.user_id,s.token_hash],c);await query('DELETE FROM login_limits WHERE bucket=?',[pwdBucket],c);
    await audit(c,s,'change_password','users',s.user_id);
  });
  return respond({ok:true});
}
if(p[0]==='legacy-entries'){
  if(!s.platform_admin&&s.role!=='admin'&&!can(s.role,'manage',{module:'companies',permissions:s.permissions}))fail('Permission denied',403);
  if(p.length!==1)fail('Not found',404);
  const pagePath=method==='GET'?req.nextUrl.searchParams.get('path'):b.path;
  if(!Object.hasOwn(legacyData.pages,pagePath))fail('Unknown page',404);
  const spec=legacyData.pages[pagePath];
  if(method==='GET'){
    const rows=s.company_id
      ?await query('SELECT id,page_path,data,created_at FROM legacy_entries WHERE page_path=? AND company_id=? ORDER BY id DESC LIMIT 100',[pagePath,s.company_id])
      :await query('SELECT id,page_path,data,created_at FROM legacy_entries WHERE page_path=? AND user_id=? AND company_id IS NULL ORDER BY id DESC LIMIT 100',[pagePath,s.user_id]);
    return respond(rows.map(record=>({...record,data:legacyDraftValues(spec,json(record.data))})));
  }
  if(method==='POST'){
    if(isLegacyReport(spec)||!spec.fields.some(legacyDraftField))fail('This screen does not accept drafts',405);
    if(!b.data||typeof b.data!=='object'||Array.isArray(b.data))fail('Invalid data');
    if(spec.fields.some(field=>!legacyDraftField(field)&&b.data[field.name]&&!(field.type==='file'&&typeof b.data[field.name]==='string'&&(b.data[field.name].startsWith('data:image/')||/^https?:\/\//.test(b.data[field.name])))))fail('Attachments and credentials require their dedicated workflow');
    const clean=legacyDraftValues(spec,b.data);
    const errors=validateLegacy(spec,clean);
    if(errors.length)fail(errors.join(' · '));
    if(!Object.values(clean).some(value=>value.trim()))fail('Enter at least one form value');
    const calculations=Object.fromEntries(Object.entries(computeLegacy(spec,clean)).map(([label,value])=>['Calculated: '+label,String(value)]));
    const id=await tx(async c=>{
      const result=await query('INSERT INTO legacy_entries(page_path,company_id,user_id,data) VALUES (?,?,?,?)',
        [pagePath,s.company_id??null,s.user_id,JSON.stringify({...clean,...calculations})],c);
      await audit(c,s,'create','legacy_page',result.insertId,{page:pagePath});
      return result.insertId;
    });
    return respond({id},201);
  }
  fail('Not found',404);
}
if(p[0]==='me'&&method==='GET'){const companies=s.platform_admin?await query('SELECT c.id,c.name,c.slug,\'platform\' role FROM companies c WHERE c.active=1 ORDER BY c.name'):await query('SELECT c.id,c.name,c.slug,m.role FROM memberships m JOIN companies c ON c.id=m.company_id WHERE m.user_id=? AND m.active=1 AND c.active=1 ORDER BY c.name',[s.user_id]);if(s.platform_admin&&!s.company_id){const firstCompany=await q1('SELECT id,name FROM companies WHERE active=1 ORDER BY id LIMIT 1');if(firstCompany){await query('UPDATE sessions SET company_id=? WHERE token_hash=?',[firstCompany.id,s.token_hash]);s.company_id=firstCompany.id;s.company_name=firstCompany.name;s.role='admin';}}const ent=s.company_id?await query('SELECT module,enabled FROM entitlements WHERE company_id=?',[s.company_id]):[];const allModules=effectiveModules(ent);const modules=s.permissions?allModules.filter(m=>s.permissions.some(p=>(p.module===m||p.module==='*')&&p.action==='read')):allModules;const planLabel=s.subscription_plan?(await q1('SELECT label FROM subscription_plans WHERE plan_key=?',[s.subscription_plan]).catch(()=>null))?.label||null:null;const subscription=s.company_id?{plan:s.subscription_plan||null,planLabel,status:s.subscription?.status||null,blocked:!!s.subscription?.blocked,daysLeft:s.subscription?.daysLeft??null,graceDays:s.subscription?.graceDays??7,graceDaysLeft:s.subscription?.graceDaysLeft??null,startsAt:s.subscription_starts_at||null,endsAt:s.subscription_ends_at||null,amountMinor:s.subscription_amount_minor||null}:null;return respond({userId:s.user_id,name:s.name,email:s.email,platform:!!s.platform_admin,companyId:s.company_id,companyName:s.company_name,role:s.role,roleId:s.role_id||null,roleName:s.role_name||s.role,permissions:s.permissions||null,companies,modules,subscription,csrf:s.csrf});}
const canPaySubscription=()=>s.platform_admin||s.role==='admin'||can(s.role,'manage',{module:'companies',permissions:s.permissions});
if(p[0]==='subscription'&&method==='GET'){const cid=s.platform_admin&&req.nextUrl.searchParams.get('companyId')?safeId(req.nextUrl.searchParams.get('companyId')):s.company_id;if(!cid)fail('Select a company',403);const comp=await q1('SELECT subscription_plan,subscription_status,subscription_starts_at,subscription_ends_at,subscription_amount_minor,subscription_grace_days FROM companies WHERE id=?',[cid]);if(!comp)fail('Company not found',404);const state=subscriptionState(comp);const current={plan:comp.subscription_plan,storedStatus:comp.subscription_status,status:state.status,blocked:state.blocked,daysLeft:state.daysLeft,graceDays:state.graceDays,graceDaysLeft:state.graceDaysLeft,startsAt:comp.subscription_starts_at,endsAt:comp.subscription_ends_at,amountMinor:comp.subscription_amount_minor};const history=await query('SELECT * FROM subscriptions WHERE company_id=? ORDER BY id DESC LIMIT 100',[cid]);const payments=await query('SELECT id,plan_key,plan_label,months,amount_minor,status,payment_mode,reference_no,paid_at,payer_name,notes,gateway,gateway_payment_id,gateway_method,failure_reason,subscription_id,created_at,decided_at,decision_notes FROM subscription_payments WHERE company_id=? ORDER BY id DESC LIMIT 50',[cid]);const settings=await getSettings();const cfg=await gatewayConfig();return respond({current,history,payments,plans:(await allPlans()).filter(plan=>plan.active),instructions:paymentInstructions(settings),gateway:publicGateway(cfg),canPay:canPaySubscription()});}
if(p[0]==='subscription'&&p[1]==='payments'&&p.length===2&&method==='POST'){if(!canPaySubscription())fail('Only a company admin can submit payments',403);const planKey=String(b.plan||'');const plan=await resolvePlan(undefined,planKey,{requireActive:true});if(!plan)fail('Invalid subscription plan');const mode=String(b.paymentMode||'upi').toLowerCase();if(!['upi','neft','imps','bank_transfer','cheque','cash','other'].includes(mode))fail('Invalid payment mode');const referenceNo=String(b.referenceNo||'').trim();if(referenceNo.length<6||referenceNo.length>100)fail('Enter a valid payment reference (UTR / transaction number, minimum 6 characters)');const paidAt=b.paidAt?String(b.paidAt).slice(0,10):null;if(paidAt&&!validDate(paidAt))fail('Invalid payment date');const payerName=String(b.payerName||'').trim().slice(0,150)||null;const notes=String(b.notes||'').trim().slice(0,500)||null;const cid=s.company_id;if(!cid)fail('Select a company',403);const result=await tx(async c=>{const dup=await q1('SELECT id FROM subscription_payments WHERE company_id=? AND reference_no=? AND status IN (?,?,?) LIMIT 1',[cid,referenceNo,'pending','captured','approved'],c);if(dup)fail('This payment reference is already recorded for your company',409);const ins=await query('INSERT INTO subscription_payments(company_id,plan_key,plan_label,months,amount_minor,status,payment_mode,reference_no,paid_at,payer_name,notes,gateway,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',[cid,plan.key,plan.label,plan.months,plan.amountMinor,'pending',mode,referenceNo,paidAt,payerName,notes,'manual',s.user_id],c);await audit(c,s,'subscription_payment_submit','payment',ins.insertId,{plan:plan.key,amountMinor:plan.amountMinor,mode,referenceNo});return {id:ins.insertId,plan:plan.key,amountMinor:plan.amountMinor,status:'pending'};});return respond({ok:true,payment:result},201);}
if(p[0]==='subscription'&&p[1]==='checkout'&&p.length===2&&method==='POST'){if(!canPaySubscription())fail('Only a company admin can pay online',403);const cid=s.company_id;if(!cid)fail('Select a company',403);const plan=await resolvePlan(undefined,String(b.plan||''),{requireActive:true});if(!plan)fail('Invalid subscription plan');const cfg=await gatewayConfig();if(!cfg.enabled)fail('Online payment is not enabled yet. Please pay by UPI/bank transfer and submit the reference below.',503);const paymentId=await tx(async c=>{const ins=await query('INSERT INTO subscription_payments(company_id,plan_key,plan_label,months,amount_minor,status,payment_mode,reference_no,gateway,created_by) VALUES (?,?,?,?,?,?,?,?,?,?)',[cid,plan.key,plan.label,plan.months,plan.amountMinor,'created','gateway','PENDING','razorpay',s.user_id],c);return ins.insertId;});let order;try{order=await razorpayOrder(cfg,{id:paymentId,companyId:cid,amountMinor:plan.amountMinor,planKey:plan.key});}catch(e){await query("UPDATE subscription_payments SET status='failed',failure_reason=? WHERE id=?",[String(e.message||'gateway error').slice(0,300),paymentId]);throw e;}await query('UPDATE subscription_payments SET gateway_order_id=? WHERE id=?',[String(order.id),paymentId]);const comp=await q1('SELECT name FROM companies WHERE id=?',[cid]);return respond({ok:true,paymentId,orderId:String(order.id),keyId:cfg.keyId,amountMinor:plan.amountMinor,currency:'INR',planLabel:plan.label,companyName:comp?.name||'',testMode:cfg.testMode});}
if(p[0]==='subscription'&&p[1]==='verify'&&p.length===2&&method==='POST'){if(!canPaySubscription())fail('Only a company admin can pay online',403);const cfg=await gatewayConfig();if(!cfg.configured)fail('Payment gateway is not configured',503);const orderId=String(b.razorpay_order_id||''),gatewayPaymentId=String(b.razorpay_payment_id||''),signature=String(b.razorpay_signature||'');if(!orderId||!gatewayPaymentId||!signature)fail('Missing payment details');if(!safeEqual(signature,razorpaySign(orderId+'|'+gatewayPaymentId,cfg.secret)))fail('Payment verification failed',400);const detail=await razorpayPayment(cfg,gatewayPaymentId);if(String(detail.order_id)!==orderId)fail('Payment verification failed',400);if(detail.status!=='captured')fail('Payment is not completed yet. If money was debited, it will be confirmed by webhook shortly.',400);const payment=await q1('SELECT * FROM subscription_payments WHERE gateway_order_id=?',[orderId]);if(!payment)fail('Payment not found',404);if(Number(detail.amount)!==Number(payment.amount_minor))fail('Payment amount mismatch',400);const result=await captureGatewayPayment({orderId,gatewayPaymentId,method:detail.method||null,actor:s});return respond({ok:true,payment:result.payment,subscription:result.subscription||null});}
if(p[0]==='logout'&&method==='POST'){await query('UPDATE login_history SET logout_at=UTC_TIMESTAMP() WHERE session_token_hash=? AND logout_at IS NULL',[s.token_hash]);await query('DELETE FROM sessions WHERE token_hash=?',[s.token_hash]);const r=respond({ok:true});r.cookies.set(cookie,'',{...options,maxAge:0});return r;}
if(p[0]==='switch'&&method==='POST'){if(s.platform_admin){if(!b.companyId){await query('UPDATE sessions SET company_id=NULL,csrf=? WHERE token_hash=?',[random(),s.token_hash]);return respond({ok:true});}const pid=safeId(b.companyId);if(!await q1('SELECT id FROM companies WHERE id=? AND active=1',[pid]))fail('Company not found',404);await query('UPDATE sessions SET company_id=?,csrf=? WHERE token_hash=?',[pid,random(),s.token_hash]);return respond({ok:true});}const id=safeId(b.companyId);if(!await q1('SELECT m.company_id FROM memberships m JOIN companies c ON c.id=m.company_id WHERE m.user_id=? AND m.company_id=? AND m.active=1 AND c.active=1',[s.user_id,id]))fail('Company access denied',403);await query('UPDATE sessions SET company_id=?,csrf=? WHERE token_hash=?',[id,random(),s.token_hash]);return respond({ok:true});}
if(p[0]==='companies'){
  if(method==='GET'&&p.length===1){
    if(s.platform_admin)return respond(await query('SELECT * FROM companies ORDER BY id'));
    return respond(await query('SELECT c.* FROM companies c JOIN memberships m ON m.company_id=c.id WHERE m.user_id=? AND m.active=1 ORDER BY c.id',[s.user_id]));
  }
  if(method==='POST'&&p.length===1){
    if(!s.platform_admin)fail('Permission denied',403);
    if(s.platform_admin&&!String(b.adminEmail||'').trim())fail('Administrator email is required');
    const profile=companyProfile(b);
    const id=await tx(async c=>insertCompany(c,s,{profile,slug:b.slug,adminName:b.adminName,adminEmail:b.adminEmail,adminPassword:b.adminPassword,sourceCompanyId:s.platform_admin?null:s.company_id,creatorUserId:s.platform_admin?null:s.user_id,subscriptionPlan:isSubscriptionPlan(b.subscriptionPlan)?b.subscriptionPlan:'yearly',subscriptionStartsAt:b.subscriptionStartsAt||null}));
    return respond({id},201);
  }
  if(method==='PATCH'&&p.length===2){
    const id=safeId(p[1]);
    if(!s.platform_admin){if(id!==s.company_id)fail('Permission denied',403);const membership=await q1('SELECT m.role,m.role_id FROM memberships m WHERE m.company_id=? AND m.user_id=? AND m.active=1',[id,s.user_id]);let allowed=membership?.role==='admin';if(!allowed&&membership?.role_id){const perm=await q1('SELECT role_id FROM role_permissions WHERE role_id=? AND module IN (?,?) AND action=?',[membership.role_id,'companies','*','manage']);allowed=!!perm;}if(!allowed)fail('Permission denied',403);}
    const profile=companyProfile(b);
    if(!await q1('SELECT id FROM companies WHERE id=?',[id]))fail('Company not found',404);
    const columns=Object.keys(profile);
    await tx(async c=>{await query(`UPDATE companies SET ${columns.map(column=>'`'+column+'`=?').join(',')} WHERE id=?`,[...columns.map(column=>profile[column]),id],c);await audit(c,{...s,company_id:id},'update','company',id);});
    return respond({ok:true});
  }
  fail('Not found',404);
}
if(p[0]==='platform'){if(!s.platform_admin)fail('Permission denied',403);if(method==='GET'&&p[1]==='companies'&&p.length===4&&p[3]==='dashboard'){const id=safeId(p[2]);const comp=await q1('SELECT id,name,active FROM companies WHERE id=?',[id]);if(!comp)fail('Company not found',404);return respond({company:comp,...await dashboardFor(id)});}if(method==='GET'){await expireSweep(s);const settings=await getSettings();return respond({companies:await query('SELECT c.*, (SELECT COUNT(*) FROM memberships m WHERE m.company_id=c.id AND m.active=1) member_count, (SELECT COUNT(*) FROM records r WHERE r.company_id=c.id) record_count FROM companies c ORDER BY c.id'),entitlements:await query('SELECT * FROM entitlements ORDER BY company_id,module'),subscriptions:await query('SELECT s.*,c.name company_name FROM subscriptions s JOIN companies c ON c.id=s.company_id ORDER BY s.id DESC LIMIT 200'),plans:await allPlans(),payments:await query('SELECT p.*,c.name company_name FROM subscription_payments p JOIN companies c ON c.id=p.company_id ORDER BY p.id DESC LIMIT 200'),settings:maskedSettings(settings),gateway:publicGateway(await gatewayConfig())});}
if(method==='POST'&&p[1]==='plans'&&p.length===2){const label=String(b.label||'').trim();if(!label||label.length>60)fail('Plan label is required (max 60 characters)');const months=Number(b.months);if(!Number.isInteger(months)||months<1||months>120)fail('Plan months must be 1–120');const amountMinor=Math.round(Number(b.amount)*100);if(!Number.isFinite(amountMinor)||amountMinor<=0)fail('Plan price must be greater than zero');const graceDays=b.graceDays===undefined||b.graceDays===''?7:Number(b.graceDays);if(!Number.isInteger(graceDays)||graceDays<0||graceDays>30)fail('Grace days must be 0–30');const active=b.active===undefined?1:(b.active?1:0);const sortOrder=Number.isInteger(Number(b.sortOrder))?Number(b.sortOrder):0;let result;await tx(async c=>{if(b.id){const id=safeId(b.id);const cur=await q1('SELECT * FROM subscription_plans WHERE id=? FOR UPDATE',[id],c);if(!cur)fail('Plan not found',404);await query('UPDATE subscription_plans SET label=?,months=?,amount_minor=?,grace_days=?,active=?,sort_order=? WHERE id=?',[label,months,amountMinor,graceDays,active,sortOrder,id],c);result={id,key:cur.plan_key,label,months,amountMinor,graceDays,active:!!active,sortOrder};await audit(c,s,'subscription_plan_update','subscription_plan',id,{label,months,amountMinor,graceDays,active});}else{let key=String(b.planKey||'').trim().toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,30);if(!key)key=label.toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'').slice(0,30);if(!key)fail('Plan key is required');if(await q1('SELECT id FROM subscription_plans WHERE plan_key=?',[key],c))fail('A plan with this key already exists',409);const ins=await query('INSERT INTO subscription_plans(plan_key,label,months,amount_minor,grace_days,active,sort_order) VALUES (?,?,?,?,?,?,?)',[key,label,months,amountMinor,graceDays,active,sortOrder],c);result={id:ins.insertId,key,label,months,amountMinor,graceDays,active:!!active,sortOrder};await audit(c,s,'subscription_plan_create','subscription_plan',ins.insertId,{key,label,months,amountMinor,graceDays});}});return respond({ok:true,plan:result});}
if(method==='POST'&&p[1]==='plans'&&p.length===4&&p[3]==='status'){const id=safeId(p[2]);await tx(async c=>{const cur=await q1('SELECT * FROM subscription_plans WHERE id=? FOR UPDATE',[id],c);if(!cur)fail('Plan not found',404);await query('UPDATE subscription_plans SET active=? WHERE id=?',[b.active?1:0,id],c);await audit(c,s,'subscription_plan_status','subscription_plan',id,{active:!!b.active});});return respond({ok:true});}
if(method==='POST'&&p[1]==='plans'&&p.length===4&&p[3]==='delete'){const id=safeId(p[2]);await tx(async c=>{const cur=await q1('SELECT * FROM subscription_plans WHERE id=? FOR UPDATE',[id],c);if(!cur)fail('Plan not found',404);if(await q1('SELECT id FROM companies WHERE subscription_plan=? LIMIT 1',[cur.plan_key],c)||await q1('SELECT id FROM subscriptions WHERE plan=? LIMIT 1',[cur.plan_key],c))fail('This plan is used by companies. Deactivate it instead of deleting.',409);await query('DELETE FROM subscription_plans WHERE id=?',[id],c);await audit(c,s,'subscription_plan_delete','subscription_plan',id,{key:cur.plan_key});});return respond({ok:true});}
if(method==='POST'&&p[1]==='payments'&&p.length===4&&p[3]==='decide'){const id=safeId(p[2]);const decision=String(b.decision||'');if(!['approve','reject'].includes(decision))fail('Invalid decision');const decisionNotes=String(b.decisionNotes||'').trim().slice(0,500)||null;const result=await tx(async c=>{const payment=(await query('SELECT * FROM subscription_payments WHERE id=? FOR UPDATE',[id],c))[0];if(!payment)fail('Payment not found',404);if(payment.status!=='pending')fail('Payment already decided',409);if(decision==='reject'){await query("UPDATE subscription_payments SET status='rejected',decided_by=?,decided_at=UTC_TIMESTAMP(),decision_notes=? WHERE id=?",[s.user_id,decisionNotes,id],c);await audit(c,{...s,company_id:payment.company_id},'subscription_payment_reject','payment',id,{notes:decisionNotes});return {status:'rejected'};}const sub=await applySubscription(c,payment.company_id,payment.plan_key,{stack:true,paymentReference:payment.reference_no,paymentId:payment.id,notes:'Approved payment #'+payment.id+' ('+payment.payment_mode+')',createdBy:s.user_id,requireActive:false});await query("UPDATE subscription_payments SET status='approved',subscription_id=?,decided_by=?,decided_at=UTC_TIMESTAMP(),decision_notes=? WHERE id=?",[sub.id,s.user_id,decisionNotes,id],c);await audit(c,{...s,company_id:payment.company_id},'subscription_payment_approve','payment',id,{subscriptionId:sub.id,amountMinor:payment.amount_minor});return {status:'approved',subscription:sub};});return respond({ok:true,result});}
if(method==='POST'&&p[1]==='settings'&&p.length===2){const allowed={pay_upi_id:100,pay_bank_name:100,pay_account_name:100,pay_account_number:40,pay_ifsc:20,pay_instructions:1000,pay_support_contact:200};const updates={};for(const [key,max] of Object.entries(allowed)){if(b[key]!==undefined)updates[key]=String(b[key]||'').trim().slice(0,max);}if(b.gatewayEnabled!==undefined)updates.gateway_enabled=b.gatewayEnabled?'1':'0';if(b.gatewayProvider!==undefined){const provider=String(b.gatewayProvider).toLowerCase();if(provider!=='razorpay')fail('Only Razorpay gateway is supported right now');updates.gateway_provider=provider;}if(String(b.razorpay_key_id||'').trim())updates.razorpay_key_id=String(b.razorpay_key_id).trim().slice(0,100);if(String(b.razorpay_key_secret||'').trim())updates.razorpay_key_secret=String(b.razorpay_key_secret).trim().slice(0,200);if(String(b.razorpay_webhook_secret||'').trim())updates.razorpay_webhook_secret=String(b.razorpay_webhook_secret).trim().slice(0,200);await tx(async c=>{for(const [key,value] of Object.entries(updates))await query('INSERT INTO platform_settings(setting_key,setting_value) VALUES (?,?) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value)',[key,value],c);await audit(c,s,'gateway_settings_update','settings',null,{keys:Object.keys(updates)});});return respond({ok:true,settings:maskedSettings(await getSettings())});}
if(method==='POST'&&p[1]==='subscriptions'&&p[2]==='expire-sweep'&&p.length===3){const expired=await expireSweep(s);return respond({ok:true,expired});}if(method==='POST'&&p[1]==='companies'&&p.length===4&&p[3]==='status'){const id=safeId(p[2]);if(typeof b.active!=='boolean')fail('Active flag required');await tx(async c=>{const comp=await q1('SELECT id FROM companies WHERE id=?',[id],c);if(!comp)fail('Company not found',404);await query('UPDATE companies SET active=? WHERE id=?',[b.active?1:0,id],c);if(!b.active)await query('DELETE FROM sessions WHERE company_id=?',[id],c);await audit(c,{...s,company_id:id},b.active?'enable_company':'disable_company','company',id);});return respond({ok:true});}if(method==='POST'&&p[1]==='companies'){if(!String(b.adminEmail||b.email||'').trim())fail('Administrator email is required');const profile=companyProfile(b);const id=await tx(async c=>insertCompany(c,s,{profile,slug:b.slug,adminName:b.adminName,adminEmail:b.adminEmail||b.email,adminPassword:b.adminPassword||b.password,subscriptionPlan:isSubscriptionPlan(b.subscriptionPlan)?b.subscriptionPlan:'yearly',subscriptionStartsAt:b.subscriptionStartsAt||null}));return respond({id},201);}
if(method==='POST'&&p[1]==='companies'&&p.length===4&&p[3]==='subscription'){const id=safeId(p[2]);const plan=String(b.plan||'yearly');if(!isSubscriptionPlan(plan))fail('Invalid subscription plan');if(!await q1('SELECT id FROM companies WHERE id=?',[id]))fail('Company not found',404);const result=await tx(async c=>{const sub=await applySubscription(c,id,plan,{startsAt:b.startsAt||null,paymentReference:b.paymentReference||null,notes:b.notes||null,createdBy:s.user_id});await audit(c,{...s,company_id:id},'subscription_assign','company',id,{plan,amountMinor:sub.amountMinor,paymentReference:b.paymentReference||null});return sub;});return respond({ok:true,subscription:result});}
if(method==='POST'&&p[1]==='companies'&&p.length===4&&p[3]==='subscription-status'){const id=safeId(p[2]);const status=String(b.status||'');if(!['active','suspended','cancelled'].includes(status))fail('Invalid subscription status');await tx(async c=>{if(!await q1('SELECT id FROM companies WHERE id=?',[id],c))fail('Company not found',404);await query('UPDATE companies SET subscription_status=? WHERE id=?',[status,id],c);await query('UPDATE subscriptions SET status=? WHERE company_id=? ORDER BY id DESC LIMIT 1',[status,id],c);if(status!=='active')await query('DELETE FROM sessions WHERE company_id=? AND user_id IN (SELECT u.id FROM users u WHERE u.platform_admin=0)',[id],c);await audit(c,{...s,company_id:id},'subscription_'+status,'company',id);});return respond({ok:true});}if(method==='POST'&&p[1]==='entitlements'){const id=safeId(b.companyId);if(!Object.hasOwn(modules,b.module)||typeof b.enabled!=='boolean')fail('Invalid entitlement');await tx(async c=>{await query('INSERT INTO entitlements VALUES (?,?,?) ON DUPLICATE KEY UPDATE enabled=VALUES(enabled)',[id,b.module,b.enabled],c);await audit(c,{...s,company_id:id},'entitlement',b.module,null,{enabled:b.enabled});});return respond({ok:true});}fail('Not found',404);}
if(p[0]==='roles'){
  const canManageRoles=s.platform_admin||can(s.role,'manage',{module:'users',permissions:s.permissions});
  const validModules=new Set([...moduleKeys,'*','users','audit','companies']);
  const validActions=new Set(['read','write','submit','approve','manage']);
  const cleanPermissions=list=>{
    if(!Array.isArray(list))fail('Invalid permissions');
    const seen=new Set(),out=[];
    for(const p of list){const module=String(p?.module||''),action=String(p?.action||'');if(!validModules.has(module)||!validActions.has(action))fail('Invalid permission: '+module+' '+action);const k=module+':'+action;if(!seen.has(k)){seen.add(k);out.push({module,action});}}
    return out;
  };
  if(method==='GET'){
    if(!s.platform_admin&&!s.company_id)fail('Permission denied',403);
    const roleRows=await query('SELECT r.*,COALESCE((SELECT COUNT(*) FROM memberships m WHERE m.role_id=r.id),0) member_count FROM roles r WHERE r.company_id IS NULL OR r.company_id=? ORDER BY r.is_system DESC,r.name',[s.company_id||0]);
    const perms=roleRows.length?await query(`SELECT role_id,module,action FROM role_permissions WHERE role_id IN (${roleRows.map(()=> '?').join(',')})`,roleRows.map(r=>r.id)):[];
    return respond(roleRows.map(r=>({...r,permissions:perms.filter(p=>p.role_id===r.id).map(({module,action})=>({module,action}))})));
  }
  if(!canManageRoles||!s.company_id)fail('Permission denied',403);
  if(method==='POST'){
    const name=String(b.name||'').trim();if(!name||name.length>80)fail('Role name is required (max 80 characters)');
    const permissions=cleanPermissions(b.permissions||[]);
    const duplicate=await q1('SELECT id FROM roles WHERE (company_id IS NULL OR company_id=?) AND LOWER(name)=LOWER(?)',[s.company_id,name]);if(duplicate)fail('Role name already exists',409);
    const id=await tx(async c=>{const r=await query('INSERT INTO roles(company_id,name,description,is_system,active) VALUES (?,?,?,0,1)',[s.company_id,name,String(b.description||'').trim().slice(0,255)||null],c);for(const p of permissions)await query('INSERT INTO role_permissions(role_id,module,action) VALUES (?,?,?)',[r.insertId,p.module,p.action],c);await audit(c,s,'create_role','roles',r.insertId,{name});return r.insertId;});
    return respond({id},201);
  }
  if(method==='PATCH'&&p.length===2){
    const id=safeId(p[1]);const existing=await q1('SELECT * FROM roles WHERE id=?',[id]);if(!existing)fail('Role not found',404);if(existing.is_system)fail('System roles cannot be edited',403);if(existing.company_id!==s.company_id)fail('Role not found',404);
    const name=b.name===undefined?existing.name:String(b.name||'').trim();if(!name||name.length>80)fail('Role name is required (max 80 characters)');
    const duplicate=await q1('SELECT id FROM roles WHERE id<>? AND (company_id IS NULL OR company_id=?) AND LOWER(name)=LOWER(?)',[id,s.company_id,name]);if(duplicate)fail('Role name already exists',409);
    const permissions=b.permissions===undefined?null:cleanPermissions(b.permissions);
    await tx(async c=>{await query('UPDATE roles SET name=?,description=? WHERE id=?',[name,b.description===undefined?existing.description:String(b.description||'').trim().slice(0,255)||null,id],c);if(permissions){await query('DELETE FROM role_permissions WHERE role_id=?',[id],c);for(const p of permissions)await query('INSERT INTO role_permissions(role_id,module,action) VALUES (?,?,?)',[id,p.module,p.action],c);}await audit(c,s,'update_role','roles',id,{name});});
    return respond({ok:true});
  }
  if(method==='DELETE'&&p.length===2){
    const id=safeId(p[1]);const existing=await q1('SELECT * FROM roles WHERE id=?',[id]);if(!existing)fail('Role not found',404);if(existing.is_system)fail('System roles cannot be deleted',403);if(existing.company_id!==s.company_id)fail('Role not found',404);
    const assigned=await q1('SELECT COUNT(*) n FROM memberships WHERE role_id=?',[id]);if(Number(assigned.n))fail('Role is assigned to users; reassign them first',409);
    await tx(async c=>{await query('DELETE FROM roles WHERE id=?',[id],c);await audit(c,s,'delete_role','roles',id,{name:existing.name});});
    return respond({ok:true});
  }
  fail('Not found',404);
}
if(p[0]==='users'){if(!s.company_id||!can(s.role,'manage',{module:'users',permissions:s.permissions}))fail('Permission denied',403);if(method==='GET')return respond(await query('SELECT u.id,u.email,u.name,m.role,m.active,m.role_id,r.name role_name FROM memberships m JOIN users u ON u.id=m.user_id LEFT JOIN roles r ON r.id=m.role_id WHERE m.company_id=? ORDER BY u.name',[s.company_id]));if(method==='POST'){const email=emailOf(b.email);await tx(async c=>{let effectiveRole=b.role,roleId=null;if(b.roleId){const roleRow=await q1('SELECT * FROM roles WHERE id=? AND (company_id IS NULL OR company_id=?) AND active=1',[b.roleId,s.company_id],c);if(!roleRow)fail('Invalid role');roleId=roleRow.id;if(roleRow.is_system)effectiveRole=String(roleRow.name).toLowerCase();else{const perms=await query('SELECT module,action FROM role_permissions WHERE role_id=?',[roleId],c);effectiveRole=perms.some(p=>p.action==='approve')&&perms.some(p=>p.action==='write')?'admin':perms.some(p=>p.action==='approve')?'checker':perms.some(p=>p.action==='write')?'maker':'viewer';}}else if(!['admin','maker','checker','viewer'].includes(b.role))fail('Invalid role');let u=await q1('SELECT id FROM users WHERE email=?',[email],c);if(!u){const r=await query('INSERT INTO users(email,name,password_hash) VALUES (?,?,?)',[email,nameOf(b.name),passwordHash(b.password)],c);u={id:r.insertId};}if(u.id===s.user_id)fail('Cannot change your own membership');await query('INSERT INTO memberships(company_id,user_id,role,role_id,active) VALUES (?,?,?,?,1) ON DUPLICATE KEY UPDATE role=VALUES(role),role_id=VALUES(role_id),active=1',[s.company_id,u.id,effectiveRole,roleId],c);await audit(c,s,'membership','users',u.id,{role:effectiveRole,roleId});});return respond({ok:true});}if(method==='PATCH'){const id=safeId(b.id);if(id===s.user_id)fail('Cannot deactivate your own membership');await tx(async c=>{await query('UPDATE memberships SET active=0 WHERE company_id=? AND user_id=?',[s.company_id,id],c);await audit(c,s,'deactivate','users',id);});return respond({ok:true});}}
if(p[0]==='audit'&&method==='GET'){if(s.platform_admin){const cid=req.nextUrl.searchParams.get('companyId');if(cid){const id=safeId(cid);return respond(await query('SELECT a.*,u.name actor,c.name company_name FROM audit_events a JOIN users u ON u.id=a.actor_id LEFT JOIN companies c ON c.id=a.company_id WHERE a.company_id=? ORDER BY a.id DESC LIMIT 200',[id]));}return respond(await query('SELECT a.*,u.name actor,c.name company_name FROM audit_events a JOIN users u ON u.id=a.actor_id LEFT JOIN companies c ON c.id=a.company_id ORDER BY a.id DESC LIMIT 200'));}if(!s.company_id||!can(s.role,'read',{module:'audit',permissions:s.permissions}))fail('Permission denied',403);return respond(await query('SELECT a.*,u.name actor FROM audit_events a JOIN users u ON u.id=a.actor_id WHERE a.company_id=? ORDER BY a.id DESC LIMIT 200',[s.company_id]));}
if(p[0]==='dashboard'&&p.length===1&&method==='GET') {
  if(!s.company_id)fail('Select a company',403);
  return respond(await dashboardFor(s.company_id));
}
const offsetAt=()=>Math.min(100000,Math.max(0,Number.parseInt(req.nextUrl.searchParams.get('offset')||'0',10)||0));
const paginated=rows=>respond({rows:rows.slice(0,100),more:rows.length>100});
if(p[0]==='team'&&p.length===1&&method==='GET') {
  await access(s,'leads','write');
  return respond(await query(`SELECT u.id,u.name FROM memberships m JOIN users u ON u.id=m.user_id
    WHERE m.company_id=? AND m.active=1 AND u.active=1 AND m.role IN ('admin','maker') ORDER BY u.name`,[s.company_id]));
}
if(p[0]==='reports'&&p.length===2&&method==='GET') {
  const offset=offsetAt();
  if(p[1]==='legacy'){
    const params=req.nextUrl.searchParams;
    const filters={projectId:params.get('project')||'',towerId:params.get('tower')||'',customerId:params.get('customer')||'',brokerId:params.get('broker')||'',from:params.get('from')||'',to:params.get('to')||''};
    for(const [k,v] of Object.entries(filters)){
      if(v&&['from','to'].includes(k)&&!validDate(v)) fail('Invalid date filter');
      if(v&&!['from','to'].includes(k)&&!/^\d{1,10}$/.test(v)) fail('Invalid report filter');
    }
    if(!s.company_id)fail('Select a company to run this report',403);return respond(await legacyReportData(s,{path:String(params.get('path')||''),module:String(params.get('module')||''),filters}));
  }
  if(p[1]==='collections') return paginated(await collectionsReport(s,offset,req.nextUrl.searchParams));
  if(p[1]==='collection-summary') return paginated(await collectionSummary(s,offset,req.nextUrl.searchParams));
  if(p[1]==='stock') return paginated(await stockReport(s,offset));
}
if(p[0]==='login-history'&&method==='GET'){
  const params=req.nextUrl.searchParams;
  const offset=Math.min(100000,Math.max(0,Number.parseInt(params.get('offset')||'0',10)||0));
  const canCompany=!!s.company_id&&can(s.role,'read',{module:'audit',permissions:s.permissions});
  const where=[],args=[];
  if(s.platform_admin){
    const cid=params.get('companyId');if(cid){where.push('h.company_id=?');args.push(safeId(cid));}
    const uid=params.get('userId');if(uid){where.push('h.user_id=?');args.push(safeId(uid));}
  }else if(canCompany){where.push('h.company_id=?');args.push(s.company_id);}
  else{where.push('h.user_id=?');args.push(s.user_id);}
  const succ=params.get('success');if(succ==='1'||succ==='0'){where.push('h.success=?');args.push(Number(succ));}
  const q=(params.get('q')||'').slice(0,200);if(q){where.push('(h.email LIKE ? OR u.name LIKE ?)');args.push('%'+q+'%','%'+q+'%');}
  const sql=`SELECT h.id,h.email,h.success,h.reason,h.ip_address,h.user_agent,h.created_at,h.logout_at,h.company_id,u.name,c.name company_name FROM login_history h LEFT JOIN users u ON u.id=h.user_id LEFT JOIN companies c ON c.id=h.company_id ${where.length?'WHERE '+where.join(' AND '):''} ORDER BY h.id DESC LIMIT 101 OFFSET ${offset}`;
  return paginated(await query(sql,args));
}
if(p[0]==='records') {
  const module=p[1];
  const spec=modules[module];
  await access(s,module,method==='GET'||p[3]==='action'?'read':'write');

  if(method==='GET'&&p.length===2) {
    const search=(req.nextUrl.searchParams.get('q')||'').slice(0,200);
    const status=(req.nextUrl.searchParams.get('status')||'').slice(0,40);
    const offset=offsetAt();
    const availability=req.nextUrl.searchParams.get('availability')||'';
    const availabilitySql={
      available:"status='active' AND booked=0 AND held=0",held:"status='active' AND held=1",booked:'booked=1'
    };
    if(availability&&(module!=='units'||!Object.hasOwn(availabilitySql,availability))) fail('Unknown unit status');
    const listSql=`SELECT r.*,IF(uc.unit_id IS NULL,0,1) booked,
      EXISTS(SELECT 1 FROM record_links l JOIN records h ON h.company_id=l.company_id AND h.id=l.record_id
        WHERE r.module='units' AND l.company_id=r.company_id AND l.target_id=r.id AND l.field_name='unit'
        AND ${activeHoldSql}) held
      FROM records r LEFT JOIN unit_claims uc ON uc.company_id=r.company_id AND uc.unit_id=r.id
      WHERE r.company_id=? AND r.module=? AND r.title LIKE ? AND (?='' OR r.status=?)`;
    const filter=availability?` WHERE ${availabilitySql[availability]}`:'';
    const rows=await query(`SELECT * FROM (${listSql}) records_page${filter} ORDER BY id DESC LIMIT 101 OFFSET ${offset}`,
      [s.company_id,module,'%'+search+'%',status,status]);
    return paginated(rows.map(r=>({...r,data:json(r.data)})));
  }

  if(method==='POST'&&p.length===2) {
    const value=validate(module,b);
    const id=await tx(conn=>createRecord(s,module,value,conn));
    return respond({id},201);
  }

  if(p.length<3) fail('Not found',404);
  const id=safeId(p[2]);

  if(method==='PATCH'&&p.length===3) {
    const value=validate(module,b);
    await tx(async conn=>{
      const record=await row(s,module,id,conn,true);
      if(Number(b.version)!==record.version)fail('Record changed; refresh',409);
      if(!['active','draft','rejected'].includes(record.status))fail('Record is locked',409);
      if(spec.approval&&record.maker_id!==s.user_id)fail('Only the original maker may edit',403);
      if(module==='customers'&&record.data.lead&&record.data.lead!==value.data.lead)fail('The source lead is locked',409);
      if(module==='units'&&await q1('SELECT unit_id FROM unit_claims WHERE company_id=? AND unit_id=?',[s.company_id,id],conn)) {
        fail('Booked unit is locked',409);
      }
      if(module==='parking') {
        const allotted=await related(s,'parking_allotments','parking',id,['approved'],conn);
        if(allotted.length>Number(value.data.capacity)||(allotted.length&&value.data.project!==record.data.project)) {
          fail('Resolve current parking allotments before reducing capacity or changing the project',409);
        }
      }
      await links(s,module,value.data,conn);
      await checkUniqueLeadCustomer(s,module,value.data,conn,id);
      await query('UPDATE records SET title=?,data=?,amount_minor=?,version=version+1 WHERE company_id=? AND id=?',
        [value.title,JSON.stringify(value.data),value.amount,s.company_id,id],conn);
      await saveLinks(s,id,module,value.data,conn);
      await audit(conn,s,'edit',module,id);
    });
    return respond({ok:true});
  }

  if(method==='POST'&&p.length===4&&p[3]==='action') {
    const action=b.action;
    const decision=['approve','reject'].includes(action);
    await access(s,module,decision?'approve':action==='submit'?'submit':'write');
    const reason=String(b.reason??'').trim();
    if(reason.length>500) fail('Reason must be 500 characters or fewer');
    const result=await tx(async conn=>{
      const record=await row(s,module,id,conn,true);
      if(Number(b.version)!==record.version)fail('Record changed; refresh',409);
      if(action==='convert'&&module==='leads') return {id:await convertLead(s,record,conn)};
      if(action==='generate_demand'&&module==='installments') return {id:await generateDemand(s,record,conn)};
      if(action==='release'&&module==='holds'&&record.status==='approved') {
        if(s.role!=='admin'&&record.maker_id!==s.user_id) fail('Only the maker or an admin may release the hold',403);
        await row(s,'units',record.data.unit,conn,true);
        await changeStatus(s,record,'released',action,null,conn);
        return {ok:true};
      }
      if(action==='submit'&&record.maker_id!==s.user_id) fail('Only maker may submit',403);
      if(decision&&record.maker_id===s.user_id) fail('Maker cannot approve or reject own record',403);
      if(action==='reject'&&!reason) fail('Enter a rejection reason');
      const status=nextStatus(spec,record.status,action);
      if(action==='approve') await approve(s,record,conn);
      if(action==='archive'&&await q1('SELECT record_id FROM record_links WHERE company_id=? AND target_id=? LIMIT 1',[s.company_id,id],conn)) {
        fail('Record is referenced and cannot be archived',409);
      }
      await query('UPDATE records SET status=?,version=version+1 WHERE company_id=? AND id=?',[status,s.company_id,id],conn);
      await audit(conn,s,action,module,id,{from:record.status,to:status,...(reason?{reason}:{})});
      return {ok:true};
    });
    return respond(result);
  }
}

fail('Not found',404);}catch(e){if(e.status)return respond({error:e.message},e.status,e.status===429?{'Retry-After':'900'}:{});if(e.code==='ER_DUP_ENTRY')return respond({error:'Duplicate record'},409);if(e.code==='ER_LOCK_DEADLOCK'||e.code==='ER_LOCK_WAIT_TIMEOUT')return respond({error:'Concurrent operation; retry'},409);if(e.code){console.error('API error',e.code);return respond({error:'Database or server error; check configuration and logs'},500);}if(e instanceof Error&&e.constructor===Error)return respond({error:e.message||'Request failed'},400);console.error('API error',e);return respond({error:'Server error'},500);}}
export const GET=handle;export const POST=handle;export const PATCH=handle;export const DELETE=handle;
