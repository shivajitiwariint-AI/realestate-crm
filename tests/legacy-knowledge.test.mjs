import test from 'node:test';
import assert from 'node:assert/strict';
import {buildOptions, buildReportData, classifySelect, computeLegacy, findBookingLookup, legacyDraftValues, legacyFieldType,
  normalizeLegacyDate, validateLegacy} from '../lib/legacy-knowledge.js';

const field = (name, label, type = 'text', extra = {}) => ({name, label, type, max: '', ...extra});

test('smart dropdowns come from live records, except unit type', () => {
  assert.equal(classifySelect(field('ddlProject', 'Project:', 'select')), 'projects');
  assert.equal(classifySelect(field('ddlTower', 'Tower:', 'select')), 'towers');
  assert.equal(classifySelect(field('ddlUnitType', 'Unit Type:', 'select')), null);
  assert.equal(classifySelect(field('ddlunit', 'Unit:', 'select')), 'units');
  const opts = buildOptions(field('ddlProject', 'Project:', 'select'), {projects: [{id: 3, title: 'Emerald Heights'}]});
  assert.deepEqual(opts, [{v: '3', t: 'Emerald Heights'}]);
});

test('validation mirrors legacy mandatory and format checks', () => {
  const spec = {fields: [
    field('txtcode', '*Code:'),
    field('txtEmailid', 'E-Mail:'),
    field('TxtPin', 'Pin Code:'),
    field('txtPanno', 'PAN No.:'),
    field('txtCompanyName', 'Company Name (200 Ch):'),
  ]};
  assert.deepEqual(validateLegacy(spec, {txtcode: 'C1', txtCompanyName: 'Acme Realty'}), []);
  assert.ok(validateLegacy(spec, {txtCompanyName: 'Acme'}).includes('Code: is required'));
  assert.ok(validateLegacy(spec, {txtcode: 'C1', txtCompanyName: 'Acme', txtPanno: 'bad'}).some(e => e.startsWith('Invalid PAN')));
  assert.ok(validateLegacy(spec, {txtcode: 'C1', txtCompanyName: 'Acme', TxtPin: '123'}).some(e => e.startsWith('Invalid Pin')));
  assert.ok(validateLegacy(spec, {txtcode: 'C1', txtCompanyName: 'Acme', txtEmailid: 'nope'}).some(e => e.startsWith('Invalid E-Mail')));
  assert.equal(validateLegacy(spec, {txtcode: 'C1', txtCompanyName: 'Acme Realty'}).length, 0);
});

test('captured date and email controls enforce date validity and field limits', () => {
  const date=field('txtDueDate','Due Date:','text',{max:'10'});
  const email=field('txtContact','E-Mail address','text',{max:'20'});
  const spec={fields:[date,email,field('txtPassword','Password','password'),field('upload','Upload','file')]};
  assert.equal(legacyFieldType(date),'date');
  assert.equal(legacyFieldType(email),'email');
  assert.equal(normalizeLegacyDate('29/02/2024'),'2024-02-29');
  assert.equal(normalizeLegacyDate('29/02/2025'),'');
  assert.match(validateLegacy(spec,{txtDueDate:'29/02/2025'})[0],/Invalid Date/);
  assert.match(validateLegacy(spec,{txtContact:'long-name@example.test'})[0],/20 characters/);
  assert.deepEqual(legacyDraftValues(spec,{txtDueDate:'29/02/2024',txtPassword:'secret',upload:'file.xlsx',extra:'extra'}),{txtDueDate:'2024-02-29'});
  assert.deepEqual(computeLegacy({fields:[field('txtAmountDue','Amount Due'),field('txtPaidAmount','Paid Amount')]},{}),{});
});

