// Knowledge-based helpers for the generated legacy pages.
// Pure functions (no React) so they can be unit-tested in Node.

import {validDate} from './catalog.js';

const fieldText = field => `${field.name || ''} ${field.label || ''}`.toLowerCase();
const round2 = value => Math.round(value * 100) / 100;
const toNumber = value => {
  const text = String(value ?? '').replace(/,/g, '').trim();
  if (!text) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
};

export function legacyFieldType(field) {
  if (field.type!=='text') return field.type;
  const text=fieldText(field);
  if (/e[ -]?mail/.test(text)) return 'email';
  if (/phone|mobile/.test(text)) return 'tel';
  if (/\bdate\b|date\s*:|(?:^|\s)(?:txt|dtp)[\w]*(?:date|cal)\b/.test(text)) return 'date';
  return 'text';
}

export function legacyFieldLimit(field) {
  const limit=Number(field.max);
  return Number.isInteger(limit)&&limit>0?limit:field.type==='textarea'?16000:500;
}

export function normalizeLegacyDate(value) {
  const text=String(value??'').trim();
  const match=text.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2}|\d{4})$/);
  const iso=match?`${match[3].length===2?'20'+match[3]:match[3]}-${match[2].padStart(2,'0')}-${match[1].padStart(2,'0')}`:text;
  return validDate(iso)?iso:'';
}

export function legacyDraftField(field) {
  return field.type!=='password'&&field.type!=='file';
}

export function isLegacyReport(spec) {
  return spec.top==='Reports'||
    /(?:report|ledger|statement|ageing|aging|register)\b/i.test(spec.module??'');
}

export function legacyDraftValues(spec,values) {
  return Object.fromEntries(spec.fields.flatMap(field=>{
    if (!Object.hasOwn(values,field.name)||values[field.name]==null) return [];
    const value=String(values[field.name]);
    if (field.type==='file') return /^data:image\//.test(value) ? [[field.name,value]] : [];
    if (!legacyDraftField(field)) return [];
    return [[field.name,legacyFieldType(field)==='date'?(normalizeLegacyDate(value)||value):value]];
  }));
}

export function classifySelect(field) {
  if (!field || field.type !== 'select') return null;
  const t = fieldText(field);
  if (/unit\s*type/.test(t)) return null;
  if (/project/.test(t)) return 'projects';
  if (/company|bank/.test(t) && !/company\s*name/.test(t)) return 'companies';
  if (/tower/.test(t)) return 'towers';
  if (/customer|applicant/.test(t)) return 'customers';
  if (/broker|partner/.test(t)) return 'partners';
  if (/payment\s*plan|payplan/.test(t)) return 'installments';
  if (/demand/.test(t)) return 'demands';
  if (/booking/.test(t)) return 'bookings';
  if (/employee/.test(t)) return 'employees';
  if (/unit/.test(t)) return 'units';
  return null;
}

const isPlaceholderOption = option => /^(<*\s*-*\s*)?select(\s*-*\s*>*|\.{3})?$/i.test(String(option?.t ?? option?.v ?? '').trim());
const cleanOptionLabel = (t, v) => String(t ?? v ?? '').trim().replace(/^[<\-\s]+|[>\-\s]+$/g, '').trim() || String(t ?? v ?? '').trim();
const cleanOptions = options => (options || []).filter(option => !isPlaceholderOption(option)).map(option => ({...option, t: cleanOptionLabel(option.t, option.v)})).filter(option => !/^select$|^please select$/i.test(String(option.t).trim()));

export function buildOptions(field, lists = {}) {
  const t = fieldText(field);
  if (/unit\s*type/.test(t)) {
    const types = [...new Set((lists.units || []).map(u => u.data?.unitType).filter(Boolean))];
    const values = types.length ? types : ['1RK', '1BHK', '2BHK', '3BHK', '4BHK', 'Studio', 'Plot', 'Villa'];
    return cleanOptions(values.map(v => ({v, t: v})));
  }
  if (/charge\s*type/.test(t)) {
    return cleanOptions(['PLC', 'Other Charge', 'Extra AddOn Charge', 'IFMS', 'Development Charge', 'Other'].map(v => ({v, t: v})));
  }
  if (/location/.test(t)) {
    const locations = [...new Set((lists.units || []).map(u => u.data?.location).filter(Boolean))];
    if (locations.length) return cleanOptions(locations.map(v => ({v, t: v})));
  }
  const module = classifySelect(field);
  const rows = module ? (lists[module] || []) : [];
  if (rows.length) {
    return cleanOptions(rows.map(row => ({v: String(row.id), t: row.title || row.name || row.email || String(row.id)})));
  }
  return cleanOptions(field.options || []);
}

