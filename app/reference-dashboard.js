'use client';

import {useState} from 'react';
import {can,modules} from '../lib/catalog.js';
import {FinanceDonut,Load,ModuleBars,money,useLoad} from './workspace-ui.js';
import {SUBSCRIPTION_PLANS,formatINR} from '../lib/subscription.js';

const noticeStages=['Demand','Reminder1','Reminder2','Termination','R3','R4'];
const countFormat=new Intl.NumberFormat('en-IN');
const compactCurrency=new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',notation:'compact',maximumFractionDigits:2});
const monthFormat=new Intl.DateTimeFormat('en-GB',{month:'short',timeZone:'UTC'});
const fullMonthFormat=new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'});
const minor=value=>BigInt(String(value??0).split('.')[0]);
const sumMinor=(rows,key)=>rows.reduce((total,row)=>total+minor(row[key]),0n);
const sumCount=(rows,key)=>rows.reduce((total,row)=>total+Number(row[key]??0),0);
const byProject=rows=>new Map(rows.map(row=>[String(row.project_id),row]));

function headlineMoney(value) {
  return value>=1_000_000n?compactCurrency.format(Number(value)/100):money(value);
}

function DashboardPanel({title,children}) {
  return <section className="reference-dash-panel">
    <h2>{title}</h2>
    <div className="reference-dash-table">{children}</div>
  </section>;
}

function DashboardTable({columns,children}) {
  return <table>
    <thead><tr>{columns.map(column=><th key={column} scope="col">{column}</th>)}</tr></thead>
    <tbody>{children}</tbody>
  </table>;
}

function DetailLink({page,go,children}) {
  return <button type="button" className="dashboard-detail" onClick={()=>go(page)}>{children}</button>;
}

function DemandStatus({data,go}) {
  const totals=new Map(data.dues.map(project=>[project.project_id,Number(project.open_count)]));
  const counts=(project,stage)=>{
    const rows=data.notices.filter(item=>item.project_id===project&&item.stage===stage);
    const sent=rows.filter(item=>item.status==='approved').reduce((sum,item)=>sum+Number(item.count),0);
    const draft=rows.filter(item=>item.status!=='approved').reduce((sum,item)=>sum+Number(item.count),0);
    return [stage==='Demand'?Math.max(0,(totals.get(project)??0)-sent):draft,sent];
  };
  return <DashboardPanel title="Demand Status">
    <table><thead>
      <tr><th colSpan="2" aria-label="Project columns"/>{noticeStages.map(stage=><th key={stage} colSpan="2" scope="colgroup">{stage}</th>)}
        <th colSpan="2" scope="colgroup">Total</th></tr>
      <tr><th scope="col">S. No.</th><th scope="col">Project</th>
        {[...noticeStages,'Total'].flatMap(stage=>['Un Send','Send'].map(label=><th key={stage+label} scope="col">{label}</th>))}
      </tr>
    </thead><tbody>{data.projects.map((project,index)=>{
      const stages=noticeStages.map(stage=>counts(project.id,stage));
      const sums=stages.reduce(([a,b],[c,d])=>[a+c,b+d],[0,0]);
      return <tr key={project.id}><td>{index+1}</td><td>{project.title}</td>
        {[...stages,sums].flatMap(([unsent,sent],i)=>[
          <td className={'notice-stage-'+i} key={i+'-unsent'}><DetailLink page="demands" go={go}>{unsent}</DetailLink></td>,
          <td className="notice-sent" key={i+'-sent'}><DetailLink page={data.noticesEnabled?'demand_notices':'demands'} go={go}>{sent}</DetailLink></td>
        ])}
      </tr>;
    })}</tbody></table>
  </DashboardPanel>;
}

