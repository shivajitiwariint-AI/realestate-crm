'use client';

import {useEffect,useId,useRef} from 'react';
import {can,modules} from '../lib/catalog.js';
import {siteName} from '../lib/brand.js';
import legacyData from '../lib/legacy-pages.json';
import {reports} from './reports.js';

const group=(label,children)=>({label,children});
const link=(page,label)=>({page,label:label??modules[page]?.label});

const primaryNavigation=[
  link('dashboard','Dashboard'),
  group('Masters',[link('platform','Company setup'),link('branches'),link('departments'),link('masters'),link('projects'),link('towers')]),
  group('CRM',[link('leads'),link('followups'),link('visits'),link('customers'),link('partners'),link('tasks')]),
  group('Sales',[link('bookings-new','New booking'),link('bookings'),link('quotes'),link('transfers'),link('cancellations')]),
  group('Inventory',[link('units'),link('holds'),link('parking'),link('parking_allotments'),link('parking_releases'),link('stock'),link('warehouses')]),
  group('Post-sales',[link('agreements'),link('installments'),link('handovers'),link('documents'),link('tickets')]),
  group('Finance',[link('receipts-new','Payment receipt'),link('receipts'),link('demands'),link('demand_voids'),link('receipt_reversals'),link('demand_notices'),link('commissions'),link('finance')]),
  group('Purchase',[link('vendors'),link('requisitions'),link('orders')]),
  group('Construction',[link('construction')]),
  group('HR',[link('employees'),link('attendance'),link('payroll')]),
  group('Reports',[
    link('report-collection-summary','Collection report'),link('report-collections','Collections & aging'),link('report-stock','Warehouse balances')
  ]),
  group('Admin',[link('password','Change password'),link('users','User access'),link('audit','Audit history')])
];

