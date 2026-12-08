import {query} from './db.js';
import {validDate} from './catalog.js';
import {access,fail} from './records.js';
import {buildReportData} from './legacy-knowledge.js';
import legacyData from './legacy-pages.json' with {type:'json'};

export async function collectionsReport(session,offset,filters) {
  for (const module of ['customers','bookings','demands','receipts']) await access(session,module);
  const project=filters.get('project')||'';
  const status=filters.get('status')||'all';
  const due="JSON_UNQUOTE(JSON_EXTRACT(d.data,'$.due'))";
  const balance='d.amount_minor-COALESCE(paid.total,0)';
  const statuses=new Map([['all',''],['open',`AND ${balance}>0`],['paid',`AND ${balance}=0`],['overdue',`AND ${balance}>0 AND ${due}<UTC_DATE()`]]);
  if(!statuses.has(status)) fail('Invalid dues status');
  let projectFilter='';
  if(project){
    if(!/^\d{1,10}$/.test(project)) fail('Invalid project');
    for (const module of ['projects','towers','units']) await access(session,module);
    projectFilter=`AND EXISTS (SELECT 1 FROM record_links unit
      JOIN record_links tower ON tower.company_id=unit.company_id AND tower.record_id=unit.target_id AND tower.field_name='tower'
      JOIN record_links project ON project.company_id=tower.company_id AND project.record_id=tower.target_id AND project.field_name='project'
      WHERE unit.company_id=b.company_id AND unit.record_id=b.id AND unit.field_name='unit' AND project.target_id=?)`;
  }
  return query(`SELECT d.id,d.title,b.id booking_id,b.title booking,customer.title customer,
      ${due} due,d.amount_minor billed,COALESCE(paid.total,0) paid,${balance} outstanding,
      GREATEST(0,DATEDIFF(UTC_DATE(),${due})) overdue_days
    FROM records d
    JOIN record_links booking_link ON booking_link.company_id=d.company_id AND booking_link.record_id=d.id AND booking_link.field_name='booking'
    JOIN records b ON b.company_id=d.company_id AND b.id=booking_link.target_id
    JOIN record_links customer_link ON customer_link.company_id=b.company_id AND customer_link.record_id=b.id AND customer_link.field_name='customer'
    JOIN records customer ON customer.company_id=b.company_id AND customer.id=customer_link.target_id
    LEFT JOIN (
      SELECT l.target_id demand_id,SUM(r.amount_minor) total FROM records r
      JOIN record_links l ON l.company_id=r.company_id AND l.record_id=r.id AND l.field_name='demand'
      WHERE r.company_id=? AND r.module='receipts' AND r.status='approved' GROUP BY l.target_id
    ) paid ON paid.demand_id=d.id
    WHERE d.company_id=? AND d.module='demands' AND d.status='approved' ${statuses.get(status)} ${projectFilter}
    ORDER BY due,d.id LIMIT 101 OFFSET ${offset}`,[session.company_id,session.company_id,...(project?[project]:[])]);
}

export async function stockReport(session,offset) {
  await access(session,'warehouses');
  await access(session,'stock');
  return query(`SELECT w.id warehouse_id,w.title warehouse,JSON_UNQUOTE(JSON_EXTRACT(r.data,'$.sku')) sku,
      SUM(CASE WHEN l.field_name='destination' OR JSON_UNQUOTE(JSON_EXTRACT(r.data,'$.direction'))='Receipt'
        THEN CAST(JSON_UNQUOTE(JSON_EXTRACT(r.data,'$.quantity')) AS DECIMAL(16,4))
        ELSE -CAST(JSON_UNQUOTE(JSON_EXTRACT(r.data,'$.quantity')) AS DECIMAL(16,4)) END) on_hand
    FROM records r
    JOIN record_links l ON l.company_id=r.company_id AND l.record_id=r.id AND l.field_name IN ('warehouse','destination')
    JOIN records w ON w.company_id=l.company_id AND w.id=l.target_id AND w.module='warehouses'
    WHERE r.company_id=? AND r.module='stock' AND r.status='approved'
    GROUP BY w.id,w.title,sku ORDER BY w.title,sku,w.id LIMIT 101 OFFSET ${offset}`,[session.company_id]);
}

