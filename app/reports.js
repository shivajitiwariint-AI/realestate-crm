'use client';

import {useState} from 'react';
import {decimal,downloadCsv,downloadExcel,Heading,Load,money,Pagination,useLoad} from './workspace-ui.js';

export const reports={
  collections:{
    title:'Collections & aging',
    requires:['customers','bookings','demands','receipts'],
    columns:[['customer','Customer'],['booking','Booking'],['title','Demand'],['due','Due date'],
      ['billed','Billed','money'],['paid','Received','money'],['outstanding','Outstanding','money'],['overdue_days','Days overdue']]
  },
  'collection-summary':{
    title:'Collection Report',
    requires:['projects','towers','units','bookings','demands','receipts'],
    columns:[['title','Name'],['receipt_count','Receipts'],['received','Collection','money']]
  },
  stock:{
    title:'Warehouse balances',
    requires:['warehouses','stock'],
    columns:[['warehouse','Warehouse'],['sku','Item SKU'],['on_hand','On hand']]
  }
};

function ProjectFilter({api,enabled=true}) {
  const projects=useLoad(api,enabled?'records/projects?status=active':null,0);
  if(!enabled)return null;
  return <label>Project<select name="project"><option value="">All projects</option>
    {projects.data?.rows.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}</select>
    {projects.error&&<small role="alert">{projects.error}</small>}
  </label>;
}

function CollectionFilters({api,me,onApply}) {
  const [period,setPeriod]=useState('all');
  const now=new Date();
  const months=new Intl.DateTimeFormat('en-IN',{month:'long',timeZone:'UTC'});
  return <form className="reference-report-filter" onSubmit={event=>{
    event.preventDefault();
    const params=new URLSearchParams(new FormData(event.currentTarget));
    if(period==='year'||period==='month'){
      const year=params.get('year');
      const month=params.get('month');
      const iso=date=>date.toISOString().slice(0,10);
      const first=period==='year'?0:Number(month)-1;
      const last=period==='year'?12:Number(month);
      params.set('from',iso(new Date(Date.UTC(Number(year),first,1))));
      params.set('to',iso(new Date(Date.UTC(Number(year),last,0))));
    }
    params.delete('year');
    params.delete('month');
    onApply(params.toString());
  }}>
    <fieldset><legend>Collection view</legend>
      {['project','tower','unit','broker'].filter(group=>group!=='broker'||me.modules.includes('partners')).map(group=>
        <label key={group}><input type="radio" name="group" value={group} defaultChecked={group==='project'}/>
          {group[0].toUpperCase()+group.slice(1)} Wise Collection</label>)}
    </fieldset>
    <div className="reference-report-dates">
      <ProjectFilter api={api}/>
      <label>Period<select value={period} onChange={event=>setPeriod(event.target.value)}>
        <option value="all">All dates</option><option value="year">Year</option><option value="month">Month</option><option value="custom">Date range</option>
      </select></label>
      {['year','month'].includes(period)&&<label>Year<input name="year" type="number" min={1900} max={9998} required defaultValue={now.getFullYear()}/></label>}
      {period==='month'&&<label>Month<select name="month" defaultValue={now.getMonth()+1}>
        {Array.from({length:12},(_,i)=><option key={i} value={i+1}>{months.format(new Date(Date.UTC(2000,i,1)))}</option>)}
      </select></label>}
      {period==='custom'&&<><label>From date<input name="from" type="date" required/></label>
        <label>To date<input name="to" type="date" required/></label></>}
      <button className="primary" type="submit">Fetch</button>
    </div>
  </form>;
}

function AgingFilters({api,me,onApply}) {
  const projects=['projects','towers','units'].every(module=>me.modules.includes(module));
  return <form className="reference-report-filter" onSubmit={event=>{
    event.preventDefault();
    onApply(new URLSearchParams(new FormData(event.currentTarget)).toString());
  }}>
    <div className="reference-report-dates">
      <ProjectFilter api={api} enabled={projects}/>
      <label>Dues status<select name="status">
        <option value="all">All demands</option><option value="open">Outstanding</option>
        <option value="overdue">Overdue</option><option value="paid">Paid</option>
      </select></label>
      <button className="primary" type="submit">Apply filters</button>
    </div>
  </form>;
}

export function Reports({report,api,refresh,me}) {
  const [offset,setOffset]=useState(0);
  const [filters,setFilters]=useState('');
  const spec=reports[report];
  const state=useLoad(api,'reports/'+report+'?offset='+offset+(filters?'&'+filters:''),refresh);
  const value=(row,key,type)=>{
    if (key==='overdue_days'&&BigInt(row.outstanding)===0n) return 0;
    if (key==='on_hand'){const quantity=Number(row[key]);return Number.isFinite(quantity)?String(quantity):row[key];}
    return type==='money'?money(row[key]):row[key];
  };
  const exportRows=()=>[spec.columns.map(column=>column[1]),...(state.data?.rows||[]).map(row=>spec.columns.map(([key,,type])=>
    type==='money'?decimal(row[key]):value(row,key,type)))];
  return <>
    <Heading tag="Reports" title={spec.title}>
      {state.data?.rows.length>0&&<><button className="outline" onClick={()=>downloadExcel(report,exportRows())}>Export Excel</button><button className="outline" onClick={()=>downloadCsv(report,exportRows())}>Export CSV</button></>}
      {state.data?.rows.length>0&&<button className="outline" onClick={()=>window.print()}>Print page</button>}
    </Heading>
    {report==='collection-summary'&&<CollectionFilters api={api} me={me} onApply={value=>{setFilters(value);setOffset(0);}}/>}
    {report==='collections'&&<AgingFilters api={api} me={me} onApply={value=>{setFilters(value);setOffset(0);}}/>}
    <section className="panel table-panel">
      <Load state={state}>{data=><>
        <div className="table-scroll"><table>
          <thead><tr>{spec.columns.map(([key,label])=><th scope="col" key={key}>{label}</th>)}</tr></thead>
          <tbody>{data.rows.map(row=><tr key={row.id??`${row.warehouse_id}-${row.sku}`}>
            {spec.columns.map(([key,,type])=><td key={key}>{value(row,key,type)}</td>)}
          </tr>)}</tbody>
        </table></div>
        {!data.rows.length&&<div className="empty">No approved entries to report.</div>}
        <Pagination offset={offset} onChange={setOffset} data={data}/>
      </>}</Load>
    </section>
  </>;
}