const existingPageByHref={
  'CompanyMaster.aspx':'platform',
  'Department.aspx':'departments',
  'EmpDetail.aspx':'employees',
  'Document_Master.aspx':'documents',
  'Cust_Role.aspx':'users',
  'ChangePassword.aspx':'password',
  'Projectdetails.aspx':'projects',
  'ProjectReport.aspx':'projects',
  'TowerCreate.aspx':'towers',
  'PaymentPlanMaster.aspx':'installments',
  'SetInstallment.aspx':'installments',
  '4QTRealitypanel/RegistrationForm_version.aspx':'bookings-new',
  '4QTRealitypanel/RegistrationForm_Report.aspx':'bookings',
  'DateWiseBookingStatus.aspx':'bookings',
  'PaymentPlanReport_All.aspx':'customers',
  'CustomerDetail.aspx':'customers',
  'SearchApplicantReport.aspx':'customers',
  'Payment.aspx':'receipts-new',
  'Payment_DetailsRecdFromCust.aspx':'receipts',
  'DemandRaise_Stage.aspx':'demands',
  'DemandUnraise_Request.aspx':'demand_voids',
  'Surrender_Applicant.aspx':'cancellations',
  'Transfer_Applicant.aspx':'transfers',
  'UnitShiftingProcess.aspx':'transfers',
  '4QTRealitypanel/AllotmentInfo.aspx':'agreements',
  'Search_Allotment.aspx':'agreements',
  'HandoverMaster.aspx':'handovers',
  '4QTRealitypanel/Brokerdetails.aspx':'partners',
  'BrokerInvestment.aspx':'holds',
  'TaskManagement/TaskAssignment.aspx':'tasks',
  'Combine_Collection_Report.aspx':'report-collection-summary',
  'CustomerWiseBalance.aspx':'report-collections',
  'Dues_Combine_Report.aspx':'report-collections',
  'CompanyWiseStockReport.aspx':'report-stock',
  'PrintTotalAddress.aspx':'units',
  'Cancel_Bill.aspx':'receipt_reversals',
  'DemandUnraise_Request.aspx':'demand_voids',
  '4QTRealitypanel/AddProjectType.aspx':'project_types',
  '4QTRealitypanel/AreaMaster.aspx':'area_types',
  '4QTRealitypanel/CurrencyMaster.aspx':'currencies',
  'ProfessionMaster.aspx':'professions',
  'Country_Master.aspx':'countries',
  'CompanyBankMaster.aspx':'company_banks',
  'BankMaster.aspx':'customer_banks',
  'LoanBankMaster.aspx':'loan_banks',
  'PrintFormat.aspx':'letter_heads',
  'Projectwisestagemaster.aspx':'project_stages',
  'BookingAmountMaster.aspx':'booking_amounts',
  'OtherChargeMaster.aspx':'other_charges',
  'PlcMaster.aspx':'plc_charges',
  'ExtraAddOnChargeMaster.aspx':'extra_addon_masters',
  'AddExtraAddOnCharge.aspx':'customer_extra_charges',
  'AddExtraAddOnCharge_Bulk.aspx':'customer_extra_charges',
  'IfmchargeMaster.aspx':'ifms_charges',
  'Tax_Master.aspx':'tax_masters',
  'CompletionCertificate_Master.aspx':'completion_certificates',
  'taxslabmaster.aspx':'gst_slabs',
  'TransferfeeMaster.aspx':'transfer_fees',
  'TransferCharges_STax.aspx':'transfer_taxes',
  'Document_Master.aspx':'doc_types',
  'EMail_Head_Master.aspx':'email_heads',
  'SMS_HeadMaster.aspx':'sms_heads',
  'Smssub.aspx':'sms_subjects',
  'MailMaster.aspx':'mail_setups',
  'SmsSetupMaster.aspx':'sms_setups',
  'LetterFormat.aspx':'letter_formats',
  'DepositeCheque.aspx':'cheque_deposits',
  'VerifyChequestatus.aspx':'cheque_status_changes',
  'BounceCheque.aspx':'cheque_status_changes',
  'ChequeRepresent.aspx':'cheque_representations',
  'ManualSetting.aspx':'interest_schedules',
  'interestmaster.aspx':'interest_masters',
  'interest_master_ib.aspx':'interest_masters',
  'CustomerwiseInstallment.aspx':'customer_interest',
  'CustomerWiseInterestDelete.aspx':'customer_interest',
  'CustomerWiseInterest_IB.aspx':'customer_interest',
  'CustomerWiseInterest_Manual.aspx':'customer_interest',
  'IntersetReports.aspx':'interest_waivers',
  'IntersetReports_waive_off.aspx':'interest_waivers',
  'InterestWiseGracePeriod.aspx':'grace_periods',
  'GracePeriod_Installment_Master.aspx':'grace_periods',
  'GracePeriod_Customer.aspx':'grace_periods',
  'DocDispatch.aspx':'document_dispatches',
  'CustomerDocDispatchMulti.aspx':'document_dispatches',
  'DispatchforPrintedDocument.aspx':'document_dispatches',
  'finance_detail.aspx':'loan_details',
  'Financedetail.aspx':'loan_details',
  'WelcomeCall.aspx':'welcome_letters',
  'SearchTripartiteAgreement.aspx':'tripartite_agreements',
  'PrintReport.aspx':'user_letters',
  '4QTRealitypanel/PrintApplicantAddressNew.aspx':'address_prints',
  '4QTRealitypanel/SetBrokerProjectMapping.aspx':'broker_project_mappings',
  '4QTRealitypanel/SetBrokerSubBrokerMapping.aspx':'sub_broker_mappings',
  'TDSMaster.aspx':'broker_tds_masters',
  'ServiceTaxMaster.aspx':'broker_service_taxes',
  '4QTRealitypanel/ReportBroker.aspx':'partners',
  '4QTRealitypanel/PrintBrokerAddressNew.aspx':'address_prints',
  'ViewBrokerInvestmentt.aspx':'holds',
  'BrokerUnitDetail.aspx':'holds',
  'EMail_History_Detail.aspx':'email_histories',
  'SMS_History_Detail.aspx':'sms_histories',
  'address_group.aspx':'address_groups',
  'Address_book.aspx':'address_book_entries',
  'Possession_Adate.aspx':'possession_dates',
  'ProjectDelayPenalty.aspx':'penalty_configs',
  'possessionmaster.aspx':'customer_penalties',
  'PossessionDelayPenaltyReport.aspx':'customer_penalties',
  'HoldingChargeMaster.aspx':'holding_charge_masters',
  'HoldingCharge.aspx':'holding_charge_masters',
  'CustomerWiseNoc_Request.aspx':'noc_requests',
  'Noc_CustomerDetails_Form.aspx':'noc_payments',
  'RegistrationChargesWithStampDuty.aspx':'registration_charges',
  'EditTower.aspx':'towers',
  'AddFloor.aspx?AddNewFloor=AA':'towers',
  'AddFloorMasterDetails.aspx':'towers',
  'EditFloor.aspx':'towers',
  'AddFloorNew.aspx':'units',
  'AddUnitPlot.aspx':'units',
  'EditUnit.aspx':'units',
  'EditPlot.aspx':'units',
  'Addresss.aspx':'units',
  'UnbookAddresss.aspx':'units',
  'CustomerInstallment_EffecteDate.aspx':'units',
  'ChangeUnitType.aspx':'units',
  'AddDynamicControl.aspx':'units',
  'FrmcheckPlc.aspx':'plc_charges',
  'Frmcheckothercharge.aspx':'other_charges',
  'UnitAddress_owner_Master.aspx':'address_owners',
  'LocationMaster.aspx':'locations',
  'Installmentcode.aspx':'installments',
  'EditPLCChargesetinstallment.aspx':'plc_charges',
  'EditOtherChargesetinstallment.aspx':'other_charges',
  'EditPersonalInstallment.aspx':'installments',
  'editapplicantinstallment.aspx':'installments',
  'ViewDemandraise_Stage.aspx':'demands',
  'ViewplanMaster.aspx':'installments',
  'ReminderMaster.aspx':'reminder_configs',
  'LetterSetupMaster.aspx':'letter_formats',
  'EditRate.aspx':'booking_amounts',
  'EditPlcOtherIfmsRate.aspx':'plc_charges',
  'Tax_information.aspx':'tax_masters',
  'GSTUserAuthentication.aspx':'users',
  'SetCustomerOpening.aspx':'customer_openings',
  'OpeningReport.aspx':'customer_openings',
  'invoice_raise.aspx':'invoice_generation',
  'invoice_details.aspx':'invoice_generation',
  'projectwise_itc.aspx':'itc_configs',
  'invoice_reversal.aspx':'invoice_reversals',
  '4QTRealitypanel/Billingmaster.aspx':'receipt_series',
  '4QTRealitypanel/SetRegistrationType.aspx':'registration_series',
  'SetBookingType.aspx':'bookings',
  'SetTransferType.aspx':'transfers',
  'Corporate.aspx':'customer_classifications',
  'ProjectWiseMasterDetails.aspx':'projects',
  'GroupAssign.aspx':'group_assignments',
  'TaxConfiguration.aspx':'tax_masters',
  'ProjectWiseConstruction.aspx':'construction',
  'EditTower.aspx':'towers',
  'AddFloor.aspx?AddNewFloor=AA':'towers',
  'AddFloorMasterDetails.aspx':'towers',
  'EditFloor.aspx':'towers',
  'AddFloorNew.aspx':'units',
  'AddUnitPlot.aspx':'units',
  'EditUnit.aspx':'units',
  'EditPlot.aspx':'units',
  'Addresss.aspx':'units',
  'UnbookAddresss.aspx':'units',
  'CustomerInstallment_EffecteDate.aspx':'units',
  'ChangeUnitType.aspx':'units',
  'AddDynamicControl.aspx':'units',
  'FrmcheckPlc.aspx':'plc_charges',
  'Frmcheckothercharge.aspx':'other_charges',
  'UnitAddress_owner_Master.aspx':'address_owners',
  'LocationMaster.aspx':'locations',
  'Installmentcode.aspx':'installments',
  'EditPLCChargesetinstallment.aspx':'plc_charges',
  'EditOtherChargesetinstallment.aspx':'other_charges',
  'EditPersonalInstallment.aspx':'installments',
  'editapplicantinstallment.aspx':'installments',
  'ViewDemandraise_Stage.aspx':'demands',
  'ViewplanMaster.aspx':'installments',
  'ReminderMaster.aspx':'reminder_configs',
  'LetterSetupMaster.aspx':'letter_formats',
  'EditRate.aspx':'booking_amounts',
  'EditPlcOtherIfmsRate.aspx':'plc_charges',
  'Tax_information.aspx':'tax_masters',
  'GSTUserAuthentication.aspx':'users',
  'SetCustomerOpening.aspx':'customer_openings',
  'OpeningReport.aspx':'customer_openings',
  'invoice_raise.aspx':'invoice_generation',
  'invoice_details.aspx':'invoice_generation',
  'projectwise_itc.aspx':'itc_configs',
  'invoice_reversal.aspx':'invoice_reversals',
  '4QTRealitypanel/Billingmaster.aspx':'receipt_series',
  '4QTRealitypanel/SetRegistrationType.aspx':'registration_series',
  'SetBookingType.aspx':'bookings',
  'SetTransferType.aspx':'transfers',
  'Corporate.aspx':'customer_classifications',
  'ProjectWiseMasterDetails.aspx':'projects',
  'GroupAssign.aspx':'group_assignments',
  'TaxConfiguration.aspx':'tax_masters',
  'SearchApplicant.aspx':'provisional_allotments',
  'CancelAlloted_Details.aspx':'agreement_cancellations',
  'DuplicatBill.aspx':'duplicate_receipts',
  'PenaltyPayment.aspx':'penalty_payments',
  'TransferApplicantBillPayment.aspx':'journal_entries',
  'PaymentCrDr_Dtails.aspx':'debit_credits',
  'Jv_ReversalDetails.aspx':'journal_reversals',
  'BillPaymentStatus.aspx':'receipts',
  'CustomerReceipt_Edit.aspx':'receipts',
  'Reset_Receipt.aspx':'receipt_resets',
  'AssignReceiptChallan.aspx':'receipt_challans',
  'CustomerReceiptRegister.aspx':'receipts',
  'EditCustomerInstallmentDate.aspx':'installments',
  'MarketingReport.aspx':'demands',
  'DocumentFormDetail.aspx':'documents',
  'DocumentDetail.aspx':'documents',
  'SurrenderRestore.aspx':'surrender_restores',
  '4QTRealitypanel/EditRegistrationDetail.aspx':'customers',
  '4QTRealitypanel/EditRegistration_Approval.aspx':'applicant_changes',
  'EmailTest.aspx':'email_tests',
  'EmailTestByDB.aspx':'email_config_tests',
  'ShortCodeDetails.aspx':'short_codes',
  'DetailsPhoneno_Name.aspx':'address_book_entries',
  'importexceldata.aspx':'excel_imports',
  'PrintExceladdress_Email.aspx':'address_book_entries',
  'EmployeeReport.aspx':'employees',
  'TeamHeadDeatils.aspx':'employees',
  'IPProtection.aspx':'ip_security_configs',
  'IPSecurity.aspx':'ip_addresses',
  'SetManager.aspx':'manager_assignments',
  'TeamMaster.aspx':'teams',
  'TeamHead.aspx':'team_heads',
  'Document_Dispatch_Master.aspx':'document_dispatches',
  'RoleMaster.aspx':'users',
  'SetRoleWisePage.aspx':'users',
  'RoleCategoryWisePageHierarchy.aspx':'users',
  '4QTRealitypanel/DeleteApplicant.aspx':'applicant_deletions',
  'Delete_Receipt.aspx':'receipt_reversals',
  'Receipt_Locking.aspx':'receipt_locks',
  'ViewLogin_Role.aspx':'users','LoginHistoryDetail.aspx':'login-history',
  'ExtraAddOnCharge_Waiveoff.aspx':'addon_waivers',
  'CustomerWiseTimelyDiscount.aspx':'timely_discounts',
  'CancelExtraAddOnCharge.aspx':'addon_cancellations',
  'CustomerDocumentDispatch_Report.aspx':'document_dispatches',
  'project_ServiceTax_Configration.aspx':'tax_masters',
  'Insert_MailSubject_Master.aspx':'email_subjects'
};

