import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {moduleKeys} from '../lib/catalog.js';

const origin=process.env.APP_ORIGIN;
const password=process.env.SEED_PASSWORD;
if (!origin||!password||!['localhost','127.0.0.1'].includes(new URL(origin).hostname)) {
  throw Error('Use a seeded local test instance and set APP_ORIGIN and SEED_PASSWORD');
}

const runId=randomUUID().slice(0,8);
const title=name=>`${name} ${runId}`;
const today=new Date().toISOString().slice(0,10);

async function signIn(role,credential=password) {
  const login=await fetch(origin+'/api/login',{method:'POST',headers:{origin,'content-type':'application/json'},
    body:JSON.stringify({email:`${role}@example.test`,password:credential})});
  assert.equal(login.status,200,`Sign in as ${role}`);
  const cookie=login.headers.getSetCookie()[0].split(';')[0];
  let csrf;
  const call=async (path,body,expected=200,method='POST')=>{
    const headers={cookie};
    if (body!==undefined) Object.assign(headers,{origin,'content-type':'application/json','x-csrf-token':csrf});
    const response=await fetch(origin+'/api/'+path,{method:body===undefined?'GET':method,headers,
      body:body===undefined?undefined:JSON.stringify(body)});
    const json=await response.json();
    assert.equal(response.status,expected,`${role} ${path}: ${JSON.stringify(json)}`);
    return json;
  };
  const me=async()=>{
    const context=await call('me');
    csrf=context.csrf;
    return context;
  };
  await me();
  return {call,me};
}

const [maker,checker,admin,viewer]=await Promise.all(['maker','checker','admin','viewer'].map(role=>signIn(role)));
const checkedModules=new Set();
const add=async (module,label,data,amount,actor=maker)=>{
  const recordTitle=title(label);
  const {id}=await actor.call('records/'+module,{title:recordTitle,data,amount},201);
  const created=await read(module,id,actor);
  assert.equal(created.title,recordTitle);
  await actor.call(`records/${module}/${id}`,{title:recordTitle,data,amount,version:created.version},200,'PATCH');
  checkedModules.add(module);
  return id;
};
const read=async (module,id,actor=maker)=>{
  const {rows}=await actor.call('records/'+module+'?q='+runId);
  const record=rows.find(row=>row.id===id);
  assert.ok(record,`${module} #${id} exists`);
  return record;
};
const action=async (actor,module,id,action,expected=200,reason)=>{
  const {version}=await read(module,id);
  return actor.call(`records/${module}/${id}/action`,{action,version,reason},expected);
};
const approve=async (module,id)=>{
  await action(maker,module,id,'submit');
  await action(checker,module,id,'approve');
};

const {userId:owner}=await maker.me();
const lead=await add('leads','Lead',{email:'fixture@example.test',owner,stage:'Qualified'});
const {id:customer}=await action(maker,'leads',lead,'convert');
assert.equal((await action(maker,'leads',lead,'convert')).id,customer);
assert.equal((await read('leads',lead)).data.stage,'Won');
const converted=await read('customers',customer);
assert.equal(converted.data.lead,lead);
await maker.call(`records/customers/${customer}`,{title:converted.title,data:{...converted.data,address:'10 Sample Street'},version:converted.version},200,'PATCH');
checkedModules.add('customers');
await viewer.call(`records/leads/${lead}/action`,{action:'convert',version:1},403);