test('calculations: basic amount, discount, interest, EMI, outstanding', () => {
  const bookingSpec = {fields: [
    field('txtpersqft', 'Per Sq. Ft. Rate:'), field('txtsqfeet', 'Area (Sq. Feet):'),
    field('txtCompDisPerc', 'Company Discount %:'), field('txtCompDiscount', 'Company Discount:'),
  ]};
  const calcs = computeLegacy(bookingSpec, {txtpersqft: '5000', txtsqfeet: '1200', txtCompDisPerc: '10', txtCompDiscount: '50000'});
  assert.equal(calcs['Basic Amount (Rate x Area)'], 6000000);
  assert.equal(calcs['Discount Amount'], 600000);
  assert.equal(calcs['Net Payable Amount'], 5350000);

  const interestSpec = {fields: [field('txtamountdue', 'Amount Due:'), field('txtintrate', 'Interest Rate %:'), field('txtdelaydays', 'Delay Days:')]};
  assert.equal(computeLegacy(interestSpec, {txtamountdue: '100000', txtintrate: '12', txtdelaydays: '365'})['Interest (Amount x Rate% x Days/365)'], 12000);

  const emiSpec = {fields: [field('txtloanamount', 'Loan Amount:'), field('txtrate', 'Rate %:'), field('txttenuremonths', 'Tenure (Months):')]};
  const emi = computeLegacy(emiSpec, {txtloanamount: '1200000', txtrate: '12', txttenuremonths: '12'})['EMI per Month'];
  assert.ok(emi > 100000 && emi < 110000, `EMI was ${emi}`);

  const outSpec = {fields: [field('txtdemandamount', 'Demand Amount:'), field('txtreceived', 'Received:')]};
  assert.equal(computeLegacy(outSpec, {txtdemandamount: '500000', txtreceived: '125000'})['Outstanding Balance'], 375000);
});

const lists = {
  projects: [{id: 1, title: 'Emerald'}, {id: 2, title: 'Sunrise'}],
  towers: [{id: 11, title: 'Tower A', data: {project: 1}}],
  units: [{id: 21, title: 'A-101', data: {tower: 11, unitType: '2BHK', area: '1200'}}],
  customers: [{id: 31, title: 'Demo Customer', data: {phone: '999'}}],
  partners: [{id: 41, title: 'Broker One', data: {}}],
  bookings: [{id: 51, title: 'Booking B1', status: 'approved', amount_minor: 1000000, data: {customer: 31, unit: 21, broker: 41, registration: 'REG1', date: '2026-01-01'}}],
  demands: [{id: 61, title: 'Demand D1', status: 'approved', amount_minor: 600000, data: {booking: 51, due: '2026-01-10'}}],
  receipts: [{id: 71, title: 'Receipt R1', status: 'approved', amount_minor: 250000, data: {demand: 61, mode: 'Cheque', reference: 'CHQ1', date: '2026-01-05'}}],
  installments: [],
  commissions: [],
};

test('booking lookup autofills from registration number', () => {
  const found = findBookingLookup({txtRegNo: 'REG1'}, lists);
  assert.equal(found.booking.id, 51);
  assert.equal(found.customer.title, 'Demo Customer');
  assert.equal(found.project.title, 'Emerald');
});

test('customer-wise balance aggregates billed, received and outstanding', () => {
  const report = buildReportData({path: 'CustomerWiseBalance.aspx', module: 'Customer Wise Balance', top: 'Reports', lists, filters: {today: '2026-01-20'}});
  assert.deepEqual(report.columns, ['Customer', 'Demands', 'Billed', 'Received', 'Outstanding']);
  assert.deepEqual(report.rows, [['Demo Customer', 1, 600000, 250000, 350000]]);
});

test('customer dues detail shows overdue days', () => {
  const report = buildReportData({path: 'CustomerDueByDateWithTax.aspx', module: 'Customer Due By Date', top: 'Reports', lists, filters: {today: '2026-01-20'}});
  assert.equal(report.rows.length, 1);
  assert.equal(report.rows[0][5], 350000);
  assert.equal(report.rows[0][6], 10);
});

