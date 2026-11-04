import type {Account,BudgetState,Debt,Paycheck,Rule,SavingsGoal,Transaction} from './domain.js';
import {addMonths,daysInMonth,occurrencesBetween} from './calculations.js';

export function accountTypeKnown(a:Account):boolean {
  return a.typeConfirmed===true || (a.typeConfirmed!==false && (!a.providerId || a.complete || !a.error?.includes('Confirm this account type')));
}
export function needsMovementReview(t:Transaction):boolean {
  return t.source!=='manual' && t.classificationReviewed!==true;
}
/** Saved rules classify unreviewed entries only. A category the user chose on a manual entry is never replaced. */
export function applySavedRules(transactions:readonly Transaction[],rules:readonly Rule[]):{transactions:Transaction[];changed:number} {
  let changed=0;
  const next=transactions.map(t=>{
    if(t.classificationReviewed===true||t.splits?.length)return t;
    if(t.source==='manual'&&t.categoryId)return t;
    const rule=rules.find(r=>t.description.toLowerCase().includes(r.contains.toLowerCase()));
    if(!rule)return t;
    changed++;
    return {...t,categoryId:rule.categoryId,kind:rule.kind??t.kind,classificationReviewed:false};
  });
  return {transactions:next,changed};
}
export function reviewCounts(state:BudgetState) {
  return {accounts:state.accounts.filter(a=>!accountTypeKnown(a)).length,
    movements:state.transactions.filter(needsMovementReview).length,
    categories:state.transactions.filter(t=>['expense','giving','refund'].includes(t.kind)&&!t.categoryId&&!t.splits?.length).length,
    matches:state.transactions.filter(t=>t.pendingId==='review-required').length};
}
export type PayCadence='weekly'|'biweekly'|'semimonthly'|'monthly';
export function payrollDates(first:string,through:string,cadence:PayCadence,secondDay=31):string[]{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(first)||!/^\d{4}-\d{2}-\d{2}$/.test(through)||new Date(first+'T00:00:00Z').toISOString().slice(0,10)!==first||new Date(through+'T00:00:00Z').toISOString().slice(0,10)!==through)throw Error('Choose valid payroll dates.');
  if(through<first||Date.parse(through)-Date.parse(first)>366*86400000)throw Error('Choose a period of up to one year after the first payday.');
  if(!['weekly','biweekly','semimonthly','monthly'].includes(cadence))throw Error('Choose a pay frequency.');
  const result:string[]=[];const anchor=Number(first.slice(8));
  if(cadence==='weekly'||cadence==='biweekly')for(let t=Date.parse(first+'T00:00:00Z');t<=Date.parse(through+'T00:00:00Z');t+=(cadence==='weekly'?7:14)*86400000)result.push(new Date(t).toISOString().slice(0,10));
  else {if(cadence==='semimonthly'&&(!Number.isInteger(secondDay)||secondDay<=anchor||secondDay>31))throw Error('Second payday must be after the first day of month and at most 31.');
    for(let month=first.slice(0,7);month<=through.slice(0,7);month=addMonths(month,1))for(const day of cadence==='semimonthly'?[anchor,secondDay]:[anchor]){const date=month+'-'+String(Math.min(day,daysInMonth(month))).padStart(2,'0');if(date>=first&&date<=through&&!result.includes(date))result.push(date);}}
  return result;
}
export function addPaycheckDrafts(state:BudgetState,dates:string[],netCents:number|null,id:()=>string):BudgetState {
  if(netCents!==null&&(!Number.isSafeInteger(netCents)||netCents<0))throw Error('Paycheck amount must be nonnegative cents.');
  const existing=new Set(state.paychecks.map(p=>p.date));const additions:Paycheck[]=[];
  for(const date of dates)if(!existing.has(date)){existing.add(date);additions.push({id:id(),date,netCents,confirmed:false,received:false,givingWithheldCents:0,allocations:[]});}
  return {...state,paychecks:[...state.paychecks,...additions].sort((a,b)=>a.date.localeCompare(b.date))};
}
export function copyPreviousPlan(state:BudgetState,month:string,id:()=>string):BudgetState {
  const previous=addMonths(month,-1),existing=new Set(state.budgetLines.filter(b=>b.month===month).map(b=>b.categoryId));
  return {...state,budgetLines:[...state.budgetLines,...state.budgetLines.filter(b=>b.month===previous&&!existing.has(b.categoryId)).map(b=>({...b,id:id(),month,rolloverCents:0}))]};
}
export function billCalendar(state:BudgetState,month:string){return state.obligations.flatMap(o=>occurrencesBetween(o,month+'-01',`${month}-${daysInMonth(month)}`)).sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.name.localeCompare(b.name));}
export function scheduledYearCost(state:BudgetState,asOf:string,type:'subscription'|'bnpl') {
 const through=addMonths(asOf.slice(0,7),12)+'-'+String(Math.min(Number(asOf.slice(8)),daysInMonth(addMonths(asOf.slice(0,7),12)))).padStart(2,'0');
 const end=new Date(Date.parse(through+'T00:00:00Z')-86400000).toISOString().slice(0,10);
 const rows=state.obligations.filter(o=>o.type===type).flatMap(o=>occurrencesBetween(o,asOf,end));
 return {total:rows.some(o=>o.amountCents===null)?null:rows.reduce((n,o)=>n+(o.amountCents??0),0),incomplete:rows.some(o=>!o.confirmed),count:rows.length};
}
export function savingsOutlook(goal:SavingsGoal,asOf:string){
 const remaining=Math.max(0,goal.targetCents-goal.savedCents);
 const months=goal.targetDate?Math.max(0,(Number(goal.targetDate.slice(0,4))-Number(asOf.slice(0,4)))*12+Number(goal.targetDate.slice(5,7))-Number(asOf.slice(5,7))+(goal.targetDate.slice(8)>=asOf.slice(8)?1:0)):null;
 return {remaining,requiredMonthly:months===null?null:months>0?Math.ceil(remaining/months):remaining,monthsAtPlan:remaining===0?0:goal.monthlyCents>0?Math.ceil(remaining/goal.monthlyCents):null,deadlinePassed:!!goal.targetDate&&goal.targetDate<asOf};
}
export function payoffEstimate(debt:Debt,payment:number){
 if(debt.balanceCents===null||debt.aprPercent===null||!Number.isSafeInteger(payment)||payment<=0)throw Error('Enter a balance, APR and a positive monthly payment.');
 let balance=debt.balanceCents,interest=0,months=0;
 if(balance<=0)return {months:0,interest:0,total:0,paidOff:true};
 while(balance>0&&months<600){const charge=Math.round(balance*debt.aprPercent/1200);if(charge>=payment)return {months,interest,total:0,paidOff:false};interest+=charge;balance=Math.max(0,balance+charge-payment);months++;}
 return {months,interest,total:debt.balanceCents+interest,paidOff:balance===0};
}
