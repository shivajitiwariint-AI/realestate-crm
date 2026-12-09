import {query,tx} from '../../../lib/db.js';
import {audit} from '../../../lib/records.js';
import {safeEqual} from '../../../lib/security.js';
export const runtime='nodejs';
export const dynamic='force-dynamic';

// Daily subscription expiry sweep (Vercel Cron, see vercel.json).
// Marks companies expired once ends_at + grace_days has passed, ends their sessions.
// Protected by CRON_SECRET (Vercel sends it as a Bearer token; x-cron-secret also works).
export async function GET(req){
  const secret=process.env.CRON_SECRET||'';
  if(!secret) return Response.json({error:'CRON_SECRET not configured'},{status:501,headers:{'Cache-Control':'no-store'}});
  const auth=req.headers.get('authorization')||'';
  const provided=auth.startsWith('Bearer ')?auth.slice(7):(req.headers.get('x-cron-secret')||'');
  if(!safeEqual(provided,secret)) return Response.json({error:'Unauthorized'},{status:401,headers:{'Cache-Control':'no-store'}});
  const rows=await query("SELECT id FROM companies WHERE subscription_status='active' AND subscription_ends_at IS NOT NULL AND subscription_ends_at < DATE_SUB(UTC_TIMESTAMP(),INTERVAL COALESCE(subscription_grace_days,7) DAY)");
  const admin=(await query('SELECT id FROM users WHERE platform_admin=1 ORDER BY id LIMIT 1'))[0];
  const expired=[];
  for(const row of rows){
    await tx(async c=>{
      const upd=await query("UPDATE companies SET subscription_status='expired' WHERE id=? AND subscription_status='active'",[row.id],c);
      if(!upd.affectedRows) return;
      await query("UPDATE subscriptions SET status='expired' WHERE company_id=? ORDER BY id DESC LIMIT 1",[row.id],c);
      await query('DELETE FROM sessions WHERE company_id=? AND user_id IN (SELECT id FROM users WHERE platform_admin=0)',[row.id],c);
      if(admin) await audit(c,{user_id:admin.id,company_id:row.id},'subscription_expire','company',row.id,{source:'cron'});
      expired.push(row.id);
    });
  }
  return Response.json({ok:true,expired,checked:rows.length},{headers:{'Cache-Control':'no-store'}});
}
