'use client';

import {useCallback,useEffect,useState} from 'react';
import {can,modules,moduleDefaults,moduleKeys,permissionActions} from '../lib/catalog.js';
import {LoginPanel} from './login-panel.js';
import {ReferenceDashboard} from './reference-dashboard.js';
import {ReferenceWorkspace} from './reference-workspace.js';
import {Records} from './records.js';
import {LegacyPageView} from './legacy-page.js';
import {Reports,reports} from './reports.js';
import {FinanceDonut,Heading,Load,ModuleBars,downloadCsv,downloadExcel,useLoad} from './workspace-ui.js';
import {SUBSCRIPTION_PLANS,subscriptionPlanList,subscriptionState,formatINR as planINR} from '../lib/subscription.js';

export default function Home() {
  const [me,setMe]=useState(undefined);
  const [workspace,setWorkspace]=useState({home:'dashboard',page:'dashboard',tabs:['dashboard']});
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [refresh,setRefresh]=useState(0);
  const api=useCallback(async(path,body,method='POST')=>{
    const options=body===undefined?{cache:'no-store'}:{
      method,headers:{'Content-Type':'application/json','X-CSRF-Token':me?.csrf||''},body:JSON.stringify(body)
    };
    const response=await fetch('/api/'+path,options);
    const result=await response.json();
    if (!response.ok) throw Object.assign(Error(result.error||'Request failed'),{status:response.status});
    return result;
  },[me?.csrf]);
  const loadMe=useCallback(async()=>{
    const response=await fetch('/api/me',{cache:'no-store'});
    if (response.status===401) {
      setMe(null);
      return;
    }
    const result=await response.json();
    if (!response.ok) throw Error(result.error);
    const home=result.companyId?'dashboard':result.platform?'platform':'dashboard';
    setMe(result);
    setWorkspace({home,page:home,tabs:[home]});
  },[]);
  useEffect(()=>{
    loadMe().catch(exception=>{setError(exception.message);setMe(null);});
  },[loadMe]);
  const run=async operation=>{
    setError('');
    setBusy(true);
    try {
      await operation();
      setRefresh(value=>value+1);
    } catch (exception) {
      setError(exception.message);
      if (exception.status===401) setMe(null);
    } finally {
      setBusy(false);
    }
  };
  const go=destination=>{
    setWorkspace(current=>({
      ...current,page:destination,
      tabs:current.tabs.includes(destination)?current.tabs:[...current.tabs,destination]
    }));
    setError('');
  };
  const closeTab=destination=>{
    setWorkspace(current=>{
      const index=current.tabs.indexOf(destination);
      if (destination===current.home||index===-1) return current;
      return {...current,
        page:current.page===destination?current.tabs[index-1]:current.page,
        tabs:current.tabs.filter(tab=>tab!==destination)
      };
    });
    setError('');
  };

  if (me===undefined) return <div className="center" role="status">Loading workspace…</div>;
  if (!me) return <LoginPanel busy={busy} error={error} onSignIn={credentials=>run(async()=>{
    await api('login',credentials);
    await loadMe();
  })}/>;

  return <ReferenceWorkspace me={me} {...workspace} go={go} onCloseTab={closeTab} busy={busy}
    onCompany={companyId=>run(async()=>{await api('switch',{companyId});await loadMe();})}
    onLogout={()=>run(async()=>{await api('logout',{});setMe(null);})}>
    {me.subscription?.blocked&&<div className="error subscription-banner" role="alert"><span>Your company subscription is <strong>{me.subscription.status}</strong>. Company access is blocked — please contact Super Admin to renew.</span><button type="button" className="outline" onClick={()=>go('subscription')}>View subscription</button></div>}
    {me.subscription?.status==='grace'&&<div className="error subscription-banner" role="alert"><span>Subscription expired on <strong>{String(me.subscription.endsAt||'').slice(0,10)}</strong> — grace period: <strong>{me.subscription.graceDaysLeft} day(s) left</strong>. Pay now to avoid access block.</span><button type="button" className="outline" onClick={()=>go('subscription')}>Pay / Renew</button></div>}
    {me.subscription&&!me.subscription.blocked&&me.subscription.daysLeft!==null&&me.subscription.daysLeft>=0&&me.subscription.daysLeft<=30&&<div className="notice subscription-banner" role="status"><span>Subscription expires in <strong>{me.subscription.daysLeft} day(s)</strong>{me.subscription.endsAt?' on '+String(me.subscription.endsAt).slice(0,10):''}. Please renew in time.</span><button type="button" className="outline" onClick={()=>go('subscription')}>View subscription</button></div>}
    {error&&<div className="error" role="alert">{error}<button onClick={()=>setError('')} aria-label="Dismiss error">×</button></div>}
    {workspace.tabs.map(page=><div key={`${me.userId}-${me.companyId}-${page}`} className="workspace-pane" hidden={workspace.page!==page}>
      <WorkspacePage page={page} me={me} api={api} refresh={refresh} run={run} busy={busy}
        error={workspace.page===page?error:''} go={go}/>
    </div>)}
  </ReferenceWorkspace>;
}

function WorkspacePage({page,me,api,refresh,run,busy,error,go}) {
  const report=page.startsWith('report-')?page.slice(7):'';
  const allowedReport=Object.hasOwn(reports,report)&&reports[report].requires.every(module=>me.modules.includes(module));
  const startNew=page==='bookings-new'||page==='receipts-new';
  const recordPage=startNew?page.slice(0,-4):page;
  return <>
    {page==='dashboard'&&<ReferenceDashboard api={api} refresh={refresh} me={me} go={go}/>}
    {page==='platform'&&(me.platform||me.role==='admin')&&<CompanyMaster me={me} api={api} refresh={refresh} run={run} busy={busy} go={go}/>}
    {null}
    {page.startsWith('legacy:')&&<LegacyPageView path={page.slice(7)} me={me} api={api} refresh={refresh} run={run} busy={busy} go={go}/>}
    {page==='entitlements'&&me.platform&&<Platform api={api} refresh={refresh} run={run} busy={busy} go={go}/>}
    {page==='subscription'&&<Subscription api={api} refresh={refresh} me={me} run={run}/>}
    {page==='users'&&can(me.role,'manage',{module:'users',permissions:me.permissions})&&<Users api={api} refresh={refresh} run={run} busy={busy}/>}
    {page==='password'&&<ChangePassword api={api} run={run} busy={busy}/>}
    {page==='audit'&&(me.platform||can(me.role,'read',{module:'audit',permissions:me.permissions}))&&<Audit api={api} refresh={refresh}/>}
    {page==='login-history'&&<LoginHistory api={api} refresh={refresh} me={me}/>}
    {allowedReport&&<Reports report={report} api={api} refresh={refresh} me={me}/>}
    {me.modules.includes(recordPage)&&<Records module={recordPage} me={me} api={api} run={run} refresh={refresh}
      busy={busy} error={error} startNew={startNew}/>}
  </>;
}

const indianStates=['Andaman and Nicobar Islands','Andhra Pradesh','Arunachal Pradesh','Assam','Bihar','Chandigarh','Chhattisgarh','Dadra & Nagar Haveli','Daman & Diu','Goa','Gujarat','Haryana','Himachal Pradesh','Jammu & Kashmir','Jharkhand','Karnataka','Kerala','Lakshadweep','Madhya Pradesh','Maharastra','Manipur','Meghalaya','Mizoram','Nagaland','NCT of Delhi','Orissa','Puducherry','Punjab','Rajasthan','Sikkim','Tamil Nadu','Tripura','Uttar Pradesh','Uttarakhand','West Bengal'];
const companyBlank={code:'',group_name:'',name:'',address1:'',address2:'',address3:'',city:'',state:'',country:'',pin_code:'',phone:'',fax:'',email:'',website:'',ci_no:'',service_tax_no:'',pan_no:'',vat_no:'',region_state:'',payable_at:'',logo_url:'',adminName:'',adminEmail:'',adminPassword:'',subscriptionPlan:'yearly',subscriptionStartsAt:'',subscription_plan:'',subscription_status:'',subscription_starts_at:'',subscription_ends_at:'',subscription_amount_minor:''};
function ChangePassword({api,run,busy}) {
  const [saved,setSaved]=useState(false);
  return <>
    <Heading tag="Account" title="Change password"/>
    <section className="panel account-form">
      {saved&&<p className="notice" role="status">Password updated. Other sessions were signed out.</p>}
      <form onSubmit={event=>{
        event.preventDefault();
        const form=event.currentTarget;
        const data=Object.fromEntries(new FormData(form));
        setSaved(false);
        run(async()=>{await api('password',data);form.reset();setSaved(true);});
      }}>
        <label>Current password<input type="password" name="currentPassword" autoComplete="current-password" required maxLength={128}/></label>
        <label>New password<input type="password" name="newPassword" autoComplete="new-password" required minLength={12} maxLength={128}/></label>
        <label>Confirm new password<input type="password" name="confirmPassword" autoComplete="new-password" required minLength={12} maxLength={128}/></label>
        <div><button className="primary" disabled={busy}>Update password</button></div>
      </form>
    </section>
  </>;
}