function buildNavigation(){
  const roots=[];
  for(const item of legacyData.menu){
    let level=roots;
    for(const part of item.path){
      let group=level.find(entry=>entry.children&&entry.label===part);
      if(!group){group={label:part,children:[]};level.push(group);}
      level=group.children;
    }
    level.push(link(existingPageByHref[item.href]||('legacy:'+item.href),item.label));
  }
  const setMaster=roots.find(entry=>entry.label==='Set Master');
  const roleGroup=setMaster?.children?.find(entry=>entry.label==='Role and Menu');
  if(roleGroup&&!roleGroup.children.some(entry=>entry.page==='audit'))roleGroup.children.push(link('audit','Audit History'));
  const addLinks=(pathLabels,newLinks)=>{
    let level=roots;
    for(const part of pathLabels){
      let groupNode=level.find(entry=>entry.children&&entry.label===part);
      if(!groupNode){groupNode={label:part,children:[]};level.push(groupNode);}
      level=groupNode.children;
    }
    for(const [page,label] of newLinks)if(!level.some(entry=>entry.page===page))level.push(link(page,label));
  };
  addLinks(['Set Master','Set Up'],[['branches','Branches'],['masters','Business Masters'],['vendors','Vendors'],['warehouses','Warehouses']]);
  addLinks(['Set Master','Employee Login Creation','Employee'],[['attendance','Attendance'],['payroll','Payroll Register']]);
  addLinks(['Set Projects','Project Set Up'],[['construction','Construction Work'],['parking','Parking Master']]);
  addLinks(['Application','Customer Care'],[['leads','Enquiry (Leads)'],['followups','Enquiry Follow-up'],['visits','Site Visits'],['tickets','Customer Service']]);
  addLinks(['Application','Procurement'],[['vendors','Vendors'],['requisitions','Purchase Requests'],['orders','Purchase Orders'],['stock','Store Movement Register'],['warehouses','Warehouses']]);
  addLinks(['Application','Receipt Process'],[['finance','Finance Register']]);
  addLinks(['Application','Receipt Process'],[['receipt_reversals','Receipt Reversals']]);
  addLinks(['Application','Booking'],[['quotes','Quotations']]);
  addLinks(['Application','Agreement of Unit'],[['parking_allotments','Parking Allotment'],['parking_releases','Release Parking']]);
  addLinks(['Reports','Inventory'],[['stock','Stock Register'],['warehouses','Warehouses']]);
  addLinks(['Broker','Broker'],[['commissions','Commission Register']]);
  addLinks(['Application','Booking'],[['quotes','Quotation']]);
  addLinks(['Set Master','Employee Login Creation','Employee'],[['tasks','Task Assignment']]);
  addLinks(['Email / SMS'],[['demand_notices','Demand and Reminder Log']]);
  addLinks(['Email / SMS'],[['demand_notices','Demand & Reminder Log']]);
  addLinks(['Set Master','Set Up'],[['tasks','Tasks & Reminders']]);
  addLinks(['Set Master'],[['entitlements','Companies']]);
  addLinks(['Set Master'],[['subscription','Subscription']]);
  return roots;
}
const navigation=buildNavigation();
const legacyLabels=new Map(legacyData.menu.map(item=>[item.href,item.label]));
const tabTitles={dashboard:'Dashboard',subscription:'Subscription',platform:'Company setup',entitlements:'Companies','login-history':'Login History','bookings-new':'New booking','receipts-new':'Payment receipt',users:'User access',audit:'Audit history',password:'Change password'};
const workspaceShortcuts=['bookings-new','receipts-new','customers','projects','units','report-collection-summary','platform','entitlements','users'];

