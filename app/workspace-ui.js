'use client';

import {useEffect,useState} from 'react';

const currency=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2});

export function money(value) {
  const minor=BigInt(typeof value==='string'?value.split('.')[0]:value||0);
  const abs=minor<0n?-minor:minor;
  const whole=abs/100n;
  return currency.formatToParts(whole).map(part=>part.type==='fraction'?String(abs%100n).padStart(2,'0'):part.value)
    .join('').replace(/^/,minor<0n?'-':'');
}

export function decimal(minor) {
  const value=BigInt(typeof minor==='string'?minor.split('.')[0]:minor||0);
  const absolute=value<0n?-value:value;
  return `${value<0n?'-':''}${absolute/100n}.${String(absolute%100n).padStart(2,'0')}`;
}

export function downloadCsv(name,rows) {
  const cell=value=>'"'+String(value??'').replace(/^(?:[\t\r\n]|\s*[=+@-])/,"'$&").replaceAll('"','""')+'"';
  const content=rows.map(row=>row.map(cell).join(',')).join('\r\n');
  const url=URL.createObjectURL(new Blob(['\uFEFF',content],{type:'text/csv;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;
  link.download=name+'.csv';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function useLoad(api,path,refresh) {
  const [state,setState]=useState({data:null,error:''});
  useEffect(()=>{
    if (!path) return;
    let live=true;
    setState({data:null,error:''});
    api(path).then(data=>{
      if (live) setState({data,error:''});
    }).catch(error=>{
      if (live) setState({data:null,error:error.message});
    });
    return()=>{live=false;};
  },[api,path,refresh]);
  return path?state:{data:null,error:''};
}

export function Load({state,children}) {
  if (state.error) return <div className="error" role="alert">{state.error}</div>;
  if (!state.data) return <div className="panel skeleton" role="status">Loading data…</div>;
  return children(state.data);
}

export function Heading({tag,title,desc,children}) {
  return <div className="heading">
    <div>{tag&&<div className="kicker">{tag}</div>}<h1>{title}</h1>{desc&&<p>{desc}</p>}</div>
    {children&&<div className="actions">{children}</div>}
  </div>;
}

export function FinanceDonut({collected=0,outstanding=0,collectedLabel,outstandingLabel}) {
  const total=collected+outstanding;
  const pct=total?Math.round(collected*1000/total)/10:0;
  const C=213.6, fill=pct*C/100;
  return <div className="finance-donut">
    <svg viewBox="0 0 84 84" role="img" aria-label={`Collected ${pct}% of demand value`}>
      <circle cx="42" cy="42" r="34" className="donut-track"/>
      {total>0&&<><circle cx="42" cy="42" r="34" className="donut-outstanding" strokeDasharray={`${C-fill} ${C}`} strokeDashoffset={-fill}/><circle cx="42" cy="42" r="34" className="donut-collected" strokeDasharray={`${fill} ${C}`}/></>}
      <text x="42" y="40" textAnchor="middle" className="donut-pct">{pct}%</text>
      <text x="42" y="52" textAnchor="middle" className="donut-caption">collected</text>
    </svg>
    <ul className="donut-legend">
      <li><span className="legend-dot legend-collected"/>Collected <strong>{collectedLabel}</strong></li>
      <li><span className="legend-dot legend-outstanding"/>Outstanding <strong>{outstandingLabel}</strong></li>
    </ul>
  </div>;
}

export function ModuleBars({rows}) {
  const max=Math.max(1,...rows.map(row=>row.count));
  return rows.length?<ol className="module-bars">{rows.map(row=><li key={row.label}><span className="module-bar-label">{row.label}</span><span className="module-bar-track"><span className="module-bar-fill" style={{width:`${Math.max(2,Math.round(row.count*100/max))}%`}}/></span><strong>{new Intl.NumberFormat('en-IN').format(row.count)}</strong></li>)}</ol>:<p className="muted">No records yet.</p>;
}

export function Pagination({offset,onChange,data}) {
  return <div className="pagination">
    <button disabled={!offset} onClick={()=>onChange(offset-100)}>Previous</button>
    <span>{data.rows.length?`${offset+1}–${offset+data.rows.length}`:'0 records'}</span>
    <button disabled={!data.more} onClick={()=>onChange(offset+100)}>Next</button>
  </div>;
}