const branch=await add('branches','Branch',{code:'T1',city:'Pune'});
const department=await add('departments','Department',{branch,head:'Demo Manager'});
const master=await add('masters','Business master',{category:'Lead source',value:'Walk-in'});
await action(maker,'masters',master,'archive');
assert.equal((await read('masters',master)).status,'archived');
await action(maker,'masters',master,'restore');
const project=await add('projects','Project',{branch,location:'Demo location'});
const tower=await add('towers','Tower',{project,floors:'4'});
await add('followups','Lead follow-up',{lead,due:today,notes:'Confirm appointment'});
await add('visits','Site visit',{lead,project,due:today});
await add('documents','Document metadata',{customer,reference:'DOC-001',notes:'Signed copy on file'});
await add('tickets','Service request',{customer,priority:'Normal',notes:'Check fixture'});
await add('tasks','Task',{due:today,notes:'Review dashboard'});
const unit=await add('units','Original unit',{tower},'100.00');
const replacement=await add('units','Destination unit',{tower},'100.00');
const hold=await add('holds','Unit hold',{unit,lead,until:today});
await approve('holds',hold);
assert.equal((await read('units',unit)).held,1);
assert.equal((await maker.call('records/units?availability=held&q='+runId)).rows[0].id,unit);

const unheldBooking=await add('bookings','Missing hold',{customer,unit,date:today},'100.00');
await action(maker,'bookings',unheldBooking,'submit');
await action(checker,'bookings',unheldBooking,'approve',409);
await action(checker,'bookings',unheldBooking,'reject',400);
await action(checker,'bookings',unheldBooking,'reject',200,'Unit has an active hold');

const quote=await add('quotes','Quotation',{lead,unit,valid:today},'100.00');
await approve('quotes',quote);
const booking=await add('bookings','Booking',{customer,unit,hold,quote,date:today},'100.00');
await approve('bookings',booking);
assert.equal((await read('holds',hold)).status,'consumed');
assert.equal((await read('units',unit)).booked,1);

const transfer=await add('transfers','Transfer',{booking,unit:replacement,reason:'Buyer requested another unit'});
await approve('transfers',transfer);
assert.equal((await read('bookings',booking)).data.unit,replacement);
assert.equal((await read('units',unit)).booked,0);
assert.equal((await read('units',replacement)).booked,1);

const installment=await add('installments','Installment',{booking,due:today},'100.00');
await approve('installments',installment);
const {id:demand}=await action(maker,'installments',installment,'generate_demand');
assert.equal((await action(maker,'installments',installment,'generate_demand')).id,demand);
const generated=await read('demands',demand);
await maker.call(`records/demands/${demand}`,{title:generated.title,data:generated.data,amount:'100.00',version:generated.version},200,'PATCH');
checkedModules.add('demands');
await approve('demands',demand);
const notice=await add('demand_notices','Demand notice',{demand,stage:'Demand',channel:'Letter',date:today,reference:'NOTICE-001'});
await approve('demand_notices',notice);
const receipt=await add('receipts','Payment',{demand,mode:'Bank',reference:title('BANK')},'70.50');
await approve('receipts',receipt);
const aging=await maker.call('reports/collections');
assert.equal(BigInt(aging.rows.find(row=>row.id===demand).outstanding),2950n);
assert.ok((await maker.call('reports/collections?status=open&project='+project)).rows.some(row=>row.id===demand));
assert.ok(!(await maker.call('reports/collections?status=paid&project='+project)).rows.some(row=>row.id===demand));
await maker.call('reports/collections?status=invalid',undefined,400);

const cancellation=await add('cancellations','Cancellation',{booking,reason:'Buyer withdrew'});
await action(maker,'cancellations',cancellation,'submit');
await action(checker,'cancellations',cancellation,'approve',409);
const voidRequest=await add('demand_voids','Void demand',{demand,reason:'Booking withdrawn'});
await action(maker,'demand_voids',voidRequest,'submit');
await action(checker,'demand_voids',voidRequest,'approve',409);
const reversal=await add('receipt_reversals','Reverse payment',{receipt,reason:'Payment returned'});
await approve('receipt_reversals',reversal);
await action(checker,'demand_voids',voidRequest,'approve');
await action(checker,'cancellations',cancellation,'approve');
assert.equal((await read('receipts',receipt)).status,'reversed');
assert.equal((await read('demands',demand)).status,'voided');
assert.equal((await read('bookings',booking)).status,'cancelled');
assert.equal((await read('units',replacement)).booked,0);

