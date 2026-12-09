'use client';

import {useEffect,useRef,useState} from 'react';
import {siteName} from '../lib/brand.js';
import {subscriptionPlanList,formatINR} from '../lib/subscription.js';

const units={
  'Square feet':0.09290304,
  'Square metres':1,
  'Square yards':0.83612736,
  'Acres':4046.8564224,
  'Hectares':10000
};
const format=new Intl.NumberFormat('en-IN',{maximumFractionDigits:4});

function Calculator({tool,onClose}) {
  const dialog=useRef(null);
  const [result,setResult]=useState('');
  useEffect(()=>{
    const element=dialog.current;
    element.showModal();
    return()=>element.close();
  },[]);
  const calculate=event=>{
    event.preventDefault();
    const fields=new FormData(event.currentTarget);
    if (tool==='Area Conversion') {
      const value=Number(fields.get('area'))*units[fields.get('from')]/units[fields.get('to')];
      setResult(format.format(value)+' '+fields.get('to').toLowerCase());
    } else {
      const principal=Number(fields.get('principal'));
      const monthlyRate=Number(fields.get('rate'))/1200;
      const months=Number(fields.get('months'));
      const payment=monthlyRate?principal*monthlyRate/-Math.expm1(-months*Math.log1p(monthlyRate)):principal/months;
      setResult(new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(payment)+' per month');
    }
  };
  return <dialog className="sign-in-tool" ref={dialog} aria-label={tool} onCancel={onClose}>
    <div className="drawer-head"><h2>{tool}</h2><button onClick={onClose} aria-label="Close">×</button></div>
    {tool==='Check your IP Address'?<p>Local workspace address <strong>{window.location.hostname}</strong></p>:
      <form onSubmit={calculate} onChange={()=>setResult('')}>
        {tool==='Area Conversion'?<>
          <label>Area<input name="area" type="number" min="0" step="any" required/></label>
          <label>From<select name="from">{Object.keys(units).map(unit=><option key={unit}>{unit}</option>)}</select></label>
          <label>To<select name="to" defaultValue="Square metres">{Object.keys(units).map(unit=><option key={unit}>{unit}</option>)}</select></label>
        </>:<>
          <label>Loan amount (INR)<input name="principal" type="number" min="0.01" step="0.01" required/></label>
          <label>Annual interest rate (%)<input name="rate" type="number" min="0" max="100" step="any" required/></label>
          <label>Loan term (months)<input name="months" type="number" min="1" step="1" required/></label>
        </>}
        <button className="sign-in-button">{tool==='Area Conversion'?'Convert':'Calculate'}</button>
        {result&&<output aria-live="polite">{result}</output>}
      </form>}
  </dialog>;
}

