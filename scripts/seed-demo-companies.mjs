import { query, tx, db } from '../lib/db.js';
import { passwordHash } from '../lib/security.js';
import { moduleKeys } from '../lib/catalog.js';

// Extra demo companies (idempotent by slug/email). Run: npm run db:seed-demo
// Demo password for all seeded users (demo deployments only):
const PW = process.env.DUMMY_PASSWORD || 'EstateDemo2026';

const COMPANIES = [
  {
    slug: 'skyline-developers', name: 'Skyline Developers', code: 'SKY', group_name: 'Skyline Group',
    address1: 'Tower B, Sector 62', address2: 'Knowledge Park III', city: 'Noida', state: 'Uttar Pradesh',
    country: 'India', pin_code: '201309', phone: '01204567890', email: 'info@skyline-demo.test', website: 'www.skyline-demo.test',
    branchCity: 'Noida',
    users: [
      { key: 'admin', name: 'Skyline Admin', email: 'skyadmin@example.test', system: 'Admin', base: 'admin' },
      { key: 'maker', name: 'Skyline Maker', email: 'skymaker@example.test', system: 'Maker', base: 'maker' },
      { key: 'checker', name: 'Skyline Checker', email: 'skychecker@example.test', system: 'Checker', base: 'checker' },
      { key: 'viewer', name: 'Skyline Viewer', email: 'skyviewer@example.test', system: 'Viewer', base: 'viewer' },
      { key: 'sales', name: 'Skyline Sales', email: 'skysales@example.test', custom: 'Sales Executive', base: 'maker' },
    ],
    customRoles: [
      { name: 'Sales Executive', description: 'Customer and lead handling', permissions: [['leads', 'read'], ['leads', 'write'], ['customers', 'read'], ['customers', 'write'], ['followups', 'read'], ['followups', 'write']] },
    ],
    projects: [
      { title: 'Skyline Heights', location: 'Sector 62, Noida', rera: 'UPRERA/SKY/2026/001', tower: 'Tower A', floors: '14', units: [['A-101', '1', 1250, '2 BHK', 850000000], ['A-102', '1', 1450, '3 BHK', 980000000], ['B-201', '2', 1650, '3 BHK', 1120000000]] },
      { title: 'Skyline Enclave', location: 'Sector 76, Noida', rera: 'UPRERA/SKY/2026/002', tower: 'Tower C', floors: '10', units: [['C-301', '3', 1100, '2 BHK', 720000000], ['C-302', '3', 1300, '2 BHK', 790000000]] },
    ],
    customers: [['Aarav Mehta', '9811000001', 'aarav.mehta@skyline-demo.test'], ['Priya Sharma', '9811000002', 'priya.sharma@skyline-demo.test']],
    leads: [['Rohan Gupta', '9811000011', 'rohan.gupta@skyline-demo.test', 'Website', 'Qualified']],
    booking: { date: '2026-12-05', registration: 'REG/SKY/001', form: 'F-1001', amount: 10000000, demandAmount: 5000000, receiptAmount: 2000000 },
  },
  {
    slug: 'greenvalley-housing', name: 'GreenValley Housing', code: 'GVH', group_name: 'GreenValley Group',
    address1: 'MG Road, Sector 29', address2: '', city: 'Gurugram', state: 'Haryana',
    country: 'India', pin_code: '122001', phone: '01241234567', email: 'info@greenvalley-demo.test', website: 'www.greenvalley-demo.test',
    branchCity: 'Gurugram',
    users: [
      { key: 'admin', name: 'GreenValley Admin', email: 'greenadmin@example.test', system: 'Admin', base: 'admin' },
      { key: 'maker', name: 'GreenValley Maker', email: 'greenmaker@example.test', system: 'Maker', base: 'maker' },
      { key: 'checker', name: 'GreenValley Checker', email: 'greenchecker@example.test', system: 'Checker', base: 'checker' },
      { key: 'viewer', name: 'GreenValley Viewer', email: 'greenviewer@example.test', system: 'Viewer', base: 'viewer' },
      { key: 'site', name: 'GreenValley Site Manager', email: 'greensite@example.test', custom: 'Site Manager', base: 'maker' },
    ],
    customRoles: [
      { name: 'Site Manager', description: 'Project, tower and unit upkeep', permissions: [['projects', 'read'], ['projects', 'write'], ['towers', 'read'], ['towers', 'write'], ['units', 'read'], ['units', 'write'], ['units', 'submit']] },
    ],
    projects: [
      { title: 'GreenValley Residency', location: 'Sector 29, Gurugram', rera: 'HARERA/GVH/2026/001', tower: 'Tower A', floors: '12', units: [['A-401', '4', 1350, '3 BHK', 920000000], ['A-402', '4', 1150, '2 BHK', 780000000], ['A-501', '5', 1550, '3 BHK', 1050000000]] },
      { title: 'GreenValley Floors', location: 'Sector 43, Gurugram', rera: 'HARERA/GVH/2026/002', tower: 'Tower B', floors: '8', units: [['B-101', '1', 1050, '2 BHK', 690000000], ['B-102', '1', 1250, '2 BHK', 760000000]] },
    ],
    customers: [['Kavita Singh', '9812000001', 'kavita.singh@greenvalley-demo.test'], ['Arjun Malhotra', '9812000002', 'arjun.malhotra@greenvalley-demo.test']],
    leads: [['Nikhil Verma', '9812000011', 'nikhil.verma@greenvalley-demo.test', 'Walk-in', 'Site visit']],
    booking: { date: '2026-12-06', registration: 'REG/GVH/001', form: 'F-2001', amount: 12000000, demandAmount: 6000000, receiptAmount: 2500000 },
  },
  {
    slug: 'metrostay-properties', name: 'MetroStay Properties', code: 'MSP', group_name: 'MetroStay Group',
    address1: 'Baner Road, Baner', address2: '', city: 'Pune', state: 'Maharashtra',
    country: 'India', pin_code: '411045', phone: '02012345678', email: 'info@metrostay-demo.test', website: 'www.metrostay-demo.test',
    branchCity: 'Pune',
    users: [
      { key: 'admin', name: 'MetroStay Admin', email: 'metroadmin@example.test', system: 'Admin', base: 'admin' },
      { key: 'maker', name: 'MetroStay Maker', email: 'metromaker@example.test', system: 'Maker', base: 'maker' },
      { key: 'viewer', name: 'MetroStay Viewer', email: 'metroviewer@example.test', system: 'Viewer', base: 'viewer' },
      { key: 'support', name: 'MetroStay Support', email: 'metrosupport@example.test', custom: 'Support Executive', base: 'maker' },
    ],
    customRoles: [
      { name: 'Support Executive', description: 'Customer support and tickets', permissions: [['tickets', 'read'], ['tickets', 'write'], ['customers', 'read'], ['followups', 'read'], ['followups', 'write']] },
    ],
    projects: [
      { title: 'MetroStay Suites', location: 'Baner, Pune', rera: 'P51700000001', tower: 'Tower A', floors: '9', units: [['A-201', '2', 950, '1 BHK', 540000000], ['A-202', '2', 1200, '2 BHK', 680000000]] },
      { title: 'MetroStay Residency', location: 'Wakad, Pune', rera: 'P51700000002', tower: 'Tower B', floors: '16', units: [['B-701', '7', 1400, '3 BHK', 990000000], ['B-702', '7', 1150, '2 BHK', 810000000]] },
    ],
    customers: [['Sneha Kulkarni', '9813000001', 'sneha.kulkarni@metrostay-demo.test'], ['Vikram Patil', '9813000002', 'vikram.patil@metrostay-demo.test']],
    leads: [['Ananya Desai', '9813000011', 'ananya.desai@metrostay-demo.test', 'Reference', 'Negotiation']],
    booking: { date: '2026-12-04', registration: 'REG/MSP/001', form: 'F-3001', amount: 9000000, demandAmount: 4500000, receiptAmount: 1500000 },
  },
];