const completedBooking=await add('bookings','Handover booking',{customer,unit:replacement,date:today},'42.00');
await approve('bookings',completedBooking);
const partner=await add('partners','Channel partner',{phone:'9123456789',email:'partner@example.test'});
const commission=await add('commissions','Commission',{partner,booking:completedBooking},'4.00');
await approve('commissions',commission);
const parking=await add('parking','Covered parking',{project,capacity:'1'});
const allotment=await add('parking_allotments','Parking allotment',{booking:completedBooking,parking,kind:'Paid'});
await approve('parking_allotments',allotment);
const allocated=(await maker.call('dashboard')).parking.find(row=>row.id===parking);
assert.equal(Number(allocated.issued),1);
assert.equal(Number(allocated.paid),1);
const release=await add('parking_releases','Parking release',{allotment,reason:'Customer declined parking'});
await approve('parking_releases',release);
assert.equal(Number((await maker.call('dashboard')).parking.find(row=>row.id===parking).issued),0);
const agreement=await add('agreements','Agreement',{booking:completedBooking,date:today});
await approve('agreements',agreement);
const handover=await add('handovers','Handover',{booking:completedBooking,agreement,date:today,reference:'Signed demo checklist'});
await action(maker,'handovers',handover,'submit');
await action(checker,'handovers',handover,'approve',409);
const finalDemand=await add('demands','Final demand',{booking:completedBooking,due:today},'42.00');
await approve('demands',finalDemand);
const finalReceipt=await add('receipts','Final payment',{demand:finalDemand,mode:'Bank',reference:title('FINAL')},'42.00');
await approve('receipts',finalReceipt);
await action(checker,'handovers',handover,'approve');
assert.equal((await read('bookings',completedBooking)).status,'handed_over');
const dashboard=await maker.call('dashboard');
const projectSales=dashboard.sales.find(row=>row.project_id===project);
assert.equal(Number(projectSales.total_count),1);
assert.equal(Number(projectSales.active_count),0);
assert.equal(BigInt(projectSales.total_amount),4200n);
assert.equal(BigInt(dashboard.payments.find(row=>row.project_id===project).total_amount),4200n);
assert.equal(BigInt(dashboard.monthly.find(row=>row.project_id===project&&row.month===today.slice(0,7)).amount),4200n);
assert.equal(Number(dashboard.inventory.find(row=>row.project_id===project).booked_count),1);
const summary=await maker.call('reports/collection-summary?group=unit&project='+project);
assert.deepEqual(summary.rows.map(row=>[Number(row.id),Number(row.receipt_count),BigInt(row.received)]),[[replacement,1,4200n]]);

