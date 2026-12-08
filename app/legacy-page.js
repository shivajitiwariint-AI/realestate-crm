'use client';

import {useEffect,useId,useRef,useState} from 'react';
import legacyData from '../lib/legacy-pages.json';
import {buildOptions,buildReportData,classifySelect,computeLegacy,findBookingLookup,isLegacyReport,legacyDraftField,
  legacyDraftValues,legacyFieldLimit,legacyFieldType,legacyReportType,normalizeLegacyDate,validateLegacy} from '../lib/legacy-knowledge.js';
import {decimal,downloadCsv,Heading,Load,money,useLoad} from './workspace-ui.js';
import 'jodit/es2018/jodit.fat.min.css';

const lookupField=field=>field.type==='text'&&/registration|regno|form\s*no|formno|unit\s*address|customer\s*name|applicant\s*name|first\s*name/i.test(`${field.name} ${field.label}`);
const inr=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',maximumFractionDigits:2}).format(Number(value||0));
const prettyGroupLabel=field=>{
  const cleaned=(field.name||'').replace(/^(rdb|rbl|rad|chk|ddl|txt)[_\s]*/i,'').replace(/_/g,' ').replace(/\bpossesion\b/gi,'Possession').trim();
  return cleaned?cleaned[0].toUpperCase()+cleaned.slice(1):field.label;
};
const displayLabel=(field,fields)=>{
  let label=field.label||field.name;
  if(label===field.name){
    label=field.name.replace(/^(txt|ddl|rbl|rdb|chk|cmb)_?/i,'').replace(/([a-z0-9])([A-Z])/g,'$1 $2').replace(/_/g,' ').trim();
    if(label)label=label[0].toUpperCase()+label.slice(1);
  }
  const duplicate=(fields||[]).filter(other=>(other.label||other.name)===label).length>1;
  if(duplicate){
    const name=(field.name||'').toLowerCase().replace(/^(txt|ddl|rbl|rdb)_?/,'');
    const star=label.trim().startsWith('*');
    const core=label.replace(/^\s*\*\s*/,'');
    if(name.startsWith('from')&&!/from/i.test(core))label=(star?'* ':'')+'From '+core;
    else if(name.startsWith('to')&&!/^to\b/i.test(core))label=(star?'* ':'')+'To '+core;
  }
  return label;
};
const RICH_BUTTONS=['source','undo','redo','cut','copy','paste','selectall','search','|','bold','italic','underline','strikethrough','superscript','subscript','eraser','copyformat','|','fontsize','font','color','backgroundColor','paragraph','align','ul','ol','outdent','indent','|','link','unlink','image','table','hr','blockquote','code','symbol','print','fullsize'];

export function RichEditor({value,onChange,placeholder,label}) {
  const textareaRef=useRef(null);
  const editorRef=useRef(null);
  const valueRef=useRef(value); valueRef.current=value;
  const onChangeRef=useRef(onChange); onChangeRef.current=onChange;
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if(failed) return;
    let cancelled=false;
    let editor=null;
    (async()=>{
      try{
        const mod=await import('jodit');
        if(cancelled||!textareaRef.current) return;
        const Jodit=mod.Jodit||mod.default;
        editor=Jodit.make(textareaRef.current,{
          value:valueRef.current||'',
          height:320,
          minHeight:220,
          theme:'default',
          toolbarAdaptive:false,
          statusbar:true,
          placeholder:placeholder||'Type here...',
          buttons:RICH_BUTTONS,
          buttonsMD:RICH_BUTTONS,
          buttonsSM:RICH_BUTTONS,
          buttonsXS:RICH_BUTTONS,
          enter:'P'
        });
        editorRef.current=editor;
        editor.events.on('change',()=>onChangeRef.current(editor.value));
      }catch{
        if(!cancelled) setFailed(true);
      }
    })();
    return ()=>{cancelled=true;try{editorRef.current?.destruct();}catch{}editorRef.current=null;};
  },[failed,placeholder]);
  useEffect(()=>{
    const editor=editorRef.current;
    if(editor&&editor.value!==(value||''))editor.value=value||'';
  },[value]);
  if(failed) return <ExecCommandEditor value={value} onChange={onChange} placeholder={placeholder} label={label}/>;
  return <div className="rich-editor rich-jodit"><textarea ref={textareaRef} aria-label={label} placeholder={placeholder} defaultValue=""/></div>;
}

