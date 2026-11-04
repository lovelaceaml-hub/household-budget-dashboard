import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyState,type Debt} from '../src/shared/domain.js';
import {accountTypeKnown,applySavedRules,reviewCounts,payrollDates,addPaycheckDrafts,copyPreviousPlan,billCalendar,scheduledYearCost,savingsOutlook,payoffEstimate} from '../src/shared/enhancements.js';
import {validateState} from '../src/shared/validation.js';
import {buildSnapshot} from '../src/shared/calculations.js';

test('legacy imported account types remain visibly unconfirmed and cannot become cash',()=>{
 const s=emptyState();s.accounts=[{id:'a',name:'Fictional card',type:'checking',currency:'USD',balanceCents:100000,balanceDate:'2026-10-01',complete:false,providerId:'fake',error:'Confirm this account type before including it in available cash.'}];
 assert.equal(accountTypeKnown(s.accounts[0]),false);assert.equal(reviewCounts(s).accounts,1);assert.equal(buildSnapshot(s,'2026-10','2026-10-01').cashCents,null);
 s.accounts[0]={...s.accounts[0],type:'credit',typeConfirmed:true,error:undefined};assert.equal(accountTypeKnown(s.accounts[0]),true);assert.equal(buildSnapshot(s,'2026-10','2026-10-01').cashCents,null);validateState(s);
});
test('unreviewed imported income and expenses block an affirmative cash result',()=>{
 const s=emptyState();s.accounts=[{id:'a',name:'Fictional',type:'checking',currency:'USD',balanceCents:100000,balanceDate:'2026-10-01',complete:true}];s.transactions=[{id:'t',accountId:'a',date:'2026-10-01',description:'Fictional transfer credit',amountCents:50000,currency:'USD',kind:'income',status:'posted',source:'simplefin',cashReflected:true}];
 assert.equal(reviewCounts(s).movements,1);assert.ok(buildSnapshot(s,'2026-10','2026-10-01').missingEvidence.some(x=>x.includes('classification review')));
 s.transactions[0].classificationReviewed=true;assert.equal(reviewCounts(validateState(s)).movements,0);
});
test('pay schedule handles three-paycheck months and anchored short months',()=>{
 assert.deepEqual(payrollDates('2026-01-02','2026-01-31','biweekly'),['2026-01-02','2026-01-16','2026-01-30']);
 assert.deepEqual(payrollDates('2028-01-31','2028-03-31','monthly'),['2028-01-31','2028-02-29','2028-03-31']);
 assert.deepEqual(payrollDates('2026-02-15','2026-03-31','semimonthly'),['2026-02-15','2026-02-28','2026-03-15','2026-03-31']);
 assert.throws(()=>payrollDates('2026-02-15','2026-03-31','semimonthly',10));
});
test('adding pay drafts preserves existing dates and never confirms expected income',()=>{
 const s=emptyState();s.paychecks=[{id:'original',date:'2026-10-02',netCents:12345,confirmed:true,received:false,givingWithheldCents:0,allocations:[]}];let id=0;
 const result=addPaycheckDrafts(s,['2026-10-02','2026-10-16','2026-10-16'],50000,()=>String(++id));
 assert.equal(result.paychecks.length,2);assert.deepEqual(result.paychecks[0],s.paychecks[0]);assert.equal(result.paychecks[1].confirmed,false);assert.equal(s.paychecks.length,1);validateState(result);
});
test('copy plan preserves explicit unknown rows and does not duplicate rollover',()=>{
 const s=emptyState();s.categories=[{id:'food',name:'Food',group:'needs',rollover:true},{id:'home',name:'Home',group:'needs',rollover:false}];s.budgetLines=[{id:'old',month:'2026-09',categoryId:'food',plannedCents:1000,rolloverCents:200},{id:'old2',month:'2026-09',categoryId:'home',plannedCents:2000,rolloverCents:0},{id:'current',month:'2026-10',categoryId:'home',plannedCents:null,rolloverCents:0}];
 const next=copyPreviousPlan(s,'2026-10',()=> 'new');assert.equal(next.budgetLines.length,4);assert.equal(next.budgetLines.at(-1)?.rolloverCents,0);assert.equal(next.budgetLines.find(x=>x.id==='current')?.plannedCents,null);assert.equal(copyPreviousPlan(next,'2026-10',()=> 'another').budgetLines.length,4);validateState(next);
});
test('calendar and annual subscription totals respect price changes, end dates and installments',()=>{
 const s=emptyState();s.obligations=[{id:'s',name:'Fictional subscription',type:'subscription',dueDate:'2026-01-31',amountCents:1000,recurrence:'monthly',fundedCents:0,status:'unpaid',cashReflected:false,autopay:false,confirmed:true,serviceEndDate:'2026-03-31',amountChanges:[{effectiveDate:'2026-02-01',amountCents:2000}]}];
 assert.equal(billCalendar(s,'2026-02')[0].dueDate,'2026-02-28');assert.equal(billCalendar(s,'2026-02')[0].amountCents,2000);
 const cost=scheduledYearCost(s,'2026-01-01','subscription');assert.equal(cost.count,3);assert.equal(cost.total,5000);
 s.obligations=[{...s.obligations[0],type:'bnpl',installmentsRemaining:2,serviceEndDate:undefined}];assert.equal(scheduledYearCost(s,'2026-01-01','bnpl').count,2);
});
test('goal estimate exposes deadline and impossible zero contribution',()=>{
 const g={id:'g',name:'Fictional reserve',kind:'emergency' as const,targetCents:100000,savedCents:40000,monthlyCents:10000,targetDate:'2026-12-15'};
 const x=savingsOutlook(g,'2026-10-15');assert.equal(x.remaining,60000);assert.equal(x.requiredMonthly,20000);assert.equal(x.monthsAtPlan,6);assert.equal(savingsOutlook({...g,monthlyCents:0},'2026-10-15').monthsAtPlan,null);
});
test('payoff scenario keeps unknown APR unknown and detects insufficient payment',()=>{
 const d:Debt={id:'d',name:'Fictional loan',owner:'Example',kind:'loan',status:'unknown',balanceCents:120000,balanceDate:'2026-10-01',aprPercent:0,minimumCents:10000,creditLimitCents:null};
 assert.deepEqual(payoffEstimate(d,10000),{months:12,interest:0,total:120000,paidOff:true});assert.throws(()=>payoffEstimate({...d,aprPercent:null},10000));assert.equal(payoffEstimate({...d,aprPercent:24},1000).paidOff,false);
});