const firstWarehouse=await add('warehouses','Warehouse A',{project});
const secondWarehouse=await add('warehouses','Warehouse B',{project});
const vendor=await add('vendors','Vendor',{phone:'9123456789',email:'vendor@example.test'});
const requisition=await add('requisitions','Purchase request',{project,notes:'Replenish two cartons'},'80.00');
const order=await add('orders','Purchase order',{vendor,requisition,notes:'Deliver to the site store'},'80.00');
await action(maker,'orders',order,'submit');
await action(checker,'orders',order,'approve',409);
await approve('requisitions',requisition);
await action(checker,'orders',order,'approve');
await maker.call('records/construction',{title:title('Invalid progress'),data:{project,progress:'101'},amount:'50.00'},400);
const construction=await add('construction','Work progress',{project,vendor,progress:'52.5',notes:'Fixture work'},'50.00');
await approve('construction',construction);
const employee=await add('employees','Employee',{department,email:'employee@example.test',designation:'Coordinator'});
await add('attendance','Attendance',{employee,date:today,presence:'Present'});
const payroll=await add('payroll','Payroll',{employee,period:today.slice(0,7)},'500.00');
await approve('payroll',payroll);
const voucher=await add('finance','Voucher',{kind:'Expense',reference:'V-1',notes:'Demo voucher'},'5.00');
await approve('finance',voucher);
const sku='TEST-'+runId.toUpperCase();
const stockReceipt=await add('stock','Stock receipt',{warehouse:firstWarehouse,order,sku,quantity:'10.1250',direction:'Receipt'});
await approve('stock',stockReceipt);
const movements=await Promise.all([
  add('stock','Stock issue',{warehouse:firstWarehouse,sku,quantity:'7.0000',direction:'Issue'}),
  add('stock','Stock transfer',{warehouse:firstWarehouse,destination:secondWarehouse,sku,quantity:'7.0000',direction:'Transfer'})
]);
for (const id of movements) await action(maker,'stock',id,'submit');
const results=await Promise.all(movements.map(async id=>{
  const record=await read('stock',id);
  return fetchStatus(checker,id,record.version);
}));
assert.deepEqual(results.sort(),[200,409]);
const stock=await maker.call('reports/stock');
assert.equal(Number(stock.rows.find(row=>row.warehouse_id===firstWarehouse&&row.sku===sku).on_hand),3.125);

const company=await admin.call('companies',{name:title('Company setup'),code:'QA01',group_name:'Realty Group',address1:'10 Sample Street'},201);
assert.equal((await admin.call('companies')).find(row=>row.id===company.id).group_name,'Realty Group');
await admin.call(`companies/${company.id}`,{name:title('Company setup'),code:'QA01',group_name:'Updated Group',address1:'10 Sample Street'},200,'PATCH');
assert.equal((await admin.call('companies')).find(row=>row.id===company.id).group_name,'Updated Group');
const draftPath='Department.aspx';
await admin.call('legacy-entries',{path:draftPath,data:{}},400);
await admin.call('legacy-entries',{path:'BankLeadger.aspx',data:{txtamount:'100'}},405);
await admin.call('legacy-entries',{path:'MailMaster.aspx',data:{txtpassword:'sample-secret'}},400);
const draft=await admin.call('legacy-entries',{path:draftPath,data:{TxtDeptName:title('Department draft'),unknown:'discarded'}},201);
const saved=(await admin.call('legacy-entries?path='+encodeURIComponent(draftPath))).find(row=>String(row.id)===String(draft.id));
assert.deepEqual(saved.data,{TxtDeptName:title('Department draft')});
const otherViewer=await signIn('viewer');
const temporaryPassword=randomUUID();
await viewer.call('password',{currentPassword:'incorrect',newPassword:temporaryPassword,confirmPassword:temporaryPassword},400);
await viewer.call('password',{currentPassword:password,newPassword:temporaryPassword,confirmPassword:temporaryPassword});
await otherViewer.call('me',undefined,401);
const changedViewer=await signIn('viewer',temporaryPassword);
await changedViewer.call('password',{currentPassword:temporaryPassword,newPassword:password,confirmPassword:password});

const companies=(await admin.me()).companies;
const other=companies.find(company=>company.id!==companies.find(c=>c.name==='Demo Realty').id);
await admin.call('switch',{companyId:other.id});
await admin.me();
const isolated=await admin.call('records/bookings?q='+runId);
assert.equal(isolated.rows.length,0);
await admin.call(`records/bookings/${booking}/action`,{action:'submit',version:1},404);

assert.deepEqual([...checkedModules].sort(),[...moduleKeys].sort());
console.log(`Workflow integration passed for all ${checkedModules.size} registers, company setup, dashboard, reports, concurrent stock and tenant isolation.`);

async function fetchStatus(actor,id,version) {
  try {
    await actor.call(`records/stock/${id}/action`,{action:'approve',version});
    return 200;
  } catch (error) {
    assert.equal(error.actual,409,error.message);
    return error.actual;
  }
}
