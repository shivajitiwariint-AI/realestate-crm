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

function exportTitle(name) {
  return String(name||'Export').replace(/[-_]+/g,' ').replace(/\b\w/g,letter=>letter.toUpperCase()).trim()||'Export';
}

function exportNumber(value) {
  if (value===null||value===undefined) return null;
  const text=String(value).trim().replace(/[₹,%]/g,'').replace(/,/g,'');
  if (!/^-?\d+(\.\d+)?$/.test(text)) return null;
  const number=Number(text);
  return Number.isFinite(number)?number:null;
}

function exportTotals(rows) {
  if (!rows?.length||rows.length<2) return null;
  const header=rows[0].map(value=>String(value??''));
  const totals=header.map((label,index)=>{
    if (index===0||/\bid\b/i.test(label)||/days/i.test(label)) return '';
    let sum=0;
    let count=0;
    for (const row of rows.slice(1)) {
      const value=exportNumber(row[index]);
      if (value!==null) { sum+=value; count++; }
    }
    if (!count) return '';
    return Number.isInteger(sum)?String(sum):sum.toFixed(2);
  });
  return totals.some(value=>value!=='')?['Total',...totals.slice(1)]:null;
}

function saveBlob(name,content,type) {
  const url=URL.createObjectURL(new Blob(content,{type}));
  const link=document.createElement('a');
  link.href=url;
  link.download=name;
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function downloadCsv(name,rows) {
  const cell=value=>'"'+String(value??'').replace(/^(?:[\t\r\n]|\s*[=+@-])/,"'$&").replaceAll('"','""')+'"';
  const title=exportTitle(name);
  const totals=exportTotals(rows);
  const lines=[
    [title],
    [`EstateFlow 360 | Exported ${new Date().toLocaleString('en-IN')}`],
    [],
    ...rows,
    ...(totals?[[] ,totals]:[]),
  ];
  const content=lines.map(row=>row.map(cell).join(',')).join('\r\n');
  saveBlob(name+'.csv',['\uFEFF',content],'text/csv;charset=utf-8');
}

export function downloadExcel(name,rows) {
  const escapeHtml=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const title=exportTitle(name);
  const totals=exportTotals(rows);
  const columns=rows[0]?.length||0;
  const widths=rows[0].map((header,index)=>{
    const max=Math.max(String(header??'').length,...rows.slice(1,101).map(row=>String(row[index]??'').length));
    return Math.min(44,Math.max(12,max+2));
  });
  const body=rows.slice(1).map((row,rowIndex)=>
    `<tr class="${rowIndex%2?'alt':''}">${row.map(cell=>`<td${exportNumber(cell)!==null?' class="num"':''}>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('');
  const totalRow=totals?`<tr class="total">${totals.map((cell,index)=>`<td${index===0?'':exportNumber(cell)!==null?' class="num"':''}>${escapeHtml(cell)}</td>`).join('')}</tr>`:'';
  const html=`<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"><style>
    table{border-collapse:collapse;font-family:Calibri,Arial,sans-serif;font-size:11pt;color:#1f2937}
    td,th{border:1px solid #d7e0ea;padding:6px 10px;vertical-align:top}
    .title td{background:#0d2f52;color:#ffffff;font-size:16pt;font-weight:bold;border-color:#0d2f52}
    .meta td{background:#0e7c7b;color:#ffffff;font-size:10pt;border-color:#0e7c7b}
    .spacer td{height:6px;background:#e8f4f4;border:1px solid #e8f4f4}
    .header th{background:#123a5f;color:#ffffff;font-weight:bold;text-align:center;border-color:#123a5f}
    tr.alt td{background:#eef5fa}
    td.num{text-align:right}
    .total td{background:#d9efe8;font-weight:bold;border-top:3px double #0d2f52}
  </style></head><body><table><colgroup>${widths.map(width=>`<col style="width:${width}ch">`).join('')}</colgroup>
    <tr class="title"><td colspan="${columns}">EstateFlow 360 — ${escapeHtml(title)}</td></tr>
    <tr class="meta"><td colspan="${columns}">Exported ${escapeHtml(new Date().toLocaleString('en-IN'))} · Records: ${Math.max(rows.length-1,0)}</td></tr>
    <tr class="spacer"><td colspan="${columns}"></td></tr>
    <tr class="header">${rows[0].map(header=>`<th>${escapeHtml(header)}</th>`).join('')}</tr>${body}${totalRow}</table></body></html>`;
  saveBlob(name+'.xls',[html],'application/vnd.ms-excel;charset=utf-8');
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
