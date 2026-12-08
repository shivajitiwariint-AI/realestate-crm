import {can, moduleDefaults, modules} from './catalog.js';
import {json, query} from './db.js';

export function fail(message, status=400) {
  throw Object.assign(Error(message), {status});
}

export async function q1(sql, args=[], conn) {
  return (await query(sql,args,conn))[0];
}

export function effectiveModules(entitlements) {
  const settings=new Map(entitlements.map(entry=>[entry.module, Boolean(entry.enabled)]));
  return Object.keys(modules).filter(module=>settings.get(module) ?? settings.get(moduleDefaults[module]));
}

export async function access(session, module, action='read', conn) {
  if (!session.company_id||!can(session.role,action,{module,permissions:session.permissions})) fail('Permission denied',403);
  if (!Object.hasOwn(modules,module)) fail('Unknown module',404);
  const settings=await query('SELECT module,enabled FROM entitlements WHERE company_id=? AND module IN (?,?)',
    [session.company_id,module,moduleDefaults[module]??module],conn);
  if (!effectiveModules(settings).includes(module)) fail('Module disabled',403);
}

export async function audit(conn,session,action,module,id,detail={}) {
  await query('INSERT INTO audit_events(company_id,actor_id,action,module,record_id,detail) VALUES (?,?,?,?,?,?)',
    [session.company_id,session.user_id,action,module,id??null,JSON.stringify(detail)],conn);
}

export async function row(session,module,id,conn,lock=false) {
  const record=await q1('SELECT * FROM records WHERE company_id=? AND module=? AND id=?'+(lock?' FOR UPDATE':''),
    [session.company_id,module,id],conn);
  if (!record) fail('Record not found',404);
  return {...record,data:json(record.data)};
}

export async function links(session,module,data,conn) {
  const fields=modules[module].fields.filter(field=>field.target&&data[field.key]);
  fields.sort((a,b)=>data[a.key]-data[b.key]);
  for (const field of fields) {
    await access(session,field.target,'read',conn);
    const target=await row(session,field.target,data[field.key],conn,true);
    if (target.status==='archived') fail('Invalid '+field.label);
  }
  if (module==='leads'&&data.owner) {
    const owner=await q1(`SELECT m.user_id FROM memberships m JOIN users u ON u.id=m.user_id
      WHERE m.company_id=? AND m.user_id=? AND m.active=1 AND u.active=1 AND m.role IN ('admin','maker')`,
      [session.company_id,data.owner],conn);
    if (!owner) fail('Assign the lead to an active company admin or maker');
  }
}

export async function checkUniqueLeadCustomer(session,module,data,conn,currentId) {
  if (module!=='customers'||!data.lead) return;
  const customers=await related(session,'customers','lead',data.lead,['active','archived'],conn);
  if (customers.some(customer=>customer.id!==currentId)) fail('Lead already has a customer',409);
}

export async function saveLinks(session,id,module,data,conn) {
  await query('DELETE FROM record_links WHERE company_id=? AND record_id=?',[session.company_id,id],conn);
  for (const field of modules[module].fields.filter(field=>field.target&&data[field.key])) {
    await query('INSERT INTO record_links VALUES (?,?,?,?)',[session.company_id,id,field.key,data[field.key]],conn);
  }
}

export async function createRecord(session,module,value,conn) {
  await links(session,module,value.data,conn);
  await checkUniqueLeadCustomer(session,module,value.data,conn);
  const inserted=await query(`INSERT INTO records(company_id,module,title,status,data,amount_minor,maker_id)
    VALUES (?,?,?,?,?,?,?)`,[session.company_id,module,value.title,modules[module].approval?'draft':'active',
    JSON.stringify(value.data),value.amount,session.user_id],conn);
  await saveLinks(session,inserted.insertId,module,value.data,conn);
  await audit(conn,session,'create',module,inserted.insertId);
  return inserted.insertId;
}

export async function related(session,module,field,target,statuses,conn) {
  const placeholders=statuses.map(()=>'?').join(',');
  return query(`SELECT r.id,r.amount_minor,r.status FROM record_links l
    JOIN records r ON r.company_id=l.company_id AND r.id=l.record_id
    WHERE l.company_id=? AND r.module=? AND l.field_name=? AND l.target_id=? AND r.status IN (${placeholders})`,
    [session.company_id,module,field,target,...statuses],conn);
}

export async function approvedSum(session,module,field,target,conn) {
  const records=await related(session,module,field,target,['approved'],conn);
  return records.reduce((total, record)=>total+BigInt(record.amount_minor),0n);
}

export async function changeStatus(session,record,status,action,source,conn) {
  await query('UPDATE records SET status=?,version=version+1 WHERE company_id=? AND id=?',
    [status,session.company_id,record.id],conn);
  await audit(conn,session,action,record.module,record.id,{from:record.status,to:status,source});
}
