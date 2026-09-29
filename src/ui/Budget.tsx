import {PaySchedule,ReuseBudget} from './PlanningTools.js';
import {useEffect, useMemo, useRef, useState, type FormEvent} from 'react';
import {addMonths, buildSnapshot, compareScenario, daysInMonth, occurrencesBetween} from '../shared/calculations.js';
import type {BudgetState} from '../shared/domain.js';
import {centsInput, dateLabel, money, newId, showError, type PanelProps} from './model.js';

const dollarInput = (cents: number | null | undefined) => cents == null ? '' : (cents / 100).toFixed(2);
const parseMoney = (value: string, unknown = true) => centsInput(value, unknown);
const monthName = (month: string) => new Intl.DateTimeFormat('en-US', {month:'long', year:'numeric', timeZone:'UTC'}).format(new Date(`${month}-01T12:00:00Z`));
const paid = new Set(['reported','authorized','bank-cleared','creditor-posted','posted']);

export default function Budget(props: PanelProps&{initialTab?:'paycheck'|'monthly'}) {
  const {state, snapshot, month, asOf, busy, save, notify, navigate} = props;
  const [tab, setTab] = useState<'paycheck'|'monthly'>(props.initialTab??'monthly');
  const [payId, setPayId] = useState('');
  const [showAllBills,setShowAllBills]=useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [extra, setExtra] = useState<Record<string,string>>({});
  const [reserves, setReserves] = useState({essentials:'', giving:'', buffer:''});
  const [scenario, setScenario] = useState({income:'', category:'', planned:'', obligation:'', amount:''});
  const [comparison, setComparison] = useState<ReturnType<typeof compareScenario>|null>(null);
  const undo = useRef<{previous:BudgetState;expected:string}|null>(null);
  const run = (task: Promise<void>) => { void task.catch(error => notify(showError(error))); };
  const paycheck = state.paychecks.find(p => p.id === payId) ?? [...state.paychecks].sort((a,b)=>a.date.localeCompare(b.date)).find(p => p.date >= asOf && !p.received) ?? state.paychecks[0];
  const monthLines = state.budgetLines.filter(line => line.month === month);
  const previousMonth = addMonths(month,-1);
  const rolloverEligible = previousMonth >= state.settings.budgetStart && state.accounts.length > 0 && state.accounts.every(a=>a.complete && !a.error && !!a.coverageStart && a.coverageStart <= `${previousMonth}-01` && !!a.coverageEnd && a.coverageEnd >= `${previousMonth}-${daysInMonth(previousMonth)}`);
  const priorSnapshot = rolloverEligible ? buildSnapshot(state,previousMonth,`${previousMonth}-${daysInMonth(previousMonth)}`) : null;
  const verifiedRollover = (categoryId:string) => Math.max(0,priorSnapshot?.categories.find(c=>c.categoryId===categoryId)?.remainingCents??0);

  useEffect(() => { if (!paycheck) return; setPayId(paycheck.id); setExtra(Object.fromEntries(paycheck.allocations.map(a => [a.categoryId,dollarInput(a.amountCents)]))); setSelected((paycheck.obligationAllocations ?? []).map(a => a.obligationId.includes('@') ? a.obligationId : `${a.obligationId}@${state.obligations.find(o=>o.id===a.obligationId)?.dueDate??''}`)); setReserves({essentials:dollarInput(state.settings.essentialsAllowanceCents),giving:dollarInput(paycheck.givingWithheldCents),buffer:dollarInput(state.settings.cashBufferCents)}); }, [paycheck?.id]);
  useEffect(() => { setComparison(null); }, [state, month, asOf]);
  useEffect(() => { setComparison(null); }, [scenario]);

  async function commit(next: BudgetState, message: string) {
    const previous = structuredClone(state);
    await save(next);
    undo.current = {previous,expected:JSON.stringify(next)};
    notify(message);
  }
  async function restore() {
    if (!undo.current) return;
    if (JSON.stringify(state) !== undo.current.expected) { undo.current = null; notify('Undo expired because the financial records changed.'); return; }
    const previous = undo.current.previous;
    await save(structuredClone(previous));
    undo.current = null;
    notify('Last budget edit undone.');
  }
  function currentAllocations() {
    return Object.entries(extra).filter(([,v]) => v.trim()).map(([categoryId, value]) => ({categoryId, amountCents:parseMoney(value, false)!}));
  }
  const selectable = useMemo(() => {
    const through = new Date(Date.parse(`${paycheck?.date && paycheck.date>asOf?paycheck.date:asOf}T12:00:00Z`) + 90*86400000).toISOString().slice(0,10);
    const start = state.obligations.map(o=>o.dueDate).sort()[0] ?? asOf;
    const all = state.obligations.flatMap(o=>occurrencesBetween(o,start,through)).filter(o=>!paid.has(o.status) || !o.cashReflected).sort((a,b)=>a.dueDate.localeCompare(b.dueDate));
    return [...all.filter(o=>o.dueDate<asOf).slice(-30),...all.filter(o=>o.dueDate>=asOf).slice(0,60)];
  },[state.obligations,asOf,paycheck?.date]);
  const nextReceipt=state.paychecks.filter(p=>!p.received&&p.date>(paycheck?.date??asOf)).sort((a,b)=>a.date.localeCompare(b.date))[0]?.date;
  const visibleBills=selectable.filter(o=>showAllBills||selected.includes(o.id)||!nextReceipt||o.dueDate<nextReceipt);
  const assignedElsewhere = (id:string) => state.paychecks.some(p=>p.id!==paycheck?.id&&p.obligationAllocations?.some(a=>a.obligationId===id || (a.obligationId===id.split('@')[0] && id.endsWith(`@${state.obligations.find(o=>o.id===a.obligationId)?.dueDate}`))));
  const chosen = selectable.filter(o => selected.includes(o.id));
  const selectedUnknown = chosen.some(o => o.amountCents == null);
  const chosenTotal = chosen.reduce((n,o) => n + Math.max(0,(o.amountCents ?? 0) - o.fundedCents),0);
  let categoryTotal = 0, essential:number|null = null, buffer:number|null = null, giving = 0, entryError = '';
  try {
    categoryTotal = currentAllocations().reduce((n,a) => n + a.amountCents,0);
    essential = parseMoney(reserves.essentials, true);
    buffer = parseMoney(reserves.buffer, true);
    giving = parseMoney(reserves.giving, false)!;
    if (currentAllocations().some(a => a.amountCents < 0) || (essential != null && essential < 0) || (buffer != null && buffer < 0) || giving < 0) throw new Error('Assignments and reserves cannot be negative.');
  } catch (error) { entryError = error instanceof Error ? error.message : 'Check the amount entered.'; }
  const totalAssigned = chosenTotal + categoryTotal;
  const availableIncome = paycheck?.netCents ?? null;
  const unassigned = availableIncome == null ? null : availableIncome - totalAssigned;
  const canFund = !!paycheck && availableIncome != null && !selectedUnknown && !entryError && totalAssigned >= 0 && unassigned != null && unassigned >= 0;

  async function saveAllocation() {
    if (!paycheck || !canFund) { notify('Enter income and bill amounts, then keep draft assignments within the paycheck.'); return; }
    const next = structuredClone(state);
    const p = next.paychecks.find(x => x.id === paycheck.id)!;
    p.allocations = currentAllocations();
    p.obligationAllocations = chosen.map(o => ({obligationId:o.id,amountCents:Math.max(0,o.amountCents! - o.fundedCents)}));
    p.givingWithheldCents = giving;
    next.settings.essentialsAllowanceCents = essential;
    next.settings.cashBufferCents = buffer;
    await commit(next,'Paycheck funding plan saved. Selected obligations are assigned, not marked paid.');
    setTab('monthly');
  }
  async function savePaycheck(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const date = String(data.get('date'));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('Enter a valid paycheck date.');
    const net = centsInput(data.get('net'));
    if (net != null && net < 0) throw new Error('Net income cannot be negative.');
    const confirmed = data.get('confirmed') === 'on';
    const received = data.get('received') === 'on';
    if (received && net == null) throw new Error('Enter the received paycheck amount.');
    const next = structuredClone(state);
    const existing = next.paychecks.find(p => p.id === payId);
    const receiptTransactionId = String(data.get('receiptTransactionId')??'') || undefined;
    if (receiptTransactionId && !state.transactions.some(t=>t.id===receiptTransactionId && t.kind==='income' && t.amountCents>=0)) throw new Error('Choose a valid income transaction.');
    if (existing) Object.assign(existing,{date,netCents:net,confirmed,received,receiptTransactionId});
    else next.paychecks.push({id:newId(),date,netCents:net,confirmed,received,receiptTransactionId,givingWithheldCents:0,allocations:[],obligationAllocations:[]});
    await commit(next,'Paycheck saved.');
    if (!existing) setPayId(next.paychecks.at(-1)!.id);
    form.reset();
  }
  async function removePaycheck() {
    if (!paycheck) return;
    if (paycheck.received || paycheck.allocations.length || paycheck.obligationAllocations?.length || paycheck.givingWithheldCents) { notify('Clear received status and allocations before deleting this paycheck.'); return; }
    const next = structuredClone(state);
    next.paychecks = next.paychecks.filter(p => p.id !== paycheck.id);
    await commit(next,'Paycheck removed.');
    setPayId('');
  }
  async function savePlan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const next = structuredClone(state);
    for (const category of next.categories) {
      const value = centsInput(data.get(`plan:${category.id}`));
      if (value != null && value < 0) throw new Error('Planned spending cannot be negative.');
      const oldLine = next.budgetLines.find(b => b.month === month && b.categoryId === category.id);
      const rolloverCents = rolloverEligible ? centsInput(data.get(`rollover:${category.id}`),false)! : oldLine?.rolloverCents??0;
      if (rolloverCents < 0) throw new Error('Rollover cannot be negative.');
      if (rolloverEligible && rolloverCents > verifiedRollover(category.id)) throw new Error(`${category.name}: rollover exceeds verified unused funds from last month.`);
      if (rolloverEligible && rolloverCents && !category.rollover) throw new Error('Enable rollover for this category first.');
      const line = next.budgetLines.find(b => b.month === month && b.categoryId === category.id);
      if (line) Object.assign(line,{plannedCents:value,rolloverCents});
      else next.budgetLines.push({id:newId(),month,categoryId:category.id,plannedCents:value,rolloverCents});
    }
    await commit(next,'Monthly plan saved. Blank amounts remain unknown.');
  }
  async function addCategory(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const name = String(data.get('name') ?? '').trim();
    if (!name || state.categories.some(c => c.name.toLowerCase() === name.toLowerCase())) throw new Error('Enter a new category name.');
    const group = String(data.get('group')) as BudgetState['categories'][number]['group'];
    const next = structuredClone(state);
    next.categories.push({id:newId(),name,group,rollover:data.get('rollover') === 'on'});
    await commit(next,'Category added. Add its monthly plan when known.');
    form.reset();
  }
  async function updateCategory(id: string, name: string, group: BudgetState['categories'][number]['group'], rollover: boolean) {
    const cleanName = name.trim();
    if (!cleanName || state.categories.some(c => c.id !== id && c.name.toLowerCase() === cleanName.toLowerCase())) throw new Error('Enter a unique category name.');
    const next = structuredClone(state);
    const category = next.categories.find(c => c.id === id);
    if (!category) return;
    Object.assign(category,{name:cleanName,group,rollover});
    await commit(next,'Category updated.');
  }
  async function removeCategory(id: string) {
    const inUse = state.transactions.some(t => t.categoryId === id || t.splits?.some(s => s.categoryId === id)) || state.obligations.some(o => o.categoryId === id) || state.paychecks.some(p => p.allocations.some(a => a.categoryId === id)) || state.rules.some(r => r.categoryId === id);
    if (inUse) { notify('This category is in use. Reassign its records before removing it.'); return; }
    const next = structuredClone(state);
    next.categories = next.categories.filter(c => c.id !== id);
    next.budgetLines = next.budgetLines.filter(b => b.categoryId !== id);
    await commit(next,'Unused category removed.');
  }
  function previewScenario(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const planned = scenario.category && scenario.planned.trim() ? {[scenario.category]:parseMoney(scenario.planned,false)!} : undefined;
    const obligation = scenario.obligation && scenario.amount.trim() ? {[scenario.obligation]:parseMoney(scenario.amount,false)!} : undefined;
    if (Object.values(planned ?? {}).some(v => v < 0) || Object.values(obligation ?? {}).some(v => v < 0)) throw new Error('Planned and obligation amounts cannot be negative.');
    const income = scenario.income.trim() ? parseMoney(scenario.income,false)! : undefined;
    setComparison(compareScenario(state,month,asOf,{paycheckDeltaCents:income,plannedChanges:planned,obligationChanges:obligation}));
  }
  async function applyScenario() {
    if (!comparison) return;
    const next = structuredClone(state);
    const delta = scenario.income.trim() ? parseMoney(scenario.income,false)! : 0;
    if (delta) {
      const p = next.paychecks.find(p => p.date.slice(0,7) === month && p.netCents != null);
      if (!p || p.netCents == null) { notify('Add a paycheck with a known amount before saving an income change.'); return; }
      p.netCents += delta;
      if (p.netCents < 0) throw new Error('The paycheck amount cannot be negative.');
    }
    if (scenario.category && scenario.planned.trim()) {
      const amount = parseMoney(scenario.planned,false)!;
      const line = next.budgetLines.find(b => b.month === month && b.categoryId === scenario.category);
      if (line) line.plannedCents = amount;
      else next.budgetLines.push({id:newId(),month,categoryId:scenario.category,plannedCents:amount,rolloverCents:0});
    }
    if (scenario.obligation && scenario.amount.trim()) {
      const o = next.obligations.find(o => o.id === scenario.obligation);
      if (o) o.amountCents = parseMoney(scenario.amount,false)!;
    }
    await commit(next,'Scenario changes saved to the plan.');
    setComparison(null);
  }

  return <>{undo.current&&<div className="actions"><button className="quiet" type="button" disabled={busy} onClick={()=>run(restore())}>Undo last edit</button></div>}{tab==='paycheck'&&<PaySchedule {...props}/>}
    <div className="subnav" aria-label="Budget sections"><button type="button" aria-pressed={tab==='paycheck'} onClick={() => setTab('paycheck')}>Paycheck</button><button type="button" aria-pressed={tab==='monthly'} onClick={() => setTab('monthly')}>Monthly budget</button></div>
    {tab === 'paycheck' ? <>
      <header className="pagehead"><div><span className="eyebrow">Step 02 / paycheck</span><h1>Fund what comes next</h1><p>{paycheck ? `${dateLabel(paycheck.date)} has a ${money(paycheck.netCents)} paycheck. Choose the obligations this paycheck should cover.` : 'Add a paycheck to plan upcoming obligations.'}</p></div></header>
      <div className="panel payday-picker"><label className="field">Payday to plan<select value={paycheck?.id??''} onChange={e=>setPayId(e.target.value)}>{[...state.paychecks].sort((a,b)=>a.date.localeCompare(b.date)).map(p=><option key={p.id} value={p.id}>{dateLabel(p.date)} · {money(p.netCents)} · {p.received?'Received':p.confirmed?'Confirmed':'Estimated'}</option>)}</select></label><p>Showing bills before {nextReceipt?dateLabel(nextReceipt):'the following payday is entered'}. Saved assignments stay visible.</p></div>
      <div className="section-grid"><section className="panel"><h2>Assign {paycheck ? dateLabel(paycheck.date) : 'next'} income</h2><p>Choose obligations to fund. Funding does not record a payment.</p>{paycheck?.sourceNote&&<p className="notice">{paycheck.sourceNote}</p>}
        {visibleBills.map(o => <div className="workflow" key={o.id}><label><input type="checkbox" checked={selected.includes(o.id)} disabled={busy || (o.fundedCents >= (o.amountCents ?? Infinity) && !selected.includes(o.id)) || assignedElsewhere(o.id)} onChange={e => setSelected(ids => e.target.checked ? [...ids,o.id] : ids.filter(id => id !== o.id))}/> <strong>{o.name}</strong><small>{o.type} · due {dateLabel(o.dueDate)} · {o.confirmed ? o.status : 'amount needs confirmation'}{o.fundedCents ? ' · manually funded' : ''}{assignedElsewhere(o.id) ? ' · assigned to another paycheck' : ''}</small></label><strong>{money(o.amountCents)}</strong></div>)}
        {!visibleBills.length && <p>No unfunded obligations in this payday window.</p>}<button className="quiet" type="button" onClick={()=>setShowAllBills(value=>!value)}>{showAllBills?'Show bills before the following payday':'Show all upcoming bills'}</button>
        <details><summary>Category allocations and reserves</summary><p>Category amounts are additional paycheck assignments. Cash reserves protect observed account cash in the monthly view. Payroll giving was withheld before this net paycheck and is shown separately.</p><div className="formrow">{state.categories.map(c => <label className="field" key={c.id}>{c.name}<input type="text" inputMode="decimal" value={extra[c.id] ?? ''} onChange={e => setExtra(x => ({...x,[c.id]:e.target.value}))} placeholder="Unknown"/></label>)}</div><div className="formrow"><label className="field">Essentials cash reserve<input type="text" inputMode="decimal" value={reserves.essentials} onChange={e => setReserves(x => ({...x,essentials:e.target.value}))}/></label><label className="field">Cash buffer<input type="text" inputMode="decimal" value={reserves.buffer} onChange={e => setReserves(x => ({...x,buffer:e.target.value}))}/></label><label className="field">Giving withheld from pay<input type="text" inputMode="decimal" value={reserves.giving} onChange={e => setReserves(x => ({...x,giving:e.target.value}))}/></label></div></details>
        <div className="actions"><button className="primary" type="button" disabled={busy || !canFund} onClick={() => run(saveAllocation())}>Save allocation</button></div><div className="state" role="status" aria-live="polite">{entryError || (selectedUnknown ? 'A selected obligation needs an amount before allocating.' : availableIncome == null ? 'Enter a net paycheck amount before planning.' : unassigned != null && unassigned < 0 ? 'Assignments exceed the paycheck.' : !paycheck?.confirmed || chosen.some(o=>!o.confirmed)?'Draft allocation uses estimated income or bills. It does not authorize a payment.':'Selected obligations are assigned to this paycheck, not marked paid.')}</div>
      </section><aside className="panel"><h3>Paycheck math</h3><div className="balance"><div className="row"><span>Net income</span><strong>{money(paycheck?.netCents)}</strong></div><div className="row"><span>Giving withheld before net</span><strong>{money(giving)}</strong></div><div className="row"><span>Selected needs</span><strong>{money(chosenTotal)}</strong></div><div className="row"><span>Other category assignments</span><strong>{money(categoryTotal)}</strong></div><div className="row big"><span>Still unassigned</span><strong>{money(unassigned)}</strong></div><div className="row"><span>Cash reserves, protected separately</span><strong>{money(essential==null||buffer==null?null:essential + buffer)}</strong></div></div><div className="alert">This remaining paycheck amount is a planning figure. Income, bills, and account coverage must be confirmed before a safe-to-pay decision.</div><button className="quiet" type="button" onClick={() => navigate('connections')}>Review source and completeness</button></aside></div>
      <details className="panel stack"><summary>Manage paychecks</summary><div className="formrow"><label className="field">Choose paycheck<select value={payId} onChange={e => setPayId(e.target.value)}><option value="">New paycheck</option>{state.paychecks.map(p => <option key={p.id} value={p.id}>{p.date} · {money(p.netCents)}</option>)}</select></label></div><form onSubmit={e => run(savePaycheck(e))}><div className="formrow"><label className="field">Date<input name="date" type="date" required defaultValue={payId ? paycheck?.date : `${month}-01`} key={`${payId}:date`}/></label><label className="field">Net income<input name="net" type="text" inputMode="decimal" defaultValue={payId ? dollarInput(paycheck?.netCents) : ''} key={`${payId}:net`} placeholder="Unknown"/></label><label className="field"><span>Confirmed amount</span><input name="confirmed" type="checkbox" defaultChecked={payId ? paycheck?.confirmed : false} key={`${payId}:confirmed`}/></label><label className="field"><span>Received in account</span><input name="received" type="checkbox" defaultChecked={payId ? paycheck?.received : false} key={`${payId}:received`}/></label><label className="field">Matching income transaction<select name="receiptTransactionId" defaultValue={payId ? paycheck?.receiptTransactionId??'' : ''} key={`${payId}:receipt`}><option value="">None linked</option>{state.transactions.filter(t=>t.kind==='income'&&t.amountCents>=0).map(t=><option key={t.id} value={t.id}>{t.date} · {t.description} · {money(t.amountCents)}</option>)}</select></label></div><div className="actions"><button className="secondary" disabled={busy} type="submit">Save paycheck</button>{payId && paycheck && <button className="quiet" disabled={busy} type="button" onClick={() => run(removePaycheck())}>Remove paycheck</button>}</div></form></details>
    </> : <>
      <header className="pagehead"><div><span className="eyebrow">Step 03 / monthly budget</span><h1>{monthName(month)} budget</h1><p>Planned and recorded spending, with cash protection kept separate.</p></div></header><div className="progress"><span>1 Review imports</span><span>2 Fund paycheck</span><span className="current">3 See budget</span><span>4 Export preview</span></div>
      <div className="section-grid"><section className="panel"><h2>Plan versus recorded</h2><div className="balance"><div className="row"><span>Planned spending</span><strong>{money(snapshot.plannedCents)}</strong></div><div className="row"><span>Recorded spending</span><strong>{money(snapshot.spendingCents)}</strong></div><div className="row big"><span>Remaining in plan</span><strong>{money(snapshot.remainingCents)}</strong></div></div><table className="rows"><thead><tr><th>Category</th><th>Planned</th><th>Recorded</th><th>Remaining</th></tr></thead><tbody>{snapshot.categories.map(c => <tr key={c.categoryId}><td>{c.name}{monthLines.find(b=>b.categoryId===c.categoryId)?.sourceNote&&<details className="source-basis"><summary>Planning basis</summary><p>{monthLines.find(b=>b.categoryId===c.categoryId)?.sourceNote}</p></details>}{c.rolloverCents ? ` · ${money(c.rolloverCents)} verified rollover` : ''}</td><td>{money(c.plannedCents)}</td><td>{money(c.actualCents)}</td><td className={c.remainingCents!=null&&c.remainingCents<0?'negative':''}>{money(c.remainingCents)}</td></tr>)}</tbody></table><div className="actions"><button className="primary" type="button" onClick={() => navigate('review')}>Review export preview</button></div></section><aside className="panel"><h3>Cash is a different question</h3><div className="balance"><div className="row"><span>Cash observed</span><strong>{money(snapshot.cashCents)}</strong></div><div className="row"><span>Protected for known needs</span><strong>{money(snapshot.reservedCents)}</strong></div><div className="row big"><span>Available after protection</span><strong>{money(snapshot.availableCents)}</strong></div></div><div className="alert">{snapshot.safeToPay ? 'Known cash needs are covered as of this snapshot.' : `Safe-to-pay is blocked: ${snapshot.missingEvidence.slice(0,3).join('; ') || 'cash coverage is incomplete'}.`}</div><div className="balance"><div className="row"><span>Recorded spending</span><strong>{money(snapshot.spendingCents)}</strong></div><div className="row"><span>Debt payments, financing</span><strong>{money(snapshot.debtPaymentsCents)}</strong></div><div className="row"><span>Cash outflow</span><strong>{money(snapshot.cashOutCents)}</strong></div><div className="row"><span>Giving, including payroll withheld</span><strong>{money(snapshot.givingCents)}</strong></div></div></aside></div>
      <ReuseBudget {...props}/><details className="panel stack"><summary>Edit monthly category plan</summary><p>Leave a blank plan unknown. Enter 0 only when you mean zero. Verified rollover requires complete coverage of the prior month.</p><form onSubmit={e => run(savePlan(e))}><div className="formrow">{state.categories.map(c => <label className="field" key={c.id}>{c.name}<input name={`plan:${c.id}`} type="text" inputMode="decimal" defaultValue={dollarInput(monthLines.find(b => b.categoryId === c.id)?.plannedCents)} key={`${month}:${c.id}:${monthLines.find(b => b.categoryId === c.id)?.plannedCents}`} placeholder="Unknown"/>{c.rollover&&<span>Verified rollover (up to {money(verifiedRollover(c.id))})<input name={`rollover:${c.id}`} type="text" inputMode="decimal" defaultValue={dollarInput(monthLines.find(b=>b.categoryId===c.id)?.rolloverCents??0)} disabled={!rolloverEligible} key={`${month}:${c.id}:rollover`}/></span>}</label>)}</div><button className="secondary" disabled={busy} type="submit">Save monthly plan</button></form><h3>Categories</h3><form onSubmit={e => run(addCategory(e))}><div className="formrow"><label className="field">Name<input name="name" required maxLength={60}/></label><label className="field">Group<select name="group"><option value="needs">Needs</option><option value="wants">Wants</option><option value="giving">Giving</option><option value="savings">Savings</option></select></label><label className="field">Rollover<input name="rollover" type="checkbox"/></label></div><button className="secondary" disabled={busy} type="submit">Add category</button></form>{state.categories.map(c => <form className="workflow" key={c.id} onSubmit={e => { e.preventDefault(); const data = new FormData(e.currentTarget); run(updateCategory(c.id,String(data.get('name')),String(data.get('group')) as BudgetState['categories'][number]['group'],data.get('rollover') === 'on')); }}><div className="formrow"><label className="field">Category name<input name="name" defaultValue={c.name} maxLength={60} required/></label><label className="field">Group<select name="group" defaultValue={c.group}><option value="needs">Needs</option><option value="wants">Wants</option><option value="giving">Giving</option><option value="savings">Savings</option></select></label><label className="field">Rollover<input name="rollover" type="checkbox" defaultChecked={c.rollover}/></label></div><div className="actions"><button className="secondary" disabled={busy} type="submit">Save category</button><button className="quiet" type="button" disabled={busy} onClick={() => run(removeCategory(c.id))}>Remove if unused</button></div></form>)}</details>
      <details className="panel stack forecast-panel"><summary>12 month outlook and what-if</summary><p>Forecasts include draft paychecks and remain provisional. Estimated income never increases available cash. Future recurring amounts assume no change; incomplete installment schedules can understate costs.</p><div className="table-scroll" role="region" aria-label="12 month forecast" tabIndex={0}><table className="rows"><thead><tr><th>Month</th><th>Income including estimates</th><th>Obligations</th><th>Plan</th><th>Estimated net</th></tr></thead><tbody>{snapshot.forecast.map(f => <tr key={f.month}><td>{monthName(f.month)}{f.incomplete ? ' · incomplete' : ''}</td><td>{money(f.incomeCents+f.estimatedIncomeCents)}{f.estimatedIncomeCents>0&&<small className="source-note">{money(f.estimatedIncomeCents)} estimated</small>}</td><td>{money(f.obligationsCents)}</td><td>{money(f.plannedCents)}</td><td>{money(f.projectedNetCents)}</td></tr>)}</tbody></table></div><h3>Compare a change</h3><form onSubmit={e => { try { previewScenario(e); } catch (error) { notify(showError(error)); } }}><div className="formrow"><label className="field">Paycheck change, dollars<input type="text" inputMode="decimal" value={scenario.income} onChange={e => setScenario(x => ({...x,income:e.target.value}))} placeholder="0.00"/></label><label className="field">Category<select value={scenario.category} onChange={e => setScenario(x => ({...x,category:e.target.value}))}><option value="">No change</option>{state.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><label className="field">New monthly plan<input type="text" inputMode="decimal" value={scenario.planned} onChange={e => setScenario(x => ({...x,planned:e.target.value}))} placeholder="0.00"/></label><label className="field">Obligation<select value={scenario.obligation} onChange={e => setScenario(x => ({...x,obligation:e.target.value}))}><option value="">No change</option>{state.obligations.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label><label className="field">New obligation amount<input type="text" inputMode="decimal" value={scenario.amount} onChange={e => setScenario(x => ({...x,amount:e.target.value}))} placeholder="0.00"/></label></div><button className="secondary" type="submit">Compare without saving</button></form>{comparison && <div className="balance"><div className="row"><span>Baseline forecast net</span><strong>{money(comparison.baseline.forecast[0]?.projectedNetCents)}</strong></div><div className="row"><span>Scenario forecast net</span><strong>{money(comparison.scenario.forecast[0]?.projectedNetCents)}</strong></div><div className="row"><span>Change in available cash</span><strong>{money(comparison.deltaAvailableCents)}</strong></div><p>{comparison.scenario.provisional ? 'Scenario remains provisional.' : 'Scenario uses current confirmed inputs.'}</p><button className="primary" type="button" disabled={busy} onClick={() => run(applyScenario())}>Save these changes to plan</button></div>}</details>
    </>}
  </>;
}