function CompanyMaster({me,api,refresh,run,busy,go}){
  const [values,setValues]=useState(companyBlank);
  const [editingId,setEditingId]=useState(null);
  const [showList,setShowList]=useState(false);
  const companies=useLoad(api,'companies',refresh);
  const plansState=useLoad(api,'plans',refresh);
  useEffect(()=>{
    if(editingId||values.name)return;
    let wanted=null;try{wanted=me.platform?sessionStorage.getItem('editCompanyId'):null;}catch{}
    const target=wanted?(companies.data||[]).find(c=>String(c.id)===wanted):(!me.platform?(companies.data||[]).find(c=>c.id===me.companyId):null);
    if(target){editCompany(target);if(wanted)try{sessionStorage.removeItem('editCompanyId');}catch{}}
  },[companies.data]);
  const set=(key,value)=>setValues(previous=>({...previous,[key]:value}));
  const field=(key,label,props={})=>{const {textarea,...inputProps}=props;return <label key={key}>{label}{textarea?<textarea name={key} rows="2" value={values[key]||''} onChange={event=>set(key,event.target.value)} {...inputProps}/>:<input name={key} type="text" value={values[key]||''} onChange={event=>set(key,event.target.value)} autoComplete="off" {...inputProps}/>}</label>;};
  const onLogo=event=>{
    const file=event.target.files?.[0];if(!file)return;
    const resize=(source)=>{const scale=Math.min(145/source.width,72/source.height,1);const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(source.width*scale));canvas.height=Math.max(1,Math.round(source.height*scale));const context=canvas.getContext('2d');context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(source,0,0,canvas.width,canvas.height);return canvas.toDataURL('image/jpeg',0.85);};
    const image=new Image();const objectUrl=URL.createObjectURL(file);
    image.onload=()=>{try{set('logo_url',resize(image));}finally{URL.revokeObjectURL(objectUrl);}};
    image.onerror=()=>{URL.revokeObjectURL(objectUrl);const reader=new FileReader();reader.onload=()=>set('logo_url',String(reader.result));reader.readAsDataURL(file);};
    image.src=objectUrl;
  };
  const editCompany=company=>{
    setEditingId(company.id);
    setValues({...companyBlank,...Object.fromEntries(Object.keys(companyBlank).map(key=>[key,company[key]??'']))});
    setShowList(true);
    window.scrollTo({top:0,behavior:'smooth'});
  };
  const reset=()=>{setValues(companyBlank);setEditingId(null);};
  const close=()=>{reset();go(me.platform?'platform':'dashboard');};
  const submit=event=>{
    event.preventDefault();
    run(async()=>{
      if(editingId)await api('companies/'+editingId,values,'PATCH');
      else{await api('companies',values);if(me.platform){try{sessionStorage.setItem('companyCreated',values.name);}catch{}go('entitlements');return;}}
      setValues(companyBlank);setEditingId(null);setShowList(true);
    });
  };
  return <>
    <Heading tag="SET MASTER" title={me.platform?'Company Creation':'Company Profile'} desc={me.platform?'Create and maintain company master details.':'Set up and maintain your company profile.'}>
      {me.platform&&<button type="button" className="outline" onClick={()=>go('entitlements')}>Companies →</button>}<span className="mandatory-note">*Denotes mandatory field</span>
    </Heading>
    <section className="panel company-master">
      <form onSubmit={submit}>
        <div className="company-grid company-grid-3">
          {field('code','*Code:',{maxLength:4,required:true,placeholder:'Code'})}
          {field('group_name','Group:',{maxLength:100,placeholder:'Company Group'})}
          {field('name','*Company Name (200 Ch):',{maxLength:200,required:true,placeholder:'Company Name'})}
        </div>
        <div className="company-grid company-grid-3">
          {field('address1','*Company Address1:(200 Ch.)',{textarea:true,maxLength:200,required:true,placeholder:'Company Address1'})}
          {field('address2','Company Address2:(200 Ch.)',{textarea:true,maxLength:200,placeholder:'Company Address2'})}
          {field('address3','Company Address3:(200 Ch.)',{textarea:true,maxLength:200,placeholder:'Company Address3'})}
        </div>
        <div className="company-grid company-grid-6">
          {field('city','City:',{maxLength:100,placeholder:'City'})}
          {field('state','State:',{maxLength:100,placeholder:'State'})}
          {field('country','Country:',{maxLength:100,placeholder:'Country'})}
          {field('pin_code','Pin Code:',{maxLength:33,placeholder:'Pin Code'})}
          {field('phone','Phone No.:',{maxLength:33,placeholder:'Phone No.'})}
          {field('fax','Fax No.:',{maxLength:15,placeholder:'Fax No.'})}
        </div>
        <div className="company-grid company-grid-6">
          {field('email','E-Mail:',{type:'email',maxLength:50,placeholder:'Email Id'})}
          {field('website','Website:',{maxLength:70,placeholder:'www.4qt.com'})}
          {field('ci_no','C.I.No.:',{maxLength:50,placeholder:'C.I.No.'})}
          {field('service_tax_no','Service Tax No.:',{maxLength:50,placeholder:'Service Tax No.'})}
          {field('pan_no','PAN No.:',{maxLength:50,placeholder:'Pan No.'})}
          {field('vat_no','VAT No.:',{maxLength:50,placeholder:'Vat No.'})}
        </div>
        <div className="company-grid company-grid-3">
          <label>State:<select name="region_state" value={values.region_state||''} onChange={event=>set('region_state',event.target.value)}><option value="">Select</option>{indianStates.map(state=><option key={state} value={state}>{state}</option>)}</select></label>
          {field('payable_at','Payable At:',{maxLength:100,placeholder:'Payable At'})}
          <label>Company Logo:(width=145px and height=72px)<input name="logo" type="file" accept="image/*" onChange={onLogo}/>{values.logo_url&&<img className="company-logo-preview" src={values.logo_url} alt="Company logo"/>}<span className="muted">Attach a logo (145 x 72px recommended)</span></label>
        </div>
        {!editingId&&me.platform&&<>
          <div className="company-grid company-grid-3">
            {field('adminName','Administrator name:',{maxLength:150,required:true,placeholder:'Administrator name'})}
            {field('adminEmail','Administrator email:',{type:'email',maxLength:190,required:true,placeholder:'Administrator email'})}
            {field('adminPassword','Initial password (new user only):',{type:'password',minLength:12,required:true,placeholder:'Minimum 12 characters'})}
            <label>Subscription plan<select name="subscriptionPlan" aria-label="Subscription plan" value={values.subscriptionPlan||'yearly'} onChange={e=>set('subscriptionPlan',e.target.value)}>{(plansState.data?.plans||subscriptionPlanList).map(plan=><option key={plan.key} value={plan.key}>{plan.label} — {planINR(plan.amountMinor)}</option>)}</select></label>
            <label>Subscription start date<input name="subscriptionStartsAt" type="date" value={values.subscriptionStartsAt||''} onChange={e=>set('subscriptionStartsAt',e.target.value)}/></label>
          </div>
        </>}
        {editingId&&values.subscription_plan&&<p className="muted">Subscription: <strong>{SUBSCRIPTION_PLANS[values.subscription_plan]?.label||values.subscription_plan}</strong> · {values.subscription_amount_minor?planINR(values.subscription_amount_minor):'—'} · {String(values.subscription_starts_at||'').slice(0,10)} to {String(values.subscription_ends_at||'').slice(0,10)} · {values.subscription_status}. Managed by Super Admin from Companies → Subscription &amp; billing.</p>}
        <div className="company-actions">
          <button className="primary" type="submit" disabled={busy}>{editingId?'Update':'Save'}</button>
          <button type="button" className="outline" disabled={busy} onClick={()=>setShowList(value=>!value)}>View</button>
          <button type="button" className="outline" disabled={busy} onClick={close}>Close</button>
          {editingId&&me.platform&&<button type="button" className="outline" disabled={busy} onClick={reset}>New company</button>}
        </div>
      </form>
    </section>
    {showList&&<section className="panel table-panel company-list">
      <h2>Companies</h2><p>Select Edit to load a company into the form above.</p>
      <Load state={companies}>{rows=><div className="table-scroll"><table><thead><tr><th>Code</th><th>Company</th><th>City</th><th>State</th><th>PAN No.</th><th>E-Mail</th><th>Phone No.</th><th>Action</th></tr></thead><tbody>{rows.map(company=><tr key={company.id}><td>{company.code||'—'}</td><td><b>{company.name}</b>{company.group_name&&<small>{company.group_name}</small>}</td><td>{company.city||'—'}</td><td>{company.state||company.region_state||'—'}</td><td>{company.pan_no||'—'}</td><td>{company.email||'—'}</td><td>{company.phone||'—'}</td><td><div className="row-actions">{(me.platform||company.id===me.companyId)&&<button type="button" disabled={busy} onClick={()=>editCompany(company)}>Edit</button>}</div></td></tr>)}</tbody></table></div>}</Load>
    </section>}
  </>;
}
function Platform({api,refresh,run,busy,go}){const state=useLoad(api,'platform',refresh);const [selected,setSelected]=useState('');const [dash,setDash]=useState(null);const [entOverrides,setEntOverrides]=useState({});const [notice,setNotice]=useState('');const [queryText,setQueryText]=useState('');const [statusFilter,setStatusFilter]=useState('all');const [sortKey,setSortKey]=useState('name');const [sortDir,setSortDir]=useState('asc');const [pageNum,setPageNum]=useState(1);const [subForm,setSubForm]=useState({plan:'yearly',startsAt:'',paymentReference:'',notes:''});const [planForm,setPlanForm]=useState({id:null,label:'',planKey:'',months:12,amount:75000,graceDays:7,active:true,sortOrder:99});const paymentRows=()=>[['Date','Company','Plan','Amount (INR)','Method','Reference','Status','Subscription ID'],...(state.data?.payments||[]).map(p=>[String(p.created_at).slice(0,19),p.company_name||'',p.plan_label||p.plan_key,Number(p.amount_minor)/100,p.gateway==='razorpay'?('Online'+(p.gateway_method?' ('+p.gateway_method+')':'')):p.payment_mode,p.reference_no,p.status,p.subscription_id||''])];const paymentPill=status=>['approved','captured'].includes(status)?'status-pill status-active':['pending','created'].includes(status)?'status-pill pill-pending':'status-pill status-disabled';const subState=c=>subscriptionState({plan:c.subscription_plan,status:c.subscription_status,startsAt:c.subscription_starts_at,endsAt:c.subscription_ends_at});const exportCompanyRows=()=>[['Company','Code','Status','Subscription plan','Subscription status','Amount (INR)','Starts','Ends','Days left'],...sortedCompanies.map(c=>{const st=subState(c);return [c.name,c.code||'',c.active?'Active':'Disabled',c.subscription_plan?SUBSCRIPTION_PLANS[c.subscription_plan].label:'',st.status,c.subscription_amount_minor?Number(c.subscription_amount_minor)/100:'',c.subscription_starts_at?String(c.subscription_starts_at).slice(0,10):'',c.subscription_ends_at?String(c.subscription_ends_at).slice(0,10):'',st.daysLeft??'']})];const dashCollected=(dash?.payments||[]).reduce((a,r)=>a+Number(r.total_amount||0),0)/100;const dashOutstanding=(dash?.dues||[]).reduce((a,r)=>a+Number(r.total_outstanding||0),0)/100;const dashModules=Object.entries((dash?.counts||[]).reduce((acc,r)=>{acc[r.module]=(acc[r.module]||0)+Number(r.count||0);return acc;},{})).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([m,count])=>({label:modules[m]?.label||m,count}));const formatINR=v=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(v);const allCompanies=state.data?.companies||[];const filteredCompanies=allCompanies.filter(c=>{const matchesStatus=statusFilter==='all'?true:statusFilter==='pending'?Number(c.member_count||0)===0:c.active===(statusFilter==='active');const q=queryText.trim().toLowerCase();const matchesSearch=!q||[c.name,c.slug,c.code,c.city,c.email].some(v=>String(v||'').toLowerCase().includes(q));return matchesStatus&&matchesSearch;});const sortedCompanies=[...filteredCompanies].sort((a,b)=>{if(sortKey==='records'){const av=Number(a.record_count||0),bv=Number(b.record_count||0);return sortDir==='asc'?av-bv:bv-av;}if(sortKey==='status'){const av=a.active?1:0,bv=b.active?1:0;return sortDir==='asc'?av-bv||String(a.name).localeCompare(String(b.name)):bv-av||String(a.name).localeCompare(String(b.name));}const av=String(a[sortKey]||''),bv=String(b[sortKey]||'');return sortDir==='asc'?av.localeCompare(bv):bv.localeCompare(av);});const totalPages=Math.max(1,Math.ceil(sortedCompanies.length/10));const currentPage=Math.min(pageNum,totalPages);const pageCompanies=sortedCompanies.slice((currentPage-1)*10,currentPage*10);const sortBy=key=>{if(sortKey===key)setSortDir(d=>d==='asc'?'desc':'asc');else{setSortKey(key);setSortDir('asc');}setPageNum(1);};useEffect(()=>{try{const n=sessionStorage.getItem('companyCreated');if(n){setNotice(n);sessionStorage.removeItem('companyCreated');}}catch{}},[refresh]);return <><Heading tag="PLATFORM CONTROL" title="Companies" desc="Company dashboard and listing — view statistics, search and manage registered companies, and control which modules each company can access. Platform users do not automatically see company records."><button type="button" className="primary" onClick={()=>go('platform')}>+ Create Company</button></Heading>{notice&&<div className="platform-success" role="status">Company “{notice}” created successfully.<button type="button" aria-label="Dismiss" onClick={()=>setNotice('')}>×</button></div>}{state.data&&<div className="platform-stats"><div className="platform-stat"><strong>{state.data.companies.length}</strong><span>Total companies</span></div><div className="platform-stat"><strong>{state.data.companies.filter(c=>c.active).length}</strong><span>Active companies</span></div><div className="platform-stat"><strong>{state.data.companies.filter(c=>!c.active).length}</strong><span>Inactive companies</span></div><div className="platform-stat"><strong>{state.data.companies.filter(c=>Number(c.member_count||0)===0).length}</strong><span>Pending setup (no users)</span></div><div className="platform-stat"><strong>{state.data.companies.filter(c=>subState(c).status==='expiring').length}</strong><span>Expiring within 30 days</span></div><div className="platform-stat"><strong>{state.data.companies.filter(c=>subState(c).blocked).length}</strong><span>Expired / no active subscription</span></div></div>}<div className="grid2 platform-stack"><section className="panel platform-companies"><h2>Companies</h2><Load state={state}>{d=><><div className="platform-controls"><input type="search" aria-label="Search companies" placeholder="Search companies…" value={queryText} onChange={e=>{setQueryText(e.target.value);setPageNum(1);}}/><select aria-label="Filter by status" value={statusFilter} onChange={e=>{setStatusFilter(e.target.value);setPageNum(1);}}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="pending">Pending setup (no users)</option></select><span className="muted">{filteredCompanies.length} result{filteredCompanies.length===1?'':'s'}</span>{' '}<button type="button" className="outline" disabled={busy||!sortedCompanies.length} onClick={()=>downloadExcel('companies',exportCompanyRows())}>Export Excel</button>{' '}<button type="button" className="outline" disabled={busy||!sortedCompanies.length} onClick={()=>downloadCsv('companies',exportCompanyRows())}>Export CSV</button></div><div className="table-scroll"><table><thead><tr><th><button type="button" className="sort-btn" onClick={()=>sortBy('name')}>Company{sortKey==='name'?(sortDir==='asc'?' ▲':' ▼'):''}</button></th><th><button type="button" className="sort-btn" onClick={()=>sortBy('code')}>Code{sortKey==='code'?(sortDir==='asc'?' ▲':' ▼'):''}</button></th><th><button type="button" className="sort-btn" onClick={()=>sortBy('status')}>Status{sortKey==='status'?(sortDir==='asc'?' ▲':' ▼'):''}</button></th><th><button type="button" className="sort-btn" onClick={()=>sortBy('records')}>Records{sortKey==='records'?(sortDir==='asc'?' ▲':' ▼'):''}</button></th><th>Subscription</th><th>Action</th></tr></thead><tbody>{pageCompanies.map(c=><tr key={c.id} className={selected===String(c.id)?'company-selected':undefined} title="Click to load this company's modules and dashboard" onClick={e=>{if(e.target.closest('button'))return;setSelected(String(c.id));api(`platform/companies/${c.id}/dashboard`).then(setDash).catch(()=>setDash(null));}}><td>{c.name}<small>{c.slug}</small></td><td>{c.code||'—'}</td><td><span className={c.active?'status-pill status-active':'status-pill status-disabled'}>{c.active?'Active':'Disabled'}</span></td><td>{c.record_count??0}</td><td>{c.subscription_plan?SUBSCRIPTION_PLANS[c.subscription_plan].label:'No subscription'}<small>{subState(c).status}{c.subscription_ends_at?' · '+String(c.subscription_ends_at).slice(0,10):''}</small></td><td><button type="button" className="platform-btn platform-btn-dash" disabled={busy} aria-label={`View ${c.name} dashboard`} title={`View ${c.name} dashboard`} onClick={()=>{setSelected(String(c.id));api(`platform/companies/${c.id}/dashboard`).then(setDash).catch(()=>setDash(null));}}>View</button>{' '}<button type="button" className="platform-btn" aria-label={`Edit ${c.name}`} title={`Edit ${c.name}`} onClick={()=>{try{sessionStorage.setItem('editCompanyId',String(c.id));}catch{}go('platform');}}>Edit</button>{' '}<button type="button" className={c.active?'platform-btn platform-btn-danger':'platform-btn platform-btn-enable'} disabled={busy} onClick={()=>run(()=>api(`platform/companies/${c.id}/status`,{active:!c.active}))}>{c.active?'Deactivate':'Activate'}</button></td></tr>)}{!pageCompanies.length&&<tr><td colSpan="6" className="muted">No companies match your search or filter.</td></tr>}</tbody></table></div><div className="platform-pagination"><span className="muted">{sortedCompanies.length} companies · {currentPage} of {totalPages} pages</span><button type="button" disabled={currentPage<=1} onClick={()=>setPageNum(currentPage-1)}>Previous</button><button type="button" disabled={currentPage>=totalPages} onClick={()=>setPageNum(currentPage+1)}>Next</button></div>{dash&&null}</>}</Load></section>{dash&&<section className="panel platform-dashboard"><h2>Dashboard — {dash.company.name} ({dash.company.active?'Active':'Disabled'})</h2><div className="dashboard-charts platform-charts"><div><h3>Collection performance</h3><FinanceDonut collected={dashCollected} outstanding={dashOutstanding} collectedLabel={formatINR(dashCollected)} outstandingLabel={formatINR(dashOutstanding)}/></div><div><h3>Records by module</h3><ModuleBars rows={dashModules}/></div></div><p className="muted">Booked units: {dash.booked} · Held units: {dash.held}</p><div className="table-scroll"><table><thead><tr><th>Module</th><th>Status</th><th>Records</th><th>Total (₹)</th></tr></thead><tbody>{(dash.counts||[]).map((r,i)=><tr key={i}><td>{r.module}</td><td>{r.status}</td><td>{r.count}</td><td>{new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(r.total||0)/100)}</td></tr>)}</tbody></table></div></section>}<section className="panel platform-entitlements"><h2>Module entitlements</h2><Load state={state}>{d=><><select aria-label="Company" value={selected} onChange={e=>{setSelected(e.target.value);setDash(null);}}><option value="">Select company</option>{d.companies.map(c=><option key={c.id} value={c.id}>{c.name}{c.active?'':' (Disabled)'}</option>)}</select>{!selected&&<p className="muted">Select a company to enable or disable its modules.</p>}{selected&&<p className="muted">{moduleKeys.filter(k=>entOverrides[selected+':'+k]??d.entitlements.find(e=>e.company_id===Number(selected)&&e.module===k)?.enabled??d.entitlements.find(e=>e.company_id===Number(selected)&&e.module===moduleDefaults[k])?.enabled).length} of {moduleKeys.length} modules enabled for {d.companies.find(x=>x.id===Number(selected))?.name||'selected company'}.</p>}{selected&&!d.companies.find(x=>x.id===Number(selected))?.active&&<p className="muted">This company is disabled. Its users cannot sign in until you enable it above.</p>}{selected&&<div className="entitlements">{moduleKeys.map(k=><label key={k} className="check"><input type="checkbox" disabled={busy||!d.companies.find(x=>x.id===Number(selected))?.active} checked={!!(entOverrides[selected+':'+k]??d.entitlements.find(e=>e.company_id===Number(selected)&&e.module===k)?.enabled??d.entitlements.find(e=>e.company_id===Number(selected)&&e.module===moduleDefaults[k])?.enabled)} onChange={e=>{const enabled=e.target.checked;const key=selected+':'+k;setEntOverrides(prev=>({...prev,[key]:enabled}));api('platform/entitlements',{companyId:Number(selected),module:k,enabled}).catch(()=>{setEntOverrides(prev=>{const next={...prev};delete next[key];return next;});});}}/>{modules[k].label}</label>)}</div>}{dash&&null}</>}</Load></section><section className="panel platform-subscription"><h2>Subscription &amp; billing</h2><p className="muted">Base price ₹75,000 / year. Monthly ₹6,250 · 6 Months ₹37,500 · Yearly ₹75,000. Select a company above, then assign / renew its plan. Recording a payment reference here keeps your billing history.</p><div className="subscription-plans">{(state.data?.plans||subscriptionPlanList).filter(plan=>plan.active).map(plan=><div key={plan.key} className="subscription-plan-card"><strong>{plan.label}</strong><span>{planINR(plan.amountMinor)}</span><small>{plan.months} month{plan.months===1?'':'s'}</small></div>)}</div>{!selected&&<p className="muted">Select a company to manage its subscription.</p>}{selected&&(()=>{const co=allCompanies.find(x=>x.id===Number(selected));if(!co)return null;const st=subState(co);return <><p><strong>{co.name}</strong> · Plan: <strong>{co.subscription_plan?SUBSCRIPTION_PLANS[co.subscription_plan].label:'No subscription'}</strong> · Amount: <strong>{co.subscription_amount_minor?planINR(co.subscription_amount_minor):'—'}</strong> · {co.subscription_starts_at?String(co.subscription_starts_at).slice(0,10):'—'} to {co.subscription_ends_at?String(co.subscription_ends_at).slice(0,10):'—'} · <span className={st.blocked?'status-pill status-disabled':'status-pill status-active'}>{st.status}</span>{st.daysLeft!==null&&<span> · {st.daysLeft>=0?st.daysLeft+' days left':Math.abs(st.daysLeft)+' days overdue'}</span>}</p><form onSubmit={e=>{e.preventDefault();run(()=>api(`platform/companies/${co.id}/subscription`,subForm));}}><div className="subscription-form"><label>Plan<select aria-label="Subscription plan" value={subForm.plan} onChange={e=>setSubForm(f=>({...f,plan:e.target.value}))}>{(state.data?.plans||subscriptionPlanList).filter(plan=>plan.active).map(plan=><option key={plan.key} value={plan.key}>{plan.label} — {planINR(plan.amountMinor)}</option>)}</select></label><label>Start date<input type="date" aria-label="Subscription start date" value={subForm.startsAt} onChange={e=>setSubForm(f=>({...f,startsAt:e.target.value}))}/></label><label>Payment reference<input aria-label="Payment reference" placeholder="UPI / NEFT / cheque reference" maxLength={100} value={subForm.paymentReference} onChange={e=>setSubForm(f=>({...f,paymentReference:e.target.value}))}/></label><label>Notes<input aria-label="Subscription notes" placeholder="Optional" maxLength={500} value={subForm.notes} onChange={e=>setSubForm(f=>({...f,notes:e.target.value}))}/></label></div><div className="row-actions" style={{marginTop:10}}><button type="submit" className="primary" disabled={busy}>Assign / Renew subscription</button>{co.subscription_status==='active'?<><button type="button" className="outline" disabled={busy} onClick={()=>run(()=>api(`platform/companies/${co.id}/subscription-status`,{status:'suspended'}))}>Suspend</button><button type="button" className="outline" disabled={busy} onClick={()=>run(()=>api(`platform/companies/${co.id}/subscription-status`,{status:'cancelled'}))}>Cancel subscription</button></>:<button type="button" className="outline" disabled={busy} onClick={()=>run(()=>api(`platform/companies/${co.id}/subscription-status`,{status:'active'}))}>Reactivate</button>}</div></form><div className="table-scroll" style={{marginTop:12}}><table><thead><tr><th>Date</th><th>Plan</th><th>Amount</th><th>Period</th><th>Status</th><th>Payment ref</th></tr></thead><tbody>{(state.data?.subscriptions||[]).filter(x=>x.company_id===Number(selected)).map(x=><tr key={x.id}><td>{String(x.created_at).slice(0,10)}</td><td>{SUBSCRIPTION_PLANS[x.plan]?.label||x.plan}</td><td>{planINR(x.amount_minor)}</td><td>{String(x.starts_at).slice(0,10)} to {String(x.ends_at).slice(0,10)}</td><td>{x.status}</td><td>{x.payment_reference||'—'}</td></tr>)}{!(state.data?.subscriptions||[]).filter(x=>x.company_id===Number(selected)).length&&<tr><td colSpan="6" className="muted">No subscription history yet.</td></tr>}</tbody></table></div></>})()}</section><section className="panel platform-plans"><h2>Subscription plans</h2><p className="muted">Manage plan prices, duration and grace days. Price changes apply to new purchases/renewals only — existing companies keep their snapshot. Deactivated plans cannot be purchased. <button type="button" className="outline" disabled={busy} onClick={()=>run(()=>api('platform/subscriptions/expire-sweep',{}))}>Run expiry check now</button></p><div className="table-scroll"><table><thead><tr><th>Plan</th><th>Duration</th><th>Price</th><th>Grace days</th><th>Status</th><th>Action</th></tr></thead><tbody>{(state.data?.plans||[]).map(plan=><tr key={plan.id||plan.key}><td><strong>{plan.label}</strong><small>{plan.key}</small></td><td>{plan.months} month{plan.months===1?'':'s'}</td><td>{planINR(plan.amountMinor)}</td><td>{plan.graceDays}</td><td><span className={plan.active?'status-pill status-active':'status-pill status-disabled'}>{plan.active?'Active':'Inactive'}</span></td><td><button type="button" className="platform-btn" disabled={busy||!plan.id} onClick={()=>setPlanForm({id:plan.id,label:plan.label,planKey:plan.key,months:plan.months,amount:plan.amountMinor/100,graceDays:plan.graceDays,active:plan.active,sortOrder:plan.sortOrder||0})}>Edit</button>{' '}<button type="button" className="platform-btn" disabled={busy||!plan.id} onClick={()=>run(()=>api(`platform/plans/${plan.id}/status`,{active:!plan.active}))}>{plan.active?'Deactivate':'Activate'}</button>{' '}<button type="button" className="platform-btn platform-btn-danger" disabled={busy||!plan.id} onClick={()=>{if(window.confirm('Delete this plan? Only possible if no company has used it.'))run(()=>api(`platform/plans/${plan.id}/delete`,{}));}}>Delete</button></td></tr>)}{!(state.data?.plans||[]).length&&<tr><td colSpan="6" className="muted">No plans yet.</td></tr>}</tbody></table></div><form onSubmit={e=>{e.preventDefault();run(async()=>{await api('platform/plans',planForm);setPlanForm({id:null,label:'',planKey:'',months:12,amount:75000,graceDays:7,active:true,sortOrder:99});});}}><div className="subscription-form"><label>Plan name<input aria-label="Plan name" required maxLength={60} placeholder="e.g. Yearly" value={planForm.label} onChange={e=>setPlanForm(f=>({...f,label:e.target.value}))}/></label><label>Plan key<input aria-label="Plan key" maxLength={30} placeholder="yearly (auto from name)" disabled={!!planForm.id} value={planForm.planKey} onChange={e=>setPlanForm(f=>({...f,planKey:e.target.value}))}/></label><label>Duration (months)<input aria-label="Plan months" type="number" min="1" max="120" required value={planForm.months} onChange={e=>setPlanForm(f=>({...f,months:e.target.value}))}/></label><label>Price (₹)<input aria-label="Plan price" type="number" min="1" step="0.01" required value={planForm.amount} onChange={e=>setPlanForm(f=>({...f,amount:e.target.value}))}/></label><label>Grace days<input aria-label="Grace days" type="number" min="0" max="30" value={planForm.graceDays} onChange={e=>setPlanForm(f=>({...f,graceDays:e.target.value}))}/></label><label>Sort order<input aria-label="Sort order" type="number" value={planForm.sortOrder} onChange={e=>setPlanForm(f=>({...f,sortOrder:e.target.value}))}/></label><label className="check"><input type="checkbox" aria-label="Plan active" checked={!!planForm.active} onChange={e=>setPlanForm(f=>({...f,active:e.target.checked}))}/> Active (available for purchase)</label></div><div className="row-actions" style={{marginTop:10}}><button type="submit" className="primary" disabled={busy}>{planForm.id?'Save plan':'Add plan'}</button>{planForm.id&&<button type="button" className="outline" disabled={busy} onClick={()=>setPlanForm({id:null,label:'',planKey:'',months:12,amount:75000,graceDays:7,active:true,sortOrder:99})}>Cancel edit</button>}</div></form></section><section className="panel platform-payments"><h2>Payment requests</h2><p className="muted">Manual UPI/bank payments submitted by companies. Approve to activate/extend the subscription (starts after the current period ends). Online Razorpay payments are captured automatically.</p><div className="row-actions" style={{marginBottom:10}}><button type="button" className="outline" disabled={busy||!(state.data?.payments||[]).length} onClick={()=>downloadExcel('subscription-payments',paymentRows())}>Export Excel</button><button type="button" className="outline" disabled={busy||!(state.data?.payments||[]).length} onClick={()=>downloadCsv('subscription-payments',paymentRows())}>Export CSV</button></div><div className="table-scroll"><table><thead><tr><th>Company</th><th>Plan</th><th>Amount</th><th>Method</th><th>Reference</th><th>Status</th><th>Action</th></tr></thead><tbody>{(state.data?.payments||[]).map(pay=><tr key={pay.id}><td>{pay.company_name}<small>{String(pay.created_at).slice(0,10)}{pay.paid_at?' · paid '+String(pay.paid_at).slice(0,10):''}</small></td><td>{pay.plan_label||pay.plan_key}</td><td>{planINR(pay.amount_minor)}</td><td>{pay.gateway==='razorpay'?'Online'+(pay.gateway_method?' ('+pay.gateway_method+')':''):pay.payment_mode}{pay.payer_name&&<small>{pay.payer_name}</small>}</td><td>{pay.reference_no}{pay.failure_reason&&<small>{pay.failure_reason}</small>}</td><td><span className={paymentPill(pay.status)}>{pay.status}</span>{pay.decision_notes&&<small>{pay.decision_notes}</small>}</td><td>{pay.status==='pending'?<><button type="button" className="platform-btn platform-btn-enable" disabled={busy} onClick={()=>run(()=>api(`platform/payments/${pay.id}/decide`,{decision:'approve'}))}>Approve</button>{' '}<button type="button" className="platform-btn platform-btn-danger" disabled={busy} onClick={()=>run(()=>api(`platform/payments/${pay.id}/decide`,{decision:'reject'}))}>Reject</button></>:'—'}</td></tr>)}{!(state.data?.payments||[]).length&&<tr><td colSpan="7" className="muted">No payment requests yet.</td></tr>}</tbody></table></div></section><section className="panel platform-gateway"><h2>Payment gateway &amp; instructions</h2><p className="muted">Enable Razorpay to let companies pay online (UPI/cards/netbanking). Keys are stored securely on the server and never shown back — leave secret fields blank to keep the saved value. Manual UPI/bank details below are always available as fallback.</p><form onSubmit={e=>{e.preventDefault();const f=Object.fromEntries(new FormData(e.currentTarget));run(()=>api('platform/settings',{pay_upi_id:f.upiId||'',pay_bank_name:f.bankName||'',pay_account_name:f.accountName||'',pay_account_number:f.accountNumber||'',pay_ifsc:f.ifsc||'',pay_instructions:f.instructions||'',pay_support_contact:f.supportContact||'',gatewayEnabled:!!f.gatewayEnabled,gatewayProvider:f.gatewayProvider||'razorpay',razorpay_key_id:f.keyId||'',razorpay_key_secret:f.keySecret||'',razorpay_webhook_secret:f.webhookSecret||''}));}}><div className="subscription-form"><label className="check"><input type="checkbox" name="gatewayEnabled" defaultChecked={!!state.data?.settings?.gatewayEnabled}/> Enable online payment gateway</label><label>Provider<select name="gatewayProvider" defaultValue={state.data?.settings?.gatewayProvider||'razorpay'}><option value="razorpay">Razorpay (UPI, cards, netbanking)</option></select></label><label>Razorpay Key ID<input name="keyId" defaultValue={state.data?.settings?.razorpay_key_id||''} placeholder="rzp_test_… or rzp_live_…" autoComplete="off"/></label><label>Razorpay Key Secret<input name="keySecret" type="password" placeholder={state.data?.settings?.razorpay_key_secret_set?('Saved '+state.data.settings.razorpay_key_secret_hint+' — leave blank to keep'):'Paste secret key'} autoComplete="new-password"/></label><label>Razorpay Webhook Secret<input name="webhookSecret" type="password" placeholder={state.data?.settings?.razorpay_webhook_secret_set?('Saved '+state.data.settings.razorpay_webhook_secret_hint+' — leave blank to keep'):'Paste webhook secret'} autoComplete="new-password"/></label></div><p className="muted">Webhook URL: <code>{typeof window!=='undefined'?window.location.origin:''}/api/payments/webhook</code> — add it in Razorpay Dashboard → Settings → Webhooks with events <code>payment.captured</code> and <code>payment.failed</code>. Gateway status: <strong>{state.data?.gateway?.enabled?(state.data.gateway.testMode?'Enabled (test mode)':'Enabled (live)'):'Disabled / not configured'}</strong></p><div className="subscription-form"><label>UPI ID<input name="upiId" defaultValue={state.data?.settings?.upiId||''} placeholder="yourname@okbank"/></label><label>Bank name<input name="bankName" defaultValue={state.data?.settings?.upiId!==undefined?(state.data?.settings?.bankName||''):''} placeholder="e.g. HDFC Bank"/></label><label>Account name<input name="accountName" defaultValue={state.data?.settings?.accountName||''}/></label><label>Account number<input name="accountNumber" defaultValue={state.data?.settings?.accountNumber||''}/></label><label>IFSC<input name="ifsc" defaultValue={state.data?.settings?.ifsc||''}/></label><label>Support contact<input name="supportContact" defaultValue={state.data?.settings?.supportContact||''} placeholder="Email / phone for payment help"/></label><label>Instructions<textarea name="instructions" rows="3" defaultValue={state.data?.settings?.instructions||''}/></label></div><div className="row-actions" style={{marginTop:10}}><button type="submit" className="primary" disabled={busy}>Save payment settings</button></div></form></section></div>{dash&&null}</>}
function Users({api,refresh,run,busy}){
  const membersState=useLoad(api,'users',refresh);
  const rolesState=useLoad(api,'roles',refresh);
  const roles=rolesState.data||[];
  const [memberForm,setMemberForm]=useState({email:'',name:'',password:'',roleId:''});
  const [roleForm,setRoleForm]=useState(null);
  useEffect(()=>{
    if(!memberForm.roleId&&roles.length){
      const fallback=roles.find(r=>r.name==='Maker')||roles[0];
      setMemberForm(f=>({...f,roleId:String(fallback.id)}));
    }
  },[roles.length]);
  const moduleRows=[['*','All modules'],...moduleKeys.map(k=>[k,modules[k].label]),['users','Users management'],['audit','Audit history'],['companies','Company creation']];
  const startEditRole=role=>setRoleForm({
    id:role.id,name:role.name,description:role.description||'',isSystem:!!role.is_system,
    permissions:Object.fromEntries((role.permissions||[]).map(p=>[p.module+':'+p.action,true]))
  });
  const newRole=()=>setRoleForm({id:null,name:'',description:'',isSystem:false,permissions:{}});
  const togglePerm=(moduleName,action)=>setRoleForm(f=>({...f,permissions:{...f.permissions,[moduleName+':'+action]:!f.permissions[moduleName+':'+action]}}));
  const saveRole=event=>{
    event.preventDefault();
    const permissions=Object.entries(roleForm.permissions).filter(([,v])=>v).map(([k])=>{const splitAt=k.lastIndexOf(':');return {module:k.slice(0,splitAt),action:k.slice(splitAt+1)};});
    const payload={name:roleForm.name,description:roleForm.description,permissions};
    run(async()=>{
      if(roleForm.id)await api('roles/'+roleForm.id,payload,'PATCH');
      else await api('roles',payload);
    });
  };
  const deleteRole=()=>{if(roleForm?.id)run(()=>api('roles/'+roleForm.id,{},'DELETE'));};
  return <><Heading tag="ACCESS CONTROL" title="Users & roles" desc="Manage memberships and custom role permissions for this company."/>
  <div className="grid2">
    <section className="panel"><h2>Add or update membership</h2>
      <form onSubmit={e=>{e.preventDefault();run(async()=>{await api('users',memberForm);setMemberForm({email:'',name:'',password:'',roleId:memberForm.roleId});});}}>
        <label>Email<input name="email" type="email" required value={memberForm.email} onChange={e=>setMemberForm(f=>({...f,email:e.target.value}))}/></label>
        <label>Name (new user)<input name="name" value={memberForm.name} onChange={e=>setMemberForm(f=>({...f,name:e.target.value}))}/></label>
        <label>Password (new user)<input name="password" type="password" minLength={12} value={memberForm.password} onChange={e=>setMemberForm(f=>({...f,password:e.target.value}))}/></label>
        <label>Role<select name="roleId" required value={memberForm.roleId} onChange={e=>setMemberForm(f=>({...f,roleId:e.target.value}))}>
          <option value="" disabled>Select role</option>
          <optgroup label="System roles">{roles.filter(r=>r.is_system).map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</optgroup>
          {!!roles.filter(r=>!r.is_system).length&&<optgroup label="Custom roles">{roles.filter(r=>!r.is_system).map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</optgroup>}
        </select></label>
        <button className="primary" disabled={busy}>Save membership</button>
      </form>
    </section>
    <section className="panel"><h2>Company members</h2>
      <Load state={membersState}>{d=><div className="table-scroll"><table><thead><tr><th>Name</th><th>Role</th><th>Access</th></tr></thead><tbody>{d.map(u=><tr key={u.id}><td>{u.name}<small>{u.email}</small></td><td>{u.role_name||u.role}{u.role_name&&u.role_name.toLowerCase()!==u.role?<small>base: {u.role}</small>:null}</td><td>{u.active?<button disabled={busy} onClick={()=>run(()=>api('users',{id:u.id},'PATCH'))}>Deactivate</button>:'Inactive'}</td></tr>)}</tbody></table></div>}</Load>
    </section>
  </div>
  <section className="panel" style={{marginTop:14}}>
    <h2>Roles &amp; Permissions</h2>
    <Load state={rolesState}>{list=><>
      <div className="row-actions" style={{flexWrap:'wrap',marginBottom:10}}>
        {list.map(role=><button key={role.id} type="button" className={roleForm?.id===role.id?'primary':'outline'} disabled={busy} onClick={()=>startEditRole(role)}>{role.name} ({role.member_count} users){role.is_system?' · System':''}</button>)}
        <button type="button" className="outline" disabled={busy} onClick={newRole}>+ New role</button>
      </div>
      {roleForm&&<form onSubmit={saveRole}>
        <div className="grid2">
          <label>Role name<input required maxLength={80} value={roleForm.name} disabled={roleForm.isSystem} onChange={e=>setRoleForm(f=>({...f,name:e.target.value}))}/></label>
          <label>Description<input maxLength={255} value={roleForm.description} disabled={roleForm.isSystem} onChange={e=>setRoleForm(f=>({...f,description:e.target.value}))}/></label>
        </div>
        {roleForm.isSystem&&<p className="muted">System roles are predefined and cannot be edited or deleted. Create a custom role to change permissions.</p>}
        <div className="table-scroll"><table>
          <thead><tr><th>Module</th>{permissionActions.map(a=><th key={a}>{a}</th>)}</tr></thead>
          <tbody>{moduleRows.map(([moduleName,label])=><tr key={moduleName}><td>{label}</td>{permissionActions.map(action=><td key={action}><input type="checkbox" aria-label={label+' '+action} checked={!!roleForm.permissions[moduleName+':'+action]} disabled={roleForm.isSystem||busy} onChange={()=>togglePerm(moduleName,action)}/></td>)}</tr>)}</tbody>
        </table></div>
        <div className="row-actions" style={{marginTop:10}}>
          {!roleForm.isSystem&&<button className="primary" disabled={busy}>{roleForm.id?'Save role':'Create role'}</button>}
          {roleForm.id&&!roleForm.isSystem&&<button type="button" className="outline" disabled={busy} onClick={deleteRole}>Delete role</button>}
        </div>
      </form>}
    </>}</Load>
  </section>
  </>;
}

function Subscription({api,refresh,me,run}){
  const state=useLoad(api,'subscription',refresh);
  const [payForm,setPayForm]=useState({plan:'yearly',paymentMode:'upi',referenceNo:'',paidAt:new Date().toISOString().slice(0,10),payerName:'',notes:''});
  const [payNotice,setPayNotice]=useState('');
  const [payError,setPayError]=useState('');
  const pill=status=>['active','approved','captured'].includes(status)?'status-pill status-active':['grace','pending','expiring'].includes(status)?'status-pill pill-pending':status==='created'?'status-pill pill-created':'status-pill status-disabled';
  const payOnline=planKey=>run(async()=>{
    const checkout=await api('subscription/checkout',{plan:planKey});
    await new Promise((resolve,reject)=>{const existing=document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]');if(existing){resolve();return;}const script=document.createElement('script');script.src='https://checkout.razorpay.com/v1/checkout.js';script.onload=resolve;script.onerror=()=>reject(new Error('Could not load payment checkout. Check your internet connection.'));document.body.appendChild(script);});
    await new Promise((resolve,reject)=>{
      const rzp=new window.Razorpay({key:checkout.keyId,order_id:checkout.orderId,amount:checkout.amountMinor,currency:checkout.currency||'INR',name:'EstateFlow 360',description:(checkout.planLabel||planKey)+' subscription',prefill:{email:me.email,name:me.name},theme:{color:'#0d2f52'},handler:async response=>{try{await api('subscription/verify',{razorpay_order_id:response.razorpay_order_id,razorpay_payment_id:response.razorpay_payment_id,razorpay_signature:response.razorpay_signature});resolve();}catch(e){reject(e);}},modal:{ondismiss:()=>reject(new Error('Payment cancelled'))}});
      rzp.on('payment.failed',()=>reject(new Error('Payment failed. Please try again or pay by UPI/bank transfer below.')));
      rzp.open();
    });
    setPayNotice('Payment successful. Your subscription is activated/extended.');
    setPayError('');
  });
  const submitPayment=event=>{event.preventDefault();setPayNotice('');setPayError('');run(async()=>{await api('subscription/payments',payForm);setPayNotice('Payment submitted successfully. Super Admin will verify it and activate/extend your subscription.');setPayForm(f=>({...f,referenceNo:'',notes:''}));});};
  return <><Heading tag="ACCOUNT" title="Subscription" desc="Your company subscription plan, billing period and payments. Pay online, or by UPI/bank transfer and submit the reference — Super Admin verifies and activates it."/>
  <Load state={state}>{d=>{const cur=d.current;const plans=Array.isArray(d.plans)?d.plans:Object.values(d.plans||SUBSCRIPTION_PLANS);const planLabel=key=>plans.find(plan=>plan.key===key)?.label||SUBSCRIPTION_PLANS[key]?.label||key;const ins=d.instructions||{};return <>
    <div className="subscription-plans">{plans.map(plan=><div key={plan.key} className={'subscription-plan-card'+(cur.plan===plan.key?' current':'')}><strong>{plan.label}</strong><span>{planINR(plan.amountMinor)}</span><small>{plan.months} month{plan.months===1?'':'s'}{cur.plan===plan.key?' · Current plan':''}</small>{d.canPay&&d.gateway?.enabled&&<div style={{marginTop:10}}><button type="button" className="primary" onClick={()=>payOnline(plan.key)}>Pay online</button></div>}</div>)}</div>
    {payNotice&&<p className="notice" role="status">{payNotice}</p>}
    <section className="panel"><h2>Current subscription</h2>
      <div className="table-scroll"><table><thead><tr><th>Plan</th><th>Amount</th><th>Starts</th><th>Ends</th><th>Status</th><th>Days left</th></tr></thead><tbody><tr><td>{cur.plan?planLabel(cur.plan):'No subscription'}</td><td>{cur.amountMinor?planINR(cur.amountMinor):'—'}</td><td>{cur.startsAt?String(cur.startsAt).slice(0,10):'—'}</td><td>{cur.endsAt?String(cur.endsAt).slice(0,10):'—'}</td><td><span className={pill(cur.status)}>{cur.status}</span></td><td>{cur.daysLeft!==null&&cur.daysLeft!==undefined?cur.daysLeft+' day(s)':''}{cur.status==='grace'&&cur.graceDaysLeft!==null&&cur.graceDaysLeft!==undefined?` (grace: ${cur.graceDaysLeft} left)`:''}</td></tr></tbody></table></div>
      {cur.status==='grace'&&<p className="muted">You are in the grace period. Pay now to avoid access block when grace ends.</p>}
      {cur.blocked&&<p className="muted">Company access is blocked while the subscription is {cur.status}. Please pay below to restore access — Super Admin approval activates it immediately.</p>}
    </section>
    <section className="panel" style={{marginTop:14}}><h2>Pay by UPI / bank transfer</h2>
      {(ins.upiId||ins.bankName||ins.accountNumber)?<div className="payment-instructions">
        {ins.upiId&&<p>UPI ID: <code>{ins.upiId}</code> <button type="button" className="outline" onClick={()=>{try{navigator.clipboard.writeText(ins.upiId);}catch{}}}>Copy</button></p>}
        {ins.bankName&&<p>Bank: <strong>{ins.bankName}</strong>{ins.accountName?' · A/c name: '+ins.accountName:''}</p>}
        {ins.accountNumber&&<p>Account no.: <code>{ins.accountNumber}</code>{ins.ifsc?' · IFSC: '+ins.ifsc:''}</p>}
        {ins.instructions&&<p className="muted">{ins.instructions}</p>}
        {ins.supportContact&&<p className="muted">Help: {ins.supportContact}</p>}
      </div>:<p className="muted">Payment instructions are not configured yet. Please contact Super Admin{d.gateway?.enabled?', or pay online above.':'.'}</p>}
      {d.gateway?.enabled?<p className="muted">Online payment is enabled{d.gateway.testMode?' (test mode)':''} — use “Pay online” on a plan above, or submit a UPI/bank reference here.</p>:<p className="muted">Online gateway is disabled by Super Admin — please pay by UPI/bank transfer above and submit the reference.</p>}
      {d.canPay?<form onSubmit={submitPayment}><div className="subscription-form">
        <label>Plan<select aria-label="Payment plan" value={payForm.plan} onChange={e=>setPayForm(f=>({...f,plan:e.target.value}))}>{plans.map(plan=><option key={plan.key} value={plan.key}>{plan.label} — {planINR(plan.amountMinor)}</option>)}</select></label>
        <label>Payment mode<select aria-label="Payment mode" value={payForm.paymentMode} onChange={e=>setPayForm(f=>({...f,paymentMode:e.target.value}))}><option value="upi">UPI</option><option value="neft">NEFT</option><option value="imps">IMPS</option><option value="bank_transfer">Bank transfer</option><option value="cheque">Cheque</option><option value="cash">Cash</option><option value="other">Other</option></select></label>
        <label>Reference / UTR number *<input aria-label="Payment reference" required minLength={6} maxLength={100} placeholder="e.g. UTR / transaction number" value={payForm.referenceNo} onChange={e=>setPayForm(f=>({...f,referenceNo:e.target.value}))}/></label>
        <label>Payment date<input aria-label="Payment date" type="date" value={payForm.paidAt} onChange={e=>setPayForm(f=>({...f,paidAt:e.target.value}))}/></label>
        <label>Payer name<input aria-label="Payer name" maxLength={150} value={payForm.payerName} onChange={e=>setPayForm(f=>({...f,payerName:e.target.value}))}/></label>
        <label>Notes<input aria-label="Payment notes" maxLength={500} value={payForm.notes} onChange={e=>setPayForm(f=>({...f,notes:e.target.value}))}/></label>
      </div><div className="row-actions" style={{marginTop:10}}><button type="submit" className="primary">Submit payment for verification</button></div></form>:<p className="muted">Only a company admin can submit payments. Ask your company admin to pay.</p>}
    </section>
    <section className="panel" style={{marginTop:14}}><h2>My payments</h2>
      <div className="table-scroll"><table><thead><tr><th>Date</th><th>Plan</th><th>Amount</th><th>Method</th><th>Reference</th><th>Status</th><th>Notes</th></tr></thead><tbody>{(d.payments||[]).map(p=><tr key={p.id}><td>{String(p.created_at).slice(0,10)}</td><td>{p.plan_label||planLabel(p.plan_key)}</td><td>{planINR(p.amount_minor)}</td><td>{p.gateway==='razorpay'?'Online'+(p.gateway_method?' ('+p.gateway_method+')':''):p.payment_mode}</td><td>{p.reference_no}{p.failure_reason&&<small>{p.failure_reason}</small>}</td><td><span className={pill(p.status)}>{p.status}</span></td><td>{p.decision_notes||p.notes||'—'}</td></tr>)}{!(d.payments||[]).length&&<tr><td colSpan="7" className="muted">No payments submitted yet.</td></tr>}</tbody></table></div>
    </section>
    <section className="panel" style={{marginTop:14}}><h2>Subscription history</h2>
      <div className="table-scroll"><table><thead><tr><th>Date</th><th>Plan</th><th>Amount</th><th>Period</th><th>Status</th><th>Payment reference</th><th>Notes</th></tr></thead><tbody>{d.history.map(s=><tr key={s.id}><td>{String(s.created_at).slice(0,10)}</td><td>{s.plan_label||planLabel(s.plan)}</td><td>{planINR(s.amount_minor)}</td><td>{String(s.starts_at).slice(0,10)} to {String(s.ends_at).slice(0,10)}</td><td>{s.status}</td><td>{s.payment_reference||'—'}</td><td>{s.notes||'—'}</td></tr>)}{!d.history.length&&<tr><td colSpan="7" className="muted">No subscription history yet.</td></tr>}</tbody></table></div>
    </section>
  </>}}</Load></>;
}
function LoginHistory({api,refresh,me}){
  const [pageNum,setPageNum]=useState(0);
  const [queryText,setQueryText]=useState('');
  const [resultFilter,setResultFilter]=useState('all');
  const [companyFilter,setCompanyFilter]=useState('');
  const companiesState=useLoad(api,me.platform?'platform':null,refresh);
  const params=new URLSearchParams({offset:String(pageNum*100)});
  if(queryText.trim())params.set('q',queryText.trim());
  if(resultFilter!=='all')params.set('success',resultFilter);
  if(me.platform&&companyFilter)params.set('companyId',companyFilter);
  const state=useLoad(api,'login-history?'+params.toString(),refresh);
  return <>
    <Heading tag="SET MASTER › SECURITY" title="Login History" desc="Successful and failed sign-in attempts with time, IP address and device. Failed attempts are included so suspicious activity is easy to spot.">
      <span className="muted">{me.platform?'Showing all companies':'Showing your company'}</span>
    </Heading>
    <section className="panel">
      <div className="platform-controls">
        <input type="search" aria-label="Search login history" placeholder="Search by name or email…" value={queryText} onChange={e=>{setQueryText(e.target.value);setPageNum(0);}}/>
        <select aria-label="Filter by result" value={resultFilter} onChange={e=>{setResultFilter(e.target.value);setPageNum(0);}}><option value="all">All results</option><option value="1">Successful</option><option value="0">Failed</option></select>
        {me.platform&&<select aria-label="Filter by company" value={companyFilter} onChange={e=>{setCompanyFilter(e.target.value);setPageNum(0);}}><option value="">All companies</option>{(companiesState.data?.companies||[]).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}
      </div>
      <Load state={state}>{d=><div className="table-scroll"><table>
        <thead><tr><th>Date &amp; time</th><th>User</th><th>Company</th><th>Result</th><th>IP address</th><th>Device / browser</th><th>Logout</th></tr></thead>
        <tbody>{d.rows.map(r=><tr key={r.id}><td>{r.created_at}</td><td>{r.name||'—'}<small>{r.email}</small></td><td>{r.company_name||'—'}</td><td>{r.success?<span className="status-pill status-active">Success</span>:<span className="status-pill status-disabled" title={r.reason||''}>Failed</span>}</td><td>{r.ip_address||'—'}</td><td title={r.user_agent||''}>{r.user_agent?r.user_agent.slice(0,60):'—'}</td><td>{r.logout_at||(r.success?'Still signed in':'—')}</td></tr>)}
        {!d.rows.length&&<tr><td colSpan="7" className="muted">No login attempts found.</td></tr>}</tbody>
      </table></div>}</Load>
      <div className="platform-pagination"><button type="button" disabled={pageNum<=0} onClick={()=>setPageNum(pageNum-1)}>Previous</button><span>Page {pageNum+1}</span><button type="button" disabled={!state.data?.more} onClick={()=>setPageNum(pageNum+1)}>Next</button></div>
    </section>
  </>;
}
function Audit({api,refresh}){const state=useLoad(api,'audit',refresh);return <><Heading tag="SECURITY" title="Audit history" desc="Latest 200 company events."/><section className="panel"><Load state={state}>{d=><div className="table-scroll"><table><thead><tr><th>Time (UTC)</th><th>Actor</th><th>Action</th><th>Module</th><th>Record</th><th>Reason</th></tr></thead><tbody>{d.map(r=><tr key={r.id}><td>{r.created_at}</td><td>{r.actor}</td><td>{r.action}</td><td>{r.module}</td><td>{r.record_id||'\u2014'}</td><td>{(typeof r.detail==='string'?JSON.parse(r.detail):r.detail)?.reason??'\u2014'}</td></tr>)}</tbody></table></div>}</Load></section></>}