function ExecCommandEditor({value,onChange,placeholder,label}) {
  const ref=useRef(null);
  const [source,setSource]=useState(false);
  const [expanded,setExpanded]=useState(false);
  useEffect(()=>{
    if(ref.current&&ref.current.innerHTML!==value)ref.current.innerHTML=value||'';
  },[value]);
  const exec=(command,arg=null)=>{
    ref.current?.focus();
    document.execCommand('styleWithCSS',false,true);
    document.execCommand(command,false,arg);
    onChange(ref.current?.innerHTML||'');
  };
  const insertHtml=html=>exec('insertHTML',html);
  const tool=(label,title,command,arg=null)=><button key={title} type="button" title={title} aria-label={title}
    onMouseDown={event=>event.preventDefault()} onClick={()=>exec(command,arg)}>{label}</button>;
  const alignBtn=(kind,title,command)=>{
    const lines={left:[[2,12],[2,9],[2,12],[2,6]],center:[[2,12],[4,8],[2,12],[5,6]],right:[[2,12],[7,9],[2,12],[10,6]],justify:[[2,12],[2,12],[2,12],[2,12]]}[kind];
    return <button key={title} type="button" title={title} aria-label={title}
      onMouseDown={event=>event.preventDefault()} onClick={()=>exec(command)}>
      <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">{lines.map(([x,w],i)=><rect key={i} x={x} y={3+i*3.4} width={w} height="1.8" fill="currentColor"/>)}</svg>
    </button>;
  };
  return <div className={'rich-editor'+(expanded?' expanded':'')}>
    <div className="rich-toolbar"><div className="rich-row">
      <button type="button" className="rich-source-btn" title="Toggle HTML source" aria-pressed={source}
        onMouseDown={event=>event.preventDefault()} onClick={()=>setSource(value=>!value)}>Source</button>
      {tool('↩','Undo','undo')}
      {tool('↪','Redo','redo')}
      {tool('✂','Cut','cut')}
      {tool('⧉','Copy','copy')}
      {tool('☑','Select all','selectAll')}
      <button type="button" title="Find" aria-label="Find" onMouseDown={event=>event.preventDefault()}
        onClick={()=>{const text=window.prompt('Find what?');if(text)window.find(text);}}>🔍</button>
      <button type="button" title="Insert/edit link" aria-label="Insert/edit link" onMouseDown={event=>event.preventDefault()}
        onClick={()=>{const url=window.prompt('Link URL');if(url)exec('createLink',url);}}>🔗</button>
      {tool('⦸','Remove link','unlink')}
      <button type="button" title="Insert image by URL" aria-label="Insert image by URL" onMouseDown={event=>event.preventDefault()}
        onClick={()=>{const url=window.prompt('Image URL');if(url)exec('insertImage',url);}}>🖼</button>
      {tool('☐','Insert checkbox','insertText','☐ ')}
      {tool('◯','Insert radio button','insertText','◯ ')}
      <button type="button" title="Insert table" aria-label="Insert table" onMouseDown={event=>event.preventDefault()}
        onClick={()=>{const rows=Number(window.prompt('Rows','3'))||3;const cols=Number(window.prompt('Columns','3'))||3;
          insertHtml('<table border="1" cellpadding="4" cellspacing="0">'+('<tr>'+('<td>&nbsp;</td>').repeat(Math.min(cols,10))+'</tr>').repeat(Math.min(rows,20))+'</table><p></p>');}}>▦</button>
      {tool('😊','Insert smiley','insertText','😊')}
      {tool('Ω','Insert special character','insertText','Ω')}
      {tool('⌫','Remove formatting','removeFormat')}
      <button type="button" title="Print" aria-label="Print" onMouseDown={event=>event.preventDefault()} onClick={()=>window.print()}>⎙</button>
      <button type="button" title={expanded?'Shrink editor':'Expand editor'} aria-label="Expand editor" aria-pressed={expanded}
        onMouseDown={event=>event.preventDefault()} onClick={()=>setExpanded(value=>!value)}>⛶</button>
      </div><div className="rich-row">{tool('B','Bold','bold')}
      {tool('I','Italic','italic')}
      {tool('U','Underline','underline')}
      {tool('S','Strikethrough','strikeThrough')}
      {tool('x₂','Subscript','subscript')}
      {tool('x²','Superscript','superscript')}
      {tool('•≡','Bulleted list','insertUnorderedList')}
      {tool('1≡','Numbered list','insertOrderedList')}
      {tool('⇤','Decrease indent','outdent')}
      {tool('⇥','Increase indent','indent')}
      {tool('“','Blockquote','formatBlock','BLOCKQUOTE')}
      {alignBtn('left','Align left','justifyLeft')}
      {alignBtn('center','Align center','justifyCenter')}
      {alignBtn('right','Align right','justifyRight')}
      {alignBtn('justify','Justify','justifyFull')}
      
      </div><div className="rich-row"><span className="rich-style-label">Style</span><select aria-label="Style" style={{width:140}} defaultValue="" onChange={event=>{if(event.target.value)exec('formatBlock',event.target.value);event.target.value='';}}><option value=""></option><option value="P">Paragraph</option><option value="H1">Heading 1</option><option value="H2">Heading 2</option><option value="H3">Heading 3</option><option value="BLOCKQUOTE">Blockquote</option></select><span className="rich-style-label">Format</span><select aria-label="Format" style={{width:120}} defaultValue="" onChange={event=>{if(event.target.value)exec('formatBlock',event.target.value);event.target.value='';}}>
        <option value="">Format</option><option value="P">Normal</option><option value="H1">Heading 1</option>
        <option value="H2">Heading 2</option><option value="H3">Heading 3</option><option value="BLOCKQUOTE">Blockquote</option><option value="PRE">Preformatted</option>
      </select>
      <select aria-label="Font" style={{width:160}} defaultValue="" onChange={event=>{if(event.target.value)exec('fontName',event.target.value);event.target.value='';}}>
        <option value="">Font</option>{['Arial','Verdana','Tahoma','Georgia','Times New Roman','Courier New'].map(font=><option key={font} value={font}>{font}</option>)}
      </select>
      <select aria-label="Size" style={{width:90}} defaultValue="" onChange={event=>{if(event.target.value)exec('fontSize',event.target.value);event.target.value='';}}>
        <option value="">Size</option>{[['1','12'],['2','14'],['3','16'],['4','18'],['5','20'],['6','24'],['7','32']].map(([v,t])=><option key={v} value={v}>{t}px</option>)}
      </select>
      <label className="rich-color" title="Text colour"><span className="rich-style-label">Text</span><input type="color" aria-label="Text colour" onChange={event=>exec('foreColor',event.target.value)}/></label>
      <label className="rich-color" title="Highlight colour"><span className="rich-style-label">Highlight</span><input type="color" aria-label="Highlight colour" onChange={event=>exec('hiliteColor',event.target.value)}/></label>
      </div></div>
    {source?<textarea className="rich-source-textarea" name="rich-source" value={value||''} placeholder={placeholder}
      onChange={event=>onChange(event.target.value)} aria-label="HTML source"/>:
      <div ref={ref} className="rich-area" contentEditable suppressContentEditableWarning role="textbox" aria-multiline="true"
        aria-label={label} data-placeholder={placeholder||''}
        onInput={event=>onChange(event.currentTarget.innerHTML)}/>}
  </div>;
}

