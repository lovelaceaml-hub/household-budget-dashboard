import {useState, type FormEvent} from 'react';
import type {BudgetState, Obligation} from '../shared/domain.js';
import {centsInput, dateLabel, money, newId, showError, type PanelProps} from './model.js';

const statuses:Obligation['status'][]=['unpaid','pending','posted','reported','authorized','bank-cleared','creditor-posted'];
const types:Obligation['type'][]=['bill','subscription','bnpl'];
const recurrences:Obligation['recurrence'][]=['once','weekly','biweekly','monthly','quarterly','annual'];
const amountText=(cents:number|null|undefined)=>cents==null?'':(cents/100).toFixed(2);
const title=(value:string)=>value==='bnpl'?'BNPL':value[0].toUpperCase()+value.slice(1);
const optional=(data:FormData,key:string)=>String(data.get(key)??'').trim()||undefined;
const intValue=(data:FormData,key:string)=>{const raw=optional(data,key);if(!raw)return undefined;const n=Number(raw);if(!Number.isSafeInteger(n)||n<0)throw new Error('Enter a whole installment count of zero or more.');return n;};
function annualCost(o:Obligation){if(o.amountCents==null)return 'Unknown';const multiplier:Record<Obligation['recurrence'],number>={once:1,weekly:52,biweekly:26,monthly:12,quarterly:4,annual:1};return money(o.amountCents*multiplier[o.recurrence]);}

