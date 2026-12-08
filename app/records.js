'use client';

import {useEffect,useRef,useState} from 'react';
import {can,modules,stages} from '../lib/catalog.js';
import {decimal,downloadCsv,downloadExcel,Heading,Load,money,Pagination,useLoad} from './workspace-ui.js';
import {RichEditor} from './legacy-page.js';

const human=value=>value.replaceAll('_',' ');
const blankRecord=()=>({title:'',data:{},amount:''});

function displayStatus(record) {
  if (record.booked) return 'booked';
  if (record.held) return 'held';
  if (record.module==='holds'&&record.status==='approved'&&record.data.until<new Date().toISOString().slice(0,10)) return 'expired';
  return record.status;
}

function RefSelect({field,module,edit,api,update}) {
  const [search,setSearch]=useState('');
  const filters=new URLSearchParams({q:search,status:modules[field.target].approval?'approved':'active'});
  if (field.target==='units'&&['holds','transfers'].includes(module)) filters.set('availability','available');
  const values=useLoad(api,'records/'+field.target+'?'+filters.toString(),0);
  const entries=(values.data?.rows??[]).filter(row=>field.target!=='holds'||displayStatus(row)!=='expired');
  const selected=Number(edit.data[field.key]);
  return <div className="record-field">
    <label>{field.label} {field.required?'*':''}
      <select required={field.required} value={edit.data[field.key]??''} onChange={e=>update(field.key,e.target.value)}>
        <option value="">Select {field.label.toLowerCase()}</option>
        {entries.map(row=><option key={row.id} value={row.id} disabled={module==='bookings'&&row.booked&&row.id!==selected}>
          {row.title} (#{row.id}){row.booked?' · Booked':row.held?' · Held':''}
        </option>)}
        {!!selected&&!entries.some(row=>row.id===selected)&&<option value={selected}>Record #{selected}</option>}
      </select>
    </label>
    <input type="search" aria-label={'Search '+field.label.toLowerCase()} placeholder={'Search '+field.label.toLowerCase()+'…'}
      value={search} onChange={e=>setSearch(e.target.value)}/>
    {values.error&&<small role="alert">{values.error}</small>}
    {values.data&&entries.length===0&&!selected&&<small>No matching {field.label.toLowerCase()} records.</small>}
  </div>;
}

function MemberSelect({value,api,update}) {
  const {data,error}=useLoad(api,'team',0);
  return <label>Assigned team member
    <select value={value??''} onChange={e=>update('owner',e.target.value)}>
      <option value="">Unassigned</option>
      {data?.map(user=><option key={user.id} value={user.id}>{user.name}</option>)}
      {!!value&&!data?.some(user=>user.id===Number(value))&&<option value={value}>Member #{value}</option>}
    </select>
    {error&&<small role="alert">{error}</small>}
  </label>;
}

function RecordField({field,edit,api,module,me,update}) {
  const value=edit.data[field.key]??'';
  const props={required:field.required,value,onChange:e=>update(field.key,e.target.value)};
  if (edit.readOnly) return <label>{field.label}<output>{value===''?'—':field.target||field.type==='member'?'#'+value:value}</output></label>;
  if (field.type==='member') return <MemberSelect value={value} api={api} update={update}/>;
  if (field.target) {
    if (module==='customers'&&field.key==='lead'&&edit.id&&edit.originalLead) {
      return <label>{field.label}<output>#{value}</output></label>;
    }
    if (!me.modules.includes(field.target)) {
      return field.required||value?<label>{field.label}<output>{value?'#'+value:'Module unavailable'}</output></label>:null;
    }
    return <RefSelect field={field} edit={edit} module={module} api={api} update={update}/>;
  }
  const options=field.type==='stage'?stages:field.choices;
  const numeric=field.type==='integer'||field.type==='number';
  if(field.type==='textarea'&&/(description|content|message|letter|template|body)/i.test(field.key+' '+field.label)&&!/address/i.test(field.key+' '+field.label)){
    return <label className="form-field-wide">{field.label} {field.required?'*':''}<RichEditor value={value} onChange={next=>update(field.key,next)} placeholder={field.label}/></label>;
  }
  return <label className={field.type==='textarea'?'form-field-wide':undefined}>{field.label} {field.required?'*':''}
    {options?<select {...props}>
      <option value="">Select {field.label.toLowerCase()}</option>
      {options.map(option=><option key={option}>{option}</option>)}
      {value&&!options.includes(value)&&<option value={value}>{value}</option>}
    </select>:field.type==='textarea'?<textarea {...props} rows={3} maxLength={4000}/>:
      <input {...props} type={numeric?'number':field.type} maxLength={numeric?undefined:250}
        min={field.type==='integer'?1:numeric?0:undefined} max={field.max}
        step={field.type==='number'?0.0001:field.type==='integer'?1:undefined}/>}
  </label>;
}

function Drawer({title,onClose,children}) {
  const dialog=useRef(null);
  useEffect(()=>{
    const element=dialog.current;
    element.showModal();
    return()=>element.close();
  },[]);
  return <dialog className="drawer record-dialog" ref={dialog} aria-label={title} onCancel={onClose}>
    <div className="drawer-head"><h2>{title}</h2><button className="outline" aria-label="Close" onClick={onClose}>×</button></div>
    {children}
  </dialog>;
}

export function Records({module,me,api,run,refresh,busy,error,startNew=false}) {
  const spec=modules[module];
  const [search,setSearch]=useState('');
  const [status,setStatus]=useState('');
  const [availability,setAvailability]=useState('');
  const [offset,setOffset]=useState(0);
  const [edit,setEdit]=useState(()=>startNew&&can(me.role,'write',{module,permissions:me.permissions})?blankRecord():null);
  const [decision,setDecision]=useState(null);
  const [notice,setNotice]=useState('');
  const state=useLoad(api,'records/'+module+'?q='+encodeURIComponent(search)+'&status='+status+'&availability='+availability+'&offset='+offset,refresh);
  const writable=can(me.role,'write',{module,permissions:me.permissions});
  const stockTransfer=module==='stock'&&edit?.data.direction==='Transfer';
  const fields=spec.fields.filter(field=>field.key!=='destination'||stockTransfer||edit?.readOnly)
    .map(field=>field.key==='destination'&&stockTransfer?{...field,required:true}:field);
  const missingReference=fields.some(field=>field.required&&field.target&&!me.modules.includes(field.target));
  const inline=edit&&!edit.readOnly&&['bookings','receipts'].includes(module);
  const open=(record,readOnly=false)=>setEdit({...record,readOnly,originalLead:record.data.lead,amount:decimal(record.amount_minor)});
  const update=(key,value)=>setEdit(current=>{
    const data={...current.data,[key]:value};
    if (key==='direction'&&value!=='Transfer') delete data.destination;
    return {...current,data};
  });
  const action=(record,name,reason='')=>run(async()=>{
    setNotice('');
    const result=await api('records/'+module+'/'+record.id+'/action',{action:name,version:record.version,reason});
    if (name==='convert') setNotice('Customer linked · #'+result.id);
    if (name==='generate_demand') setNotice('Demand available · #'+result.id);
    setDecision(null);
  });
  const exportRows=()=>[['ID','Title','Status',...spec.fields.map(f=>f.label),...(spec.amount?['Amount (INR)']:[])],
    ...state.data.rows.map(row=>[row.id,row.title,displayStatus(row),...spec.fields.map(f=>row.data[f.key]),
      ...(spec.amount?[decimal(row.amount_minor)]:[])])];
  const editor=edit&&<>
    {!inline&&error&&<div className="error" role="alert">{error}</div>}
    {missingReference&&!edit.readOnly&&<div className="error" role="alert">A required reference module is unavailable.</div>}
    <form className={inline?'record-form reference-entry-fields':'record-form'} onSubmit={event=>{
      event.preventDefault();
      run(async()=>{
        const path='records/'+module+(edit.id?'/'+edit.id:'');
        const result=await api(path,edit,edit.id?'PATCH':'POST');
        setEdit(null);
        if(inline) setNotice(result.id?'Draft saved · #'+result.id:'Draft updated');
      });
    }}>
      <label>{module==='receipts'?'Receipt title':module==='bookings'?'Application title':'Title'} *
        <input required maxLength={200} readOnly={edit.readOnly} value={edit.title}
          onChange={event=>setEdit({...edit,title:event.target.value})}/>
      </label>
      {fields.map(field=><RecordField key={field.key} field={field} edit={edit} api={api} module={module} me={me} update={update}/>)}
      {spec.amount&&<label>{module==='bookings'?'Booking amount (INR)':'Amount (INR)'} *
        <input required readOnly={edit.readOnly} type="number" min="0.01" max="9999999999.99" step="0.01"
          value={edit.amount} onChange={event=>setEdit({...edit,amount:event.target.value})}/>
      </label>}
      {!edit.readOnly&&<div className="reference-entry-actions">
        <button className="primary" disabled={busy||missingReference}>{busy?'Saving…':inline?'Save and proceed':'Save record'}</button>
        {inline&&<button type="button" onClick={()=>setEdit(null)}>Cancel</button>}
      </div>}
    </form>
  </>;

  return <>
    <Heading tag={spec.group} title={{bookings:startNew?'Booking Form':'Booking Register',receipts:startNew?'Receipt Generation':'Receipt Book',units:'Unit Status'}[module]??spec.label}>
      {state.data?.rows.length>0&&<><button className="outline" onClick={()=>downloadExcel(module,exportRows())}>Export Excel</button><button className="outline" onClick={()=>downloadCsv(module,exportRows())}>Export CSV</button></>}
      {writable&&!inline&&<button className="primary" onClick={()=>setEdit(blankRecord())}>New record</button>}
    </Heading>
    {notice&&<p className="record-notice" role="status">{notice}</p>}
    {inline&&<section className="panel reference-entry-panel" aria-label={module==='bookings'?'Application details':'Payment details'}>
      <h2>{module==='bookings'?'Application Details':'Payment Details'}</h2>
      {editor}
    </section>}
    <section className="panel table-panel">
      <div className="toolbar">
        <input aria-label="Search by title" placeholder="Search by title…" value={search}
          onChange={e=>{setSearch(e.target.value);setOffset(0);}}/>
        {module==='units'?<fieldset className="inventory-status">
          <legend>Unit status</legend>
          {[['','All'],['available','Available'],['held','Hold'],['booked','Booked']].map(([value,label])=>
            <label key={label}><input type="radio" name="availability" value={value} checked={availability===value}
              onChange={()=>{setAvailability(value);setOffset(0);}}/>{label}</label>)}
        </fieldset>:<select aria-label="Filter by status" value={status} onChange={e=>{setStatus(e.target.value);setOffset(0);}}>
          <option value="">All statuses</option>
          {(spec.approval?['draft','pending','approved','rejected',...({
            bookings:['cancelled','handed_over'],holds:['released','consumed'],receipts:['reversed'],demands:['voided'],
            parking_allotments:['released']
          }[module]??[])]:['active','archived']).map(value=><option key={value} value={value}>{human(value)}</option>)}
        </select>}
      </div>
      <Load state={state}>{data=><>
        <div className="table-scroll"><table>
          <thead><tr><th scope="col">Title</th><th scope="col">Status</th>
            {spec.fields.slice(0,3).map(f=><th scope="col" key={f.key}>{f.label}</th>)}
            {spec.amount&&<th scope="col">Amount</th>}<th scope="col">Actions</th>
          </tr></thead>
          <tbody>{data.rows.map(record=>{
            const owned=record.maker_id===me.userId;
            const label=displayStatus(record);
            const editable=writable&&['active','draft','rejected'].includes(record.status)&&!record.booked&&(!spec.approval||owned);
            return <tr key={record.id}>
              <td><b>{record.title}</b><small>#{record.id}</small></td>
              <td><span className={'status '+label}>{human(label)}</span></td>
              {spec.fields.slice(0,3).map(field=><td key={field.key}>{record.data[field.key]==null?'—':field.target?'#'+record.data[field.key]:record.data[field.key]}</td>)}
              {spec.amount&&<td>{money(record.amount_minor)}</td>}
              <td><div className="row-actions">
                <button onClick={()=>open(record,true)}>View</button>
                {editable&&<button onClick={()=>open(record)}>Edit</button>}
                {owned&&can(me.role,'submit',{module,permissions:me.permissions})&&spec.approval&&['draft','rejected'].includes(record.status)&&
                  <button disabled={busy} onClick={()=>action(record,'submit')}>Submit</button>}
                {!owned&&can(me.role,'approve',{module,permissions:me.permissions})&&record.status==='pending'&&<>
                  <button disabled={busy} onClick={()=>action(record,'approve')}>Approve</button>
                  <button disabled={busy} onClick={()=>setDecision(record)}>Reject</button>
                </>}
                {writable&&!spec.approval&&!record.booked&&!record.held&&
                  <button disabled={busy} onClick={()=>action(record,record.status==='active'?'archive':'restore')}>
                    {record.status==='active'?'Archive':'Restore'}
                  </button>}
                {writable&&module==='leads'&&record.status==='active'&&me.modules.includes('customers')&&
                  <button disabled={busy} onClick={()=>action(record,'convert')}>Convert to customer</button>}
                {writable&&module==='installments'&&record.status==='approved'&&me.modules.includes('demands')&&
                  <button disabled={busy} onClick={()=>action(record,'generate_demand')}>Generate demand</button>}
                {writable&&module==='holds'&&label==='approved'&&(owned||me.role==='admin')&&
                  <button disabled={busy} onClick={()=>action(record,'release')}>Release</button>}
              </div></td>
            </tr>;
          })}</tbody>
        </table></div>
        {!data.rows.length&&<div className="empty">No matching records.</div>}
        <Pagination offset={offset} onChange={setOffset} data={data}/>
      </>}</Load>
    </section>
    {edit&&!inline&&<Drawer title={edit.readOnly?'Record details':edit.id?'Edit record':'New record'} onClose={()=>setEdit(null)}>{editor}</Drawer>}
    {decision&&<Drawer title="Reject record" onClose={()=>setDecision(null)}>
      {error&&<div className="error" role="alert">{error}</div>}
      <form onSubmit={e=>{e.preventDefault();action(decision,'reject',new FormData(e.currentTarget).get('reason'));}}>
        <label>Rejection reason<textarea name="reason" required maxLength={500}/></label>
        <button className="primary" disabled={busy}>Reject {decision.title}</button>
      </form>
    </Drawer>}
  </>;
}
