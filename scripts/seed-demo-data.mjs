import { query, tx, db } from '../lib/db.js';

// Rich demo dataset for the single demo company (Demo Realty), idempotent by module+title.
// Run: npm run db:seed-data
const [company] = await query("SELECT id FROM companies WHERE slug='demo-realty'");
if (!company) throw new Error('Demo Realty company not found; run npm run db:seed first');
const [maker] = await query("SELECT id FROM users WHERE email='maker@example.test'");
if (!maker) throw new Error('Maker demo user not found; run npm run db:seed first');

let added = 0;
await tx(async c => {
  const exists = async (module, title) => (await query('SELECT id FROM records WHERE company_id=? AND module=? AND title=? LIMIT 1', [company.id, module, title], c))[0]?.id;
  const add = async (module, title, data = {}, amount = 0, status = 'active') => {
    const existing = await exists(module, title);
    if (existing) return existing;
    const r = await query('INSERT INTO records(company_id,module,title,data,amount_minor,maker_id,status) VALUES (?,?,?,?,?,?,?)',
      [company.id, module, title, JSON.stringify(data), amount, maker.id, status], c);
    for (const [k, v] of Object.entries(data)) if (typeof v === 'number') await query('INSERT INTO record_links VALUES (?,?,?,?)', [company.id, r.insertId, k, v], c);
    added++;
    return r.insertId;
  };

  const headOffice = (await query("SELECT id FROM records WHERE company_id=? AND module='branches' AND title='Head office' LIMIT 1", [company.id], c))[0]?.id;
  const blrBranch = await add('branches', 'Bengaluru Branch', { code: 'BLR', city: 'Bengaluru' });
  const puneBranch = await add('branches', 'Pune Branch', { code: 'PNQ', city: 'Pune' });
  await add('departments', 'Sales Department', { branch: headOffice, description: 'Bookings and site sales' });
  await add('departments', 'Finance Department', { branch: headOffice, description: 'Demands, receipts and collections' });

  const lakeview = await add('projects', 'Lakeview Residency', { branch: puneBranch, location: 'Hinjewadi, Pune', rera: 'P52100001234' });
  const palmGrove = await add('projects', 'Palm Grove Heights', { branch: headOffice, location: 'Sector 62, Noida', rera: 'UPRERA/PAL/2026/003' });
  const lvTowerA = await add('towers', 'Lakeview Tower A', { project: lakeview, floors: '12' });
  const lvTowerB = await add('towers', 'Lakeview Tower B', { project: lakeview, floors: '10' });
  const palmTowerA = await add('towers', 'Palm Tower A', { project: palmGrove, floors: '9' });

  const unitLvA101 = await add('units', 'LV-A101', { tower: lvTowerA, floor: '1', area: '1150', unitType: '2 BHK' }, 720000000);
  await add('units', 'LV-A102', { tower: lvTowerA, floor: '1', area: '1450', unitType: '3 BHK' }, 910000000);
  const unitLvB201 = await add('units', 'LV-B201', { tower: lvTowerB, floor: '2', area: '1650', unitType: '3 BHK' }, 1040000000);
  const unitPg101 = await add('units', 'PG-101', { tower: palmTowerA, floor: '1', area: '1050', unitType: '2 BHK' }, 660000000);
  const unitPg102 = await add('units', 'PG-102', { tower: palmTowerA, floor: '1', area: '1350', unitType: '3 BHK' }, 840000000);
  await add('units', 'PG-201', { tower: palmTowerA, floor: '2', area: '1550', unitType: '3 BHK' }, 990000000);

  const customerDefs = [
    ['Aarav Mehta', '9811000001', 'aarav.mehta@demo.test', 'Noida'],
    ['Priya Sharma', '9811000002', 'priya.sharma@demo.test', 'Delhi'],
    ['Rohan Gupta', '9811000003', 'rohan.gupta@demo.test', 'Gurugram'],
    ['Kavita Singh', '9811000004', 'kavita.singh@demo.test', 'Lucknow'],
    ['Arjun Malhotra', '9811000005', 'arjun.malhotra@demo.test', 'Jaipur'],
    ['Sneha Kulkarni', '9811000006', 'sneha.kulkarni@demo.test', 'Pune'],
    ['Meera Joshi', '9811000007', 'meera.joshi@demo.test', 'Mumbai'],
  ];
  const customers = {};
  for (const [name, phone, email, city] of customerDefs)
    customers[name] = await add('customers', name, { phone, email, address: city });

  const broker1 = await add('partners', 'Apex Property Consultants', { phone: '9812000001', email: 'sales@apex-demo.test', city: 'Noida' });
  await add('partners', 'Metro Homes Realty', { phone: '9812000002', email: 'hello@metrohomes-demo.test', city: 'Pune' });
  await add('partners', 'Prime Estates', { phone: '9812000003', email: 'team@prime-demo.test', city: 'Gurugram' });

  await add('leads', 'Nikhil Verma', { phone: '9813000001', email: 'nikhil.verma@demo.test', source: 'Website', stage: 'Qualified' });
  await add('leads', 'Ananya Desai', { phone: '9813000002', email: 'ananya.desai@demo.test', source: 'Reference', stage: 'Negotiation' });
  await add('leads', 'Vikram Patil', { phone: '9813000003', email: 'vikram.patil@demo.test', source: 'Walk-in', stage: 'Site visit' });
  await add('leads', 'Meera Joshi', { phone: '9813000004', email: 'meera.joshi@demo.test', source: 'Website', stage: 'New' });

  await add('followups', 'Follow-up – Aarav Mehta', { customer: customers['Aarav Mehta'], notes: 'Interested in 2 BHK at Lakeview, price shared', date: '2026-12-10' });
  await add('followups', 'Follow-up – Priya Sharma', { customer: customers['Priya Sharma'], notes: 'Loan eligibility confirmed, deciding this week', date: '2026-12-11' });
  await add('followups', 'Follow-up – Rohan Gupta', { customer: customers['Rohan Gupta'], notes: 'Requested payment plan breakup', date: '2026-12-12' });

  await add('visits', 'Site visit – Kavita Singh', { customer: customers['Kavita Singh'], project: lakeview, date: '2026-12-08', notes: 'Visited Lakeview Tower A model flat' });
  await add('visits', 'Site visit – Arjun Malhotra', { customer: customers['Arjun Malhotra'], project: palmGrove, date: '2026-12-09', notes: 'Visited Palm Grove Heights site office' });

  await add('quotes', 'Quotation – Sneha Kulkarni', { customer: customers['Sneha Kulkarni'], unit: unitPg102 }, 840000000, 'approved');
  await add('holds', 'Hold – Meera Joshi', { customer: customers['Meera Joshi'], unit: unitPg102, date: '2026-12-05' }, 0, 'submitted');

  const bookings = [
    { customer: 'Aarav Mehta', unit: unitLvA101, amount: 720000000, date: '2026-10-12', registration: 'REG/DEMO/101', form: 'F-2001', demand: 180000000, receipt: 100000000, receiptDate: '2026-11-20', ref: 'DEMOREF101' },
    { customer: 'Priya Sharma', unit: unitPg101, amount: 660000000, date: '2026-11-05', registration: 'REG/DEMO/102', form: 'F-2002', demand: 165000000, receipt: 80000000, receiptDate: '2026-11-28', ref: 'DEMOREF102' },
    { customer: 'Rohan Gupta', unit: unitLvB201, amount: 1040000000, date: '2026-12-01', registration: 'REG/DEMO/103', form: 'F-2003', demand: 260000000, receipt: 50000000, receiptDate: '2026-12-06', ref: 'DEMOREF103' },
  ];
  for (const b of bookings) {
    const bookingId = await add('bookings', b.customer, { customer: customers[b.customer], unit: b.unit, broker: broker1, date: b.date, registration: b.registration, form: b.form }, b.amount, 'approved');
    await query('INSERT IGNORE INTO unit_claims VALUES (?,?,?)', [company.id, b.unit, bookingId], c);
    await add('installments', `Installment 1 – ${b.customer}`, { booking: bookingId, due: '2027-01-15' }, Math.round(b.amount * 0.2), 'approved');
    await add('installments', `Installment 2 – ${b.customer}`, { booking: bookingId, due: '2027-04-15' }, Math.round(b.amount * 0.2), 'active');
    const demandId = await add('demands', `Payment demand – ${b.customer}`, { booking: bookingId, due: b.date }, b.demand, 'approved');
    await add('receipts', `Receipt ${b.registration.replace('REG/', '')}`, { demand: demandId, mode: 'NEFT', reference: b.ref, date: b.receiptDate }, b.receipt, 'approved');
    const agreementId = await add('agreements', `Agreement – ${b.customer}`, { booking: bookingId, customer: customers[b.customer] }, b.amount, 'approved');
    b.bookingId = bookingId;
    b.agreementId = agreementId;
  }
  await add('handovers', 'Handover – Aarav Mehta', { booking: bookings[0].bookingId, agreement: bookings[0].agreementId, date: '2026-12-07', reference: 'SIGN/DEMO/001' }, bookings[0].amount, 'approved');
  await add('handovers', 'Handover – Priya Sharma', { booking: bookings[1].bookingId, agreement: bookings[1].agreementId, date: '2026-12-08', reference: 'SIGN/DEMO/002' }, bookings[1].amount, 'approved');

  const warehouse = await add('warehouses', 'Main Warehouse', { city: 'Noida' });
  const vendor1 = await add('vendors', 'BuildRight Supplies', { phone: '9814000001', email: 'orders@buildright-demo.test', city: 'Delhi' });
  const vendor2 = await add('vendors', 'SteelCore Traders', { phone: '9814000002', email: 'sales@steelcore-demo.test', city: 'Mumbai' });
  await add('orders', 'Purchase order – SteelCore Traders', { vendor: vendor2, date: '2026-11-15' }, 250000000, 'approved');
  await add('stock', 'Stock receipt – Cement bags', { warehouse, sku: 'CEMENT-50', quantity: '500', direction: 'Receipt', date: '2026-11-18', notes: '500 bags received' }, 0, 'approved');
  await add('stock', 'Stock issue – Lakeview site', { warehouse, sku: 'CEMENT-50', quantity: '120', direction: 'Issue', date: '2026-11-25', notes: 'Material issued to site' }, 0, 'approved');
  await add('stock', 'Stock receipt – Steel TMT 12mm', { warehouse, sku: 'STEEL-TMT-12', quantity: '250', direction: 'Receipt', date: '2026-11-19', notes: '250 bars received' }, 0, 'approved');
  await add('stock', 'Stock issue – SteelCore material', { warehouse, sku: 'STEEL-TMT-12', quantity: '60', direction: 'Issue', date: '2026-11-26', notes: 'Issued to Lakeview site' }, 0, 'approved');
  await add('stock', 'Stock receipt – River sand', { warehouse, sku: 'SAND-CFT', quantity: '800', direction: 'Receipt', date: '2026-11-20', notes: '800 units received' }, 0, 'approved');
  await add('stock', 'Stock receipt – Red bricks', { warehouse, sku: 'BRICK-RED', quantity: '2000', direction: 'Receipt', date: '2026-11-21', notes: '2000 bricks received' }, 0, 'approved');
  await add('stock', 'Stock issue – Red bricks', { warehouse, sku: 'BRICK-RED', quantity: '450', direction: 'Issue', date: '2026-11-27', notes: 'Issued to Palm Grove site' }, 0, 'approved');

  await add('employees', 'Rahul Verma – Sales Executive', { email: 'rahul.verma@demo.test', phone: '9815000001', department: 'Sales' });
  await add('employees', 'Neha Kapoor – Accountant', { email: 'neha.kapoor@demo.test', phone: '9815000002', department: 'Finance' });
  await add('tasks', 'Call pending leads', { notes: 'Follow up all Qualified leads', date: '2026-12-15' });
  await add('tasks', 'Prepare demand run for December', { notes: 'Raise demands for approved bookings', date: '2026-12-16' });
  await add('tickets', 'Customer query – possession date', { customer: customers['Priya Sharma'], status: 'Open', notes: 'Customer asked for expected possession timeline' });
  await add('documents', 'Sample agreement draft', { notes: 'Demo agreement document' });

  // Masters for legacy/setup lists
  await add('project_types', 'Residential', {});
  await add('project_types', 'Commercial', {});
  await add('area_types', '2 BHK', {});
  await add('area_types', '3 BHK', {});
  await add('currencies', 'INR – Indian Rupee', {});
  await add('professions', 'Salaried', {});
  await add('professions', 'Self Employed', {});
  await add('countries', 'India', {});
  await add('loan_banks', 'HDFC Bank', {});
  await add('loan_banks', 'State Bank of India', {});
  await add('company_banks', 'Company Bank – Main', {});
  await add('customer_banks', 'Customer Bank – HDFC', {});
  await add('tax_masters', 'GST – Under construction', {});
  await add('letter_heads', 'Demand Letter Head', {});
  await add('doc_types', 'Agreement Copy', {});
  await add('doc_types', 'PAN Copy', {});
  await add('project_stages', 'Lakeview Tower A – Structure', { project: lakeview });
  await add('booking_amounts', 'Booking amount – 10 percent', {});
  await add('other_charges', 'Club House Charges', {}, 25000000);
  await add('plc_charges', 'PLC Charges – Park facing', {}, 15000000);
  await add('interest_schedules', 'Delayed payment interest – 12%', {});
  await add('grace_periods', 'Grace period – 15 days', {}, 15);
  await add('locations', 'Noida – Sector 62', {});
  await add('locations', 'Pune – Hinjewadi', {});
  await add('teams', 'Sales Team North', {});
  await add('registration_series', 'Registration Series A', {});
  await add('receipt_series', 'Receipt Series 2026', {});
});

console.log(`Demo Realty data ready. New records added: ${added}`);
await db().end();
process.exit(0);
