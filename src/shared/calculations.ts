import type { Account, BudgetState, Cents, DateOnly, ForecastMonth, MonthlyCategory, Obligation, Snapshot, Transaction } from './domain.js';

const DAY = 86_400_000;
const cashTypes = new Set(['checking', 'savings', 'cash']);
const paidStatuses = new Set(['reported', 'authorized', 'bank-cleared', 'creditor-posted']);

function money(value: number, label: string): number {
  if (!Number.isSafeInteger(value)) throw new RangeError(`${label} must be integer cents`);
  return value;
}
function sum(values: number[]): number { return money(values.reduce((a, b) => a + money(b, 'amount'), 0), 'total'); }
function dayNumber(date: DateOnly): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new RangeError(`Invalid date: ${date}`);
  const t = Date.parse(`${date}T00:00:00Z`);
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== date) throw new RangeError(`Invalid date: ${date}`);
  return t / DAY;
}
function dateFromDay(day: number): DateOnly { return new Date(day * DAY).toISOString().slice(0, 10); }
function monthNumber(month: string): number {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new RangeError(`Invalid month: ${month}`);
  return Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1;
}
export function addMonths(month: string, count: number): string {
  if (!Number.isInteger(count)) throw new RangeError('Month offset must be an integer');
  const n = monthNumber(month) + count;
  return `${String(Math.floor(n / 12)).padStart(4, '0')}-${String(n % 12 + 1).padStart(2, '0')}`;
}
export function daysInMonth(month: string): number {
  const n = monthNumber(month);
  return new Date(Date.UTC(Math.floor(n / 12), n % 12 + 1, 0)).getUTCDate();
}
export function addCalendarMonths(date: DateOnly, count: number): DateOnly {
  dayNumber(date);
  const target = addMonths(date.slice(0, 7), count);
  return `${target}-${String(Math.min(Number(date.slice(8)), daysInMonth(target))).padStart(2, '0')}`;
}
function anchoredDate(start: DateOnly, interval: number, occurrence: number): DateOnly {
  const target = addMonths(start.slice(0, 7), interval * occurrence);
  return `${target}-${String(Math.min(Number(start.slice(8)), daysInMonth(target))).padStart(2, '0')}`;
}
function amountFor(obligation: Obligation, date: DateOnly): Cents | null {
  const exception = obligation.exceptions?.find(x => x.date === date);
  if (exception?.skip) return null;
  let amount = obligation.amountCents;
  for (const change of [...(obligation.amountChanges ?? [])].sort((a, b) => a.effectiveDate.localeCompare(b.effectiveDate))) {
    dayNumber(change.effectiveDate);
    if (change.effectiveDate <= date) amount = money(change.amountCents, 'obligation amount');
  }
  return exception?.amountCents === undefined ? amount : money(exception.amountCents, 'exception amount');
}
/** Recurrence uses the original day as its anchor, including short months and leap years. */
export function occurrencesBetween(obligation: Obligation, from: DateOnly, through: DateOnly): Obligation[] {
  const first = dayNumber(obligation.dueDate), low = dayNumber(from), high = dayNumber(through);
  if (high < low) return [];
  const dates: DateOnly[] = [];
  if (obligation.recurrence === 'once') dates.push(obligation.dueDate);
  else if (obligation.recurrence === 'weekly' || obligation.recurrence === 'biweekly') {
    const step = obligation.recurrence === 'weekly' ? 7 : 14;
    const start = Math.max(0, Math.ceil((low - first) / step));
    for (let i = start; first + i * step <= high; i++) dates.push(dateFromDay(first + i * step));
  } else {
    const interval = obligation.recurrence === 'monthly' ? 1 : obligation.recurrence === 'quarterly' ? 3 : 12;
    const approximate = Math.max(0, Math.floor((monthNumber(from.slice(0, 7)) - monthNumber(obligation.dueDate.slice(0, 7))) / interval) - 1);
    for (let i = approximate; ; i++) {
      const date = anchoredDate(obligation.dueDate, interval, i);
      if (date > through) break;
      dates.push(date);
    }
  }
  const limited = obligation.installmentsRemaining === undefined ? dates : dates.filter(date => {
    if (obligation.recurrence === 'once') return true;
    if (obligation.recurrence === 'weekly' || obligation.recurrence === 'biweekly') {
      return Math.round((dayNumber(date) - first) / (obligation.recurrence === 'weekly' ? 7 : 14)) < obligation.installmentsRemaining!;
    }
    const interval = obligation.recurrence === 'monthly' ? 1 : obligation.recurrence === 'quarterly' ? 3 : 12;
    return (monthNumber(date.slice(0, 7)) - monthNumber(obligation.dueDate.slice(0, 7))) / interval < obligation.installmentsRemaining!;
  });
  return limited.filter(date => date >= from && date <= through && date >= obligation.dueDate)
    .filter(date => !obligation.serviceEndDate || date <= obligation.serviceEndDate)
    .map(date => ({...obligation, id: `${obligation.id}@${date}`, dueDate: date, amountCents: amountFor(obligation, date),
      status: date === obligation.dueDate ? obligation.status : 'unpaid',
      cashReflected: date === obligation.dueDate && obligation.cashReflected,
      fundedCents: date === obligation.dueDate ? obligation.fundedCents : 0,
      paymentTransactionId: date === obligation.dueDate ? obligation.paymentTransactionId : undefined,
      ...obligation.occurrencePayments?.find(p => p.date === date) }))
    .filter(o => !o.exceptions?.some(x => x.date === o.dueDate && x.skip));
}