function DailyStatus({data,go}) {
  const sales=new Map(data.sales.map(item=>[item.project_id,item]));
  const payments=new Map(data.payments.map(item=>[item.project_id,item]));
  return <DashboardPanel title="Daily Status">
    <DashboardTable columns={['S. No.','Project','Sales (T)','Coll. (T)','Sales (M)','Coll. (M)','Sales (TillD)','Coll. (TillD)']}>
      {data.projects.map((project,index)=><tr key={project.id}>
        <td>{index+1}</td><td>{project.title}</td>
        {['today','month','total'].flatMap(period=>[
          <td key={period+'-sales'}><DetailLink page="bookings" go={go}>{sales.get(project.id)?.[period+'_count']??0}</DetailLink></td>,
          <td key={period+'-collections'}>{data.demandVisible?<DetailLink page="report-collections" go={go}>
            {money(payments.get(project.id)?.[period+'_amount']??0)}</DetailLink>:'—'}</td>
        ])}
      </tr>)}
    </DashboardTable>
  </DashboardPanel>;
}

function ParkingDetail({data,go}) {
  return <DashboardPanel title="Parking Detail">
    <DashboardTable columns={['S. No.','Project','Parking','Total','Paid','Free','Total Issued','Remaining']}>
      {data.parking.map((row,index)=><tr key={row.id}>
        <td>{index+1}</td><td>{row.project}</td><td><DetailLink page="parking" go={go}>{row.title}</DetailLink></td>
        <td>{row.capacity}</td><td>{row.paid}</td><td>{row.free}</td><td>{row.issued}</td><td>{Number(row.capacity)-Number(row.issued)}</td>
      </tr>)}
    </DashboardTable>
  </DashboardPanel>;
}

function ForthcomingDue({data,go}) {
  const amounts=new Map(data.dues.map(item=>[item.project_id,item]));
  return <DashboardPanel title="Forthcoming Due">
    <DashboardTable columns={['S.No.','Project Name','Today Dues','1-7 Days','8-14 Days','15-21 Days','22-28 Days']}>
      {data.projects.map((project,index)=><tr key={project.id}>
        <td>{index+1}</td><td>{project.title}</td>
        {['due_now','due_1','due_2','due_3','due_4'].map(key=><td key={key}><DetailLink page="report-collections" go={go}>
          {money(amounts.get(project.id)?.[key]??0)}</DetailLink></td>)}
      </tr>)}
    </DashboardTable>
  </DashboardPanel>;
}

function PendingApproval({counts,go}) {
  const pending=counts.filter(item=>item.status==='pending').sort((a,b)=>Number(b.count)-Number(a.count));
  return <DashboardPanel title="Approval Work Queue">
    <DashboardTable columns={['Transaction','Pending']}>
      {pending.map(item=><tr key={item.module}>
        <td><DetailLink page={item.module} go={go}>{modules[item.module].label}</DetailLink></td>
        <td><span className="queue-count">{countFormat.format(item.count)}</span></td>
      </tr>)}
      {!pending.length&&<tr><td colSpan="2" className="dashboard-empty">No pending approvals.</td></tr>}
    </DashboardTable>
  </DashboardPanel>;
}

function CollectionChart({rows}) {
  const amounts=new Map();
  for (const row of rows) amounts.set(row.month,(amounts.get(row.month)??0n)+minor(row.amount));
  const now=new Date();
  const months=Array.from({length:6},(_,index)=>{
    const date=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-5+index,1));
    const key=date.toISOString().slice(0,7);
    return {key,label:monthFormat.format(date),description:fullMonthFormat.format(date),amount:amounts.get(key)??0n};
  });
  const peak=months.reduce((max,month)=>month.amount>max?month.amount:max,0n);
  return <DashboardPanel title="Monthly Collections">
    <div className="collection-chart">
      <div className="collection-scale" aria-hidden="true">
        <span>{headlineMoney(peak)}</span><span>{headlineMoney(peak/2n)}</span><span>₹0</span>
      </div>
      <ol className="collection-bars" aria-label="Approved receipts for the last six months">
        {months.map((month,index)=><li key={month.key} tabIndex={0} aria-label={`${month.description}: ${money(month.amount)}`}
          style={{'--bar-height':peak?`${Number(month.amount*1000n/peak)/10}%`:'0%','--animation-delay':`${index*55}ms`}}>
          <div className="collection-column">
            <span className="collection-bar" data-empty={month.amount===0n}/>
            <span className="collection-tooltip" aria-hidden="true">{money(month.amount)}</span>
          </div>
          <span className="collection-month">{month.label}</span>
        </li>)}
      </ol>
      {!peak&&<p className="collection-empty">No approved receipts in this period.</p>}
    </div>
  </DashboardPanel>;
}