export function LoginPanel({busy,error,onSignIn}) {
  const [tool,setTool]=useState(null);
  const [username,setUsername]=useState('admin@example.test');
  const [password,setPassword]=useState('EstateDemo2026');
  const [mode,setMode]=useState('login');
  const [regBusy,setRegBusy]=useState(false);
  const [regError,setRegError]=useState('');
  const [plans,setPlans]=useState(subscriptionPlanList);
  const [selectedPlan,setSelectedPlan]=useState('yearly');
  useEffect(()=>{fetch('/api/plans').then(r=>r.ok?r.json():null).then(d=>{if(d?.plans?.length)setPlans(d.plans);}).catch(()=>{});},[]);
  const submitRegister=async event=>{
    event.preventDefault();
    const f=Object.fromEntries(new FormData(event.currentTarget));
    const payload={name:f.companyName,code:f.code,address1:f.address1,city:f.city||'',adminName:f.adminName,adminEmail:f.adminEmail,adminPassword:f.adminPassword,confirmPassword:f.confirmPassword,subscriptionPlan:f.subscriptionPlan||'monthly'};
    setRegBusy(true);setRegError('');
    try{
      const res=await fetch('/api/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
      const data=await res.json().catch(()=>({}));
      if(!res.ok)throw new Error(data.error||'Registration failed');
      onSignIn({email:payload.adminEmail,password:payload.adminPassword});
    }catch(e){ setRegError(e.message||'Registration failed'); }
    finally{ setRegBusy(false); }
  };
  return <main className="reference-login">
    <section className="sign-in-layout" aria-labelledby="sign-in-title">
      <div className="sign-in-hero">
        <p className="sign-in-brand sign-in-hero-brand"><img className="reference-brand-mark" src="/medhavya-mark.svg" alt="" width="36" height="36"/>{siteName.slice(0,-3)}<span className="sign-in-brand-accent">{siteName.slice(-3)}</span></p>
        <div className="sign-in-hero-copy">
          <p className="sign-in-badge"><span className="sign-in-badge-dot" aria-hidden="true"/>{siteName} • Real Estate ERP</p>
          <h2 className="sign-in-hero-title">Your Business<br/><span>At Your</span><br/>Finger Tips.</h2>
          <p className="sign-in-hero-text">Manage projects, bookings, collections and possession from a single intelligent platform built for modern real estate operations.</p>
          <ul className="sign-in-hero-pills"><li>Project Setup</li><li>Booking &amp; CRM</li><li>Demand Engine</li><li>Collection MIS</li><li>Possession Flow</li></ul>
        </div>
      </div>
      <div className="sign-in-box">
        <p className="sign-in-brand sign-in-box-brand"><img className="reference-brand-mark" src="/medhavya-mark.svg" alt="" width="36" height="36"/>{siteName.slice(0,-3)}<span className="sign-in-brand-accent">{siteName.slice(-3)}</span></p>
        <h1 id="sign-in-title">{mode==='register'?'Create your company':'Welcome back'}</h1>
        <p className="sign-in-subtitle">{mode==='register'?<>Register a new company workspace for <span>{siteName}</span></>:<>Sign in to continue to <span>{siteName}</span></>}</p>
        {(mode==='register'?regError:error)&&<div className="error" role="alert">{mode==='register'?regError:error}</div>}
        {mode==='login' ? <form key="login" className="sign-in-form" onSubmit={event=>{
          event.preventDefault();
          onSignIn(Object.fromEntries(new FormData(event.currentTarget)));
        }}>
          <label>Username<input id="login-user" name="email" type="text" maxLength={190} required autoComplete="username" value={username} onChange={event=>setUsername(event.target.value)}/></label>
          <label>Password<input id="login-password" name="password" type="password" required autoComplete="current-password" value={password} onChange={event=>setPassword(event.target.value)}/></label>
          <button className="sign-in-button" disabled={busy}>{busy?'Signing in…':'Sign in →'}</button>
          <p className="sign-in-switch">New company? <button type="button" onClick={()=>{setMode('register');setRegError('');}}>Create your company account</button></p>
        </form>
        : <form key="register" className="sign-in-form sign-in-register-form" onSubmit={submitRegister}>
          <label>Company name<input name="companyName" required maxLength={200} autoComplete="organization"/></label>
          <label>Company code (max 4 characters)<input name="code" required maxLength={4} autoComplete="off"/></label>
          <label>Address line 1<input name="address1" required maxLength={200} autoComplete="street-address"/></label>
          <label>City<input name="city" maxLength={100} autoComplete="address-level2"/></label>
          <label>Your name<input name="adminName" required maxLength={150} autoComplete="name"/></label>
          <label>Admin email<input name="adminEmail" type="email" required maxLength={190} autoComplete="email"/></label>
          <label>Password<input name="adminPassword" type="password" required autoComplete="new-password"/></label>
          <label>Confirm password<input name="confirmPassword" type="password" required autoComplete="new-password"/></label>
          <label>Subscription plan<select name="subscriptionPlan" value={selectedPlan} onChange={event=>setSelectedPlan(event.target.value)}>{plans.map(plan=><option key={plan.key} value={plan.key}>{plan.label} — {formatINR(plan.amountMinor)}</option>)}</select></label>
          <button className="sign-in-button" disabled={regBusy}>{regBusy?'Creating…':'Create company →'}</button>
          <p className="sign-in-switch">Already registered? <button type="button" onClick={()=>{setMode('login');setRegError('');}}>Sign in</button></p>
        </form>}
        {mode==='login'&&<div className="sign-in-demo">
          <strong>Default Demo Login — click to fill</strong>
          {[['Admin','admin@example.test'],['Maker','maker@example.test'],['Checker','checker@example.test'],['Viewer','viewer@example.test'],['Super Admin','shivajitiwari@gmail.com']].map(([role,email])=>
            <button key={email} type="button" className={username===email?'active':''} disabled={busy} onClick={()=>{setUsername(email);if(role==='Super Admin'){setPassword('');setTimeout(()=>document.getElementById('login-password')?.focus(),0);}else setPassword('EstateDemo2026');}}>
              <span>{role}</span><code>{email}</code>
            </button>)}
          <p>Demo password: <code>EstateDemo2026</code> · Super Admin: enter your password</p>
        </div>}
        <p className="sign-in-tools-title">Quick tools</p>
        <nav className="sign-in-tools" aria-label="Tools">
          {['Area Conversion','E.M.I Calculator','Check your IP Address'].map(item=>
            <button key={item} type="button" onClick={()=>setTool(item)}>{item}</button>)}
        </nav>
      </div>
    </section>
    <section className="landing-pricing" aria-label="Subscription plans">
      <div className="landing-pricing-head">
        <p className="landing-eyebrow">Subscription plans</p>
        <h2>Simple and flexible <span>subscription pricing</span></h2>
        <p>One complete real-estate ERP for your company — projects, bookings, collections and reports. Choose monthly, 6 months or yearly.</p>
      </div>
      <div className="landing-plans">{plans.map(plan=>{
        const popularKey=plans.reduce((best,plan)=>plan.months>(best?.months||0)?plan:best,null)?.key;
        const popular=plan.key===popularKey;
        const perMonth=plan.months?Math.round(plan.amountMinor/plan.months):plan.amountMinor;
        const period=plan.months===1?'month':plan.months===6?'6 months':plan.months===12?'year':plan.months+' months';
        const subLine=plan.months===1?'Flexible month-to-month access':plan.months===6?'Half-year access for growing builders':plan.months===12?'Full-year access for established builders':'For teams that need a custom period';
        return <article key={plan.key} className={'landing-plan'+(popular?' popular':'')}>
          {popular&&<span className="landing-plan-badge">Most popular</span>}
          <h3>{plan.label}</h3>
          <p className="landing-plan-sub">{subLine}</p>
          <p className="landing-plan-price">{formatINR(plan.amountMinor)}<span> / {period}</span></p>
          <p className="landing-plan-per">≈ {formatINR(perMonth)} / month</p>
          <ul className="landing-plan-features">
            <li>Complete ERP — 135 modules</li>
            <li>Projects, towers &amp; units</li>
            <li>Bookings, demands &amp; receipts</li>
            <li>Maker-checker approvals</li>
            <li>Users, roles &amp; audit history</li>
            <li>Reports with Excel / CSV export</li>
          </ul>
          <button type="button" className={'landing-plan-cta'+(popular?' primary-cta':'')} onClick={()=>{setSelectedPlan(plan.key);setMode('register');setRegError('');window.scrollTo({top:0,behavior:'smooth'});}}>Create your company →</button>
        </article>;
      })}</div>
      <div className="landing-trust">
        <div><strong>7-day grace period</strong><span>Access continues briefly after expiry — no data loss.</span></div>
        <div><strong>UPI, bank transfer or online</strong><span>Pay how your team prefers; Super Admin confirms instantly.</span></div>
        <div><strong>Renew anytime</strong><span>From your Subscription page — renewal stacks on your current period.</span></div>
      </div>
    </section>
    {tool&&<Calculator key={tool} tool={tool} onClose={()=>setTool(null)}/>}
    <footer className="reference-footer">
      <span className="medhavya-badge">Product of <strong>Medhavya</strong></span>
    </footer>
  </main>;
}