const systemRoles = Object.fromEntries((await query('SELECT id,name FROM roles WHERE company_id IS NULL')).map(r => [r.name.toLowerCase(), r.id]));
const hash = passwordHash(PW);

async function add(conn, companyId, makerId, module, title, data, amount = 0, status = 'active') {
  const r = await query('INSERT INTO records(company_id,module,title,data,amount_minor,maker_id,status) VALUES (?,?,?,?,?,?,?)', [companyId, module, title, JSON.stringify(data), amount, makerId, status], conn);
  for (const [k, v] of Object.entries(data)) if (typeof v === 'number') await query('INSERT INTO record_links VALUES (?,?,?,?)', [companyId, r.insertId, k, v], conn);
  return r.insertId;
}

for (const def of COMPANIES) {
  const summary = await tx(async c => {
    let [co] = await query('SELECT id FROM companies WHERE slug=?', [def.slug], c);
    let created = false;
    if (!co) {
      const r = await query('INSERT INTO companies(name,slug,code,group_name,address1,address2,city,state,country,pin_code,phone,email,website,active) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,1)',
        [def.name, def.slug, def.code, def.group_name, def.address1, def.address2 || null, def.city, def.state, def.country, def.pin_code, def.phone, def.email, def.website], c);
      co = { id: r.insertId };
      created = true;
      for (const key of moduleKeys) await query('INSERT INTO entitlements VALUES (?,?,1)', [co.id, key], c);
    }
    const customRoleIds = {};
    for (const role of def.customRoles) {
      let [existing] = await query('SELECT id FROM roles WHERE company_id=? AND name=?', [co.id, role.name], c);
      if (!existing) {
        const r = await query('INSERT INTO roles(company_id,name,description,is_system,active) VALUES (?,?,?,0,1)', [co.id, role.name, role.description], c);
        existing = { id: r.insertId };
        for (const [m, a] of role.permissions) await query('INSERT IGNORE INTO role_permissions VALUES (?,?,?)', [existing.id, m, a], c);
      }
      customRoleIds[role.name] = existing.id;
    }
    const userIds = {};
    for (const u of def.users) {
      let [ex] = await query('SELECT id FROM users WHERE email=?', [u.email], c);
      const uid = ex?.id ?? (await query('INSERT INTO users(email,name,password_hash) VALUES (?,?,?)', [u.email, u.name, hash], c)).insertId;
      userIds[u.key] = uid;
      const roleId = u.custom ? customRoleIds[u.custom] : systemRoles[u.system.toLowerCase()];
      await query('INSERT INTO memberships(company_id,user_id,role,role_id,active) VALUES (?,?,?,?,1) ON DUPLICATE KEY UPDATE role=VALUES(role),role_id=VALUES(role_id),active=1', [co.id, uid, u.base, roleId], c);
    }
    if (created) {
      const maker = userIds.maker;
      const branchId = await add(c, co.id, maker, 'branches', 'Head Office', { code: 'HO', city: def.branchCity });
      const unitIds = [];
      for (const p of def.projects) {
        const pid = await add(c, co.id, maker, 'projects', p.title, { branch: branchId, location: p.location, rera: p.rera });
        const tid = await add(c, co.id, maker, 'towers', p.tower, { project: pid, floors: p.floors });
        for (const [title, floor, area, unitType, amount] of p.units)
          unitIds.push(await add(c, co.id, maker, 'units', title, { tower: tid, floor: String(floor), area: String(area), unitType }, amount));
      }
      const customerIds = [];
      for (const [name, phone, email] of def.customers)
        customerIds.push(await add(c, co.id, maker, 'customers', name, { phone, email, address: def.city }));
      for (const [name, phone, email, source, stage] of def.leads)
        await add(c, co.id, maker, 'leads', name, { phone, email, source, stage, notes: 'Interested in site visit' });
      const bookingId = await add(c, co.id, maker, 'bookings', def.customers[0][0], { customer: customerIds[0], unit: unitIds[0], date: def.booking.date, registration: def.booking.registration, form: def.booking.form }, def.booking.amount, 'approved');
      const demandId = await add(c, co.id, maker, 'demands', 'Payment demand 1', { booking: bookingId, due: def.booking.date }, def.booking.demandAmount, 'approved');
      await add(c, co.id, maker, 'receipts', `Receipt ${def.code}-001`, { demand: demandId, mode: 'NEFT', reference: `${def.code}REF1`, date: def.booking.date }, def.booking.receiptAmount, 'approved');
      await query('INSERT IGNORE INTO unit_claims VALUES (?,?,?)', [co.id, unitIds[0], bookingId], c);
    }
    return { companyId: co.id, created, users: Object.keys(userIds).length };
  });
  console.log(`${summary.created ? 'created' : 'exists '} ${def.slug} companyId=${summary.companyId} users=${summary.users}`);
}

await db().end();
process.exit(0);