function ProjectPerformance({data}) {
  const sales=byProject(data.sales);
  const collections=byProject(data.payments);
  const dues=byProject(data.dues);
  const inventory=byProject(data.inventory);
  const maxMinor=data.projects.reduce((max,project)=>{const id=String(project.id);return Math.max(max,Number(sales.get(id)?.total_amount||0),Number(collections.get(id)?.total_amount||0),Number(dues.get(id)?.total_outstanding||0));},0);
  return <DashboardPanel title="Project-wise Financial Performance">
    <div className="project-bars"><div className="project-bars-legend"><span><span className="legend-dot" style={{background:'#087f83'}}/>Sales</span><span><span className="legend-dot" style={{background:'#2563eb'}}/>Collected</span><span><span className="legend-dot pb-due-dot"/>Due</span></div>{data.projects.map(project=>{const id=String(project.id);const vals=[['Sales',sales.get(id)?.total_amount,'pb-sales'],['Collected',data.demandVisible?collections.get(id)?.total_amount:0,'pb-collected'],['Due',data.demandVisible?dues.get(id)?.total_outstanding:0,'pb-due']];return <div className="project-bar-row" key={id}><strong>{project.title}</strong><div className="project-bar-lines">{vals.map(([label,value,cls])=><div className="project-bar-line" key={label}><span>{label}</span><span className="project-bar-track"><span className={`project-bar-fill ${cls}`} style={{width:`${maxMinor?Math.max(Number(value||0)?2:0,Math.round(Number(value||0)*100/maxMinor)):0}%`}}/></span><span>{money(value)}</span></div>)}</div></div>;})}</div>
    <DashboardTable columns={['Project','Units','Booked','Sales','Collected','Due','Status']}>
      {data.projects.map(project=>{
        const id=String(project.id);
        return <tr key={id}>
          <th scope="row">{project.title}</th>
          <td>{countFormat.format(inventory.get(id)?.unit_count??0)}</td>
          <td>{countFormat.format(inventory.get(id)?.booked_count??0)}</td>
          <td>{money(sales.get(id)?.total_amount)}</td>
          <td>{data.demandVisible?money(collections.get(id)?.total_amount):'—'}</td>
          <td>{data.demandVisible?money(dues.get(id)?.total_outstanding):'—'}</td>
          <td><span className="status active">Active</span></td>
        </tr>;
      })}
      {!data.projects.length&&<tr><td colSpan="7" className="dashboard-empty">No active projects.</td></tr>}
    </DashboardTable>
  </DashboardPanel>;
}

function DashboardMetrics({data}) {
  const pending=sumCount(data.counts.filter(row=>row.status==='pending'),'count');
  const metrics=[
    data.bookingVisible&&['Total sales value',headlineMoney(sumMinor(data.sales,'total_amount')),'Approved bookings'],
    data.demandVisible&&['Total collections',headlineMoney(sumMinor(data.payments,'total_amount')),'Approved receipts'],
    data.demandVisible&&['Outstanding',headlineMoney(sumMinor(data.dues,'total_outstanding')),'Open payment demands'],
    data.bookingVisible&&['Active bookings',countFormat.format(sumCount(data.sales,'active_count')),'Excludes completed handovers'],
    ['Pending approvals',countFormat.format(pending),'Across the current company']
  ].filter(Boolean);
  const metricIcons=['₹','▦','◷','✓','⏳'];
  const metricAccents=['#087e78','#2563eb','#d97706','#7c3aed','#e11d48'];
  return <dl className="dashboard-metrics">
    {metrics.map(([label,value,detail],index)=><div className="dashboard-metric" key={label} style={{'--animation-delay':`${index*35}ms`,'--metric-accent':metricAccents[index%metricAccents.length]}}>
      <dt><span className="metric-icon" aria-hidden="true">{metricIcons[index%metricIcons.length]}</span>{label}</dt><dd>{value}<small>{detail}</small></dd>
    </div>)}
  </dl>;
}