test('collection-wise report groups by project', () => {
  const report = buildReportData({path: 'Combine_Collection_Report.aspx', module: 'Collection Report', top: 'Reports', lists, filters: {}});
  assert.equal(report.columns[0], 'Customer');
  assert.deepEqual(report.rows, [['Demo Customer', 1, 250000]]);
});

test('bank ledger carries a running balance', () => {
  const report = buildReportData({path: 'BankLeadger.aspx', module: 'Bank Ledger', top: 'Reports', lists, filters: {}});
  assert.equal(report.rows[0][4], 250000);
});

test('transfer report and tower availability compute from records', () => {
  const extended = {...lists, transfers: [{id: 81, status: 'approved', data: {booking: 51, unit: 21, reason: 'x'}}], holds: []};
  const transferReport = buildReportData({path: 'UnitShiftingProcess_Report.aspx', module: 'Unit Shift Report', lists: extended, filters: {}});
  assert.equal(transferReport.columns[4], 'To Unit');
  assert.equal(transferReport.rows[0][4], 'A-101');
  const availability = buildReportData({path: 'projectwisetower.aspx', module: 'Availability Sheet', lists: extended, filters: {}});
  assert.deepEqual(availability.rows, [['Tower A', 'Emerald', 1, 0, 1, 0]]);
});

test('collection reports apply geography and payment dates, and ignore reversed receipts', () => {
  const query={path:'Combine_Collection_Report.aspx',module:'Collection Report',lists};
  assert.equal(buildReportData({...query,filters:{projectId:2}}).rows.length,0);
  assert.equal(buildReportData({...query,filters:{from:'2026-01-06'}}).rows.length,0);
  assert.equal(buildReportData({...query,filters:{from:'2026-01-05',to:'2026-01-05',projectId:1}}).rows.length,1);
  assert.equal(buildReportData({...query,lists:{...lists,receipts:lists.receipts.map(receipt=>({...receipt,status:'reversed'}))}}).rows.length,0);
});

test('warehouse report records issues and both sides of approved transfers', () => {
  const spec={path:'CompanyWiseStockReport.aspx',module:'Stock Report'};
  const stock=[
    {status:'approved',data:{warehouse:1,sku:'SKU',quantity:'10.1250',direction:'Receipt'}},
    {status:'approved',data:{warehouse:1,sku:'SKU',quantity:'2.2500',direction:'Issue'}},
    {status:'approved',data:{warehouse:1,destination:2,sku:'SKU',quantity:'1.5000',direction:'Transfer'}},
    {status:'pending',data:{warehouse:2,sku:'SKU',quantity:'9',direction:'Receipt'}}
  ];
  assert.deepEqual(buildReportData({...spec,lists:{stock}}).rows,[['#1','SKU','6.3750'],['#2','SKU','1.5000']]);
});

test('placeholder options like <--Select--> are removed from dropdowns', () => {
  const fieldWith = opts => ({name: 'ddlCategory', label: 'Category:', type: 'select', max: '', options: opts});
  const opts = buildOptions(fieldWith([
    {v: '0', t: 'Select'}, {v: '-1', t: '<--Select-->'}, {v: '1', t: 'Set Master'}, {v: '2', t: 'Reports'},
  ]), {});
  assert.deepEqual(opts, [{v: '1', t: 'Set Master'}, {v: '2', t: 'Reports'}]);
});

test('empty legacy dropdowns get live/static options', () => {
  const unitType = buildOptions(field('ddlUnitType', 'Unit Type:', 'select'), lists);
  assert.deepEqual(unitType, [{v: '2BHK', t: '2BHK'}]);
  assert.equal(classifySelect(field('ddlcompanybank', 'Company Bank:', 'select')), 'companies');
  assert.deepEqual(buildOptions(field('ddlcompanybank', 'Company Bank:', 'select'), {companies: [{id: 9, name: 'Demo Realty'}]}), [{v: '9', t: 'Demo Realty'}]);
  assert.ok(buildOptions(field('ddlChargeType', 'Charge Type:', 'select'), {}).some(o => o.v === 'PLC'));
});
