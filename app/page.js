'use client';

import {useCallback,useEffect,useState} from 'react';
import {can,modules,moduleDefaults,moduleKeys,permissionActions} from '../lib/catalog.js';
import {LoginPanel} from './login-panel.js';
import {ReferenceDashboard} from './reference-dashboard.js';
import {ReferenceWorkspace} from './reference-workspace.js';
import {Records} from './records.js';
import {LegacyPageView} from './legacy-page.js';
import {Reports,reports} from './reports.js';
import {FinanceDonut,Heading,Load,ModuleBars,useLoad} from './workspace-ui.js';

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
const companyBlank={code:'',group_name:'',name:'',address1:'',address2:'',address3:'',city:'',state:'',country:'',pin_code:'',phone:'',fax:'',email:'',website:'',ci_no:'',service_tax_no:'',pan_no:'',vat_no:'',region_state:'',payable_at:'',logo_url:'',adminName:'',adminEmail:'',adminPassword:''};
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
          </div>
        </>}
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
function Platform({api,refresh,run,busy,go}){const state=useLoad(api,'platform',refresh);const [selected,setSelected]=useState('');const [dash,setDash]=useState(null);const [entOverrides,setEntOverrides]=useState({});const [notice,setNotice]=useState('');const [queryText,setQueryText]=useState('');const [statusFilter,setStatusFilter]=useState('all');const [sortKey,setSortKey]=useState('name');const [sortDir,setSortDir]=useState('asc');const [pageNum,setPageNum]=useState(1);const dashCollected=(dash?.payments||[]).reduce((a,r)=>a+Number(r.total_amount||0),0)/100;const dashOutstanding=(dash?.dues||[]).reduce((a,r)=>a+Number(r.total_outstanding||0),0)/100;const dashModules=Object.entries((dash?.counts||[]).reduce((acc,r)=>{acc[r.module]=(acc[r.module]||0)+Number(r.count||0);return acc;},{})).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([m,count])=>({label:modules[m]?.label||m,count}));const formatINR=v=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:0}).format(v);const allCompanies=state.data?.companies||[];const filteredCompanies=allCompanies.filter(c=>{const matchesStatus=statusFilter==='all'?true:statusFilter==='pending'?Number(c.member_count||0)===0:c.active===(statusFilter==='active');const q=queryText.trim().toLowerCase();const matchesSearch=!q||[c.name,c.slug,c.code,c.city,c.email].some(v=>String(v||'').toLowerCase().includes(q));return matchesStatus&&matchesSearch;});const sortedCompanies=[...filteredCompanies].sort((a,b)=>{if(sortKey==='records'){const av=Number(a.record_count||0),bv=Number(b.record_count||0);return sortDir==='asc'?av-bv:bv-av;}if(sortKey==='status'){const av=a.active?1:0,bv=b.active?1:0;return sortDir==='asc'?av-bv||String(a.name).localeCompare(String(b.name)):bv-av||String(a.name).localeCompare(String(b.name));}const av=String(a[sortKey]||''),bv=String(b[sortKey]||'');return sortDir==='asc'?av.localeCompare(bv):bv.localeCompare(av);});const totalPages=Math.max(1,Math.ceil(sortedCompanies.length/10));const currentPage=Math.min(pageNum,totalPages);const pageCompanies=sortedCompanies.slice((currentPage-1)*10,currentPage*10);const sortBy=key=>{if(sortKey===key)setSortDir(d=>d==='asc'?'desc':'asc');else{setSortKey(key);setSortDir('asc');}setPageNum(1);};useEffect(()=>{try{const n=sessionStorage.getItem('companyCreated');if(n){setNotice(n);sessionStorage.removeItem('companyCreated');}}catch{}},[refresh]);return <><Heading tag="PLATFORM CONTROL" title="Companies" desc="Company dashboard and listing — view statistics, search and manage registered companies, and control which modules each company can access. Platform users do not automatically see company records."><button type="button" className="primary" onClick={()=>go('platform')}>+ Create Company</button></Heading>{notice&&<div className="platform-success" role="status">Company “{notice}” created successfully.<button type="button" aria-label="Dismiss" onClick={()=>setNotice('')}>×</button></div>}{state.data&&<div className="platform-stats"><div className="platform-stat"><strong>{state.data.companies.length}</strong><span>Total companies</span></div><div className="platform-stat"><strong>{state.data.companies.filter(c=>c.active).length}</strong><span>Active companies</span></div><div className="platform-stat"><strong>{state.data.companies.filter(c=>!c.active).length}</strong><span>Inactive companies</span></div><div className="platform-stat"><strong>{state.data.companies.filter(c=>Number(c.member_count||0)===0).length}</strong><span>Pending setup (no users)</span></div></div>}<div className="grid2 platform-stack"><section className="panel platform-companies"><h2>Companies</h2><Load state={state}>{d=><><div className="platform-controls"><input type="search" aria-label="Search companies" placeholder="Search companies…" value={queryText} onChange={e=>{setQueryText(e.target.value);setPageNum(1);}}/><select aria-label="Filter by status" value={statusFilter} onChange={e=>{setStatusFilter(e.target.value);setPageNum(1);}}><option value="all">All statuses</option><option value="active">Active</option><option value="inactive">Inactive</option><option value="pending">Pending setup (no users)</option></select><span className="muted">{filteredCompanies.length} result{filteredCompanies.length===1?'':'s'}</span></div><div className="table-scroll"><table><thead><tr><th><button type="button" className="sort-btn" onClick={()=>sortBy('name')}>Company{sortKey==='name'?(sortDir==='asc'?' ▲':' ▼'):''}</button></th><th><button type="button" className="sort-btn" onClick={()=>sortBy('code')}>Code{sortKey==='code'?(sortDir==='asc'?' ▲':' ▼'):''}</button></th><th><button type="button" className="sort-btn" onClick={()=>sortBy('status')}>Status{sortKey==='status'?(sortDir==='asc'?' ▲':' ▼'):''}</button></th><th><button type="button" className="sort-btn" onClick={()=>sortBy('records')}>Records{sortKey==='records'?(sortDir==='asc'?' ▲':' ▼'):''}</button></th><th>Action</th></tr></thead><tbody>{pageCompanies.map(c=><tr key={c.id} className={selected===String(c.id)?'company-selected':undefined} title="Click to load this company's modules and dashboard" onClick={e=>{if(e.target.closest('button'))return;setSelected(String(c.id));api(`platform/companies/${c.id}/dashboard`).then(setDash).catch(()=>setDash(null));}}><td>{c.name}<small>{c.slug}</small></td><td>{c.code||'—'}</td><td><span className={c.active?'status-pill status-active':'status-pill status-disabled'}>{c.active?'Active':'Disabled'}</span></td><td>{c.record_count??0}</td><td><button type="button" className="platform-btn platform-btn-dash" disabled={busy} aria-label={`View ${c.name} dashboard`} title={`View ${c.name} dashboard`} onClick={()=>{setSelected(String(c.id));api(`platform/companies/${c.id}/dashboard`).then(setDash).catch(()=>setDash(null));}}>View</button>{' '}<button type="button" className="platform-btn" aria-label={`Edit ${c.name}`} title={`Edit ${c.name}`} onClick={()=>{try{sessionStorage.setItem('editCompanyId',String(c.id));}catch{}go('platform');}}>Edit</button>{' '}<button type="button" className={c.active?'platform-btn platform-btn-danger':'platform-btn platform-btn-enable'} disabled={busy} onClick={()=>run(()=>api(`platform/companies/${c.id}/status`,{active:!c.active}))}>{c.active?'Deactivate':'Activate'}</button></td></tr>)}{!pageCompanies.length&&<tr><td colSpan="5" className="muted">No companies match your search or filter.</td></tr>}</tbody></table></div><div className="platform-pagination"><span className="muted">{sortedCompanies.length} companies · {currentPage} of {totalPages} pages</span><button type="button" disabled={currentPage<=1} onClick={()=>setPageNum(currentPage-1)}>Previous</button><button type="button" disabled={currentPage>=totalPages} onClick={()=>setPageNum(currentPage+1)}>Next</button></div>{dash&&null}</>}</Load></section>{dash&&<section className="panel platform-dashboard"><h2>Dashboard — {dash.company.name} ({dash.company.active?'Active':'Disabled'})</h2><div className="dashboard-charts platform-charts"><div><h3>Collection performance</h3><FinanceDonut collected={dashCollected} outstanding={dashOutstanding} collectedLabel={formatINR(dashCollected)} outstandingLabel={formatINR(dashOutstanding)}/></div><div><h3>Records by module</h3><ModuleBars rows={dashModules}/></div></div><p className="muted">Booked units: {dash.booked} · Held units: {dash.held}</p><div className="table-scroll"><table><thead><tr><th>Module</th><th>Status</th><th>Records</th><th>Total (₹)</th></tr></thead><tbody>{(dash.counts||[]).map((r,i)=><tr key={i}><td>{r.module}</td><td>{r.status}</td><td>{r.count}</td><td>{new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(r.total||0)/100)}</td></tr>)}</tbody></table></div></section>}<section className="panel platform-entitlements"><h2>Module entitlements</h2><Load state={state}>{d=><><select aria-label="Company" value={selected} onChange={e=>{setSelected(e.target.value);setDash(null);}}><option value="">Select company</option>{d.companies.map(c=><option key={c.id} value={c.id}>{c.name}{c.active?'':' (Disabled)'}</option>)}</select>{!selected&&<p className="muted">Select a company to enable or disable its modules.</p>}{selected&&<p className="muted">{moduleKeys.filter(k=>entOverrides[selected+':'+k]??d.entitlements.find(e=>e.company_id===Number(selected)&&e.module===k)?.enabled??d.entitlements.find(e=>e.company_id===Number(selected)&&e.module===moduleDefaults[k])?.enabled).length} of {moduleKeys.length} modules enabled for {d.companies.find(x=>x.id===Number(selected))?.name||'selected company'}.</p>}{selected&&!d.companies.find(x=>x.id===Number(selected))?.active&&<p className="muted">This company is disabled. Its users cannot sign in until you enable it above.</p>}{selected&&<div className="entitlements">{moduleKeys.map(k=><label key={k} className="check"><input type="checkbox" disabled={busy||!d.companies.find(x=>x.id===Number(selected))?.active} checked={!!(entOverrides[selected+':'+k]??d.entitlements.find(e=>e.company_id===Number(selected)&&e.module===k)?.enabled??d.entitlements.find(e=>e.company_id===Number(selected)&&e.module===moduleDefaults[k])?.enabled)} onChange={e=>{const enabled=e.target.checked;const key=selected+':'+k;setEntOverrides(prev=>({...prev,[key]:enabled}));api('platform/entitlements',{companyId:Number(selected),module:k,enabled}).catch(()=>{setEntOverrides(prev=>{const next={...prev};delete next[key];return next;});});}}/>{modules[k].label}</label>)}</div>}{dash&&null}</>}</Load></section></div>{dash&&null}</>}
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
