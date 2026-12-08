const f=(key,label,type='text',required=false)=>({key,label,type,required});
const ref=(key,label,target,required=true)=>({...f(key,label,'ref',required),target});
const choice=(key,label,choices,required=true)=>({...f(key,label,'choice',required),choices});
const m=(label,group,icon,fields=[],approval=false,amount=false)=>({label,group,icon,fields,approval,amount});
export const modules={
 branches:m('Branches','Administration','⌂',[f('code','Branch code','text',true),f('city','City')]),
 departments:m('Departments','Administration','▤',[ref('branch','Branch','branches'),f('head','Department head')]),
 masters:m('Business masters','Administration','⚙',[f('category','Category','text',true),f('value','Value','text',true)]),
 leads:m('Leads','Sales & CRM','◎',[f('phone','Phone','tel'),f('email','Email','email'),f('source','Lead source'),f('stage','Sales stage','stage'),f('notes','Notes','textarea'),f('owner','Assigned team member','member')]),
 followups:m('Follow-ups','Sales & CRM','◷',[ref('lead','Lead','leads'),f('due','Due date','date',true),f('notes','Notes','textarea')]),
 visits:m('Site visits','Sales & CRM','⌖',[ref('lead','Lead','leads'),ref('project','Project','projects'),f('due','Visit date','date',true)]),
 projects:m('Projects','Property','▦',[ref('branch','Branch','branches',false),f('location','Location'),f('rera','Registration reference')]),
 towers:m('Towers','Property','▥',[ref('project','Project','projects'),f('floors','Floors','integer')]),
 units:m('Units & inventory','Property','▣',[ref('tower','Tower','towers'),f('floor','Floor'),f('area','Area (sq ft)','number'),f('unitType','Unit type'),f('location','Location')],false,true),
 parking:m('Parking master','Property','▣',[ref('project','Project','projects'),f('capacity','Number of spaces','integer',true)]),
 parking_allotments:m('Parking allotment','Post-sales','▣',[ref('parking','Parking category','parking'),ref('booking','Booking','bookings'),choice('kind','Allotment type',['Paid','Free'])],true),
 parking_releases:m('Parking release','Post-sales','↶',[ref('allotment','Parking allotment','parking_allotments'),f('reason','Reason','textarea',true)],true),
 customers:m('Customers','Sales & CRM','♙',[f('phone','Phone','tel'),f('email','Email','email'),f('address','Address','textarea'),ref('lead','Source lead','leads',false),f('dateOfBirth','Date of Birth','date'),f('anniversaryDate','Anniversary Date','date')]),
 quotes:m('Quotations','Sales & CRM','▧',[ref('lead','Lead','leads'),ref('unit','Unit','units'),f('valid','Valid until','date')],true,true),
 holds:m('Unit holds','Property','◷',[ref('unit','Unit','units'),ref('lead','Lead','leads'),f('until','Hold through (UTC date)','date',true)],true),
 bookings:m('Bookings','Sales & CRM','✓',[ref('customer','Applicant','customers'),ref('unit','Unit address','units'),f('date','Application date','date',true),f('registration','Registration number'),f('form','Form number'),ref('broker','Broker','partners',false),ref('hold','Unit hold','holds',false),ref('quote','Approved quotation','quotes',false)],true,true),
 transfers:m('Booking transfers','Sales & CRM','↔',[ref('booking','Booking','bookings'),ref('unit','Destination unit','units'),f('reason','Reason','textarea',true)],true),
 cancellations:m('Booking cancellations','Sales & CRM','×',[ref('booking','Booking','bookings'),f('reason','Reason','textarea',true)],true),
 agreements:m('Agreements & allotment','Post-sales','▤',[ref('booking','Booking','bookings'),f('date','Agreement date','date'),f('notes','Notes','textarea')],true),
 installments:m('Payment installments','Post-sales','◷',[ref('booking','Booking','bookings'),f('due','Due date','date',true)],true,true),
 handovers:m('Property handovers','Post-sales','✓',[ref('booking','Booking','bookings'),ref('agreement','Approved agreement','agreements'),f('date','Handover date','date',true),f('reference','Customer sign-off reference','text',true)],true),
 demands:m('Payment demands','Finance','₹',[ref('booking','Booking','bookings'),f('due','Due date','date',true),ref('installment','Payment installment','installments',false)],true,true),
 receipts:m('Payment receipts','Finance','₹',[ref('demand','Demand','demands'),f('mode','Payment method','text',true),f('reference','Reference','text',true),f('date','Payment date','date')],true,true),
 demand_notices:m('Demand & reminder log','Finance','▤',[ref('demand','Demand','demands'),choice('stage','Notice stage',['Demand','Reminder1','Reminder2','Termination','R3','R4']),choice('channel','Delivery channel',['Email','SMS','Letter']),f('date','Sent date','date',true),f('reference','Delivery reference','text',true)],true),
 receipt_reversals:m('Receipt reversals','Finance','↶',[ref('receipt','Receipt','receipts'),f('reason','Reason','textarea',true)],true),
 demand_voids:m('Demand voids','Finance','×',[ref('demand','Demand','demands'),f('reason','Reason','textarea',true)],true),
 finance:m('Finance register','Finance','▥',[f('kind','Voucher type','text',true),f('reference','Reference'),f('notes','Narration','textarea')],true,true),
 vendors:m('Vendors','Procurement','♙',[f('email','Email','email'),f('phone','Phone','tel'),f('tax','Tax reference')]),
 requisitions:m('Purchase requests','Procurement','▤',[ref('project','Project','projects'),f('notes','Items / specification','textarea',true)],true,true),
 orders:m('Purchase orders','Procurement','▧',[ref('vendor','Vendor','vendors'),ref('requisition','Requisition','requisitions',false),f('notes','Items / terms','textarea',true)],true,true),
 warehouses:m('Warehouses','Procurement','▦',[ref('project','Project','projects',false),f('location','Location')]),
 stock:m('Store movement register','Procurement','▣',[ref('order','Purchase order','orders',false),f('sku','Item SKU','text',true),f('quantity','Quantity','number',true),choice('direction','Movement type',['Receipt','Issue','Transfer']),ref('warehouse','Warehouse','warehouses'),ref('destination','Destination warehouse','warehouses',false)],true),
 construction:m('Construction work','Construction','▥',[ref('project','Project','projects'),ref('vendor','Contractor','vendors',false),{...f('progress','Progress %','number'),max:100},f('notes','Scope','textarea')],true,true),
 employees:m('Employees','People','♙',[ref('department','Department','departments',false),f('email','Email','email'),f('designation','Designation')]),
 attendance:m('Attendance','People','◷',[ref('employee','Employee','employees'),f('date','Work date','date',true),f('presence','Attendance status','text',true)]),
 payroll:m('Payroll register','People','₹',[ref('employee','Employee','employees'),f('period','Pay period','text',true)],true,true),
 partners:m('Channel partners','Sales & CRM','♧',[f('phone','Phone','tel'),f('email','Email','email')]),
 commissions:m('Commission register','Finance','₹',[ref('partner','Partner','partners'),ref('booking','Booking','bookings')],true,true),
 tickets:m('Service requests','Post-sales','☷',[ref('customer','Customer','customers'),f('priority','Priority'),f('notes','Description','textarea',true)]),
 documents:m('Document register','Post-sales','▤',[ref('customer','Customer','customers',false),f('reference','Document reference','text',true),f('notes','Notes','textarea')]),
 tasks:m('Tasks & reminders','Administration','✓',[f('due','Due date','date',true),f('notes','Description','textarea')]),
 project_types:m('Project Types','Masters','⌂',[f('projectType','Project Type','text',true)]),
 area_types:m('Area Types','Masters','⌂',[f('unit','Area Measurement Unit','text',true)]),
 currencies:m('Currencies','Masters','₹',[f('currencyName','Currency Name','text',true),f('code','Code')]),
 professions:m('Professions','Masters','♙',[f('professionName','Profession Name','text',true)]),
 countries:m('Countries','Masters','◎',[f('countryName','Country Name','text',true),f('abbreviation','Abbreviation')]),
 company_banks:m('Company Banks','Masters','▦',[f('companyName','Company Name','text',true),f('bankName','Bank Name','text',true),f('accountNo','A/c-No'),f('branchAddress','Branch Address','textarea'),f('ifscCode','IFSC Code')]),
 customer_banks:m('Customer Banks','Masters','▦',[f('bankName','Bank Name','text',true),f('accountNo','A/c-No')]),
 loan_banks:m('Loan Banks','Masters','▦',[f('bankName','Bank Name','text',true),f('accountNo','A/c-No')]),
 letter_heads:m('Letter Heads','Masters','▤',[ref('project','Project','projects',false),choice('headerType','Header Type',['Computer Generated','Own Header']),f('headerWidth','Own Header')]),
 doc_types:m('Document Types','Masters','▤',[ref('project','Project','projects',false),f('documentName','Document','text',true),choice('documentFrom','Document From',['Individual','Firm or Company']),choice('mandatory','Mandatory',['Yes','No']),choice('docType','Document Type',['On Booking','On Allotment','On Possession','On Transfer','On Surrender','On Cancel']),f('description','Description','textarea')]),
 project_stages:m('Project Stages','Project Setup','▦',[ref('project','Project','projects',true),f('totalStages','Number of Stages','integer',true)]),
 booking_amounts:m('Booking Amounts','Project Setup','₹',[ref('project','Project','projects',true),f('unitTypeGroup','Unit Type Group'),f('unitType','Project Unit Type'),ref('paymentPlan','Payment Plan','installments',false),f('amount','Amount','number',true)]),
 other_charges:m('Other Charges','Project Setup','₹',[choice('otherChargeType','Other Charge Type',['Other Charge','(Terrace/ Garden/ Extra) Area Charge']),ref('project','Project','projects',false),f('chargeName','Name of Charge','text',true),choice('chargeType','Charge Type',['In %','Per Area','In Fix']),choice('amountCalculate','Amount Calculate',['Basic Price','After Inaugural Discount Basic','After All Discount']),choice('mandatory','Mandatory',['Yes','No']),choice('parking','Parking',['Yes','No']),choice('inventoryBase','Inventory Base',['Yes','No']),choice('multipleBooking','Multiple Booking',['Yes','No']),choice('alteration','Alteration',['Yes','No']),choice('isAgreement','Is Agreement',['Yes','No']),f('amount','Amount','number',true),f('effectiveDate','Effective Date','date'),f('description','Description','textarea')]),
 plc_charges:m('PLC Charges','Project Setup','₹',[ref('project','Project','projects',false),f('chargeName','Name of Charge','text',true),choice('chargeType','Charge Type',['In %','Per Area','Fixed']),choice('amountCalculate','Amount Calculate',['Basic Price','After Inaugural Discount Basic','After All Discount']),f('amount','Amount','number',true),f('effectiveDate','Effective Date','date'),f('description','Description','textarea')]),
 extra_addon_masters:m('Extra Add-On Charge Masters','Project Setup','₹',[ref('project','Project','projects',true),f('chargeName','Charge Name','text',true),choice('chargeType','Charge Type',['Bounce','Parking','Holding Charges','Penalty','Other']),choice('amountType','Amount Type',['In Fix','Per Area','In Percentage','Increase Area']),f('amount','Amount','number',true),choice('display','Display',['Yes','No']),choice('rateType','Rate Type',['Old Area','New Area']),choice('dateType','Date Type',['Possession','Customer Wise Date']),choice('receivingType','Receiving Type',['Receiving','Pay'])]),
 customer_extra_charges:m('Customer Extra Charges','Project Setup','₹',[ref('project','Project','projects',false),ref('paymentPlan','Payment Plan','installments',false),ref('tower','Tower','towers',false),f('registrationNo','Registration No.'),f('firstName','First Name'),f('unitAddress','Unit Address'),f('chargeType','Addon Extra Charge Type'),f('areaRate','Area Measurement & Rate','number'),f('effectiveDate','Effected Date','date'),f('parkingRate','Parking Rate & Quantity','number'),f('quantity','Parking Quantity','number'),f('chargeAmount','Addon Extra Charge Amount','number'),f('remarks','Remark','textarea')]),
 ifms_charges:m('IFMS Charges','Project Setup','₹',[ref('project','Project','projects',true),f('name','Name','text',true),f('amount','Amount','number',true),f('effectiveDate','Effective Date','date'),f('description','Description','textarea'),choice('rateType','Rate Type',['Fix','Per Area'])]),
 tax_masters:m('Tax Masters','Finance','₹',[ref('project','Project','projects',false),f('effectiveDate','Effective Date','date'),choice('calculationBasis','S Tax Calculation',['Demand Basis','Receipt Basis']),f('taxCode','Tax Code'),f('serviceTax','Service Tax','number'),f('surcharge','Surcharge','number'),f('educationCess','Education Cess','number'),f('swachhBharat','Swachh Bharat','number'),choice('addOn','Add On',['No','Yes']),f('description','Description','textarea'),choice('statusFlag','Active',['Active','Deactive']),choice('freezing','Freezing',['Yes','No']),choice('manageAdvanced','Manage Advanced',['Yes','No'])]),
 completion_certificates:m('Completion Certificates','Project Setup','▤',[ref('project','Project','projects',true),f('certificateNo','Certificate No.'),f('issueDate','Issue Date','date')]),
 gst_slabs:m('GST Slabs','Finance','₹',[f('financialYear','Financial Year'),f('fromDate','From Date','date'),f('toDate','To Date','date'),f('code','Code','text',true),f('itemName','Item Name'),ref('project','Project','projects',false),f('gstCode','GST Code'),f('igst','IGST (%)','number'),f('cgst','CGST (%)','number'),f('sgst','SGST (%)','number'),f('ugst','UTGST (%)','number'),f('description','Description','textarea')]),
 transfer_fees:m('Transfer Fees','Finance','₹',[ref('project','Project','projects',true),choice('plcType','PLC Type',['In %','Fixed','Area wise']),f('times','No. Of Transfer','integer'),f('amount','Amount','number',true),f('date','Date','date')]),
 transfer_taxes:m('Transfer Taxes','Finance','₹',[ref('project','Project','projects',true),f('taxRate','Tax Rate (%)','number',true),f('effectiveDate','Effective Date','date')]),
 email_heads:m('Email Heads','Communications','✉',[ref('project','Project','projects',false),f('type','Type'),f('subject','Subject','text',true),f('template','Email Template','textarea'),choice('customer','Customer',['Yes','No']),choice('adminFlag','Admin',['Yes','No']),f('recipientEmail','Email Recipient Mail Id'),choice('activeFlag','Active',['True','False'])]),
 sms_heads:m('SMS Heads','Communications','✉',[ref('project','Project','projects',false),f('type','Type'),f('subject','Subject','text',true),f('smsDetail','SMS detail','textarea'),choice('enableFlag','Enable',['Yes','No'])]),
 sms_subjects:m('SMS Subjects','Communications','✉',[f('templateTitle','Title','text',true),f('template','Template','textarea')]),
 mail_setups:m('Mail Setups','Communications','✉',[f('setupType','Setup Type'),f('host','Host(URL)','text',true),f('fromName','From Name'),f('emailId','E-Mail Id','email',true),f('password','Password','password',true),f('port','Port','text',true),choice('defaultFlag','Default',['Yes','No']),choice('sslFlag','SSL',['Yes','No']),f('cc','CC'),f('bcc','BCC')]),
 sms_setups:m('SMS Setups','Communications','✉',[f('url','URL'),f('sender','Sender'),choice('activeFlag','Active',['Active','Deactive']),choice('addDigitFlag','Adddigit',['Yes','No'])]),
 letter_formats:m('Letter Formats','Communications','▤',[ref('project','Project','projects',false),f('subject','Subject','text',true),choice('headerType','Header Type',['Computer Generated','Own Header']),choice('letterType','Type',['All','Loan','Self']),f('headerWidth','Header Width'),choice('isRefNo','Is Ref No',['No','Yes']),f('prefixRefNo','Prefix Ref.'),choice('isDuplicateRefNo','Is Duplicate Ref No',['No','Yes']),f('body','Letter Body','textarea')]),
 cheque_deposits:m('Cheque Deposits','Finance','▦',[ref('project','Project','projects',false),ref('customer','Customer','customers',false),f('chequeNo','Cheque No.','text',true),f('bankName','Bank Name','text',true),f('depositDate','Deposit Date','date',true),f('amount','Amount','number',true),choice('statusFlag','Status',['Deposited','Cleared','Bounced','Represented'])]),
 cheque_status_changes:m('Cheque Status Changes','Finance','▦',[ref('cheque','Cheque','cheque_deposits',true),ref('project','Project','projects',false),choice('newStatus','New Status',['Cleared','Bounced','Hold']),f('changeDate','Change Date','date'),f('holdRemark','Hold Remark','textarea')]),
 cheque_representations:m('Cheque Representations','Finance','▦',[ref('cheque','Cheque','cheque_deposits',true),f('representDate','Represent Date','date',true),f('charges','Charges','number'),f('remarks','Remarks','textarea')]),
 interest_schedules:m('Interest Schedules','Finance','₹',[ref('project','Project','projects',true),f('interestRate','Interest Rate (%)','number',true),f('effectiveDate','Effective Date','date'),choice('dateOn','Interest Date On',['Booking Date','Allotment Date','Installment Date']),choice('interestBasis','Interest Basis',['Simple','Daily'])]),
 interest_masters:m('Interest Masters','Finance','₹',[ref('project','Project','projects',true),ref('installment','Installment','installments',false),f('interestValue','Interest Value (%)','number',true),f('effectiveDate','Effective Date','date'),choice('dateOn','Interest Date On',['Booking Date','Allotment Date','Installment Date']),choice('interestType','Interest Type',['Simple Interest','Compound Interest'])]),
 customer_interest:m('Customer Interest','Finance','₹',[ref('project','Project','projects',false),ref('customer','Customer','customers',false),ref('demand','Demand','demands',false),f('registrationNo','Registration No.'),f('firstName','First Name'),f('unitAddress','Unit Address'),f('interestAmount','Interest Amount','number'),f('appliedDate','Applied Date','date'),f('remarks','Remarks','textarea')]),
 interest_waivers:m('Interest Waivers','Finance','₹',[ref('project','Project','projects',false),ref('customer','Customer','customers',false),f('type','Type'),f('registrationNo','Registration No.'),f('firstName','First Name'),f('unitAddress','Unit Address'),f('waivedAmount','Waived Amount','number',true),f('waiverDate','Waiver Date','date'),f('reason','Reason','textarea')]),
 grace_periods:m('Grace Periods','Finance','◷',[ref('project','Project','projects',false),ref('installment','Installment','installments',false),ref('customer','Customer','customers',false),f('graceDays','Grace Period (Days)','integer',true),f('bufferDays','Buffer Grace Period (Days)','integer'),f('effectiveDate','Effective Date','date')]),
 document_dispatches:m('Document Dispatches','Post-sales','▤',[ref('project','Project','projects',false),ref('customer','Customer','customers',false),f('documentType','Document Type','text',true),choice('dispatchType','Dispatch Type',['Courier','Hand Delivery','Email','Speed Post']),f('dispatchDate','Dispatch Date','date'),f('registrationNo','Registration No.'),f('firstName','First Name'),f('unitAddress','Unit Address'),f('trackingNo','Tracking No.'),f('remarks','Remarks','textarea')]),
 loan_details:m('Loan Details','Finance','₹',[ref('project','Project','projects',false),ref('customer','Customer','customers',false),f('loanType','Type'),choice('loanStatus','Loan Status',['Applied','Approved','Disbursed','Rejected']),f('bankName','Bank Name'),f('branchName','Branch Name'),f('contactPerson','Contact Person'),f('contactNo','Contact No.'),f('loanAmount','Loan Amount','number'),f('disbursedAmount','Disbursed Amount','number'),f('disbursementDate','Disbursement Date','date')]),
 welcome_letters:m('Welcome Letters','Post-sales','✉',[ref('project','Project','projects',false),ref('customer','Customer','customers',false),f('welcomeDate','Welcome Date','date'),choice('channel','Channel',['Print','Email']),f('remarks','Remarks','textarea')]),
 tripartite_agreements:m('Tripartite Agreements','Post-sales','▤',[ref('project','Project','projects',false),ref('customer','Customer','customers',false),ref('booking','Booking','bookings',false),f('bankName','Bank Name'),f('agreementDate','Agreement Date','date'),f('remarks','Remarks','textarea')]),
 user_letters:m('User Letters','Post-sales','▤',[ref('project','Project','projects',false),ref('customer','Customer','customers',false),f('letterType','Letter Type'),f('subject','Subject','text',true),f('body','Letter Body','textarea'),f('letterDate','Letter Date','date')]),
 address_prints:m('Address Prints','Post-sales','▤',[ref('project','Project','projects',false),ref('customer','Customer','customers',false),choice('addressType','Address Type',['Present Address','Permanent Address','Correspondence Address']),f('copies','Copies','integer'),f('fromRegNo','From Registration No.'),f('toRegNo','To Registration No.')]),
 broker_project_mappings:m('Broker Project Mappings','Broker','▦',[ref('broker','Broker','partners',true),ref('project','Project','projects',true),f('commissionRate','Commission Rate (%)','number')]),
 sub_broker_mappings:m('Sub Broker Mappings','Broker','▦',[ref('broker','Broker','partners',true),ref('subBroker','Sub Broker','partners',true),f('commissionShare','Commission Share (%)','number')]),
 broker_tds_masters:m('Broker TDS Masters','Broker','₹',[ref('project','Project','projects',false),f('tdsRate','TDS (%)','number',true),choice('applyServiceTax','Apply S Tax',['Yes','No']),f('fromDate','From','date'),f('toDate','To','date')]),
 broker_service_taxes:m('Broker Service Taxes','Broker','₹',[ref('project','Project','projects',false),f('taxRate','Service Tax (%)','number',true),f('effectiveDate','Date','date')]),
 email_histories:m('Email Histories','Communications','✉',[ref('project','Project','projects',false),f('recipientName','Send To Name'),f('subject','Subject'),f('emailFrom','Email From','email'),f('emailTo','Email To','email',true),f('sentDate','Sent Date','date'),choice('statusFlag','Status',['Sent','Failed','Pending'])]),
 sms_histories:m('SMS Histories','Communications','✉',[ref('project','Project','projects',false),f('recipientName','Send To Name'),f('subject','Subject'),f('mobileNo','Mobile No.'),f('message','Message','textarea'),f('sentDate','Sent Date','date'),choice('statusFlag','Status',['Sent','Failed','Pending'])]),
 address_groups:m('Address Groups','Communications','▤',[f('groupName','Group Name','text',true),f('description','Description','textarea')]),
 address_book_entries:m('Address Book','Communications','▤',[ref('group','Group','address_groups',false),f('name','Name','text',true),f('landlineNo','LandLine No.'),f('mobileNo','Mobile No.'),f('email','Email','email'),f('address','Address','textarea'),f('district','District'),f('city','City'),f('state','State'),f('companyName','Company Name'),f('website','Website'),f('remarks','Remark','textarea')]),
 possession_dates:m('Possession Dates','Post-sales','◷',[ref('project','Project','projects',false),ref('tower','Tower','towers',false),ref('customer','Customer','customers',false),ref('booking','Booking','bookings',false),f('registrationNo','Registration No.'),f('firstName','First Name'),f('unitAddress','Unit Address'),f('possessionDate','Possession Date','date',true)]),
 penalty_configs:m('Penalty Configurations','Post-sales','₹',[ref('project','Project','projects',true),f('fromBookingDate','Booking Date From','date'),f('toBookingDate','Booking Date To','date'),choice('effectiveOn','Effective Date On',['Allotment Date','Booking Date']),choice('penaltyType','Penalty Type',['Fixed','Percentage','Area (Sq. feet)']),f('amount','Amount','number',true),choice('possessionBasis','Possession',['Period(in months)','Date','Possession Date']),f('periodMonths','Period (in months)','integer')]),
 customer_penalties:m('Customer Penalties','Post-sales','₹',[ref('project','Project','projects',false),ref('customer','Customer','customers',false),ref('booking','Booking','bookings',false),f('registrationNo','Registration No.'),f('firstName','First Name'),f('unitAddress','Unit Address'),f('penaltyAmount','Penalty Amount','number',true),f('penaltyDate','Penalty Date','date'),f('reason','Reason','textarea')]),
 holding_charge_masters:m('Holding Charge Masters','Post-sales','₹',[ref('project','Project','projects',true),f('effectiveFrom','Effective From Date','date'),f('effectiveTo','Effective To Date','date'),choice('penaltyType','Penalty Type',['Fixed','Percentage','Area (Sq. feet)']),choice('penaltyMode','Penalty Mode',['Monthly','One Time']),f('amount','Amount','number',true)]),
 noc_requests:m('NOC Requests','Post-sales','▤',[ref('project','Project','projects',false),ref('customer','Customer','customers',false),ref('booking','Booking','bookings',false),f('registrationNo','Registration No.'),f('customerName','First Name'),f('unitAddress','Unit Address'),f('nocDays','NOC Days','integer'),f('requestDate','Request Date','date'),choice('statusFlag','Status',['Requested','Approved','Rejected']),f('remark','Remark','textarea')]),
 noc_payments:m('NOC Payments','Post-sales','₹',[ref('noc','NOC Request','noc_requests',false),ref('customer','Customer','customers',false),f('amount','Amount','number',true),f('paymentDate','Payment Date','date'),f('mode','Payment Mode'),f('reference','Reference'),f('remarks','Remarks','textarea')]),
 registration_charges:m('Registration Charges','Post-sales','₹',[ref('project','Project','projects',true),f('registrationNo','Registration No.'),f('customerName','First Name'),f('unitAddress','Unit Address'),f('chargeAmount','Charge Amount','number',true),f('stampDutyPercent','Stamp Duty (%)','number'),f('effectiveDate','Effective Date','date')]),
 reminder_configs:m('Reminder Configurations','Communications','◷',[choice('stage','Reminder Stage',['Demand','Reminder1','Reminder2','Termination','R3','R4']),f('daysBeforeDue','Days Before Due','integer',true),choice('activeFlag','Active',['Yes','No'])]),
 customer_openings:m('Customer Openings','Finance','₹',[ref('customer','Customer','customers',true),f('openingAmount','Opening Amount','number',true),f('openingDate','Opening Date','date'),f('remarks','Remarks','textarea')]),
 invoice_generation:m('Invoices','Finance','▤',[ref('customer','Customer','customers',false),ref('demand','Demand','demands',false),f('invoiceNo','Invoice No.','text',true),f('invoiceDate','Invoice Date','date'),f('amount','Amount','number',true),f('taxAmount','Tax Amount','number')]),
 invoice_reversals:m('Invoice Reversals','Finance','▤',[ref('invoice','Invoice','invoice_generation',true),f('reversalDate','Reversal Date','date',true),f('reason','Reason','textarea',true)]),
 itc_configs:m('ITC Configurations','Finance','₹',[ref('project','Project','projects',true),f('gstin','GSTIN'),f('itcPercent','ITC (%)','number')]),
 receipt_series:m('Receipt Series','Masters','▦',[f('prefix','Prefix','text',true),f('startingNo','Starting No.','integer',true),choice('resetYearly','Reset Yearly',['Yes','No'])]),
 registration_series:m('Registration Series','Masters','▦',[f('prefix','Prefix','text',true),f('startingNo','Starting No.','integer',true),f('format','Format')]),
 customer_classifications:m('Customer Classifications','Masters','♙',[f('classificationName','Classification Name','text',true),f('description','Description','textarea')]),
 group_assignments:m('Group Assignments','Administration','♙',[f('groupName','Group Name','text',true),ref('employee','Employee','employees',false),f('remarks','Remarks','textarea')]),
 address_owners:m('Address Owners','Masters','⌂',[f('ownerName','Owner Name','text',true),choice('ownerType','Owner Type',['Individual','Firm or Company','Address Owner']),f('contactNo','Contact No.')]),
 locations:m('Locations','Masters','◎',[ref('project','Project','projects',false),f('locationName','Location Name','text',true),f('description','Description','textarea')]),
 provisional_allotments:m('Provisional Allotments','Post-sales','▤',[ref('customer','Customer','customers',false),ref('project','Project','projects',false),ref('booking','Booking','bookings',false),f('allotmentDate','Allotment Date','date'),f('remarks','Remarks','textarea')]),
 agreement_cancellations:m('Agreement Cancellations','Post-sales','▤',[ref('agreement','Agreement','agreements',true),f('cancellationDate','Cancellation Date','date'),f('reason','Reason','textarea',true)]),
 duplicate_receipts:m('Duplicate Receipts','Finance','▤',[ref('receipt','Receipt','receipts',true),f('copyDate','Copy Date','date'),f('remarks','Remarks','textarea')]),
 penalty_payments:m('Penalty Payments','Finance','₹',[ref('customer','Customer','customers',false),ref('penalty','Customer Penalty','customer_penalties',false),f('amount','Amount','number',true),f('paymentDate','Payment Date','date'),f('mode','Payment Mode'),f('reference','Reference')]),
 journal_entries:m('Journal Entries','Finance','▦',[ref('fromCustomer','From Customer','customers',false),ref('toCustomer','To Customer','customers',false),ref('demand','Demand','demands',false),f('amount','Amount','number',true),f('entryDate','Entry Date','date'),f('remarks','Remarks','textarea')]),
 debit_credits:m('Debit / Credit Entries','Finance','▦',[ref('customer','Customer','customers',false),choice('type','Type',['Debit','Credit']),f('amount','Amount','number',true),f('date','Date','date'),f('reference','Reference'),f('remarks','Remarks','textarea')]),
 journal_reversals:m('Journal Reversals','Finance','▦',[ref('journal','Journal Entry','journal_entries',true),f('reversalDate','Reversal Date','date',true),f('reason','Reason','textarea',true)]),
 receipt_resets:m('Receipt Resets','Finance','▤',[ref('receipt','Receipt','receipts',true),f('resetDate','Reset Date','date'),f('reason','Reason','textarea')]),
 receipt_challans:m('Receipt Challans','Finance','▤',[f('challanNo','Challan No.','text',true),ref('receipt','Receipt','receipts',false),f('assignedDate','Assigned Date','date'),f('remarks','Remarks','textarea')]),
 surrender_restores:m('Surrender Restores','Post-sales','▤',[ref('cancellation','Cancellation','cancellations',true),f('restoreDate','Restore Date','date'),f('reason','Reason','textarea')]),
 applicant_changes:m('Applicant Changes','Post-sales','▤',[ref('customer','Customer','customers',false),choice('changeType','Change Type',['Addition','Deletion']),f('requestDate','Request Date','date'),f('reason','Reason','textarea'),choice('statusFlag','Status',['Pending','Approved','Rejected'])]),
 email_tests:m('Email Tests','Communications','✉',[f('recipientEmail','Recipient E-Mail','email',true),f('subject','Subject'),f('testDate','Test Date','date'),choice('statusFlag','Status',['Sent','Failed','Pending']),f('remarks','Remarks','textarea')]),
 email_config_tests:m('Email Configuration Tests','Communications','✉',[f('setupType','Setup Type'),f('testDate','Test Date','date'),choice('statusFlag','Status',['Success','Failed']),f('remarks','Remarks','textarea')]),
 short_codes:m('Short Codes','Communications','✉',[f('code','Code','text',true),f('description','Description','textarea'),choice('activeFlag','Active',['Yes','No'])]),
 excel_imports:m('Excel Imports','Communications','▦',[choice('importType','Import Type',['Customers','Bookings','Units','Opening Balances','Address Book']),f('fileName','File Name','text',true),f('importedCount','Imported Count','integer'),f('importDate','Import Date','date'),f('remarks','Remarks','textarea')]),
 ip_security_configs:m('IP Security','Administration','♙',[choice('enabledFlag','Security Enabled',['Yes','No']),f('allowedIps','Allowed IP Addresses','textarea'),f('remarks','Remarks','textarea')]),
 ip_addresses:m('IP Addresses','Administration','♙',[f('ipAddress','IP Address','text',true),f('description','Description','textarea'),choice('activeFlag','Active',['Yes','No'])]),
 manager_assignments:m('Manager Assignments','Administration','♙',[ref('employee','Employee','employees',true),ref('manager','Manager','employees',true),f('effectiveDate','Effective Date','date')]),
 teams:m('Teams','Administration','♙',[f('teamName','Team Name','text',true),ref('teamHead','Team Head','employees',false),f('description','Description','textarea')]),
 team_heads:m('Team Heads','Administration','♙',[ref('team','Team','teams',true),ref('employee','Employee','employees',true),f('effectiveDate','Effective Date','date')]),
 applicant_deletions:m('Applicant Deletions','Post-sales','♙',[ref('customer','Customer','customers',true),f('deletionDate','Deletion Date','date'),f('reason','Reason','textarea',true)]),
 receipt_locks:m('Receipt Locks','Finance','▦',[ref('receipt','Receipt','receipts',true),f('lockDate','Lock Date','date'),f('lockedBy','Locked By'),f('remarks','Remarks','textarea')]),
 addon_waivers:m('Add-On Waivers','Finance','₹',[ref('customer','Customer','customers',false),ref('extraCharge','Customer Extra Charge','customer_extra_charges',false),f('waivedAmount','Waived Amount','number',true),f('waiverDate','Waiver Date','date'),f('reason','Reason','textarea')]),
 timely_discounts:m('Timely Discounts','Finance','₹',[ref('customer','Customer','customers',false),ref('booking','Booking','bookings',false),f('discountPercent','Discount (%)','number'),f('discountAmount','Discount Amount','number'),f('effectiveDate','Effective Date','date')]),
 addon_cancellations:m('Add-On Cancellations','Finance','₹',[ref('extraCharge','Customer Extra Charge','customer_extra_charges',true),f('cancellationDate','Cancellation Date','date'),f('reason','Reason','textarea')]),
 email_subjects:m('Email Subjects','Communications','✉',[f('subject','Subject','text',true),f('description','Subject Description','textarea',true)])
};
export const moduleKeys=Object.keys(modules);
export const moduleDefaults={
 holds:'units',transfers:'bookings',cancellations:'bookings',installments:'demands',
 handovers:'agreements',receipt_reversals:'receipts',demand_voids:'demands',warehouses:'stock',
 parking:'projects',parking_allotments:'projects',parking_releases:'projects',demand_notices:'demands',
 project_stages:'projects',booking_amounts:'projects',other_charges:'projects',plc_charges:'projects',
 extra_addon_masters:'projects',customer_extra_charges:'customers',ifms_charges:'projects',
 tax_masters:'projects',completion_certificates:'projects',gst_slabs:'projects',transfer_fees:'projects',
 transfer_taxes:'projects',letter_heads:'projects',doc_types:'documents',
 cheque_status_changes:'cheque_deposits',cheque_representations:'cheque_deposits',
 interest_schedules:'projects',interest_masters:'projects',customer_interest:'customers',
 interest_waivers:'customers',grace_periods:'projects',document_dispatches:'documents',
 loan_details:'customers',welcome_letters:'customers',tripartite_agreements:'agreements',
 user_letters:'customers',address_prints:'customers',
 broker_project_mappings:'partners',sub_broker_mappings:'partners',broker_tds_masters:'partners',
 broker_service_taxes:'partners',email_histories:'customers',sms_histories:'customers',
 address_groups:'customers',possession_dates:'projects',
 penalty_configs:'projects',customer_penalties:'customers',holding_charge_masters:'projects',
 noc_requests:'customers',noc_payments:'noc_requests',registration_charges:'projects',
 reminder_configs:'demands',customer_openings:'customers',invoice_generation:'customers',
 invoice_reversals:'invoice_generation',itc_configs:'projects',receipt_series:'receipts',
 registration_series:'bookings',customer_classifications:'customers',group_assignments:'employees',
 address_owners:'projects',locations:'projects',
 cheque_status_changes:'cheque_deposits',cheque_representations:'cheque_deposits',
 interest_schedules:'projects',interest_masters:'projects',customer_interest:'customers',
 interest_waivers:'customers',grace_periods:'projects',document_dispatches:'documents',
 loan_details:'customers',welcome_letters:'customers',tripartite_agreements:'agreements',
 user_letters:'customers',address_prints:'customers',
 duplicate_receipts:'receipts',penalty_payments:'customer_penalties',journal_entries:'receipts',
 debit_credits:'receipts',journal_reversals:'journal_entries',receipt_resets:'receipts',
 receipt_challans:'receipts',surrender_restores:'cancellations',applicant_changes:'customers',
 agreement_cancellations:'agreements',provisional_allotments:'bookings',email_tests:'email_heads',
 email_config_tests:'mail_setups',short_codes:'sms_subjects',excel_imports:'customers',
 ip_addresses:'employees',manager_assignments:'employees',teams:'employees',team_heads:'teams',
 applicant_deletions:'customers',receipt_locks:'receipts',addon_waivers:'customer_extra_charges',
 timely_discounts:'customers',addon_cancellations:'customer_extra_charges',email_subjects:'email_heads'
};
export const stages=['New','Contacted','Qualified','Site visit','Negotiation','Won','Lost'];
export const permissionActions=['read','write','submit','approve','manage'];
export function can(role,action,opts={}){if(Array.isArray(opts.permissions))return opts.permissions.some(p=>(p.module===opts.module||p.module==='*')&&p.action===action);return ({admin:['read','write','submit','approve','manage'],maker:['read','write','submit'],checker:['read','approve'],viewer:['read']}[role]||[]).includes(action)}
export function moneyMinor(v){const s=String(v??'0'); if(!/^\d{1,10}(\.\d{1,2})?$/.test(s))throw Error('Enter a valid positive amount (up to 2 decimals)');const [a,b='']=s.split('.');return Number(a)*100+Number(b.padEnd(2,'0'));}
export function validDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0,10)===value;
}