test('estimated payroll improves forecast without becoming confirmed income or available cash',()=>{
 const s=emptyState();s.categories=[{id:'food',name:'Food',group:'needs',rollover:false}];s.budgetLines=[{id:'b',month:'2026-10',categoryId:'food',plannedCents:20000,rolloverCents:0,sourceNote:'Recent spending allowance'}];
 s.paychecks=[{id:'draft',date:'2026-10-08',netCents:150000,confirmed:false,received:false,givingWithheldCents:0,allocations:[{categoryId:'food',amountCents:20000}],sourceNote:'Estimated from observed payroll'}];
 const snap=buildSnapshot(validateState(s),'2026-10','2026-10-01');assert.equal(snap.forecast[0].incomeCents,0);assert.equal(snap.forecast[0].estimatedIncomeCents,150000);assert.equal(snap.forecast[0].netCents,-20000);assert.equal(snap.forecast[0].projectedNetCents,130000);assert.equal(snap.nextPayday,null);assert.equal(snap.availableCents,null);assert.equal(snap.safeToPay,false);
 s.paychecks[0].confirmed=true;const confirmed=buildSnapshot(s,'2026-10','2026-10-01');assert.equal(confirmed.forecast[0].incomeCents,150000);assert.equal(confirmed.forecast[0].estimatedIncomeCents,0);assert.equal(confirmed.forecast[0].projectedNetCents,130000);
});

test('saved rules never replace a category chosen on a manual entry',()=>{
 const base={accountId:'a',date:'2026-10-02',currency:'USD' as const,status:'posted' as const,cashReflected:true};
 const transactions=[
  {...base,id:'m1',description:'Fictional Grocer',amountCents:-1000,kind:'expense' as const,source:'manual' as const,categoryId:'household'},
  {...base,id:'m2',description:'Fictional Grocer',amountCents:-1100,kind:'expense' as const,source:'manual' as const},
  {...base,id:'i1',description:'FICTIONAL GROCER 123',amountCents:-1200,kind:'expense' as const,source:'csv' as const,categoryId:'other'},
  {...base,id:'i2',description:'Fictional Grocer',amountCents:-1300,kind:'expense' as const,source:'csv' as const,classificationReviewed:true,categoryId:'other'}];
 const result=applySavedRules(transactions,[{id:'r',contains:'grocer',categoryId:'groceries'}]);
 assert.equal(result.changed,2);
 assert.deepEqual(result.transactions.map(t=>t.categoryId),['household','groceries','groceries','other']);
 assert.equal(result.transactions[0],transactions[0]);
 assert.equal(result.transactions[2].classificationReviewed,false);
});

test('an account type the user confirmed is not blocked by an old provider notice',()=>{
 const s=emptyState();s.settings={...s.settings,accountsComplete:true};
 s.accounts=[{id:'a',name:'Fictional checking',type:'checking',currency:'USD',balanceCents:50000,balanceDate:'2026-10-01',complete:true,providerId:'fake',typeConfirmed:true,error:'Confirm this account type before including it in available cash.'}];
 assert.ok(!buildSnapshot(s,'2026-10','2026-10-01').missingEvidence.includes('Confirm account types before calculating cash'));
 s.accounts[0]={...s.accounts[0],typeConfirmed:undefined};
 assert.ok(buildSnapshot(s,'2026-10','2026-10-01').missingEvidence.includes('Confirm account types before calculating cash'));
});