export default function Obligations({state,save,notify,navigate,busy}:PanelProps){
  const [filter,setFilter]=useState<'all'|Obligation['type']>('all');
  const [editing,setEditing]=useState<string|null>(null);
  const [undo,setUndo]=useState<BudgetState|null>(null);
  const [error,setError]=useState('');
  const current=state.obligations.find(o=>o.id===editing);
  const list=state.obligations.filter(o=>filter==='all'||o.type===filter).sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
  async function commit(next:BudgetState,message:string){try{await save(next);setUndo(state);setError('');notify(message);return true;}catch(e){setError(showError(e));return false;}}
  async function remove(id:string){const item=state.obligations.find(o=>o.id===id);if(!item||!window.confirm(`Remove ${item.name}? You can undo this edit.`))return;await commit({...state,obligations:state.obligations.filter(o=>o.id!==id)},'Obligation removed. Undo is available.');if(editing===id)setEditing(null);}
  async function restore(){if(!undo)return;try{await save(undo);setUndo(null);setError('');notify('Last obligation edit undone.');}catch(e){setError(showError(e));}}
  async function removeNested(kind:'amountChanges'|'exceptions',index:number){if(!current)return;const next={...current,[kind]:(current[kind]??[]).filter((_,i)=>i!==index)};await commit({...state,obligations:state.obligations.map(o=>o.id===current.id?next:o)},'Schedule detail removed.');}
  async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();setError('');const form=event.currentTarget;try{
    const data=new FormData(form);const name=String(data.get('name')??'').trim();if(!name)throw new Error('Enter a name.');
    const amountCents=centsInput(data.get('amount'));if(amountCents!=null&&amountCents<0)throw new Error('Amount cannot be negative.');
    const fundedCents=centsInput(data.get('funded'),false)!;if(fundedCents<0)throw new Error('Funded cash cannot be negative.');
    const type=String(data.get('type')) as Obligation['type'];const recurrence=String(data.get('recurrence')) as Obligation['recurrence'];const status=String(data.get('status')) as Obligation['status'];
    if(!types.includes(type)||!recurrences.includes(recurrence)||!statuses.includes(status))throw new Error('Choose valid type, schedule, and status.');
    const dueDate=String(data.get('dueDate')??'');if(!dueDate)throw new Error('Choose a due date.');
    const changeDate=optional(data,'changeDate'),changeAmount=centsInput(data.get('changeAmount'));
    if(Boolean(changeDate)!==(changeAmount!=null))throw new Error('Enter both the new price and its effective date.');
    const exceptionDate=optional(data,'exceptionDate'),exceptionAmount=centsInput(data.get('exceptionAmount'));const exceptionSkip=data.get('exceptionSkip')==='on';
    if((exceptionSkip||exceptionAmount!=null)&&!exceptionDate)throw new Error('Choose the exception date.');
    if(exceptionSkip&&exceptionAmount!=null)throw new Error('A skipped date cannot also have an amount.');
    const base:Obligation={id:current?.id??newId(),name,type,amountCents,dueDate,recurrence,autopay:data.get('autopay')==='on',fundedCents,status,cashReflected:data.get('cashReflected')==='on',confirmed:data.get('confirmed')==='on',sourceDate:optional(data,'sourceDate'),sourceNote:optional(data,'sourceNote'),accountId:optional(data,'accountId'),categoryId:optional(data,'categoryId'),debtId:optional(data,'debtId'),paymentTransactionId:optional(data,'paymentTransactionId'),renewalDate:optional(data,'renewalDate'),cancellationDate:optional(data,'cancellationDate'),previousAmountCents:centsInput(data.get('previousAmount'))??undefined,installmentsRemaining:intValue(data,'installmentsRemaining'),amountChanges:[...(current?.amountChanges??[]),...(changeDate&&changeAmount!=null?[{effectiveDate:changeDate,amountCents:changeAmount}]:[])],exceptions:[...(current?.exceptions??[]),...(exceptionDate?[{date:exceptionDate,...(exceptionSkip?{skip:true}:{}),...(exceptionAmount!=null?{amountCents:exceptionAmount}:{})}]:[])]};
    if(await commit({...state,obligations:current?state.obligations.map(o=>o.id===current.id?base:o):[...state.obligations,base]},current?'Obligation updated.':'Obligation added.')){setEditing(null);form.reset();}
  }catch(e){setError(showError(e));}}
  return <>
    <div className="pagehead"><div><span className="eyebrow">Obligations</span><h1>Bills, subscriptions and BNPL</h1><p>A dated list for funding, renewal, and installment decisions.</p></div></div>
    <div className="subnav" aria-label="Obligation filters">{(['all',...types] as const).map(kind=><button key={kind} type="button" aria-pressed={filter===kind} onClick={()=>setFilter(kind)}>{kind==='all'?'All':kind==='bill'?'Bills':kind==='subscription'?'Subscriptions':'BNPL'}</button>)}</div>
    <div className="section-grid"><section className="panel"><h2>Upcoming dates</h2>{list.length?list.map(o=><div className="workflow" key={o.id}><div><strong>{o.name} <span className={`tag ${!o.confirmed?'warn':''}`}>{title(o.type)}</span></strong><small>Due {dateLabel(o.dueDate)} · {o.confirmed?o.status:'estimated'}{o.type==='bnpl'&&o.installmentsRemaining!=null?` · ${o.installmentsRemaining} installments remaining`:''}</small><small>Funded {money(o.fundedCents)} · {o.autopay?'Autopay':'Manual pay'}{o.accountId?` · ${state.accounts.find(a=>a.id===o.accountId)?.name??'Unknown account'}`:''}</small><small>Source {o.sourceDate?dateLabel(o.sourceDate):'date unknown'}{o.sourceNote?` · ${o.sourceNote}`:''} · Cash {o.cashReflected?'reflected':'not reflected'}{o.paymentTransactionId?' · Linked payment':''}</small><small>Annual cost {annualCost(o)}{o.renewalDate?` · Renews ${dateLabel(o.renewalDate)}`:''}{o.cancellationDate?` · Cancel by ${dateLabel(o.cancellationDate)}`:''}</small></div><div><strong>{money(o.amountCents)}</strong><button className="quiet" type="button" onClick={()=>{setEditing(o.id);setError('');}}>Edit</button><button className="quiet" type="button" onClick={()=>void remove(o.id)}>Remove</button></div></div>):<p>No obligations in this filter. An empty list does not confirm there are no bills.</p>}<div className="actions"><button className="primary" type="button" onClick={()=>navigate('budget')}>Assign to next paycheck</button></div></section>
      <aside className="panel"><h3>{current?'Edit obligation':'Add an obligation'}</h3><form key={current?.id??'new'} onSubmit={submit}><div className="formrow" style={{gridTemplateColumns:'1fr'}}>
        <label className="field">Name<input name="name" maxLength={100} required defaultValue={current?.name??''}/></label>
        <label className="field">Kind<select name="type" defaultValue={current?.type??'bill'}>{types.map(t=><option key={t} value={t}>{title(t)}</option>)}</select></label>
        <label className="field">Amount in dollars, blank if unknown<input name="amount" inputMode="decimal" defaultValue={amountText(current?.amountCents)}/></label>
        <label className="field">Due date<input name="dueDate" type="date" required defaultValue={current?.dueDate??''}/></label>
        <label className="field">Repeats<select name="recurrence" defaultValue={current?.recurrence??'monthly'}>{recurrences.map(r=><option key={r} value={r}>{title(r)}</option>)}</select></label>
        <label className="field">Payment status<select name="status" defaultValue={current?.status??'unpaid'}>{statuses.map(s=><option key={s} value={s}>{s}</option>)}</select></label>
        <label className="field">Funded cash in dollars<input name="funded" inputMode="decimal" defaultValue={amountText(current?.fundedCents??0)}/></label>
        <label className="field">Funding / autopay account<select name="accountId" defaultValue={current?.accountId??''}><option value="">Unknown</option>{state.accounts.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <label className="field">Linked payment<select name="paymentTransactionId" defaultValue={current?.paymentTransactionId??''}><option value="">None</option>{state.transactions.filter(t=>t.amountCents<0).map(t=><option key={t.id} value={t.id}>{t.date} · {t.description}</option>)}</select></label>
        <label className="field">Category<select name="categoryId" defaultValue={current?.categoryId??''}><option value="">Unknown</option>{state.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        <label className="field">Linked debt<select name="debtId" defaultValue={current?.debtId??''}><option value="">None</option>{state.debts.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
        <label className="field">Renewal date<input name="renewalDate" type="date" defaultValue={current?.renewalDate??''}/></label>
        <label className="field">Cancel by date<input name="cancellationDate" type="date" defaultValue={current?.cancellationDate??''}/></label>
        <label className="field">Previous price in dollars<input name="previousAmount" inputMode="decimal" defaultValue={amountText(current?.previousAmountCents)}/></label>
        <label className="field">BNPL installments remaining<input name="installmentsRemaining" type="number" min="0" step="1" defaultValue={current?.installmentsRemaining??''}/></label>
        <label className="field">Source date<input name="sourceDate" type="date" defaultValue={current?.sourceDate??''}/></label>
        <label className="field">Source note<input name="sourceNote" maxLength={500} defaultValue={current?.sourceNote??''}/></label>
        <label><input name="autopay" type="checkbox" defaultChecked={current?.autopay??false}/> Autopay enabled</label>
        <label><input name="cashReflected" type="checkbox" defaultChecked={current?.cashReflected??false}/> Payment reflected in bank cash</label>
        <label><input name="confirmed" type="checkbox" defaultChecked={current?.confirmed??false}/> Amount and date confirmed</label>
      </div><details><summary>Price changes and schedule exceptions</summary><div className="formrow" style={{gridTemplateColumns:'1fr'}}><label className="field">New price effective date<input name="changeDate" type="date"/></label><label className="field">New price in dollars<input name="changeAmount" inputMode="decimal"/></label><label className="field">Exception date<input name="exceptionDate" type="date"/></label><label className="field">Exception amount in dollars<input name="exceptionAmount" inputMode="decimal"/></label><label><input name="exceptionSkip" type="checkbox"/> Skip exception date</label></div>{current?.amountChanges?.map((c,i)=><p key={`c${i}`}>Price {money(c.amountCents)} from {dateLabel(c.effectiveDate)} <button type="button" className="quiet" onClick={()=>void removeNested('amountChanges',i)}>Remove</button></p>)}{current?.exceptions?.map((e,i)=><p key={`e${i}`}>{dateLabel(e.date)}: {e.skip?'Skip':e.amountCents==null?'Scheduled':money(e.amountCents)} <button type="button" className="quiet" onClick={()=>void removeNested('exceptions',i)}>Remove</button></p>)}</details>
        <div className="actions"><button className="secondary" type="submit" disabled={busy}>{current?'Save obligation':'Add obligation'}</button>{current&&<button className="quiet" type="button" onClick={()=>setEditing(null)}>Cancel edit</button>}{undo&&<button className="quiet" type="button" onClick={()=>void restore()}>Undo last edit</button>}</div><div className="state" role="status" aria-live="polite">{error}</div></form></aside></div>
  </>;
}
