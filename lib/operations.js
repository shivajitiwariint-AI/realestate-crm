import {validate} from './catalog.js';
import {json, query} from './db.js';
import {access, approvedSum, audit, changeStatus, createRecord, fail, links, q1, related, row, saveLinks} from './records.js';

const today=()=>new Date().toISOString().slice(0,10);

function requireApproved(record, label) {
  if (record.status!=='approved') fail(label+' must be approved',409);
}

export const activeHoldSql=`h.module='holds' AND h.status='approved'
  AND JSON_UNQUOTE(JSON_EXTRACT(h.data,'$.until'))>=UTC_DATE()`;

async function availability(session,unit,conn,holdId) {
  const target=await row(session,'units',unit,conn,true);
  if (target.status!=='active') fail('Unit is not available',409);
  if (await q1('SELECT unit_id FROM unit_claims WHERE company_id=? AND unit_id=?',[session.company_id,unit],conn)) {
    fail('Unit already booked',409);
  }
  const hold=await q1(`SELECT h.id,h.data FROM record_links l JOIN records h
    ON h.company_id=l.company_id AND h.id=l.record_id
    WHERE l.company_id=? AND l.field_name='unit' AND l.target_id=? AND ${activeHoldSql}`,
    [session.company_id,unit],conn);
  if (hold&&hold.id!==holdId) fail('Unit has an active hold',409);
  if (!hold&&holdId) fail('Unit hold is expired, released, or on another unit',409);
  return hold;
}

async function approveBooking(session,record,conn) {
  const {unit,hold,quote,customer}=record.data;
  const activeHold=await availability(session,unit,conn,hold);
  const buyer=await row(session,'customers',customer,conn);
  const lead=activeHold?json(activeHold.data).lead:buyer.data.lead;
  if (activeHold&&buyer.data.lead!==lead) fail('Convert the lead on the hold to the booking customer',409);
  if (quote) {
    const quotation=await row(session,'quotes',quote,conn);
    requireApproved(quotation,'Quotation');
    if (quotation.data.unit!==unit||quotation.data.lead!==lead||quotation.amount_minor!==record.amount_minor||
        (quotation.data.valid&&quotation.data.valid<today())) {
      fail('Quotation must match the customer, unit and amount and still be valid',409);
    }
  }
  await query('INSERT INTO unit_claims(company_id,unit_id,booking_id) VALUES (?,?,?)',
    [session.company_id,unit,record.id],conn);
  if (activeHold) await changeStatus(session,{id:hold,module:'holds',status:'approved'},'consumed','consume',record.id,conn);
}

async function approveTransfer(session,record,booking,conn) {
  const claim=await q1('SELECT unit_id FROM unit_claims WHERE company_id=? AND booking_id=? FOR UPDATE',
    [session.company_id,booking.id],conn);
  if (!claim||claim.unit_id!==booking.data.unit) fail('Booking does not have the expected unit claim',409);
  const destination=record.data.unit;
  await availability(session,destination,conn);
  const allocations=await related(session,'parking_allotments','booking',booking.id,['approved'],conn);
  if (allocations.length) {
    const from=await row(session,'units',claim.unit_id,conn);
    const to=await row(session,'units',destination,conn);
    const fromTower=await row(session,'towers',from.data.tower,conn);
    const toTower=await row(session,'towers',to.data.tower,conn);
    if (fromTower.data.project!==toTower.data.project) fail('Release allocated parking before transferring to another project',409);
  }
  const data={...booking.data,unit:destination};
  delete data.hold;
  await query('UPDATE unit_claims SET unit_id=? WHERE company_id=? AND booking_id=?',
    [destination,session.company_id,booking.id],conn);
  await query('UPDATE records SET data=?,version=version+1 WHERE company_id=? AND id=?',
    [JSON.stringify(data),session.company_id,booking.id],conn);
  await saveLinks(session,booking.id,'bookings',data,conn);
  await audit(conn,session,'transfer','bookings',booking.id,{from:claim.unit_id,to:destination,source:record.id});
}