export const isEffectiveMovement = (t:Transaction):boolean => ['posted','bank-cleared','creditor-posted'].includes(t.status);
function effectiveTransactions(state: BudgetState, through: DateOnly): Transaction[] {
  const posted = new Set(state.transactions.filter(t => t.date <= through && isEffectiveMovement(t)).map(t => t.pendingId).filter(Boolean));
  return state.transactions.filter(t => t.date <= through && !posted.has(t.id));
}
function spendingAmount(t: Transaction): number {
  if (!['posted','bank-cleared','creditor-posted'].includes(t.status)) return 0;
  if (!['expense', 'giving', 'refund'].includes(t.kind)) return 0;
  const amount = t.splits?.length ? sum(t.splits.map(x => x.amountCents)) : t.amountCents;
  return -amount;
}
function actualForCategory(t: Transaction, categoryId: string): number {
  if (!['posted','bank-cleared','creditor-posted'].includes(t.status)) return 0;
  if (!['expense', 'giving', 'refund'].includes(t.kind)) return 0;
  if (t.splits?.length) return sum(t.splits.filter(x => x.categoryId === categoryId).map(x => -x.amountCents));
  return t.categoryId === categoryId ? spendingAmount(t) : 0;
}
function periodCovered(state: BudgetState, month: string, end: DateOnly): boolean {
  return state.accounts.length > 0 && state.accounts.every(a =>
    !a.error && a.complete && !!a.coverageStart && a.coverageStart <= `${month}-01` && !!a.coverageEnd && a.coverageEnd >= end);
}
function monthlyCategories(state: BudgetState, month: string, asOf: DateOnly, txs: Transaction[], missing: string[]): MonthlyCategory[] {
  const prior = addMonths(month, -1), priorEnd = `${prior}-${daysInMonth(prior)}`;
  const canRoll = prior >= state.settings.budgetStart && periodCovered(state, prior, priorEnd);
  const planned = state.budgetLines.filter(b => b.month === month);
  if (planned.some(b => b.rolloverCents !== 0) && !canRoll) missing.push('Previous month history incomplete; rollover is provisional');
  return state.categories.map(c => {
    const lines = planned.filter(b => b.categoryId === c.id);
    const base = lines.length && lines.every(b => b.plannedCents !== null) ? sum(lines.map(b => money(b.plannedCents!, 'planned amount'))) : null;
    if (base === null) missing.push(`${c.name}: planned amount unknown`);
    const explicit = canRoll && c.rollover ? sum(lines.map(b => money(b.rolloverCents, 'rollover amount'))) : 0;
    const actual = sum(txs.filter(t => t.date.slice(0, 7) === month && t.date <= asOf).map(t => actualForCategory(t, c.id)));
    return {categoryId:c.id, name:c.name, plannedCents:base, actualCents:actual, rolloverCents:explicit, remainingCents:base === null ? null : money(base + explicit - actual, 'remaining amount')};
  });
}
function cashView(state: BudgetState, asOf: DateOnly, month: string, txs: Transaction[], missing: string[]): {cash:Cents|null; unreflected:Cents; reservedTxIds:Set<string>; unreflectedByAccount:Map<string,Cents>} {
  const untyped = state.accounts.some(a=>a.typeConfirmed===false || (a.typeConfirmed!==true && a.error?.includes('Confirm this account type')));
  if(untyped) missing.push('Confirm account types before calculating cash');
  const accounts = state.accounts.filter(a => cashTypes.has(a.type));
  if (!accounts.length) missing.push('No cash account');
  const unreflected: number[] = [];
  const reservedTxIds = new Set<string>();
  const unreflectedByAccount = new Map<string,Cents>();
  const balances: number[] = [];
  for (const a of accounts) {
    if (a.balanceCents === null || !a.balanceDate) missing.push(`${a.name}: balance missing`);
    else {
      money(a.balanceCents, 'balance');
      if (a.balanceDate > asOf) missing.push(`${a.name}: balance date is in the future`);
      if (dayNumber(asOf) - dayNumber(a.balanceDate) > state.settings.staleAfterDays) missing.push(`${a.name}: balance stale`);
      balances.push(a.balanceCents - money(a.earmarkedCents ?? 0, 'earmark'));
    }
    if (!a.complete || !a.coverageStart || a.coverageStart > `${month}-01` || !a.coverageEnd || a.coverageEnd < asOf) missing.push(`${a.name}: transaction coverage incomplete`);
    if (a.error) missing.push(`${a.name}: account error`);
    for (const t of txs.filter(t => t.accountId === a.id && t.amountCents < 0 && (!t.cashReflected || t.cashTreatmentConfirmed === false))) {
      if (t.cashTreatmentConfirmed === false) missing.push(`${a.name}: movement cash treatment needs confirmation`);
      if (t.cashTreatmentConfirmed !== false && a.balanceBasis === 'available' && t.status === 'pending') continue;
      unreflected.push(-money(t.amountCents, 'unreflected payment'));
      reservedTxIds.add(t.id);
      unreflectedByAccount.set(a.id, money((unreflectedByAccount.get(a.id) ?? 0) - t.amountCents, 'account reservation'));
    }
  }
  return {cash: !untyped && accounts.length && balances.length === accounts.length ? sum(balances) : null, unreflected:sum(unreflected), reservedTxIds, unreflectedByAccount};
}
function forecast(state: BudgetState, month: string): ForecastMonth[] {
  return Array.from({length:12}, (_, i) => {
    const m = addMonths(month, i), end = `${m}-${daysInMonth(m)}`;
    const checks = state.paychecks.filter(p => p.date.slice(0, 7) === m);
    const income = sum(checks.filter(p => p.confirmed && p.netCents !== null).map(p => money(p.netCents!, 'paycheck')));
    const estimatedIncome = sum(checks.filter(p => !p.confirmed && p.netCents !== null).map(p => money(p.netCents!, 'estimated paycheck')));
    const projected = state.obligations.flatMap(o => occurrencesBetween(o, `${m}-01`, end));
    const obligations = sum(projected.filter(o => o.amountCents !== null).map(o => money(o.amountCents!, 'obligation')));
    const lines = state.budgetLines.filter(b => b.month === m);
    const planned = sum(lines.filter(b => b.plannedCents !== null).map(b => money(b.plannedCents!, 'planned')));
    const obligationCategories = new Set(projected.map(o => o.categoryId).filter(Boolean));
    const unbilledPlan = sum(lines.filter(b => !obligationCategories.has(b.categoryId) && b.plannedCents !== null).map(b => money(b.plannedCents!, 'planned')));
    const billedCategoryNeed = sum([...obligationCategories].map(categoryId => {
      const categoryBills = sum(projected.filter(o => o.categoryId === categoryId && o.amountCents !== null).map(o => money(o.amountCents!, 'obligation')));
      const categoryPlan = sum(lines.filter(b => b.categoryId === categoryId && b.plannedCents !== null).map(b => money(b.plannedCents!, 'planned')));
      return Math.max(categoryBills, categoryPlan);
    }));
    const uncategorizedBills = sum(projected.filter(o => !o.categoryId && o.amountCents !== null).map(o => money(o.amountCents!, 'obligation')));
    const net = money(income - unbilledPlan - billedCategoryNeed - uncategorizedBills, 'forecast net');
    const incomplete = !state.settings.incomeComplete || !state.settings.billsComplete || !checks.length || checks.some(p => !p.confirmed || p.netCents === null) || projected.some(o => !o.confirmed || o.amountCents === null) || lines.some(b => b.plannedCents === null) || state.categories.some(c => !lines.some(b => b.categoryId === c.id)) || (i === 0 && !periodCovered(state, m, end));
    return {month:m,incomeCents:income,estimatedIncomeCents:estimatedIncome,projectedNetCents:money(net + estimatedIncome, "projected net"),obligationsCents:obligations,plannedCents:planned,netCents:net,incomplete};
  });
}

