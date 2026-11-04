import assert from 'node:assert/strict';
import test from 'node:test';
import {addCalendarMonths, buildSnapshot, compareScenario, occurrencesBetween} from '../src/shared/calculations.js';
import {emptyState, type Account, type BudgetState, type Obligation, type Transaction} from '../src/shared/domain.js';

const account = (overrides:Partial<Account> = {}):Account => ({id:'checking',name:'Fictional Checking',type:'checking',balanceCents:100_000,balanceDate:'2026-10-05',balanceBasis:'posted',currency:'USD',complete:true,coverageStart:'2026-09-01',coverageEnd:'2026-10-31',...overrides});
const obligation = (overrides:Partial<Obligation> = {}):Obligation => ({id:'rent',name:'Fictional Rent',type:'bill',amountCents:20_000,dueDate:'2026-10-10',recurrence:'monthly',autopay:false,fundedCents:0,status:'unpaid',cashReflected:false,confirmed:true,...overrides});
const state = ():BudgetState => {
  const s = emptyState();
  s.accounts=[account()];
  s.categories=[{id:'housing',name:'Housing',group:'needs',rollover:false}];
  s.budgetLines=[{id:'line',month:'2026-10',categoryId:'housing',plannedCents:20_000,rolloverCents:0}];
  s.paychecks=[{id:'pay',date:'2026-10-15',netCents:50_000,confirmed:true,received:false,givingWithheldCents:0,allocations:[]}];
  s.obligations=[obligation({categoryId:'housing'})];
  s.settings={...s.settings,incomeComplete:true,billsComplete:true,accountsComplete:true,cashBufferCents:10_000,essentialsAllowanceCents:5_000};
  return s;
};
const tx = (overrides:Partial<Transaction>={}):Transaction => ({id:'tx',accountId:'checking',date:'2026-10-05',description:'Fictional',amountCents:-2_000,currency:'USD',kind:'expense',status:'posted',source:'manual',cashReflected:true,...overrides});

test('safe cash reserves obligations, a cash buffer, and essentials without double counting budget lines', () => {
  const s=state();
  const snap=buildSnapshot(s,'2026-10','2026-10-05');
  assert.equal(snap.cashCents,100_000);
  assert.equal(snap.reservedCents,35_000);
  assert.equal(snap.availableCents,65_000);
  assert.equal(snap.safeToPay,true);
  assert.equal(snap.forecast[0].netCents,30_000);
});

test('forecast counts the larger of each category plan and bills for that category', () => {
  const s=state();
  s.categories.push({id:'utilities',name:'Utilities',group:'needs',rollover:false});
  s.budgetLines[0].plannedCents=30_000;
  s.budgetLines.push({id:'utilities-line',month:'2026-10',categoryId:'utilities',plannedCents:0,rolloverCents:0});
  s.obligations.push(obligation({id:'power',name:'Fictional Power',amountCents:10_000,categoryId:'utilities'}));
  assert.equal(buildSnapshot(s,'2026-10','2026-10-05').forecast[0].netCents,10_000);
});

test('unknown and stale inputs never assert funded cash', () => {
  for (const mutate of [
    (s:BudgetState)=>{s.accounts[0].balanceCents=null;},
    (s:BudgetState)=>{s.accounts[0].balanceDate='2026-09-01';},
    (s:BudgetState)=>{s.accounts[0].coverageEnd='2026-10-04';},
    (s:BudgetState)=>{s.budgetLines[0].plannedCents=null;},
    (s:BudgetState)=>{s.obligations[0].amountCents=null;},
    (s:BudgetState)=>{s.settings.incomeComplete=false;},
  ]) {
    const s=state(); mutate(s);
    const snap=buildSnapshot(s,'2026-10','2026-10-05');
    assert.equal(snap.safeToPay,false);
    assert.equal(snap.availableCents,null);
    assert.ok(snap.missingEvidence.length>0);
  }
});

test('available balance includes pending hold, posted balance reserves it once', () => {
  const s=state();
  s.obligations=[];
  s.transactions=[tx({id:'pending',status:'pending',amountCents:-8_000,cashReflected:false,linkedObligationId:undefined})];
  assert.equal(buildSnapshot(s,'2026-10','2026-10-05').reservedCents,23_000);
  assert.equal(buildSnapshot(s,'2026-10','2026-10-05').cashOutCents,0);
  s.accounts[0].balanceBasis='available';
  assert.equal(buildSnapshot(s,'2026-10','2026-10-05').reservedCents,15_000);
  s.transactions.push(tx({id:'posted',pendingId:'pending',status:'posted',amountCents:-8_000,cashReflected:true}));
  s.accounts[0].balanceBasis='posted';
  assert.equal(buildSnapshot(s,'2026-10','2026-10-05').reservedCents,15_000);
});

