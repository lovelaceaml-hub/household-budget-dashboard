import type {BudgetState,Snapshot} from './domain.js';
import {accountTypeKnown,needsMovementReview,billCalendar} from './enhancements.js';

/** Presentation summaries only. Payment availability remains owned by buildSnapshot. */
export function workspaceSummary(state:BudgetState,snapshot:Snapshot){
 const paydays=state.paychecks.filter(p=>!p.received&&p.date>=snapshot.asOf).sort((a,b)=>a.date.localeCompare(b.date));
 const date=paydays[0]?.date??null,checks=paydays.filter(p=>p.date===date);
 const paycheckCents=checks.length&&checks.every(p=>p.netCents!==null)?checks.reduce((n,p)=>n+p.netCents!,0):null;
 const assignedCents=checks.reduce((n,p)=>n+[...p.allocations,...(p.obligationAllocations??[])].reduce((a,x)=>a+x.amountCents,0),0);
 const reviewIds=new Set(state.transactions.filter(t=>needsMovementReview(t)||(['expense','giving','refund'].includes(t.kind)&&!t.categoryId&&!t.splits?.length)||t.pendingId==='review-required').map(t=>t.id));
 const schedule=billCalendar(state,snapshot.month);
 const fresh=state.accounts.filter(a=>a.balanceCents!==null&&a.balanceDate&&a.balanceDate<=snapshot.asOf&&!a.error&&(Date.parse(snapshot.asOf)-Date.parse(a.balanceDate))/86400000<=state.settings.staleAfterDays).length;
 const future=snapshot.upcomingObligations.filter(o=>o.dueDate>=snapshot.asOf).slice(0,5);
 const queue=[
  {id:'movements',count:reviewIds.size,title:'Unclear transactions',body:'Review only the movements with missing categories, uncertain classifications or possible matches.',view:'transactions' as const},
  {id:'types',count:state.accounts.filter(a=>!accountTypeKnown(a)).length,title:'Account types',body:'Identify the account type so cash and credit are counted correctly.',view:'connections' as const},
  {id:'bills',count:state.obligations.filter(o=>o.amountCents===null||!o.confirmed).length,title:'Bill and payment estimates',body:'Existing estimates stay in the plan. Replace them with current amounts and remaining installments as evidence arrives.',view:'bills' as const},
  {id:'pay',count:checks.filter(p=>!p.confirmed||p.netCents===null).length,title:'Next payday estimates',body:'Check the next expected receipt when the payroll statement arrives.',view:'paychecks' as const},
  {id:'freshness',count:state.accounts.length-fresh,title:'Account freshness',body:'Check balances that are missing, dated after the snapshot, stale or affected by a connection issue.',view:'connections' as const}
 ].filter(x=>x.count>0);
 return {nextPayday:date,paycheckCents,assignedCents,paycheckEstimated:checks.some(p=>!p.confirmed),paycheckIds:checks.map(p=>p.id),reviewCount:reviewIds.size,queue,schedule,knownScheduledCents:schedule.reduce((n,o)=>n+(o.amountCents??0),0),unknownScheduled:schedule.filter(o=>o.amountCents===null).length,freshAccounts:fresh,totalAccounts:state.accounts.length,upcoming:future,forecast:snapshot.forecast[0]};
}