async function approveStock(session,record,conn) {
  const {warehouse,destination,sku,quantity,direction,order}=validate('stock',record).data;
  if (order) requireApproved(await row(session,'orders',order,conn),'Purchase order');
  if (direction==='Receipt') return;
  const balance=await q1(`SELECT COALESCE(SUM(CASE
    WHEN l.field_name='destination' OR JSON_UNQUOTE(JSON_EXTRACT(r.data,'$.direction'))='Receipt'
      THEN CAST(JSON_UNQUOTE(JSON_EXTRACT(r.data,'$.quantity')) AS DECIMAL(16,4))
    ELSE -CAST(JSON_UNQUOTE(JSON_EXTRACT(r.data,'$.quantity')) AS DECIMAL(16,4)) END),0)>=CAST(? AS DECIMAL(16,4)) enough
    FROM record_links l JOIN records r ON r.company_id=l.company_id AND r.id=l.record_id
    WHERE l.company_id=? AND l.target_id=? AND l.field_name IN ('warehouse','destination')
      AND r.module='stock' AND r.status='approved' AND JSON_UNQUOTE(JSON_EXTRACT(r.data,'$.sku'))=?`,
    [quantity,session.company_id,warehouse,sku],conn);
  if (!balance.enough) fail('Insufficient stock in the source warehouse',409);
  if (destination) await row(session,'warehouses',destination,conn,true);
}

async function approveDemand(session,record,booking,conn) {
  const {installment,due}=record.data;
  const amount=BigInt(record.amount_minor);
  if (installment) {
    const plan=await row(session,'installments',installment,conn);
    requireApproved(plan,'Installment');
    if (plan.data.booking!==booking.id||plan.data.due!==due||BigInt(plan.amount_minor)!==amount) {
      fail('Demand must match the booking, due date and amount of the installment',409);
    }
    if ((await related(session,'demands','installment',installment,['approved'],conn)).length) {
      fail('Installment already has an approved demand',409);
    }
  }
  if (await approvedSum(session,'demands','booking',booking.id,conn)+amount>BigInt(booking.amount_minor)) {
    fail('Demand exceeds booking value',409);
  }
}

async function approveHandover(session,record,booking,conn) {
  const agreement=await row(session,'agreements',record.data.agreement,conn);
  requireApproved(agreement,'Agreement');
  if (agreement.data.booking!==booking.id) fail('Agreement belongs to a different booking',409);
  const demands=await related(session,'demands','booking',booking.id,['approved'],conn);
  let paid=0n;
  // Lock demands before reading receipts so a parallel reversal cannot change eligibility.
  for (const demand of demands.sort((a,b)=>a.id-b.id)) {
    await row(session,'demands',demand.id,conn,true);
    paid+=await approvedSum(session,'receipts','demand',demand.id,conn);
  }
  if (paid!==BigInt(booking.amount_minor)) fail('Booking balance must be paid in full before handover',409);
  await changeStatus(session,booking,'handed_over','handover',record.id,conn);
}