test('linked obligation and unreflected payment reserve once, reported payment status remains distinct', () => {
  const s=state();
  s.obligations[0]={...s.obligations[0],status:'reported',paymentTransactionId:'payment'};
  s.transactions=[tx({id:'payment',kind:'card-payment',linkedObligationId:'rent',status:'reported',amountCents:-20_000,cashReflected:false})];
  const snap=buildSnapshot(s,'2026-10','2026-10-05');
  assert.equal(snap.reservedCents,35_000);
  assert.equal(snap.spendingCents,0);
  assert.equal(snap.upcomingObligations[0].status,'reported');
});

test('accounting spending excludes transfers and repayments, nets refunds and counts withheld giving once', () => {
  const s=state();
  s.transactions=[
    tx({id:'purchase',amountCents:-8_000,categoryId:'housing'}),
    tx({id:'refund',kind:'refund',amountCents:2_000,categoryId:'housing'}),
    tx({id:'card',kind:'card-payment',amountCents:-8_000}),
    tx({id:'bnpl',kind:'bnpl-payment',amountCents:-3_000}),
    tx({id:'loan',kind:'loan-payment',amountCents:-5_000}),
    tx({id:'transfer',kind:'transfer',amountCents:-4_000}),
    tx({id:'wage',kind:'income',amountCents:40_000,givingWithheldCents:4_000}),
  ];
  s.paychecks[0]={...s.paychecks[0],date:'2026-10-05',received:true,netCents:40_000,receiptTransactionId:'wage',givingWithheldCents:4_000};
  const snap=buildSnapshot(s,'2026-10','2026-10-05');
  assert.equal(snap.spendingCents,6_000);
  assert.equal(snap.categories[0].actualCents,6_000);
  assert.equal(snap.incomeCents,40_000);
  assert.equal(snap.givingCents,4_000);
  assert.equal(snap.debtPaymentsCents,16_000);
  assert.equal(snap.cashOutCents,24_000);
});

test('month-end, leap-year and annual recurrence keep their original anchor', () => {
  const jan=obligation({dueDate:'2027-01-31'});
  assert.deepEqual(occurrencesBetween(jan,'2027-02-01','2027-04-30').map(x=>x.dueDate),['2027-02-28','2027-03-31','2027-04-30']);
  const leap=obligation({dueDate:'2024-02-29',recurrence:'annual'});
  assert.deepEqual(occurrencesBetween(leap,'2025-01-01','2028-12-31').map(x=>x.dueDate),['2025-02-28','2026-02-28','2027-02-28','2028-02-29']);
  assert.equal(addCalendarMonths('2026-01-31',1),'2026-02-28');
});

test('future amount changes, exceptions, installments, and cancellation bound recurrence', () => {
  const o=obligation({dueDate:'2026-10-31',installmentsRemaining:4,amountChanges:[{effectiveDate:'2026-12-01',amountCents:25_000}],exceptions:[{date:'2026-11-30',skip:true},{date:'2027-01-31',amountCents:10_000}],cancellationDate:'2027-01-31'});
  assert.deepEqual(occurrencesBetween(o,'2026-10-01','2027-12-31').map(x=>[x.dueDate,x.amountCents]),[['2026-10-31',20_000],['2026-12-31',25_000],['2027-01-31',10_000]]);
});

test('three confirmed paydays are counted and weekly recurrence crosses a month', () => {
  const s=state();
  s.paychecks=[5,15,25].map((day,i)=>({id:`pay${i}`,date:`2026-10-${day}`,netCents:10_000,confirmed:true,received:false,givingWithheldCents:0,allocations:[]}));
  s.obligations=[obligation({dueDate:'2026-10-29',recurrence:'weekly',amountCents:1_000})];
  const snap=buildSnapshot(s,'2026-10','2026-10-05');
  assert.equal(snap.nextPayday,'2026-10-15');
  assert.equal(snap.forecast[0].incomeCents,30_000);
  assert.deepEqual(occurrencesBetween(s.obligations[0],'2026-10-29','2026-11-13').map(o=>o.dueDate),['2026-10-29','2026-11-05','2026-11-12']);
});

test('savings transfers are progress, not spending or duplicate cash', () => {
  const s=state();
  s.accounts.push(account({id:'savings',name:'Fictional Savings',type:'savings',balanceCents:30_000,earmarkedCents:20_000}));
  s.transactions=[tx({id:'out',kind:'transfer',amountCents:-5_000,transferPairId:'in'}),tx({id:'in',accountId:'savings',kind:'transfer',amountCents:5_000,transferPairId:'out'})];
  const snap=buildSnapshot(s,'2026-10','2026-10-05');
  assert.equal(snap.cashCents,110_000);
  assert.equal(snap.spendingCents,0);
  assert.equal(snap.savingsCents,5_000);
});