export function validate(module,body) {
  if (!Object.hasOwn(modules,module)) throw Error('Unknown module');
  const spec=modules[module];
  const title=String(body.title??'').trim();
  if (!title||title.length>200) throw Error('Title is required (max 200 characters)');
  const data={};

  for (const field of spec.fields) {
    const input=body.data?.[field.key];
    const value=String(input??'').trim();
    if (!value) {
      if (field.required) throw Error(field.label+' is required');
      continue;
    }
    if (field.type==='ref'||field.type==='member') {
      const id=Number(value);
      if (!Number.isSafeInteger(id)||id<1||id>4294967295) throw Error('Invalid '+field.label);
      data[field.key]=id;
      continue;
    }
    if (value.length>(field.type==='textarea'?4000:250)) throw Error(field.label+' is too long');
    if (field.type==='number'&&(!/^\d+(\.\d{1,4})?$/.test(value)||!Number.isFinite(Number(value)))) throw Error('Invalid '+field.label);
    if (field.max!==undefined&&Number(value)>field.max) throw Error(field.label+' cannot exceed '+field.max);
    if (field.type==='integer'&&!/^[1-9]\d{0,8}$/.test(value)) throw Error('Enter a positive whole number for '+field.label.toLowerCase());
    if (field.type==='date'&&!validDate(value)) throw Error('Invalid date');
    if (field.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) throw Error('Invalid email');
    if (field.type==='stage'&&!stages.includes(value)) throw Error('Invalid stage');
    if (field.type==='choice'&&!field.choices.includes(value)) throw Error('Invalid '+field.label);
    data[field.key]=value;
  }

  if (module==='stock') {
    if (!/^\d{1,12}(\.\d{1,4})?$/.test(data.quantity)||Number(data.quantity)<=0) throw Error('Enter a positive quantity');
    if (data.direction==='Transfer'&&(!data.destination||data.warehouse===data.destination)) throw Error('Select a different destination warehouse');
    if (data.direction!=='Transfer'&&data.destination) throw Error('Destination warehouse is for transfers');
    data.sku=data.sku.toUpperCase();
  }
  const amount=spec.amount?moneyMinor(body.amount):0;
  if (spec.amount&&amount<=0) throw Error('Amount must be greater than zero');
  return {title,data,amount};
}
export function nextStatus(spec,status,action){if(action==='submit'&&spec.approval&&['draft','rejected'].includes(status))return 'pending';if(action==='approve'&&spec.approval&&status==='pending')return 'approved';if(action==='reject'&&spec.approval&&status==='pending')return 'rejected';if(action==='archive'&&!spec.approval&&status==='active')return 'archived';if(action==='restore'&&!spec.approval&&status==='archived')return 'active';throw Error('Invalid state transition');}
