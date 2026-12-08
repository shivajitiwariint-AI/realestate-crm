import {query} from './db.js';

const projectBookings=`SELECT b.id,b.title,b.status,b.amount_minor,
  JSON_UNQUOTE(JSON_EXTRACT(b.data,'$.date')) booking_date,tower_project.target_id project_id
  FROM records b
  JOIN record_links booking_unit ON booking_unit.company_id=b.company_id AND booking_unit.record_id=b.id AND booking_unit.field_name='unit'
  JOIN record_links unit_tower ON unit_tower.company_id=b.company_id AND unit_tower.record_id=booking_unit.target_id AND unit_tower.field_name='tower'
  JOIN record_links tower_project ON tower_project.company_id=b.company_id AND tower_project.record_id=unit_tower.target_id AND tower_project.field_name='project'
  WHERE b.company_id=? AND b.module='bookings' AND b.status IN ('approved','handed_over')`;

const projectDemands=`SELECT d.id,d.amount_minor,project_bookings.project_id,
  JSON_UNQUOTE(JSON_EXTRACT(d.data,'$.due')) due
  FROM project_bookings JOIN record_links l ON l.company_id=? AND l.target_id=project_bookings.id AND l.field_name='booking'
  JOIN records d ON d.company_id=l.company_id AND d.id=l.record_id AND d.module='demands' AND d.status='approved'`;

const projectReceipts=`SELECT r.id,l.target_id demand_id,d.project_id,r.amount_minor,
  COALESCE(JSON_UNQUOTE(JSON_EXTRACT(r.data,'$.date')),DATE(r.created_at)) payment_date
  FROM project_demands d JOIN record_links l ON l.company_id=? AND l.target_id=d.id AND l.field_name='demand'
  JOIN records r ON r.company_id=l.company_id AND r.id=l.record_id AND r.module='receipts' AND r.status='approved'`;

const inPeriod=(date,value)=>`SUM(CASE WHEN ${date} THEN ${value} ELSE 0 END)`;