export function validateLegacy(spec, values = {}) {
  const errors = [];
  for (const field of spec?.fields || []) {
    if (!legacyDraftField(field)) continue;
    const label = (field.label || field.name || 'Field').replace(/\*/g, '').trim();
    const value = String(values[field.name] ?? '').trim();
    if ((field.label || '').includes('*') && !value) {
      errors.push(`${label} is required`);
      continue;
    }
    if (!value) continue;
    if (value.length>legacyFieldLimit(field)) {
      errors.push(`${label} must be ${legacyFieldLimit(field)} characters or fewer`);
      continue;
    }
    if (field.type==='checkbox'||field.type==='radio'||field.type==='select') continue;
    const t = fieldText(field);
    const type=legacyFieldType(field);
    if (/\bpan\b|panno/.test(t) && !/^[A-Za-z]{5}\d{4}[A-Za-z]$/.test(value)) {
      errors.push(`Invalid PAN No. (${label})`);
    } else if (type==='email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      errors.push(`Invalid E-Mail (${label})`);
    } else if (/pincode|\bpin\b/.test(t) && !/^\d{6}$/.test(value)) {
      errors.push(`Invalid Pin Code (${label})`);
    } else if (/phone|mobile/.test(t) && (value.replace(/\D/g, '').length < 7 || value.replace(/\D/g, '').length > 15)) {
      errors.push(`Invalid Phone No. (${label})`);
    } else if (/(amount|price|rate|charge|discount|area|sqft|quantity|qty)/.test(t) && toNumber(value) === null) {
      errors.push(`${label} must be a number`);
    } else if (type==='date'&&!normalizeLegacyDate(value)) {
      errors.push(`Invalid Date (${label})`);
    }
  }
  if (spec?.module==='Unit Type Creation') {
    const num=name=>toNumber(values[name]);
    const sup=num('Txtareameasutment'),built=num('txtRealBuildUpArea'),carpet=num('txtBuiltUpArea');
    if (sup!==null&&built!==null&&built>sup) errors.push('Built Up Area cannot exceed Super Area');
    if (built!==null&&carpet!==null&&carpet>built) errors.push('Carpet Area cannot exceed Built Up Area');
  }
  return [...new Set(errors)];
}

export function computeLegacy(spec, values = {}) {
  const fields = spec?.fields || [];
  const findValue = pattern => {
    const field = fields.find(f => pattern.test(fieldText(f)));
    return field ? toNumber(values[field.name]) : null;
  };
  const findAll = pattern => fields
    .filter(f => pattern.test(fieldText(f)))
    .map(f => toNumber(values[f.name]))
    .filter(v => v !== null);
  const calcs = {};

  const rate = findValue(/persqft|sqftrate|ratepersq|basicprice|chargesqft/);
  const areaField = fields.find(f => /area/.test(fieldText(f)) && !/rate|persq|persqf|per\s*sq/.test(fieldText(f)))
    || fields.find(f => /sqfeet/.test((f.name || '').toLowerCase()));
  const area = areaField ? toNumber(values[areaField.name]) : null;
  if (rate !== null && area !== null) calcs['Basic Amount (Rate x Area)'] = round2(rate * area);

  const base = calcs['Basic Amount (Rate x Area)'] ??
    findValue(/basicamount|saleprice|totalamount|bookingamount|amountpayable/);
  const discountPct = findValue(/disperc|discount.*percent|percent.*discount/);
  if (base !== null && discountPct !== null) calcs['Discount Amount'] = round2(base * discountPct / 100);

  const discountTotal = fields
    .filter(f => /discount/.test(fieldText(f)) && !/perc/.test(fieldText(f)))
    .map(f => toNumber(values[f.name]))
    .filter(v => v !== null)
    .reduce((a, b) => a + b, 0);
  if (discountTotal > 0) calcs['Total Discounts'] = round2(discountTotal);
  if (base !== null && (calcs['Discount Amount'] !== undefined || discountTotal > 0)) {
    calcs['Net Payable Amount'] = round2(base - (calcs['Discount Amount'] || 0) - discountTotal);
  }

  const principal = findValue(/loanamount|principal|outstanding|dueamount|demandamount|amountdue/);
  const interestRate = findValue(/interest.*rate|intrate|rate.*interest/);
  const days = findValue(/delaydays|overdue.*days|daysdue|noofdays|daysoverdue/);
  if (principal !== null && interestRate !== null && days !== null) {
    calcs['Interest (Amount x Rate% x Days/365)'] = round2(principal * interestRate / 100 * days / 365);
  }
  const years = findValue(/tenure.*year|period.*year|years/);
  if (principal !== null && interestRate !== null && years !== null && days === null) {
    calcs['Simple Interest'] = round2(principal * interestRate / 100 * years);
  }

  const allText = fields.map(fieldText).join(' ');
  if (/emi|loan/.test(allText)) {
    const loan = principal ?? findValue(/loan|amount/);
    const annual = interestRate ?? findValue(/rate/);
    let months = findValue(/tenure.*month|months|term/);
    if (months === null && years !== null) months = years * 12;
    if (loan !== null && annual !== null && months) {
      const r = annual / 1200;
      calcs['EMI per Month'] = round2(r ? loan * r / (1 - Math.pow(1 + r, -months)) : loan / months);
    }
  }

  const chargeValues = findAll(/plc|othercharge|extracharge|ifms|chargeamount/);
  if (chargeValues.length >= 2) calcs['Total Charges'] = round2(chargeValues.reduce((a, b) => a + b, 0));

  const billed = findValue(/demandamount|billed|totaldue|amountdue/);
  const paid = findValue(/received|paidamount|paymentamount/);
  if (billed !== null && paid !== null) calcs['Outstanding Balance'] = round2(billed - paid);

  const taxBase = base ?? findValue(/taxable/);
  const taxPct = findValue(/(servicetax|gst|tax).*perc|perc.*(servicetax|gst|tax)/);
  if (taxBase !== null && taxPct !== null) calcs['Tax Amount'] = round2(taxBase * taxPct / 100);

  if (spec?.module==='Unit Type Creation') {
    const num=name=>toNumber(values[name]);
    const rate=num('Txtratepersqunit');
    const areas={S:num('Txtareameasutment'),B:num('txtRealBuildUpArea'),C:num('txtBuiltUpArea'),P:num('txtPlotArea'),U:num('txtUDSLArea')};
    if (rate!==null) {
      delete calcs['Basic Amount (Rate x Area)'];
      const basisMap={'Carpet Area':'C','Built Up Area':'B','Plot Area':'P','Super Area':'S'};
      const basis=basisMap[values.rblEffectiveRate]||values.rblEffectiveRate;
      if (values.rdbtype==='F'||values.rdbtype==='In Fix') {
        calcs['Total Price (Fixed Rate)']=round2(rate);
      } else {
        const eff=Object.hasOwn(areas,basis)?(areas[basis]??0):(areas.S??0);
        if (eff) calcs['Total Price (Rate x Effective Area)']=round2(rate*eff);
        if (areas.B) calcs['Construction Cost (calc)']=round2(areas.B*rate);
        if (areas.U) calcs['UDSL Cost (calc)']=round2(areas.U*rate);
      }
    }
  }

  return calcs;
}