function describePage(page) {
  return tabTitles[page]??modules[page]?.label??reports[page.slice(7)]?.title??legacyLabels.get(page.slice(7))??'Workspace';
}

function visibleItems(items,allowed) {
  return items.flatMap(item=>{
    if (!item.children) return (allowed.has(item.page)||(item.page.startsWith('legacy:')&&allowed.has('legacy-all')))?[item]:[];
    const children=visibleItems(item.children,allowed);
    return children.length?[{...item,children}]:[];
  });
}

function closeMenus(container) {
  container?.querySelectorAll('details[open]').forEach(details=>{details.open=false;});
}

function MenuItems({items,page,onNavigate,groupName}) {
  const nestedGroup=useId();
  return items.map((item,index)=><li key={item.label+'-'+index}>
    {item.children?<details name={groupName??nestedGroup} onToggle={event=>{
      if (event.target===event.currentTarget&&!event.currentTarget.open) closeMenus(event.currentTarget);
    }}>
      <summary>{item.label}</summary>
      <ul><MenuItems items={item.children} page={page} onNavigate={onNavigate}/></ul>
    </details>:<button type="button" data-page={item.page} onClick={()=>onNavigate(item.page)} aria-current={item.page===page?'page':undefined}>
      {item.label}
    </button>}
  </li>);
}