function SubscriptionCard({me,go}) {
  const sub=me.subscription;
  if(!sub) return null;
  const label=sub.planLabel||SUBSCRIPTION_PLANS[sub.plan]?.label||sub.plan||'No subscription';
  const pill=sub.status==='active'?'status-pill status-active':['expiring','grace'].includes(sub.status)?'status-pill pill-pending':'status-pill status-disabled';
  return <section className="panel subscription-home-card" aria-label="Company subscription">
    <div className="subscription-home-main">
      <div>
        <h2>Company subscription</h2>
        <p><strong>{label}</strong>{sub.amountMinor?<> · {formatINR(sub.amountMinor)}</>:''}</p>
        <p className="muted">{sub.startsAt?String(sub.startsAt).slice(0,10):'—'} to {sub.endsAt?String(sub.endsAt).slice(0,10):'—'}{sub.daysLeft!==null&&sub.daysLeft!==undefined?` · ${sub.daysLeft>=0?sub.daysLeft+' day(s) left':Math.abs(sub.daysLeft)+' day(s) overdue'}`:''}{sub.status==='grace'&&sub.graceDaysLeft!==null&&sub.graceDaysLeft!==undefined?` · Grace: ${sub.graceDaysLeft} day(s) left`:''}</p>
      </div>
      <span className={pill}>{sub.status}</span>
    </div>
    <button type="button" className="primary" onClick={()=>go('subscription')}>{sub.blocked||sub.status==='grace'?'Pay / Renew subscription':'View subscription'}</button>
  </section>;
}