export async function dashboardDetails(company,enabled) {
  const projectsVisible=enabled.includes('projects');
  const bookingVisible=projectsVisible&&['towers','units','bookings'].every(module=>enabled.includes(module));
  const demandVisible=bookingVisible&&enabled.includes('demands')&&enabled.includes('receipts');
  const includeNotices=demandVisible&&enabled.includes('demand_notices');
  const parkingVisible=projectsVisible&&['parking','parking_allotments'].every(module=>enabled.includes(module));
  const [projects,sales,payments,dues,notices,parking,inventory,monthly]=await Promise.all([
    projectsVisible?query(`SELECT id,title FROM records WHERE company_id=? AND module='projects' AND status='active' ORDER BY title,id`,[company]):[],
    bookingVisible?query(`WITH project_bookings AS (${projectBookings})
      SELECT project_id,${inPeriod('booking_date=UTC_DATE()','1')} today_count,
        ${inPeriod("booking_date BETWEEN DATE_FORMAT(UTC_DATE(),'%Y-%m-01') AND UTC_DATE()",'1')} month_count,
        COUNT(*) total_count,${inPeriod("status='approved'",'1')} active_count,SUM(amount_minor) total_amount
      FROM project_bookings GROUP BY project_id`,[company]):[],
    demandVisible?query(`WITH project_bookings AS (${projectBookings}),project_demands AS (${projectDemands}),
      project_receipts AS (${projectReceipts})
      SELECT project_id,${inPeriod('payment_date=UTC_DATE()','amount_minor')} today_amount,
        ${inPeriod("payment_date BETWEEN DATE_FORMAT(UTC_DATE(),'%Y-%m-01') AND UTC_DATE()",'amount_minor')} month_amount,
        SUM(amount_minor) total_amount FROM project_receipts GROUP BY project_id`,[company,company,company]):[],
    demandVisible?query(`WITH project_bookings AS (${projectBookings}),project_demands AS (${projectDemands}),
      project_receipts AS (${projectReceipts}),
      balance AS (SELECT d.id,d.project_id,d.due,d.amount_minor-COALESCE(paid.received,0) outstanding
        FROM project_demands d LEFT JOIN (SELECT demand_id,SUM(amount_minor) received FROM project_receipts GROUP BY demand_id) paid ON paid.demand_id=d.id)
      SELECT project_id,COUNT(*) open_count,SUM(outstanding) total_outstanding,${inPeriod('due<=UTC_DATE()','outstanding')} due_now,
        ${[[1,7],[8,14],[15,21],[22,28]].map(([from,to],i)=>
    `${inPeriod(`DATEDIFF(due,UTC_DATE()) BETWEEN ${from} AND ${to}`,'outstanding')} due_${i+1}`).join(',')}
      FROM balance WHERE outstanding>0 GROUP BY project_id`,[company,company,company]):[],
    includeNotices?query(`WITH project_bookings AS (${projectBookings}),project_demands AS (${projectDemands})
      SELECT d.project_id,JSON_UNQUOTE(JSON_EXTRACT(n.data,'$.stage')) stage,n.status,COUNT(DISTINCT d.id) count
      FROM project_demands d JOIN record_links l ON l.company_id=? AND l.target_id=d.id AND l.field_name='demand'
      JOIN records n ON n.company_id=l.company_id AND n.id=l.record_id AND n.module='demand_notices'
        AND n.status IN ('draft','pending','approved') GROUP BY d.project_id,stage,n.status`,[company,company,company]):[],
    parkingVisible?query(`SELECT p.id,pl.target_id project_id,project.title project,p.title,JSON_UNQUOTE(JSON_EXTRACT(p.data,'$.capacity')) capacity,
        ${inPeriod("JSON_UNQUOTE(JSON_EXTRACT(a.data,'$.kind'))='Paid'",'1')} paid,
        ${inPeriod("JSON_UNQUOTE(JSON_EXTRACT(a.data,'$.kind'))='Free'",'1')} free,COUNT(a.id) issued
      FROM records p JOIN record_links pl ON pl.company_id=p.company_id AND pl.record_id=p.id AND pl.field_name='project'
      JOIN records project ON project.company_id=p.company_id AND project.id=pl.target_id
      LEFT JOIN record_links al ON al.company_id=p.company_id AND al.target_id=p.id AND al.field_name='parking'
      LEFT JOIN records a ON a.company_id=al.company_id AND a.id=al.record_id AND a.module='parking_allotments' AND a.status='approved'
      WHERE p.company_id=? AND p.module='parking' AND p.status='active'
      GROUP BY p.id,pl.target_id,project.title,p.title,capacity ORDER BY project.title,p.title`,[company]):[],
    bookingVisible?query(`SELECT tower_project.target_id project_id,COUNT(*) unit_count,COUNT(claim.booking_id) booked_count
      FROM records unit
      JOIN record_links unit_tower ON unit_tower.company_id=unit.company_id AND unit_tower.record_id=unit.id AND unit_tower.field_name='tower'
      JOIN record_links tower_project ON tower_project.company_id=unit.company_id AND tower_project.record_id=unit_tower.target_id AND tower_project.field_name='project'
      LEFT JOIN unit_claims claim ON claim.company_id=unit.company_id AND claim.unit_id=unit.id
      WHERE unit.company_id=? AND unit.module='units' AND unit.status='active' GROUP BY tower_project.target_id`,[company]):[],
    demandVisible?query(`WITH project_bookings AS (${projectBookings}),project_demands AS (${projectDemands}),
      project_receipts AS (${projectReceipts})
      SELECT project_id,DATE_FORMAT(payment_date,'%Y-%m') month,SUM(amount_minor) amount
      FROM project_receipts
      WHERE payment_date BETWEEN DATE_FORMAT(DATE_SUB(UTC_DATE(),INTERVAL 5 MONTH),'%Y-%m-01') AND UTC_DATE()
      GROUP BY project_id,month ORDER BY month`,[company,company,company]):[]
  ]);
  return {projects,sales,payments,dues,notices,parking,inventory,monthly,bookingVisible,demandVisible,parkingVisible};
}