test('autopay requires cash in its named funding account', () => {
  const s=state();
  s.accounts[0].balanceCents=10_000;
  s.accounts.push(account({id:'savings',name:'Fictional Savings',type:'savings',balanceCents:100_000}));
  s.obligations[0].autopay=true;
  s.obligations[0].accountId='checking';
  const snap=buildSnapshot(s,'2026-10','2026-10-05');
  assert.equal(snap.cashCents,110_000);
  assert.equal(snap.availableCents,null);
  assert.equal(snap.safeToPay,false);
  assert.match(snap.missingEvidence.join(' '),/insufficient cash for autopay/);
  s.obligations[0].accountId=undefined;
  assert.match(buildSnapshot(s,'2026-10','2026-10-05').missingEvidence.join(' '),/funding account missing/);
});

test('incomplete prior history cannot fund rollover', () => {
  const s=state();
  s.categories[0].rollover=true;
  s.budgetLines[0].rolloverCents=5_000;
  s.accounts[0].coverageStart='2026-10-01';
  const snap=buildSnapshot(s,'2026-10','2026-10-05');
  assert.equal(snap.categories[0].rolloverCents,0);
  assert.equal(snap.safeToPay,false);
  assert.match(snap.missingEvidence.join(' '),/rollover/);
});

test('old unpaid obligation stays visible and reserved', () => {
  const s=state();
  s.obligations=[obligation({dueDate:'2026-08-10',recurrence:'once',status:'unpaid'})];
  const snap=buildSnapshot(s,'2026-10','2026-10-05');
  assert.equal(snap.upcomingObligations[0].dueDate,'2026-08-10');
  assert.equal(snap.reservedCents,35_000);
});

test('forecast marks unknown paychecks and plans incomplete; debt utilization and scenarios remain pure', () => {
  const s=state();
  s.debts=[{id:'credit',name:'Fictional Card',owner:'Fictional',balanceCents:2_500,balanceDate:'2026-10-05',aprPercent:20,minimumCents:100,creditLimitCents:10_000,kind:'credit',status:'open'}];
  const result=compareScenario(s,'2026-10','2026-10-05',{obligationChanges:{rent:30_000},plannedChanges:{housing:30_000}});
  assert.equal(result.baseline.availableCents,65_000);
  assert.equal(result.scenario.availableCents,55_000);
  assert.equal(result.deltaAvailableCents,-10_000);
  assert.equal(result.scenario.utilizationPercent,25);
  assert.equal(result.scenario.forecast[1].incomplete,true);
  assert.equal(s.obligations[0].amountCents,20_000);
  assert.equal(s.budgetLines[0].plannedCents,20_000);
});

test('fractional cents are rejected', () => {
  const s=state(); s.accounts[0].balanceCents=100.5;
  assert.throws(()=>buildSnapshot(s,'2026-10','2026-10-05'),RangeError);
});

test('unresolved pending match blocks available cash and does not double posted spending',()=>{const s=state();s.transactions=[tx({id:'pending',status:'pending',cashReflected:false}),tx({id:'posted',pendingId:'review-required'})];const snap=buildSnapshot(s,'2026-10','2026-10-05');assert.equal(snap.spendingCents,2000);assert.equal(snap.availableCents,null);assert.ok(snap.missingEvidence.some(x=>x.includes('match needs review')));});

test('missing essentials and cash buffer are not assumed to be zero',()=>{const s=state();delete s.settings.essentialsAllowanceCents;s.settings.cashBufferCents=null;const snap=buildSnapshot(s,'2026-10','2026-10-05');assert.equal(snap.availableCents,null);assert.ok(snap.missingEvidence.includes('Essentials allowance not confirmed'));});

test('pending income does not count as received income',()=>{const s=state();s.transactions=[tx({kind:'income',amountCents:50000,status:'pending'})];assert.equal(buildSnapshot(s,'2026-10','2026-10-05').incomeCents,0);});

test('authorized-user card is tracked but not household debt liability',()=>{const s=state();s.debts=[{id:'au',name:'Fictional AU card',owner:'Other owner',liability:'authorized-user',balanceCents:100000,balanceDate:'2026-10-05',aprPercent:20,minimumCents:1000,creditLimitCents:200000,kind:'credit',status:'Current'}];assert.equal(buildSnapshot(s,'2026-10','2026-10-05').debtTotalCents,null);});

test('scenario plan changes apply only to the scenario month', () => {
  const s = emptyState();
  s.categories = [{id:'housing',name:'Housing',group:'needs'} as any];
  s.budgetLines = [{id:'oct',month:'2026-10',categoryId:'housing',plannedCents:20_000,rolloverCents:0},{id:'nov',month:'2026-11',categoryId:'housing',plannedCents:20_000,rolloverCents:0}];
  const result = compareScenario(s,'2026-10','2026-10-05',{plannedChanges:{housing:30_000}});
  assert.equal(s.budgetLines[1].plannedCents,20_000);
  const oct = result.scenario.categories.find(c=>c.categoryId==='housing');
  assert.equal(oct?.plannedCents,30_000);
  assert.doesNotThrow(()=>compareScenario(s,'2026-10','2026-10-05',{plannedChanges:{}, obligationChanges:{}}));
});