export function ReferenceWorkspace({me,page,tabs,home,go,onCloseTab,busy,onCompany,onLogout,children}) {
  const menuGroup=useId();
  const navigationElement=useRef(null);
  const tabBar=useRef(null);
  const newWorkspace=useRef(null);
  useEffect(()=>{
    const bar=tabBar.current;
    const active=bar?.querySelector('[data-active="true"]');
    if (!active) return;
    const bounds=bar.getBoundingClientRect();
    const tab=active.getBoundingClientRect();
    if (tab.left<bounds.left) bar.scrollLeft+=tab.left-bounds.left;
    if (tab.right>bounds.right) bar.scrollLeft+=tab.right-bounds.right;
  },[page]);
  const available=new Set(me.modules);
  available.add('password');available.add('login-history');
  if (me.companyId) { available.add('dashboard'); available.add('subscription'); }
  if (can(me.role,'write')) {
    for (const module of ['bookings','receipts']) {
      if (available.has(module)) available.add(module+'-new');
    }
  }
  if (me.platform) { available.add('platform'); available.add('entitlements'); }
  if (can(me.role,'manage',{module:'users',permissions:me.permissions})) available.add('users');
  if (me.platform||can(me.role,'read',{module:'audit',permissions:me.permissions})) available.add('audit');
  if (can(me.role,'manage',{module:'companies',permissions:me.permissions})) available.add('platform');
  if (me.role==='admin') available.add('legacy-all');
  for (const [key,spec] of Object.entries(reports)) {
    if (spec.requires.every(module=>available.has(module))) available.add('report-'+key);
  }
  if (me.platform) {
    const platformPages=new Set(['dashboard','platform','entitlements','users','audit','login-history','password','subscription']);
    for (const pageKey of [...available]) if (!platformPages.has(pageKey)&&!pageKey.startsWith('report-')) available.delete(pageKey);
  }
  const items=visibleItems(navigation,available);
  const navItems=me.platform?items.filter(item=>['Set Master','Reports'].includes(item.label)).map(item=>item.label==='Set Master'?{...item,children:item.children.filter(child=>child.label!=='Role and Menu')}:item):items;
  const navigate=destination=>{
    closeMenus(navigationElement.current);
    if (newWorkspace.current) newWorkspace.current.open=false;
    go(destination);
  };
  const closeTab=(event,destination)=>{
    const restoreFocus=event.detail===0;
    onCloseTab(destination);
    if (restoreFocus) requestAnimationFrame(()=>tabBar.current?.querySelector('[aria-current="page"]')?.focus());
  };
  const shortcuts=workspaceShortcuts.filter(destination=>available.has(destination));

  return <div className="reference-workspace" id="workspace-top">
    <header className="reference-header">
      <div className="reference-heading">
        <img className="reference-brand-mark" src="/medhavya-mark.svg" alt="Medhavya" width="36" height="36"/>
        <button type="button" onClick={()=>navigate(home)} className="reference-title">
          {siteName.slice(0,-3)}<span>{siteName.slice(-3)}</span>
        </button>
        <span className="reference-edition">Enterprise ERP</span>
      </div>
      <div className="reference-session">
        {me.platform&&me.companies.length>1?<select aria-label="Active company" value={me.companyId??''} disabled={busy} onChange={event=>onCompany(Number(event.target.value))}>
            {me.companies.map(company=><option key={company.id} value={company.id}>{company.name}</option>)}
          </select>:<span className="reference-company">{me.companyName??me.companies[0]?.name??'Platform administration'}</span>}
        <span className="reference-user" title={me.name}><span className="reference-avatar" aria-hidden="true">{me.name?.[0]??'U'}</span>
          <span className="reference-user-name">{me.name}</span></span>
        <button className="reference-logout" type="button" onClick={onLogout} disabled={busy}>Logout</button>
      </div>
    </header>
    {navItems.length>0&&<nav ref={navigationElement} className="reference-nav" aria-label="Main menu" onKeyDown={event=>{
      if (event.key==='Escape') {
        const details=event.target.closest('details[open]');
        if (details) {details.open=false;details.querySelector('summary').focus();}
      }
    }} onBlur={event=>{
      if (!event.currentTarget.contains(event.relatedTarget)) closeMenus(event.currentTarget);
    }}><ul><MenuItems items={navItems} page={page} onNavigate={navigate} groupName={menuGroup}/>{me.platform&&<><li><button type="button" data-page="entitlements" aria-current={page==='entitlements'?'page':undefined} onClick={()=>navigate('entitlements')}>Companies</button></li><li><button type="button" data-page="login-history" aria-current={page==='login-history'?'page':undefined} onClick={()=>navigate('login-history')}>Login History</button></li><li><button type="button" data-page="audit" aria-current={page==='audit'?'page':undefined} onClick={()=>navigate('audit')}>Audit History</button></li></>}</ul></nav>}
    <div className="workspace-strip">
      <nav ref={tabBar} className="workspace-tabs" aria-label="Open workspaces">
        {tabs.map(destination=><div className="workspace-tab" key={destination} data-active={destination===page}>
          <button type="button" onClick={()=>navigate(destination)} aria-current={destination===page?'page':undefined}>
            {describePage(destination)}
          </button>
          {destination!==home&&<button type="button" className="workspace-tab-close" aria-label={`Close ${describePage(destination)}`}
            onClick={event=>closeTab(event,destination)}>×</button>}
        </div>)}
      </nav>
      {!!shortcuts.length&&<details className="workspace-add" name={menuGroup} ref={newWorkspace}
        onBlur={event=>{if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open=false;}}
        onKeyDown={event=>{
          if (event.key==='Escape') {
            event.currentTarget.open=false;
            event.currentTarget.querySelector('summary').focus();
          }
        }}>
        <summary>+ New workspace</summary>
        <ul>{shortcuts.map(destination=><li key={destination}><button type="button" onClick={()=>navigate(destination)}>{describePage(destination)}</button></li>)}</ul>
      </details>}
    </div>
    <main className="reference-content">{children}</main>
  </div>;
}