export async function approve(session,record,conn) {
  const data=record.data;
  const module=record.module;
  await links(session,module,data,conn);
  if (module==='holds') {
    if (data.until<today()) fail('Hold has already expired',409);
    await availability(session,data.unit,conn);
  }
  if (module==='bookings') await approveBooking(session,record,conn);
  if (module==='orders'&&data.requisition) requireApproved(await row(session,'requisitions',data.requisition,conn),'Purchase requisition');
  if (module==='stock') await approveStock(session,record,conn);
  if (data.booking) {
    const booking=await row(session,'bookings',data.booking,conn,true);
    requireApproved(booking,'Booking');
    if (module==='transfers') await approveTransfer(session,record,booking,conn);
    if (module==='cancellations') {
      if ((await related(session,'demands','booking',booking.id,['approved'],conn)).length) {
        fail('Reverse active receipts and void all approved demands before cancelling',409);
      }
      if ((await related(session,'commissions','booking',booking.id,['approved'],conn)).length) {
        fail('Resolve the approved commission before cancelling',409);
      }
      await query('DELETE FROM unit_claims WHERE company_id=? AND booking_id=?',[session.company_id,booking.id],conn);
      for (const allocation of await related(session,'parking_allotments','booking',booking.id,['approved'],conn)) {
        const parking=await row(session,'parking_allotments',allocation.id,conn,true);
        await row(session,'parking',parking.data.parking,conn,true);
        await changeStatus(session,parking,'released','release_parking',record.id,conn);
      }
      await changeStatus(session,booking,'cancelled','cancel',record.id,conn);
    }
    if (module==='installments'&&await approvedSum(session,'installments','booking',booking.id,conn)+
        BigInt(record.amount_minor)>BigInt(booking.amount_minor)) fail('Installments exceed booking value',409);
    if (module==='demands') await approveDemand(session,record,booking,conn);
    if (module==='handovers') await approveHandover(session,record,booking,conn);
    if (module==='parking_allotments') {
      const parking=await row(session,'parking',data.parking,conn);
      const unit=await row(session,'units',booking.data.unit,conn);
      const tower=await row(session,'towers',unit.data.tower,conn);
      if (parking.data.project!==tower.data.project) fail('Select parking in the booking project',409);
      const allocated=await related(session,module,'parking',parking.id,['approved'],conn);
      if (allocated.length>=Number(parking.data.capacity)) fail('No parking spaces remain in this category',409);
      if ((await related(session,module,'booking',booking.id,['approved'],conn)).some(item=>allocated.some(space=>space.id===item.id))) {
        fail('Booking already has parking in this category',409);
      }
    }
  }
  if (module==='demand_notices') {
    requireApproved(await row(session,'demands',data.demand,conn),'Demand');
    if (data.date>today()) fail('Sent date cannot be in the future',409);
  }
  if (module==='parking_releases') {
    const allotment=await row(session,'parking_allotments',data.allotment,conn,true);
    requireApproved(allotment,'Parking allotment');
    await row(session,'parking',allotment.data.parking,conn,true);
    await changeStatus(session,allotment,'released','release_parking',record.id,conn);
  }
  if (module==='receipts'||module==='receipt_reversals'||module==='demand_voids') {
    const receipt=module==='receipt_reversals'?await row(session,'receipts',data.receipt,conn,true):null;
    await access(session,'demands','read',conn);
    await access(session,'bookings','read',conn);
    const demand=await row(session,'demands',receipt?.data.demand??data.demand,conn,true);
    requireApproved(demand,'Demand');
    const booking=await row(session,'bookings',demand.data.booking,conn,true);
    requireApproved(booking,'Booking');
    const paid=await approvedSum(session,'receipts','demand',demand.id,conn);
    if (module==='receipts') {
      if (paid+BigInt(record.amount_minor)>BigInt(demand.amount_minor)) fail('Receipt exceeds outstanding balance',409);
      const duplicate=await q1(`SELECT r.id FROM records r JOIN record_links l ON l.company_id=r.company_id AND l.record_id=r.id
        WHERE r.company_id=? AND r.module='receipts' AND r.status='approved' AND l.field_name='demand' AND l.target_id=?
          AND LOWER(JSON_UNQUOTE(JSON_EXTRACT(r.data,'$.mode')))=LOWER(?)
          AND LOWER(JSON_UNQUOTE(JSON_EXTRACT(r.data,'$.reference')))=LOWER(?)`,[session.company_id,demand.id,data.mode,data.reference],conn);
      if(duplicate) fail('This payment reference is already recorded for the demand',409);
    }
    if (module==='demand_voids') {
      if (paid!==0n) fail('Reverse all approved receipts before voiding this demand',409);
      await changeStatus(session,demand,'voided','void',record.id,conn);
    }
    if (receipt) {
      requireApproved(receipt,'Receipt');
      await changeStatus(session,receipt,'reversed','reverse',record.id,conn);
    }
  }
}

export async function convertLead(session,lead,conn) {
  const existing=await related(session,'customers','lead',lead.id,['active','archived'],conn);
  if (existing.length) return existing[0].id;
  if (lead.status!=='active') fail('Lead must be active',409);
  await access(session,'customers','write',conn);
  const customer=await createRecord(session,'customers',validate('customers',{
    title:lead.title,data:{lead:lead.id,phone:lead.data.phone,email:lead.data.email}
  }),conn);
  const data={...lead.data,stage:'Won'};
  await query('UPDATE records SET data=?,version=version+1 WHERE company_id=? AND id=?',
    [JSON.stringify(data),session.company_id,lead.id],conn);
  await audit(conn,session,'convert','leads',lead.id,{customer});
  return customer;
}

export async function generateDemand(session,installment,conn) {
  requireApproved(installment,'Installment');
  await access(session,'demands','write',conn);
  const existing=await related(session,'demands','installment',installment.id,['draft','pending','rejected','approved'],conn);
  if (existing.length) return existing[0].id;
  const booking=await row(session,'bookings',installment.data.booking,conn,true);
  requireApproved(booking,'Booking');
  return createRecord(session,'demands',{
    title:installment.title,amount:installment.amount_minor,
    data:{booking:booking.id,installment:installment.id,due:installment.data.due}
  },conn);
}