const reportModules={
  'receipts-ledger':['projects','towers','units','customers','partners','bookings','demands','receipts'],
  stock:['warehouses','stock'],
  inventory:['projects','towers','units','bookings'],
  bookings:['projects','towers','units','customers','partners','bookings'],
  broker:['partners','bookings','commissions'],
  collections:['projects','towers','units','customers','partners','bookings','demands','receipts'],
  demands:['projects','towers','units','customers','partners','bookings','installments','demands','receipts'],
  registry:['projects','towers','units','customers','bookings','handovers'],
  statement:['customers','bookings','demands','receipts'],
  'sales-summary':['projects','towers','units','customers','partners','bookings','demands','receipts'],
  charges:['projects','other_charges','plc_charges','customer_extra_charges','ifms_charges','parking_allotments'],
  taxes:['projects','customers','bookings','demands','tax_masters'],
  rates:['projects','booking_amounts','other_charges','plc_charges'],
  birthdays:['customers'],
  cheques:['cheque_deposits','cheque_status_changes'],
  penalties:['customers','bookings','customer_penalties'],
  waivers:['customers','interest_waivers'],
  allotments:['customers','bookings','agreements'],
  surrenders:['customers','bookings','cancellations'],
  'pending-docs':['customers','bookings','documents'],
  'pending-kyc':['customers','bookings'],
  reminders:['tasks','followups'],
  'emp-tree':['employees','departments'],
  'transfers-report':['customers','units','bookings','transfers'],
  journals:['customers','demands','journal_entries'],
  'cancelled-receipts':['receipts','receipt_reversals'],
  availability:['projects','towers','units','bookings','holds'],
  'unit-cost':['projects','towers','units','bookings'],
  'avg-cost':['projects','towers','units','customers','bookings'],
  monthly:['projects','towers','units','customers','partners','bookings','demands','receipts'],
  'stage-details':['customers','bookings','installments'],
  tds:['projects','customers','partners','bookings','broker_tds_masters']
};