export async function collectionSummary(session,offset,filters) {
  for (const module of ['projects','towers','units','bookings','demands','receipts']) await access(session,module);
  const options=new Map([['project','project'],['tower','tower'],['unit','unit'],['broker','broker']]);
  const group=options.get(filters.get('group')||'project');
  const project=filters.get('project')||'';
  const from=filters.get('from')||'';
  const to=filters.get('to')||'';
  if (!group||[from,to].some(date=>date&&!validDate(date))||(from&&to&&from>to)) fail('Invalid collection report filters');
  if (project&&!/^\d{1,10}$/.test(project)) fail('Invalid project');
  if (group==='broker') await access(session,'partners');
  const brokerJoin=group==='broker'?`
    LEFT JOIN record_links broker_link ON broker_link.company_id=b.company_id AND broker_link.record_id=b.id AND broker_link.field_name='broker'
    LEFT JOIN records broker ON broker.company_id=b.company_id AND broker.id=broker_link.target_id`:'';
  const receiptDate="COALESCE(JSON_UNQUOTE(JSON_EXTRACT(r.data,'$.date')),DATE(r.created_at))";
  return query(`SELECT COALESCE(${group}.id,0) id,COALESCE(${group}.title,'Direct booking') title,
      COUNT(*) receipt_count,SUM(r.amount_minor) received
    FROM records r
    JOIN record_links dl ON dl.company_id=r.company_id AND dl.record_id=r.id AND dl.field_name='demand'
    JOIN record_links bl ON bl.company_id=dl.company_id AND bl.record_id=dl.target_id AND bl.field_name='booking'
    JOIN records b ON b.company_id=bl.company_id AND b.id=bl.target_id AND b.module='bookings'
    JOIN record_links ul ON ul.company_id=b.company_id AND ul.record_id=b.id AND ul.field_name='unit'
    JOIN records unit ON unit.company_id=ul.company_id AND unit.id=ul.target_id
    JOIN record_links tl ON tl.company_id=unit.company_id AND tl.record_id=unit.id AND tl.field_name='tower'
    JOIN records tower ON tower.company_id=tl.company_id AND tower.id=tl.target_id
    JOIN record_links pl ON pl.company_id=tower.company_id AND pl.record_id=tower.id AND pl.field_name='project'
    JOIN records project ON project.company_id=pl.company_id AND project.id=pl.target_id ${brokerJoin}
    WHERE r.company_id=? AND r.module='receipts' AND r.status='approved'
      AND (?='' OR project.id=?) AND (?='' OR ${receiptDate}>=?) AND (?='' OR ${receiptDate}<=?)
    GROUP BY ${group}.id,${group}.title ORDER BY title,id LIMIT 101 OFFSET ${offset}`,
    [session.company_id,project,project,from,from,to,to]);
}

export async function legacyReportData(session,{path='',module='',filters={}}={}) {
  if (!session.company_id) fail('Select a company',403);
  const spec=legacyData.pages[path]||null;
  const needed=['bookings','customers','units','towers','projects','partners','demands','receipts','installments','warehouses','stock','commissions','handovers','agreements','tax_masters','gst_slabs','booking_amounts','other_charges','plc_charges','customer_extra_charges','ifms_charges','parking_allotments','cheque_deposits','cheque_status_changes','customer_penalties','interest_waivers','cancellations','documents','tasks','followups','employees','departments','transfers','journal_entries','receipt_reversals','broker_tds_masters'];
  const lists={};
  for (const m of needed) {
    try { await access(session,m,'read'); }
    catch { lists[m]=[]; continue; }
    const rows=await query('SELECT * FROM records WHERE company_id=? AND module=? ORDER BY id DESC LIMIT 5000',[session.company_id,m]);
    lists[m]=rows.map(r=>({...r,data:typeof r.data==='string'?JSON.parse(r.data):r.data}));
  }
  return buildReportData({path,module,spec,lists,filters});
}