const byId = rows => Object.fromEntries((rows || []).map(row => [Number(row.id), row]));
const approved = row => !row.status || row.status === 'approved';
const confirmed = row => approved(row)||row.status==='handed_over';
const minor = row => Number(row.amount_minor || 0);
const operationDate=row=>row.data?.date||row.created_at?.slice(0,10)||'';

export function legacyReportType(path, module) {
  const key=`${path} ${module}`.toLowerCase();
  if (/(?:bank|receipt).*le(?:a)?dger/.test(key)&&!/due/.test(key)) return 'receipts-ledger';
  if (/stock|warehouse/.test(key)) return 'stock';
  if (/unit/.test(key)&&/(status|availability|sold|unit\s*type)/.test(key)&&!/due|collection/.test(key)) return 'inventory';
  if (/booking/.test(key)&&!/due|demand|collection/.test(key)) return 'bookings';
  if (/broker/.test(key)&&/(summary|hierarchy|tree)/.test(key)) return 'broker';
  if (/collection/.test(key)&&!/due/.test(key)) return 'collections';
  if (/demand/.test(key)&&/(print|status)/.test(key)&&!/due|collection/.test(key)) return 'demand-print';
  if (/registry/.test(key)) return 'registry';
  if (/statement/.test(key) && !/ledger/.test(key)) return 'statement';
  if (/birthday|birth_day/.test(key)) return 'birthdays';
  if (/mismatch/.test(key)) return 'demands';
  if (/history/.test(key)) return 'bookings';
  if (/payment.*file|paymentplanreport/.test(key)) return 'bookings';
  if (/master.*report|common.*report/.test(key)) return 'demands';
  if (/bank.*balance|balance.*bank/.test(key)) return 'receipts-ledger';
  if (/(plc|othercharge|extracharge|ifms|parking)/.test(key) && /report/.test(key)) return 'charges';
  if (/rate/.test(key) && /report/.test(key)) return 'rates';
  if ((/tax/.test(key) && /report/.test(key)) || (/invoice/.test(key) && /tax/.test(key))) return 'taxes';
  if (/(sales|summ\w*y)/.test(key) && /(project|tower|broker|company)/.test(key)) return 'sales-summary';
  if (/birthday|birth_day/.test(key)) return 'birthdays';
  if (/mismatch/.test(key)) return 'demands';
  if (/history/.test(key)) return 'bookings';
  if (/payment.*file|paymentplanreport/.test(key)) return 'bookings';
  if (/master.*report|common.*report/.test(key)) return 'demands';
  if (/bank.*balance|balance.*bank/.test(key)) return 'receipts-ledger';
  if (/(plc|other\s*charge|extra\s*charge|extera\s*charge|addon|ifms|parking)/.test(key) && /report/.test(key)) return 'charges';
  if (/rate/.test(key) && /report/.test(key)) return 'rates';
  if ((/tax/.test(key) && /report/.test(key)) || (/invoice/.test(key) && /tax/.test(key)) || /hsn/.test(key)) return 'taxes';
  if (/(sales|summ\w*y)/.test(key) && /(project|tower|broker|company)/.test(key)) return 'sales-summary';
  if (/cheque/.test(key)) return 'cheques';
  if (/penal/.test(key) && /report/.test(key)) return 'penalties';
  if (/waiver/.test(key)) return 'waivers';
  if (/allotment/.test(key) && /status/.test(key)) return 'allotments';
  if (/surrender|cancellation.*report/.test(key)) return 'surrenders';
  if (/pending.*document|document.*pending/.test(key)) return 'pending-docs';
  if (/pending.*kyc|kyc/.test(key)) return 'pending-kyc';
  if (/head.*wise.*cost|wise.*cost/.test(key)) return 'rates';
  if (/reminder/.test(key) && /(detail|activity)/.test(key)) return 'reminders';
  if (/employee.*tree|tree.*employee/.test(key)) return 'emp-tree';
  if (/edit.*status|editing.*status/.test(key)) return 'bookings';
  if (/ledger/.test(key)) return 'statement';
  if (/transfer/.test(key) && /report/.test(key)) return 'transfers-report';
  if (/shift/.test(key) && /report/.test(key)) return 'transfers-report';
  if (/journal/.test(key)) return 'journals';
  if (/cancel.*receipt|receipt.*cancel/.test(key)) return 'cancelled-receipts';
  if (/availability/.test(key)) return 'availability';
  if (/unit\s*cost|desire/.test(key)) return 'unit-cost';
  if (/average\s*cost|avg.*cost/.test(key)) return 'avg-cost';
  if (/head.*wise|wise.*head/.test(key) && /receipt/.test(key)) return 'collections';
  if (/fundflow|monthly.*fund|fund.*flow/.test(key)) return 'monthly';
  if (/stage.*detail|detail.*stage/.test(key)) return 'stage-details';
  if (/alteration/.test(key)) return 'transfers-report';
  if (/tds/.test(key)) return 'tds';
  if (/demand|due|outstanding|ageing|aging|customer.*balance/.test(key)) return 'demands';
  return '';
}