export function LegacyPageView({path,me,api,run,busy,refresh,go}) {
  const spec=legacyData.pages[path];
  const [values,setValues]=useState({});
  const [appliedFilters,setAppliedFilters]=useState({});
  const [showEntries,setShowEntries]=useState(false);
  const [localError,setLocalError]=useState('');
  const [notice,setNotice]=useState('');
  const [lookupState,setLookupState]=useState({lists:{},pending:false,incomplete:false,error:''});
  const [serverReport,setServerReport]=useState(null);
  const prefix=useId();
  const isReport=!!spec&&isLegacyReport(spec);
  const reportType=isReport?legacyReportType(path,spec.module):'';
  const lookup=!!spec&&!isReport&&spec.fields.some(lookupField);
  const canSave=!!spec&&!isReport&&spec.fields.some(legacyDraftField);
  const entries=useLoad(api,showEntries?'legacy-entries?path='+encodeURIComponent(path):null,refresh);
  const {lists,pending,incomplete,error:listError}=lookupState;

  useEffect(()=>{
    if(!spec) return;
    let live=true;
    const required=new Set(reportModules[reportType]??[]);
    if(lookup) for(const key of ['projects','towers','units','customers','bookings']) required.add(key);
    for(const field of spec.fields){
      const module=classifySelect(field);
      if(module) required.add(module);
      if(field.type==='select'&&/unit\s*type|location/i.test(field.label)) required.add('units');
    }
    const requested=[...required].filter(module=>module!=='companies'&&me.modules.includes(module));
    setLookupState({lists:{companies:me.companies},pending:requested.length>0,incomplete:false,error:''});
    Promise.all(requested.map(async module=>{
      const rows=[];
      let more=false;
      for(let offset=0;offset<500;offset+=100){
        const page=await api('records/'+module+'?offset='+offset);
        rows.push(...page.rows.filter(row=>row.status!=='archived'));
        more=page.more;
        if(!more) break;
      }
      return {module,rows,more};
    })).then(results=>{
      if(live) setLookupState({lists:{companies:me.companies,...Object.fromEntries(results.map(result=>[result.module,result.rows]))},
        pending:false,incomplete:results.some(result=>result.more),error:''});
    }).catch(error=>{
      if(live) setLookupState({lists:{companies:me.companies},pending:false,incomplete:false,error:error.message});
    });
    return()=>{live=false;};
  },[api,lookup,me.companies,me.modules,reportType,spec,refresh]);

  useEffect(()=>{
    if(!spec||!reportType||pending||listError) return;
    const missing=(reportModules[reportType]??[]).some(m=>!me.modules.includes(m)&&!['partners','installments','customers'].includes(m));
    if(missing) return;
    let live=true;
    const params=new URLSearchParams({path,module:spec.module,project:appliedFilters.projectId||'',tower:appliedFilters.towerId||'',customer:appliedFilters.customerId||'',broker:appliedFilters.brokerId||'',from:appliedFilters.from||'',to:appliedFilters.to||''});
    api('reports/legacy?'+params.toString()).then(result=>{if(live)setServerReport(result);}).catch(()=>{if(live)setServerReport(null);});
    return ()=>{live=false;};
  },[api,path,reportType,pending,listError,appliedFilters,refresh,spec,me.modules]);

  if(!spec) return <section className="panel"><h2>Page not found</h2></section>;

  const set=(key,value)=>setValues(previous=>({...previous,[key]:value}));
  const reset=()=>{setValues({});setAppliedFilters({});setLocalError('');setNotice('');};
  const close=()=>{reset();go(me.platform?'platform':'dashboard');};
  const calculations=canSave?computeLegacy(spec,values):{};
  const missingReportAccess=reportType&&(reportModules[reportType]??[]).some(module=>
    !me.modules.includes(module)&&!['partners','installments','customers'].includes(module));
  const clientReport=reportType&&!pending&&!listError&&!missingReportAccess
    ?buildReportData({path,module:spec.module,spec,lists,filters:appliedFilters}):null;
  const report=serverReport&&!serverReport.unsupported?serverReport:clientReport;

  const applyFilters=()=>{
    const get=(pattern,type)=>values[spec.fields.find(field=>pattern.test(field.name+' '+field.label)&&
      (type?classifySelect(field)===type:legacyFieldType(field)==='date'))?.name]||'';
    const from=normalizeLegacyDate(get(/\bfrom\b|fromdate/i));
    const to=normalizeLegacyDate(get(/\bto\b|todate/i));
    if(from&&to&&from>to){setLocalError('From date must be on or before To date.');return;}
    setLocalError('');
    setAppliedFilters({projectId:get(/project/i,'projects'),towerId:get(/tower/i,'towers'),
      customerId:get(/customer|applicant/i,'customers'),brokerId:get(/broker/i,'partners'),from,to});
  };

  const doFetch=()=>{
    setLocalError('');setNotice('');
    const terms=spec.fields.filter(lookupField).map(field=>values[field.name]).filter(Boolean);
    if(!terms.length){setNotice('Enter a registration number, form number, customer name, or unit address.');return;}
    const found=findBookingLookup(terms,lists);
    if(!found){setNotice('No matching booking found.');return;}
    const next={...values};
    const setByLabel=(pattern,value)=>{
      if(value===undefined||value===null||value==='') return;
      const target=spec.fields.find(field=>field.type==='text'&&pattern.test(field.name+' '+field.label));
      if(target) next[target.name]=String(value);
    };
    setByLabel(/registration|regno/i,found.booking.data?.registration);
    setByLabel(/form\s*no|formno/i,found.booking.data?.form);
    setByLabel(/unit\s*address/i,found.unit?.title);
    setByLabel(/customer\s*name|applicant\s*name|first\s*name/i,found.customer?.title);
    setByLabel(/phone|mobile/i,found.customer?.data?.phone);
    setByLabel(/e[ -]?mail/i,found.customer?.data?.email);
    for(const field of spec.fields){
      const module=classifySelect(field);
      const record={projects:found.project,towers:found.tower,units:found.unit,customers:found.customer,bookings:found.booking}[module];
      if(record) next[field.name]=String(record.id);
    }
    setValues(next);
    setNotice('Booking found. Review the filled fields before saving.');
  };

  const renderField=field=>{
    if(spec.module==='Unit Type Creation'&&field.name==='ddlAddProjectName')return null;
    const limit=legacyFieldLimit(field);
    const value=values[field.name]??'';
    const label=displayLabel(field,spec.fields);
    const id=prefix+'-'+field.name;
    const change=event=>set(field.name,event.target.value);
    const required=canSave&&(field.label??'').trim().startsWith('*');
    const rich=field.type==='textarea'&&/(description|content|message|letter|template|body)/i.test(field.name+' '+field.label)&&
      !/address/i.test(field.name+' '+field.label);
    if(field.type==='file'){
      const onMapFile=event=>{
        const file=event.target.files?.[0];if(!file)return;
        const reader=new FileReader();
        reader.onload=()=>{
          const result=String(reader.result||'');
          const image=new Image();
          image.onload=()=>{
            const scale=Math.min(900/image.width,900/image.height,1);
            const canvas=document.createElement('canvas');
            canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
            const context=canvas.getContext('2d');context.fillStyle='#ffffff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(image,0,0,canvas.width,canvas.height);
            const url=canvas.toDataURL('image/jpeg',0.72);
            if(url.length>900000){setLocalError('Unit Map image is too large. Please use a smaller image.');return;}
            set(field.name,url);
          };
          image.onerror=()=>set(field.name,result);
          image.src=result;
        };
        reader.readAsDataURL(file);
      };
      return <div key={field.name} className="legacy-unavailable-field legacy-attachment-field">
        <span className="legacy-field-label">{label.replace(/^\s*\*\s*/,'')}</span>
        <input type="file" accept="image/*" onChange={onMapFile}/>
        {typeof value==='string'&&value.startsWith('data:image/')&&<img className="legacy-map-preview" src={value} alt="Unit map preview"/>}
        <small>Upload a floor/unit map image (JPG/PNG). It is saved with this unit type.</small>
      </div>;
    }
    if(!legacyDraftField(field)){
      return <div key={field.name} className="legacy-unavailable-field">
        <span className="legacy-field-label">{label.replace(/^\s*\*\s*/,'')}</span>
        <small>{field.type==='password'?'Use the dedicated account settings for credentials.':'Attachment upload is unavailable on this screen.'}</small>
      </div>;
    }
    if(rich) return <div key={field.name} className="legacy-editor-field form-field-wide">
      <span className="legacy-field-label">{label}</span>
      <RichEditor value={value} onChange={next=>set(field.name,next)} placeholder="Type here…" label={label}/>
    </div>;
    if(field.type==='radio') return <fieldset key={field.name} className="legacy-radio-field">
      <legend className="legacy-field-label">{prettyGroupLabel(field)}</legend>
      <div className="legacy-radio-group">{(field.options??[]).map((option,index)=><label key={option.v+'-'+index} className="check">
        <input type="radio" name={id} value={option.t||option.v} checked={value===(option.t||option.v)}
          required={required} onChange={change}/>{option.t}
      </label>)}</div>
    </fieldset>;
    if(field.type==='checkbox') return <label key={field.name} className="legacy-checkbox-field">
      <input type="checkbox" checked={value==='on'} required={required} onChange={event=>set(field.name,event.target.checked?'on':'')}/>{label}
    </label>;
    let control;
    if(field.type==='textarea'){
      control=<textarea rows={3} id={id} name={field.name} maxLength={limit} required={required} value={value} onChange={change}/>;
    }else if(field.type==='select'){
      const options=buildOptions(field,lists);
      const hasAllOption=options.some(option=>/^all$/i.test(String(option.t||'').trim()));
      control=<select id={id} name={field.name} required={required} value={value} onChange={change}>
        {!hasAllOption&&<option value="">{pending?'Loading options…':options.length?'Select':'No options available'}</option>}
        {options.map((option,index)=><option key={option.v+'-'+index} value={option.v}>{option.t}</option>)}
        {value&&!options.some(option=>String(option.v)===String(value))&&<option value={value}>{value}</option>}
      </select>;
    }else{
      const type=legacyFieldType(field);
      control=<input id={id} type={type} name={field.name} maxLength={type==='date'?undefined:limit}
        autoComplete="off" required={required} value={value} onChange={change}/>;
    }
    return <label key={field.name} htmlFor={id} className={field.type==='textarea'||/subject/i.test(field.name+' '+label)||(spec.module==='Unit Type Creation'&&['ddlprojectname','txtGroupName'].includes(field.name))?'form-field-wide':undefined}>{label}{control}</label>;
  };

  const submit=event=>{
    event.preventDefault();
    if(isReport){applyFilters();return;}
    if(!canSave)return;
    const data=legacyDraftValues(spec,values);
    const errors=validateLegacy(spec,data);
    if(errors.length){setLocalError(errors.join(' · '));return;}
    if(!Object.values(data).some(value=>value.trim())){setLocalError('Enter at least one form value.');return;}
    setLocalError('');
    run(async()=>{
      await api('legacy-entries',{path,data});
      setShowEntries(true);
      setNotice('Draft saved.');
    });
  };
  const columns=spec.fields.filter(legacyDraftField).slice(0,6);
  const exportReport=()=>downloadCsv(spec.module,[report.columns,...report.rows.map(row=>row.map((cell,index)=>
    report.moneyCols.includes(index)?decimal(String(cell)):cell))]);

  return <>
    <Heading tag={(spec.top||'Legacy')+' › '+(spec.sub||'')} title={spec.module}/>
    {localError&&<div className="error" role="alert">{localError}</div>}
    {notice&&<div className="notice" role="status">{notice}</div>}
    {listError&&<div className="error" role="alert">Could not load related records. {listError}</div>}
    <section className="panel company-master legacy-form-panel">
      <form className="legacy-form" onSubmit={submit}>
        {!!spec.fields.length&&<div className="legacy-fields">{spec.fields.map(renderField)}</div>}
        {isReport&&!reportType&&<p className="legacy-empty-form">This report still needs a data integration.</p>}
        {missingReportAccess&&<p className="legacy-empty-form">{me.platform&&!me.companyId?'Select a company from the company selector at the top-right to run this report for that company.':'Enable access to the related modules to run this report.'}</p>}
        {!isReport&&!canSave&&<p className="legacy-empty-form">This screen requires a dedicated workflow.</p>}
        {canSave&&<p className="legacy-empty-form">Saved drafts are stored in EstateFlow 360. Posting requires the related module workflow.</p>}
        <div className="company-actions">
          {canSave&&<button className="primary" type="submit" disabled={busy||pending}>Save draft</button>}
          {lookup&&<button type="button" className="outline" disabled={busy||pending||!!listError} onClick={doFetch}>Look up booking</button>}
          {isReport&&reportType&&!!spec.fields.length&&<button className="primary" type="submit" disabled={pending||!!listError||missingReportAccess}>Apply filters</button>}
          {canSave&&<button type="button" className="outline" onClick={()=>setShowEntries(value=>!value)}>{showEntries?'Hide drafts':'View drafts'}</button>}
          {!!spec.fields.length&&<button type="button" className="outline" disabled={busy} onClick={reset}>Clear</button>}
          <button type="button" className="outline" onClick={close}>Close</button>
        </div>
      </form>
    </section>
    {spec.module==='Unit Type Creation'&&(()=>{
      const n=v=>{const x=parseFloat(String(v??'').replace(/,/g,''));return Number.isFinite(x)?x:0;};
      const sup=n(values.Txtareameasutment),built=n(values.txtRealBuildUpArea),carpet=n(values.txtBuiltUpArea),udsl=n(values.txtUDSLArea),plot=n(values.txtPlotArea),rate=n(values.Txtratepersqunit);
      const basisMap={'Carpet Area':'C','Built Up Area':'B','Plot Area':'P','Super Area':'S'};
      const basis=basisMap[values.rblEffectiveRate]||'S';
      const eff={S:sup,C:carpet,B:built,P:plot}[basis]||0;
      const fixed=values.rdbtype==='F'||values.rdbtype==='In Fix';
      const total=fixed?rate:eff*rate;
      const pct=(a,b)=>b?Math.round(a*1000/b)/10:0;
      const unit=values.ddlUnitOfMeasurment==='3'?'sq.mt.':'sq.ft.';
      return <section className="panel company-list unit-type-calcs"><h2>Unit calculations</h2><div className="table-scroll"><table><thead><tr><th>Calculation</th><th>Value</th></tr></thead><tbody>
        <tr><td>Effective area ({({S:'Super Area',C:'Carpet Area',B:'Built Up Area',P:'Plot Area'})[basis]})</td><td>{eff} {unit}</td></tr>
        <tr><td>Total price {fixed?'(fixed rate)':'(rate × effective area)'}</td><td>{inr(total)}</td></tr>
        {sup>0&&carpet>0&&<tr><td>Carpet efficiency (Carpet / Super)</td><td>{pct(carpet,sup)}%</td></tr>}
        {sup>0&&built>0&&<tr><td>Built-up efficiency (Built-up / Super)</td><td>{pct(built,sup)}%</td></tr>}
        {plot>0&&udsl>0&&<tr><td>UDSL share (UDSL / Plot)</td><td>{pct(udsl,plot)}%</td></tr>}
        {values.ddlUnitOfMeasurment==='3'&&eff>0&&<tr><td>Effective area (sq.ft.)</td><td>{Math.round(eff*10.7639*100)/100}</td></tr>}
      </tbody></table></div></section>;
    })()}
    {Object.keys(calculations).length>0&&<section className="panel company-list">
      <h2>Calculated values</h2>
      <div className="table-scroll"><table><thead><tr><th>Calculation</th><th>Amount</th></tr></thead>
        <tbody>{Object.entries(calculations).map(([label,value])=><tr key={label}><td>{label}</td><td>{inr(value)}</td></tr>)}</tbody></table></div>
    </section>}
    {pending&&reportType&&<p className="notice" role="status">Loading report data…</p>}
    {report&&<section className="panel table-panel company-list">
      <div className="toolbar"><h2>{report.title??'Results'}</h2>
        {!!report.rows.length&&<><button type="button" className="outline" onClick={exportReport}>Export CSV</button>
          <button type="button" className="outline" onClick={()=>window.print()}>Print</button></>}
      </div>
      {incomplete&&<p className="notice">Results include up to 500 records per source module.</p>}
      {report.rows.length?<div className="table-scroll"><table>
        <thead><tr>{report.columns.map((column,index)=><th key={column+index} scope="col">{column}</th>)}</tr></thead>
        <tbody>{report.rows.map((row,rowIndex)=><tr key={rowIndex}>{row.map((cell,cellIndex)=><td key={cellIndex}>{report.moneyCols.includes(cellIndex)?money(String(cell)):String(cell)}</td>)}</tr>)}</tbody>
      </table></div>:<div className="empty">No results for the selected filters.</div>}
    </section>}
    {showEntries&&<section className="panel table-panel company-list">
      <div className="toolbar"><h2>Saved drafts</h2></div>
      <Load state={entries}>{rows=>rows.length?<div className="table-scroll"><table>
        <thead><tr>{columns.map(field=><th key={field.name} scope="col">{displayLabel(field,spec.fields)}</th>)}<th scope="col">Saved at</th></tr></thead>
        <tbody>{rows.map(entry=><tr key={entry.id}>
          {columns.map(field=><td key={field.name}>{entry.data?.[field.name]||'—'}</td>)}
          <td>{entry.created_at||'—'}</td>
        </tr>)}</tbody>
      </table></div>:<div className="empty">No saved drafts.</div>}</Load>
    </section>}
  </>;
}