export function ReferenceDashboard({api,refresh,me,go}) {
  const [project,setProject]=useState('');
  const state=useLoad(api,'dashboard',refresh);
  const writeBooking=can(me.role,'write',{module:'bookings',permissions:me.permissions});
  const writeReceipt=can(me.role,'write',{module:'receipts',permissions:me.permissions});
  return <Load state={state}>{all=>{
    const selected=all.projects.some(row=>String(row.id)===project)?project:'';
    const filter=rows=>selected?rows.filter(row=>String(row.project_id??row.id)===selected):rows;
    const data={...all,projects:filter(all.projects),sales:filter(all.sales),payments:filter(all.payments),
      dues:filter(all.dues),notices:filter(all.notices),parking:filter(all.parking),inventory:filter(all.inventory),monthly:filter(all.monthly)};
    const context={...data,noticesEnabled:me.modules.includes('demand_notices')};
    const reportGo=page=>go(page==='report-collections'&&!me.modules.includes('customers')?'demands':page);
    const quickActions=[
      writeBooking&&me.modules.includes('bookings')&&['bookings-new','+ New booking','▦'],
      writeReceipt&&me.modules.includes('receipts')&&['receipts-new','Record payment','₹'],
      me.modules.includes('customers')&&['customers','Customers','♙'],
      me.modules.includes('projects')&&['projects','Projects','⌂'],
      me.modules.includes('units')&&['units','Units','▣'],
      me.modules.includes('leads')&&['leads','Leads','◎'],
      me.modules.includes('bookings')&&['bookings','Bookings','✓'],
      ['projects','towers','units','bookings','demands','receipts'].every(m=>me.modules.includes(m))&&['report-collection-summary','Collection report','▤'],
      me.platform&&['platform','Company setup','⌂'],
      me.role==='admin'&&['users','User access','♙']
    ].filter(Boolean).slice(0,8);
    const moduleRows=Object.entries(data.counts.reduce((acc,row)=>{acc[row.module]=(acc[row.module]||0)+Number(row.count||0);return acc;},{})).sort((a,b)=>b[1]-a[1]).slice(0,8).map(([m,count])=>({label:modules[m]?.label||m,count}));
    const collectedMinor=sumMinor(data.payments,'total_amount');
    const outstandingMinor=sumMinor(data.dues,'total_outstanding');
    return <div className="enterprise-dashboard">
      <div className="dashboard-heading">
        <div><p className="dashboard-context">Business Dashboard{me.companyName?` · ${me.companyName}`:''}</p><h1>Enterprise Business Overview</h1><p className="dashboard-welcome">Welcome{me.name?`, ${me.name.split(' ')[0]}`:''} — here’s what’s happening in your business today.</p></div>
        <div className="dashboard-actions">
          {!!all.projects.length&&<select aria-label="Dashboard project" value={selected} onChange={event=>setProject(event.target.value)}>
            <option value="">All projects</option>
            {all.projects.map(row=><option key={row.id} value={row.id}>{row.title}</option>)}
          </select>}
          {writeReceipt&&me.modules.includes('receipts')&&<button type="button" className="outline" onClick={()=>go('receipts-new')}>Record payment</button>}
          {writeBooking&&me.modules.includes('bookings')&&<button type="button" className="primary" onClick={()=>go('bookings-new')}>+ New booking</button>}
        </div>
      </div>
      <SubscriptionCard me={me} go={go}/>
      <DashboardMetrics data={data}/>
      {(data.bookingVisible||data.demandVisible)&&<div className="dashboard-charts">
        {data.demandVisible&&<DashboardPanel title="Collection performance"><FinanceDonut collected={Number(collectedMinor)/100} outstanding={Number(outstandingMinor)/100} collectedLabel={headlineMoney(collectedMinor)} outstandingLabel={headlineMoney(outstandingMinor)}/></DashboardPanel>}
        <DashboardPanel title="Records by module"><ModuleBars rows={moduleRows}/></DashboardPanel>
      </div>}
      {!!quickActions.length&&<div className="dashboard-shortcuts" aria-label="Quick actions">{quickActions.map(([page,label,icon])=><button key={page} type="button" className="dashboard-shortcut" onClick={()=>go(page)}><span aria-hidden="true">{icon}</span>{label}</button>)}</div>}
      <div className={'dashboard-middle'+(data.demandVisible?' has-chart':'')}>
        {data.demandVisible&&<CollectionChart key={selected} rows={data.monthly}/>}
        <PendingApproval counts={data.counts} go={go}/>
      </div>
      {data.bookingVisible&&<ProjectPerformance data={data}/>}
      {(data.bookingVisible||data.demandVisible||data.parkingVisible||me.modules.includes('tasks'))&&
        <details className="dashboard-operations">
          <summary>Operations detail</summary>
          <div className="reference-dash-grid">
            {data.demandVisible&&<DemandStatus data={context} go={reportGo}/>}
            {data.bookingVisible&&<DailyStatus data={data} go={reportGo}/>}
            {data.parkingVisible&&<ParkingDetail data={data} go={go}/>}
            {data.demandVisible&&<ForthcomingDue data={data} go={reportGo}/>}
            {me.modules.includes('tasks')&&<DashboardPanel title="Task Assignment Detail">
              <DashboardTable columns={['Task Assignment','Reminder']}><tr>
                <td><DetailLink page="tasks" go={go}>{data.counts.find(item=>item.module==='tasks'&&item.status==='active')?.count??0}</DetailLink></td>
                <td>{me.modules.includes('followups')?<DetailLink page="followups" go={go}>
                  {data.counts.find(item=>item.module==='followups'&&item.status==='active')?.count??0}</DetailLink>:'—'}</td>
              </tr></DashboardTable>
            </DashboardPanel>}
          </div>
        </details>}
    </div>;
  }}</Load>;
}