/** Builds a read-only, conservative view. Null means unknown, never zero. */
export function buildSnapshot(state: BudgetState, month: string, asOf: DateOnly): Snapshot {
  monthNumber(month); dayNumber(asOf);
  const missing: string[] = [];
  if (!state.settings.accountsComplete) missing.push('Account list incomplete');
  if (!state.settings.incomeComplete) missing.push('Income incomplete');
  if (!state.settings.billsComplete) missing.push('Bills incomplete');
  if (month < state.settings.budgetStart) missing.push('Before budget start; history incomplete');
  const txs = effectiveTransactions(state, asOf);
  const unreviewed = txs.filter(t=>t.source!=='manual' && t.classificationReviewed!==true);
  if(unreviewed.length) missing.push(`${unreviewed.length} imported movements need classification review`);
  if (txs.some(t => t.pendingId === 'review-required')) missing.push('Pending and posted transaction match needs review');
  const categories = monthlyCategories(state, month, asOf, txs, missing);
  for (const a of state.accounts) { if (!a.complete || a.error || !a.coverageStart || a.coverageStart > `${month}-01` || !a.coverageEnd || a.coverageEnd < asOf) missing.push(`${a.name}: transaction coverage incomplete`); }
  const nextPayday = state.paychecks.filter(p => p.date >= asOf && !p.received && p.confirmed && p.netCents !== null).map(p => p.date).sort()[0] ?? null;
  if (!nextPayday) missing.push('Next confirmed payday missing');
  const horizon = nextPayday ?? dateFromDay(dayNumber(asOf) + 30);
  const oldestDue = state.obligations.map(o => o.dueDate).sort()[0];
  const lookback = [oldestDue, `${addMonths(month, -1)}-01`, `${state.settings.budgetStart}-01`].filter((x): x is string => !!x).sort()[0];
  const allDue = state.obligations.flatMap(o => occurrencesBetween(o, lookback, [horizon,dateFromDay(dayNumber(asOf) + 45)].sort().at(-1)!));
  const upcoming = allDue.filter(o => !paidStatuses.has(o.status) || !o.cashReflected || !!o.paymentTransactionId).sort((a,b) => a.dueDate.localeCompare(b.dueDate));
  const {cash, unreflected, reservedTxIds, unreflectedByAccount} = cashView(state, asOf, month, txs, missing);
  // The transaction reserves its unreflected movement; only the unpaid remainder belongs here.
  const remainingFor = (o:Obligation):number => {
    if (o.cashReflected && !o.paymentTransactionId && !txs.some(t=>t.linkedObligationId===o.id || t.linkedObligationId===o.id.split('@')[0] && o.dueDate===state.obligations.find(x=>x.id===t.linkedObligationId)?.dueDate)) return 0;
    if (o.amountCents === null || !o.confirmed) { missing.push(`${o.name}: amount or confirmation missing`); return 0; }
    const source = state.obligations.find(x => o.id === `${x.id}@${o.dueDate}`);
    const payments = txs.filter(t => t.amountCents < 0 && (t.id === o.paymentTransactionId || t.linkedObligationId === o.id || (o.dueDate === source?.dueDate && t.linkedObligationId === source.id)));
    let covered = 0;
    for (const t of payments) {
      if (o.accountId && t.accountId !== o.accountId) { missing.push(`${o.name}: payment funding account mismatch`); continue; }
      if (t.cashTreatmentConfirmed === false) missing.push(`${o.name}: payment cash treatment needs confirmation`);
      if (t.cashReflected || reservedTxIds.has(t.id) || (state.accounts.find(a=>a.id===t.accountId)?.balanceBasis==='available' && t.status==='pending')) covered += -t.amountCents;
    }
    return Math.max(0, o.amountCents-covered);
  };
  const due = allDue.filter(o => o.dueDate <= horizon);
  const remainders = new Map(due.map(o => [o.id,remainingFor(o)]));
  const reserve = [...remainders.values()];
  const autopayDue = due.filter(o => o.autopay && ((remainders.get(o.id)??0)>0 || !o.cashReflected));
  for (const o of autopayDue.filter(o => !o.accountId)) missing.push(`${o.name}: autopay funding account missing`);
  for (const id of new Set(autopayDue.map(o=>o.accountId).filter(Boolean))) {
    const a = state.accounts.find(x => x.id===id && cashTypes.has(x.type));
    if (!a || a.balanceCents===null) { missing.push('Autopay funding account balance missing'); continue; }
    const need = sum(autopayDue.filter(o=>o.accountId===id).map(o=>remainders.get(o.id)??0));
    if (a.balanceCents-(a.earmarkedCents??0)-(unreflectedByAccount.get(a.id)??0)<need) missing.push(`${a.name}: insufficient cash for autopay`);
  }
  if(state.settings.cashBufferCents == null)missing.push('Cash buffer not confirmed');
  if(state.settings.essentialsAllowanceCents == null)missing.push('Essentials allowance not confirmed');
  const buffer = money(state.settings.cashBufferCents ?? 0, 'cash buffer');
  const essentials = money(state.settings.essentialsAllowanceCents ?? 0, 'essentials allowance');
  const reserved = sum([unreflected,...reserve,buffer,essentials]);
  const available = cash === null || missing.length ? null : money(cash - reserved, 'available cash');
  const monthTxs = txs.filter(t => t.date.slice(0,7) === month);
  const incomeTxs = monthTxs.filter(t => t.kind === 'income' && ['posted','bank-cleared','creditor-posted'].includes(t.status));
  const receipts = state.paychecks.filter(p => p.date.slice(0,7) === month && p.date <= asOf && p.received);
  const income = sum(incomeTxs.map(t => Math.max(0,t.amountCents))) + sum(receipts.filter(p => p.netCents!==null && !incomeTxs.some(t=>t.id===p.receiptTransactionId)).map(p=>p.netCents!));
  const spent = sum(monthTxs.map(spendingAmount));
  const postedCashOut = monthTxs.filter(t => isEffectiveMovement(t) && t.amountCents < 0 && state.accounts.some(a => a.id === t.accountId && cashTypes.has(a.type)));
  const debtPayments = sum(postedCashOut.filter(t => ['card-payment','bnpl-payment','loan-payment'].includes(t.kind)).map(t => -money(t.amountCents, 'debt payment')));
  const cashOut = sum(postedCashOut.filter(t => t.kind !== 'transfer').map(t => -money(t.amountCents, 'cash outflow')));
  const giving = sum(monthTxs.filter(t => t.kind === 'giving').map(spendingAmount)) + sum(receipts.map(p => money(p.givingWithheldCents, 'giving withheld')));
  const debtBalances = state.debts.filter(d=>d.liability!=='authorized-user').map(d => d.balanceCents);
  const debtTotal = !debtBalances.length || debtBalances.some(v => v === null) ? null : sum(debtBalances.map(v => money(v!, 'debt balance')));
  const credit = state.debts.filter(d => d.kind === 'credit');
  const limit = credit.some(d => d.creditLimitCents === null || d.balanceCents === null) ? null : sum(credit.map(d => money(d.creditLimitCents!, 'credit limit')));
  const utilization = limit && limit > 0 ? sum(credit.map(d => money(d.balanceCents!, 'credit balance'))) / limit * 100 : null;
  const savings = sum(monthTxs.filter(t => t.kind === 'transfer' && ['posted','bank-cleared','creditor-posted'].includes(t.status) && state.accounts.some(a => a.id === t.accountId && a.type === 'savings') && !state.transactions.some(other=>other.id===t.transferPairId && state.accounts.some(a=>a.id===other.accountId&&a.type==='savings'))).map(t => money(t.amountCents, 'savings transfer')));
  const plannedCents = categories.some(c=>c.plannedCents===null) ? null : sum(categories.map(c=>c.plannedCents!+c.rolloverCents));
  const remainingCents = plannedCents===null ? null : plannedCents-spent;
  return {asOf,month,state,categories,plannedCents,remainingCents,cashCents:cash,reservedCents:reserved,availableCents:available,safeToPay:available !== null && available >= 0,missingEvidence:[...new Set(missing)],nextPayday,upcomingObligations:upcoming,incomeCents:income,spendingCents:spent,debtPaymentsCents:debtPayments,cashOutCents:cashOut,givingCents:giving,savingsCents:savings,forecast:forecast(state,month),debtTotalCents:debtTotal,utilizationPercent:utilization,provisional:missing.length > 0};
}