export function findBookingLookup(values = {}, lists = {}) {
  const terms = Object.values(values).map(v => String(v ?? '').trim().toLowerCase()).filter(Boolean);
  if (!terms.length) return null;
  const customers = byId(lists.customers), units = byId(lists.units);
  const towers = byId(lists.towers), projects = byId(lists.projects);
  const booking = (lists.bookings || []).find(b => {
    const customer = customers[Number(b.data?.customer)];
    const unit = units[Number(b.data?.unit)];
    const haystacks = [b.data?.registration, b.data?.form, b.title,
      customer?.title, unit?.title, unit?.data?.location].filter(Boolean).map(v => String(v).toLowerCase());
    return terms.some(term => haystacks.some(h => h === term || h.includes(term)));
  });
  if (!booking) return null;
  const customer = customers[Number(booking.data?.customer)] || null;
  const unit = units[Number(booking.data?.unit)] || null;
  const tower = unit ? towers[Number(unit.data?.tower)] || null : null;
  const project = tower ? projects[Number(tower.data?.project)] || null : null;
  return {booking, customer, unit, tower, project};
}

export function buildReportData({path = '', module = '', spec = null, lists = {}, filters = {}} = {}) {
  const key = `${path} ${module}`.toLowerCase();
  const type=legacyReportType(path,module);
  const bookings = lists.bookings || [], customers = byId(lists.customers), units = byId(lists.units);
  const towers = byId(lists.towers), projects = byId(lists.projects), partners = byId(lists.partners);
  const installments = byId(lists.installments);
  const demandsById = byId(lists.demands);
  const warehousesById = byId(lists.warehouses);
  const bookingById = byId(bookings);
  const chain = booking => {
    const unit = booking ? units[Number(booking.data?.unit)] : null;
    const tower = unit ? towers[Number(unit.data?.tower)] : null;
    const project = tower ? projects[Number(tower.data?.project)] : null;
    return {unit, tower, project};
  };
  const dimensionOf = demand => {
    const booking = bookingById[Number(demand.data?.booking)];
    const {unit, tower, project} = chain(booking);
    const customer = booking ? customers[Number(booking.data?.customer)] : null;
    const broker = booking ? partners[Number(booking.data?.broker)] : null;
    const installment = installments[Number(demand.data?.installment)];
    if (/tower/.test(key)) return tower?.title || '—';
    if (/project/.test(key)) return project?.title || '—';
    if (/broker/.test(key)) return broker?.title || '—';
    if (/plan|stage/.test(key)) return installment?.title || '—';
    if (/unit\s*type/.test(key)) return unit?.data?.unitType || '—';
    return customer?.title || booking?.title || '—';
  };
  const inFilters = (booking,date) => {
    const {tower, project} = chain(booking);
    if (filters.projectId && String(project?.id) !== String(filters.projectId)) return false;
    if (filters.towerId && String(tower?.id) !== String(filters.towerId)) return false;
    if (filters.customerId && String(booking?.data?.customer) !== String(filters.customerId)) return false;
    if (filters.brokerId && String(booking?.data?.broker) !== String(filters.brokerId)) return false;
    if ((filters.from||filters.to)&&!date) return false;
    if (filters.from && date < filters.from) return false;
    if (filters.to && date > filters.to) return false;
    return true;
  };
  const receiptBooking=receipt=>bookingById[Number(demandsById[Number(receipt.data?.demand)]?.data?.booking)];
  const receiptsForReport=()=>(lists.receipts||[]).filter(receipt=>approved(receipt)&&inFilters(receiptBooking(receipt),operationDate(receipt)));

  if (type==='receipts-ledger') {
    const lines=receiptsForReport().sort((a,b)=>operationDate(a).localeCompare(operationDate(b))||Number(a.id)-Number(b.id));
    let running = 0;
    const rows = lines.map(r => {
      running += minor(r);
      return [operationDate(r)||'—', r.data?.reference || r.data?.mode || '—', r.data?.mode || '—', minor(r), running];
    });
    return {title:'Approved Receipts Ledger',columns:['Date','Reference','Payment Mode','Amount','Running Receipts'],rows,moneyCols:[3,4]};
  }

  if (type==='stock') {
    const groups = new Map();
    for (const row of (lists.stock||[]).filter(approved)) {
      const {sku,quantity,direction,warehouse,destination}=row.data??{};
      if (!warehouse||!sku||!/^\d+(?:\.\d{1,4})?$/.test(String(quantity))) continue;
      const [whole,fraction='']=String(quantity).split('.');
      const qty=BigInt(whole)*10000n+BigInt(fraction.padEnd(4,'0'));
      const movements=direction==='Transfer'?[[warehouse,-qty],[destination,qty]]:direction==='Issue'?[[warehouse,-qty]]:direction==='Receipt'?[[warehouse,qty]]:[];
      for (const [warehouseId,delta] of movements) {
        if (!warehouseId) continue;
        const wh=warehousesById[warehouseId]?.title??'#'+warehouseId;
        const key=`${warehouseId}|${sku}`;
        groups.set(key,{wh,sku,qty:(groups.get(key)?.qty??0n)+delta});
      }
    }
    const rows=[...groups.values()].map(({wh,sku,qty})=>{
      const absolute=qty<0n?-qty:qty;
      return [wh,sku,`${qty<0n?'-':''}${absolute/10000n}.${String(absolute%10000n).padStart(4,'0')}`];
    });
    return {columns:['Warehouse','Item SKU','On Hand'],rows,moneyCols:[]};
  }

  if (type==='inventory') {
    const bookedIds = new Set(bookings.filter(confirmed).map(b => String(b.data?.unit)));
    const rows = (lists.units || [])
      .filter(u => !filters.towerId || String(u.data?.tower) === String(filters.towerId))
      .filter(u => !filters.projectId || String(towers[Number(u.data?.tower)]?.data?.project) === String(filters.projectId))
      .map(u => {
        const tower = towers[Number(u.data?.tower)];
        return [u.title, tower?.title || '—', u.data?.unitType || '—', u.data?.area || '—',
          u.booked||bookedIds.has(String(u.id))?'Booked':u.held?'Hold':'Available'];
      });
    return {columns: ['Unit', 'Tower', 'Unit Type', 'Area', 'Booking Status'], rows, moneyCols: []};
  }

  if (type==='bookings') {
    const rows = bookings.filter(b=>inFilters(b,operationDate(b)))
      .map(b => {
        const customer = customers[Number(b.data?.customer)];
        const unit = units[Number(b.data?.unit)];
        return [b.data?.registration || b.data?.form || '#' + b.id, customer?.title || '—', unit?.title || '—',
                b.data?.date || '—', minor(b), b.status || '—'];
      });
    return {columns: ['Registration / Form', 'Customer', 'Unit', 'Date', 'Amount', 'Status'], rows, moneyCols: [4]};
  }

  if (type==='broker') {
    const rows = (lists.partners || []).map(p => {
      const pBookings = bookings.filter(b => String(b.data?.broker) === String(p.id));
      const commission = (lists.commissions || []).filter(c => approved(c) && String(c.data?.partner) === String(p.id)).reduce((s, c) => s + minor(c), 0);
      return [p.title, pBookings.length, pBookings.filter(confirmed).length, commission];
    });
    return {columns: ['Broker', 'Bookings', 'Approved Bookings', 'Commission'], rows, moneyCols: [3]};
  }

  if (type==='collections') {
    const groups = new Map();
    for (const r of receiptsForReport()) {
      const booking=receiptBooking(r);
      const {tower, project} = chain(booking);
      const customer = booking ? customers[Number(booking.data?.customer)] : null;
      const broker = booking ? partners[Number(booking.data?.broker)] : null;
      const dim = /tower/.test(key) ? tower?.title : /project/.test(key) ? project?.title :
        /broker/.test(key) ? broker?.title : customer?.title;
      const name = dim || booking?.title || '—';
      const g = groups.get(name) || {count: 0, total: 0};
      g.count++; g.total += minor(r);
      groups.set(name, g);
    }
    const dimLabel = /tower/.test(key) ? 'Tower' : /project/.test(key) ? 'Project' : /broker/.test(key) ? 'Broker' : 'Customer';
    return {columns: [dimLabel, 'Receipts', 'Collection'], rows: [...groups.entries()].map(([n, g]) => [n, g.count, g.total]), moneyCols: [2]};
  }

  if (type==='demand-print') {
    const rows=(lists.demands||[]).filter(approved).flatMap(demand=>{
      const booking=bookingById[Number(demand.data?.booking)];
      if(!inFilters(booking,demand.data?.due)) return [];
      return [[customers[Number(booking?.data?.customer)]?.title||booking?.title||'—', booking?.title||('#'+demand.id), demand.data?.due||'—', minor(demand), demand.status||'—']];
    });
    return {columns:['Customer','Booking','Due Date','Amount','Status'],rows,moneyCols:[3]};
  }

  if (type==='registry') {
    const rows=(lists.handovers||[]).filter(approved).flatMap(h=>{
      const booking=bookingById[Number(h.data?.booking)];
      if(!inFilters(booking,h.data?.date)) return [];
      const {unit,project}=chain(booking);
      const customer=booking?customers[Number(booking.data?.customer)]:null;
      return [[h.data?.date||'—', customer?.title||'—', unit?.title||'—', project?.title||'—', booking?minor(booking):0]];
    });
    return {columns:['Registry Date','Customer','Unit','Project','Booking Amount'],rows,moneyCols:[4]};
  }

  if (type==='statement') {
    const payments=new Map();
    for(const receipt of (lists.receipts||[]).filter(approved)){const id=Number(receipt.data?.demand);payments.set(id,(payments.get(id)??0)+minor(receipt));}
    const rows=(lists.demands||[]).filter(approved).flatMap(demand=>{
      const booking=bookingById[Number(demand.data?.booking)];
      if(!inFilters(booking,demand.data?.due)) return [];
      const customer=booking?customers[Number(booking.data?.customer)]:null;
      const billed=minor(demand),received=payments.get(Number(demand.id))??0;
      return [[customer?.title||booking?.title||'—', demand.title||('#'+demand.id), demand.data?.due||'—', billed, received, billed-received]];
    });
    return {columns:['Customer','Demand','Due Date','Billed','Received','Outstanding'],rows,moneyCols:[3,4,5]};
  }

  if (type==='sales-summary') {
    const dimensionName=booking=>{
      const {tower,project}=chain(booking);
      if (/company/.test(key)) return 'All Companies';
      if (/broker/.test(key)) return partners[Number(booking?.data?.broker)]?.title||'—';
      if (/tower/.test(key)) return tower?.title||'—';
      return project?.title||'—';
    };
    const groups=new Map();
    for (const b of bookings.filter(confirmed)) {
      if (!inFilters(b,b.data?.date)) continue;
      const name=dimensionName(b);
      const g=groups.get(name)||{count:0,sales:0,collected:0};
      g.count++; g.sales+=minor(b); groups.set(name,g);
    }
    for (const r of receiptsForReport()) {
      const g=groups.get(dimensionName(receiptBooking(r)));
      if (g) g.collected+=minor(r);
    }
    const dimLabel=/company/.test(key)?'Company':/broker/.test(key)?'Broker':/tower/.test(key)?'Tower':'Project';
    return {columns:[dimLabel,'Bookings','Sales','Collected'],rows:[...groups.entries()].map(([n,g])=>[n,g.count,g.sales,g.collected]),moneyCols:[2,3]};
  }

  if (type==='charges') {
    const kind=/plc/.test(key)?'plc_charges':/extra/.test(key)?'customer_extra_charges':/ifms/.test(key)?'ifms_charges':/parking/.test(key)?'parking_allotments':'other_charges';
    const rows=(lists[kind]||[]).map(r=>[r.title, projects[Number(r.data?.project)]?.title||'—', Math.round(Number(r.data?.amount??r.data?.chargeAmount??0)*100)||minor(r), r.data?.effectiveDate||r.data?.date||r.status||'—']);
    return {columns:['Title','Project','Amount','Effective / Status'],rows,moneyCols:[2]};
  }

  if (type==='taxes') {
    if (/invoice/.test(key)) {
      const rows=(lists.demands||[]).filter(approved).flatMap(demand=>{
        const booking=bookingById[Number(demand.data?.booking)];
        if(!inFilters(booking,demand.data?.due)) return [];
        const projectId=chain(booking).project?.id;
        const master=(lists.tax_masters||[]).find(t=>String(t.data?.project)===String(projectId));
        const rate=Number(master?.data?.serviceTax||0);
        const billed=minor(demand);
        return [[demand.title||('#'+demand.id), customers[Number(booking?.data?.customer)]?.title||'—', billed, rate, Math.round(billed*rate/100)]];
      });
      return {columns:['Demand','Customer','Billed','Tax %','Tax Amount'],rows,moneyCols:[2,4]};
    }
    const rows=(lists.tax_masters||[]).map(t=>[projects[Number(t.data?.project)]?.title||'—', t.data?.taxCode||t.title, t.data?.serviceTax??'—', t.data?.surcharge??'—', t.data?.educationCess??'—', t.data?.effectiveDate||'—']);
    return {columns:['Project','Tax Code','Service Tax %','Surcharge %','Education Cess %','Effective Date'],rows,moneyCols:[]};
  }

  if (type==='rates') {
    const rows=[];
    for (const [kind,list] of [['Booking Amount',lists.booking_amounts],['Other Charge',lists.other_charges],['PLC',lists.plc_charges]]) {
      for (const r of list||[]) rows.push([projects[Number(r.data?.project)]?.title||'—', kind+' · '+r.title, Math.round(Number(r.data?.amount||0)*100), r.data?.effectiveDate||'—']);
    }
    return {columns:['Project','Type / Charge','Amount','Effective Date'],rows,moneyCols:[2]};
  }

  if (type==='birthdays') {
    const today=filters.today?new Date(filters.today):new Date();
    const rows=(lists.customers||[]).flatMap(c=>{
      const raw=c.data?.anniversaryDate;
      if(!raw) return [];
      const d=new Date(raw);
      if(Number.isNaN(+d)) return [];
      const thisYear=new Date(today.getFullYear(),d.getMonth(),d.getDate());
      if(filters.from||filters.to){
        if(filters.from&&thisYear<new Date(new Date(filters.from).getFullYear(),new Date(filters.from).getMonth(),new Date(filters.from).getDate())) return [];
        if(filters.to&&thisYear>new Date(new Date(filters.to).getFullYear(),new Date(filters.to).getMonth(),new Date(filters.to).getDate())) return [];
      }else{
        const diff=(thisYear-today)/86400000;
        if(diff<0||diff>30) return [];
      }
      return [[c.title,raw,c.data?.phone||'—',c.data?.email||'—']];
    });
    return {columns:['Customer','Anniversary','Phone','Email'],rows,moneyCols:[]};
  }

  if (type==='cheques') {
    const depositsById=byId(lists.cheque_deposits);
    let rows=(lists.cheque_status_changes||[]).map(c=>{
      const d=depositsById[Number(c.data?.cheque)];
      return [d?.data?.chequeNo||c.data?.cheque||'—', d?.data?.bankName||'—', Math.round(Number(d?.data?.amount||0)*100), c.data?.newStatus||'—', c.data?.changeDate||'—'];
    });
    if(!rows.length) rows=(lists.cheque_deposits||[]).map(d=>[d.data?.chequeNo||d.title, d.data?.bankName||'—', Math.round(Number(d.data?.amount||0)*100), d.data?.statusFlag||'Deposited', d.data?.depositDate||'—']);
    return {columns:['Cheque No','Bank','Amount','Status','Date'],rows,moneyCols:[2]};
  }

  if (type==='penalties') {
    const rows=(lists.customer_penalties||[]).map(p=>[customers[Number(p.data?.customer)]?.title||'—', bookingById[Number(p.data?.booking)]?.title||'—', Math.round(Number(p.data?.penaltyAmount||0)*100), p.data?.penaltyDate||'—', p.data?.reason||'—']);
    return {columns:['Customer','Booking','Penalty Amount','Date','Reason'],rows,moneyCols:[2]};
  }

  if (type==='waivers') {
    const rows=(lists.interest_waivers||[]).map(w=>[customers[Number(w.data?.customer)]?.title||'—', Math.round(Number(w.data?.waivedAmount||0)*100), w.data?.waiverDate||'—', w.data?.reason||'—']);
    return {columns:['Customer','Waived Amount','Date','Reason'],rows,moneyCols:[1]};
  }

  if (type==='allotments') {
    const rows=(lists.agreements||[]).map(a=>{
      const booking=bookingById[Number(a.data?.booking)];
      return [customers[Number(booking?.data?.customer)]?.title||'—', booking?.title||'—', a.data?.date||'—', a.status||'—'];
    });
    return {columns:['Customer','Booking','Agreement Date','Status'],rows,moneyCols:[]};
  }

  if (type==='surrenders') {
    const rows=(lists.cancellations||[]).map(c=>{
      const booking=bookingById[Number(c.data?.booking)];
      return [c.created_at?.slice(0,10)||'—', customers[Number(booking?.data?.customer)]?.title||'—', booking?.title||'—', c.data?.reason||'—'];
    });
    return {columns:['Date','Customer','Booking','Reason'],rows,moneyCols:[]};
  }

  if (type==='pending-docs') {
    const documented=new Set((lists.documents||[]).map(d=>String(d.data?.customer)));
    const rows=bookings.filter(b=>approved(b)&&!documented.has(String(b.data?.customer))).map(b=>[customers[Number(b.data?.customer)]?.title||'—', b.title, b.data?.date||'—', 'Pending']);
    return {columns:['Customer','Booking','Booking Date','Document Status'],rows,moneyCols:[]};
  }

  if (type==='pending-kyc') {
    const rows=(lists.customers||[]).filter(c=>!c.data?.phone||!c.data?.email||!c.data?.address).map(c=>[c.title, c.data?.phone||'Missing', c.data?.email||'Missing', c.data?.address||'Missing']);
    return {columns:['Customer','Phone','Email','Address'],rows,moneyCols:[]};
  }

  if (type==='reminders') {
    const rows=[
      ...(lists.tasks||[]).map(t=>['Task', t.title, t.data?.due||'—', t.status||'—']),
      ...(lists.followups||[]).map(f=>['Follow-up', f.title, f.data?.due||'—', f.status||'—']),
    ].sort((a,b)=>String(a[2]).localeCompare(String(b[2])));
    return {columns:['Type','Title','Due Date','Status'],rows,moneyCols:[]};
  }

  if (type==='emp-tree') {
    const departmentsById=byId(lists.departments);
    const rows=(lists.employees||[]).map(e=>[e.title, departmentsById[Number(e.data?.department)]?.title||'—', e.data?.email||'—', e.data?.designation||'—']);
    return {columns:['Employee','Department','Email','Designation'],rows,moneyCols:[]};
  }

  if (type==='transfers-report') {
    const rows=(lists.transfers||[]).map(t=>{
      const booking=bookingById[Number(t.data?.booking)];
      const customer=booking?customers[Number(booking.data?.customer)]:null;
      const fromUnit=booking?units[Number(booking.data?.unit)]:null;
      const toUnit=units[Number(t.data?.unit)];
      return [t.created_at?.slice(0,10)||'—', customer?.title||'—', booking?.title||'—', fromUnit?.title||'—', toUnit?.title||'—', t.data?.reason||'—'];
    });
    return {columns:['Date','Customer','Booking','From Unit','To Unit','Reason'],rows,moneyCols:[]};
  }

  if (type==='journals') {
    const rows=(lists.journal_entries||[]).map(j=>[j.data?.entryDate||j.created_at?.slice(0,10)||'—', customers[Number(j.data?.fromCustomer)]?.title||'—', customers[Number(j.data?.toCustomer)]?.title||'—', Math.round(Number(j.data?.amount||0)*100), j.data?.remarks||'—']);
    return {columns:['Date','From Customer','To Customer','Amount','Remarks'],rows,moneyCols:[3]};
  }

  if (type==='cancelled-receipts') {
    const receiptsById=byId(lists.receipts);
    const rows=(lists.receipt_reversals||[]).map(r=>[r.created_at?.slice(0,10)||'—', receiptsById[Number(r.data?.receipt)]?.title||('#'+r.data?.receipt), r.data?.reason||'—']);
    return {columns:['Date','Receipt','Reason'],rows,moneyCols:[]};
  }

  if (type==='availability') {
    const bookedIds=new Set(bookings.filter(confirmed).map(b=>String(b.data?.unit)));
    const heldIds=new Set((lists.holds||[]).filter(h=>approved(h)&&(!h.data?.until||h.data.until>=new Date().toISOString().slice(0,10))).map(h=>String(h.data?.unit)));
    const rows=(lists.towers||[]).map(t=>{
      const towerUnits=(lists.units||[]).filter(u=>String(u.data?.tower)===String(t.id));
      const booked=towerUnits.filter(u=>bookedIds.has(String(u.id))).length;
      const held=towerUnits.filter(u=>heldIds.has(String(u.id))).length;
      return [t.title, projects[Number(t.data?.project)]?.title||'—', towerUnits.length, towerUnits.length-booked-held, booked, held];
    });
    return {columns:['Tower','Project','Total Units','Available','Booked','Held'],rows,moneyCols:[]};
  }

  if (type==='unit-cost') {
    const rows=(lists.units||[]).map(u=>{
      const tower=towers[Number(u.data?.tower)];
      const booking=bookings.find(b=>String(b.data?.unit)===String(u.id)&&confirmed(b));
      const amount=booking?minor(booking):minor(u);
      const area=Number(u.data?.area||0);
      return [u.title, tower?.title||'—', projects[Number(tower?.data?.project)]?.title||'—', u.data?.area||'—', amount, area?Math.round(amount/area)/100:0];
    });
    return {columns:['Unit','Tower','Project','Area','Amount','Rate / Sq.Ft'],rows,moneyCols:[4]};
  }

  if (type==='avg-cost') {
    const dimOf=booking=>{
      const {tower,project}=chain(booking);
      if (/tower/.test(key)) return tower?.title||'—';
      if (/unit/.test(key)) return units[Number(booking?.data?.unit)]?.title||'—';
      return customers[Number(booking?.data?.customer)]?.title||'—';
    };
    const groups=new Map();
    for(const b of bookings.filter(confirmed)){
      if(!inFilters(b,b.data?.date)) continue;
      const name=dimOf(b);
      const g=groups.get(name)||{count:0,total:0};
      g.count++; g.total+=minor(b); groups.set(name,g);
    }
    if(/unit/.test(key)){
      for(const u of lists.units||[]){
        if(!groups.has(u.title)) groups.set(u.title,{count:0,total:minor(u)});
      }
    }
    const dimLabel=/tower/.test(key)?'Tower':/unit/.test(key)?'Unit':'Customer';
    return {columns:[dimLabel,'Bookings','Total Sales','Average Cost'],rows:[...groups.entries()].map(([n,g])=>[n,g.count,g.total,g.count?Math.round(g.total/g.count):0]),moneyCols:[2,3]};
  }

  if (type==='monthly') {
    const groups=new Map();
    for(const r of receiptsForReport()){
      const month=(operationDate(r)||'').slice(0,7); if(!month) continue;
      const g=groups.get(month)||{count:0,total:0};
      g.count++; g.total+=minor(r); groups.set(month,g);
    }
    const rows=[...groups.entries()].sort().map(([month,g])=>[month,g.count,g.total]);
    return {columns:['Month','Receipts','Collection'],rows,moneyCols:[2]};
  }

  if (type==='stage-details') {
    const rows=(lists.installments||[]).flatMap(inst=>{
      const booking=bookingById[Number(inst.data?.booking)];
      if(!inFilters(booking,inst.data?.due)) return [];
      return [[booking?.title||'—', inst.title, inst.data?.due||'—', minor(inst), inst.status||'—']];
    });
    return {columns:['Booking','Installment','Due Date','Amount','Status'],rows,moneyCols:[3]};
  }

  if (type==='tds') {
    const rows=bookings.filter(confirmed).flatMap(b=>{
      const brokerId=b.data?.broker; if(!brokerId) return [];
      const {project}=chain(b);
      const master=(lists.broker_tds_masters||[]).find(t=>String(t.data?.project)===String(project?.id))||(lists.broker_tds_masters||[])[0];
      const rate=Number(master?.data?.tdsRate||0);
      const amount=minor(b);
      return [[customers[Number(b.data?.customer)]?.title||'—', partners[Number(brokerId)]?.title||'—', amount, rate, Math.round(amount*rate/100)]];
    });
    return {columns:['Customer','Broker','Booking Amount','TDS %','TDS Amount'],rows,moneyCols:[2,4]};
  }

  if (type==='demands') {
    const payments=new Map();
    for (const receipt of (lists.receipts||[]).filter(approved)) {
      const id=Number(receipt.data?.demand);
      payments.set(id,(payments.get(id)??0)+minor(receipt));
    }
    const today = filters.today ? new Date(filters.today) : new Date();
    const demandLines=(lists.demands||[]).filter(approved).flatMap(demand=>{
      const booking=bookingById[Number(demand.data?.booking)];
      if (!inFilters(booking,demand.data?.due)) return [];
      const billed=minor(demand);
      const received=payments.get(Number(demand.id))??0;
      const outstanding=billed-received;
      const dueDate=demand.data?.due?new Date(demand.data.due):null;
      const overdue=outstanding>0&&dueDate&&!Number.isNaN(+dueDate)?Math.max(0,Math.floor((today-dueDate)/86400000)):0;
      return [{demand,booking,billed,received,outstanding,overdue,dimension:dimensionOf(demand)}];
    });
    if (/due|outstanding|ageing|balance/.test(key) && !/wise/.test(key)) {
      const rows = demandLines.map(l => [
        customers[Number(l.booking?.data?.customer)]?.title || l.booking?.title || '—',
        l.booking?.title || ('#' + l.demand.id), l.demand.data?.due || '—',
        l.billed, l.received, l.outstanding, l.overdue]);
      return {columns: ['Customer', 'Booking', 'Due Date', 'Billed', 'Received', 'Outstanding', 'Days Overdue'], rows, moneyCols: [3, 4, 5]};
    }
    const groups = new Map();
    for (const l of demandLines) {
      const g = groups.get(l.dimension) || {billed: 0, received: 0, outstanding: 0, count: 0};
      g.billed += l.billed; g.received += l.received; g.outstanding += l.outstanding; g.count++;
      groups.set(l.dimension, g);
    }
    const dimLabel = /tower/.test(key) ? 'Tower' : /project/.test(key) ? 'Project' : /broker/.test(key) ? 'Broker' :
      /(plan|stage)/.test(key) ? 'Installment Plan' : 'Customer';
    return {columns: [dimLabel, 'Demands', 'Billed', 'Received', 'Outstanding'],
      rows: [...groups.entries()].map(([n, g]) => [n, g.count, g.billed, g.received, g.outstanding]), moneyCols: [2, 3, 4]};
  }

  return {columns:spec?.headers?.length?spec.headers:['Result'],rows:[],moneyCols:[],unsupported:true};
}