export interface Scenario { paycheckDeltaCents?:Cents; obligationChanges?:Record<string,Cents>; plannedChanges?:Record<string,Cents>; }
/** Scenario comparisons never mutate the source state. */
export function compareScenario(state:BudgetState, month:string, asOf:DateOnly, scenario:Scenario): {baseline:Snapshot; scenario:Snapshot; deltaAvailableCents:Cents|null} {
  const baseline = buildSnapshot(state,month,asOf);
  const adjusted:BudgetState = {...state,
    paychecks:state.paychecks.map((p,i) => i === state.paychecks.findIndex(x => x.date.slice(0,7) === month && x.netCents !== null) && p.netCents !== null ? {...p,netCents:money(p.netCents + (scenario.paycheckDeltaCents ?? 0),'scenario paycheck')} : p),
    obligations:state.obligations.map(o => !scenario.obligationChanges || !Object.hasOwn(scenario.obligationChanges,o.id) ? o : {...o,amountCents:money(scenario.obligationChanges[o.id],'scenario obligation')}),
    budgetLines:state.budgetLines.map(b => b.month !== month || !scenario.plannedChanges || !Object.hasOwn(scenario.plannedChanges,b.categoryId) ? b : {...b,plannedCents:money(scenario.plannedChanges[b.categoryId],'scenario plan')})};
  const result = buildSnapshot(adjusted,month,asOf);
  return {baseline,scenario:result,deltaAvailableCents:baseline.availableCents === null || result.availableCents === null ? null : result.availableCents - baseline.availableCents};
}
