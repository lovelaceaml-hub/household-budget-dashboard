import assert from 'node:assert/strict';
import { test } from 'node:test';
import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { emptyState, type Snapshot } from '../src/shared/domain.js';
import { createWorkbook } from '../src/server/excel.js';
import { buildSnapshot } from '../src/shared/calculations.js';

function fixture(): Snapshot {
  const state = emptyState();
  state.categories = [{ id: 'groceries', name: 'Groceries', group: 'needs', rollover: true }, { id: 'housing', name: 'Housing', group: 'needs', rollover: false }];
  state.accounts = [{ id: 'checking', name: 'Imaginary checking', type: 'checking', balanceCents: 127345, balanceDate: '2026-10-02', currency: 'USD', coverageStart: '2026-10-01', coverageEnd: '2026-10-02', complete: false }];
  state.transactions = [{ id: 'txn1', accountId: 'checking', date: '2026-10-02', description: '=SUM(1,1)', amountCents: -1549, currency: 'USD', kind: 'expense', status: 'posted', categoryId: 'groceries', source: 'manual', cashReflected: true }];
  state.paychecks = [{ id: 'pay1', date: '2026-10-09', netCents: 200000, confirmed: true, received: false, givingWithheldCents: 0, allocations: [{ categoryId: 'groceries', amountCents: 10000 }] }];
  state.obligations = [{ id: 'bill1', name: 'Fictional bill', type: 'bill', amountCents: null, dueDate: '2026-10-12', recurrence: 'monthly', autopay: false, fundedCents: 0, status: 'unpaid', cashReflected: false, confirmed: false }];
  state.debts = [{ id: 'debt1', name: 'Fictional card', owner: 'Example', balanceCents: null, balanceDate: null, aprPercent: null, minimumCents: null, creditLimitCents: null, kind: 'credit', status: 'unknown' }];
  state.savingsGoals = [{ id: 'goal1', name: 'Emergency', kind: 'emergency', targetCents: 500000, savedCents: 125000, monthlyCents: 5000 }];
  return { plannedCents:null, remainingCents:null, asOf: '2026-10-03', month: '2026-10', state, categories: [{ categoryId: 'groceries', name: 'Groceries', plannedCents: 20000, actualCents: 1549, rolloverCents: 1000, remainingCents: 19451 }, { categoryId: 'housing', name: 'Housing', plannedCents: null, actualCents: 0, rolloverCents: 0, remainingCents: null }], cashCents: 127345, reservedCents: 10000, availableCents: 117345, safeToPay: false, missingEvidence: ['Fictional bill amount is missing'], nextPayday: '2026-10-09', upcomingObligations: state.obligations, incomeCents: 0, spendingCents: 1549, debtPaymentsCents: 2500, cashOutCents: 4049, givingCents: 0, savingsCents: 0, forecast: [{ month: '2026-10', estimatedIncomeCents:0, projectedNetCents:180000, incomeCents: 200000, obligationsCents: 0, plannedCents: 20000, netCents: 180000, incomplete: true }], debtTotalCents: null, utilizationPercent: null, provisional: true };
}

test('exports one coherent dated snapshot with cached formulas and a chart', async () => {
  const snapshot = fixture();
  const before = JSON.stringify(snapshot);
  const output = await createWorkbook(snapshot);
  assert.equal(JSON.stringify(snapshot), before);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(output as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  assert.deepEqual(workbook.worksheets.map(sheet => sheet.name), ['Overview', 'Monthly Budget', 'Transactions', 'Paychecks', 'Bills', 'Subscriptions', 'BNPL', 'Debt and Credit', 'Savings Goals', 'Assumptions']);
  assert.match(String(workbook.getWorksheet('Overview')!.getCell('A2').value), /2026-10-03.*PROVISIONAL/);
  assert.equal(workbook.getWorksheet('Overview')!.getCell('B6').value, 1173.45);
  assert.equal(workbook.getWorksheet('Overview')!.getCell('B13').value, 25);
  assert.equal(workbook.getWorksheet('Overview')!.getCell('B14').value, 40.49);
  assert.equal(workbook.getWorksheet('Overview')!.getCell('B17').value, 'Unknown');
  assert.deepEqual(workbook.getWorksheet('Monthly Budget')!.getCell('F6').value, { formula: 'C6-D6+E6', result: 194.51 });
  assert.equal(workbook.getWorksheet('Monthly Budget')!.getCell('C7').value, 'Unknown');
  assert.equal(String(workbook.getWorksheet('Monthly Budget')!.getCell('F7').value).trim(), 'Unknown');
  assert.equal(workbook.getWorksheet('Bills')!.getCell('C6').value, 'Unknown');
  assert.equal(workbook.getWorksheet('Debt and Credit')!.getCell('D6').value, 'Unknown');
  assert.equal(workbook.getWorksheet('Assumptions')!.getCell('C10').value, '2026-10-03');
  assert.deepEqual(workbook.getWorksheet('Assumptions')!.getCell('B10').value, { formula: 'B9+B7-B8', result: 1173.45 });
  assert.equal(workbook.getWorksheet('Transactions')!.getCell('C6').value, "'=SUM(1,1)");
  assert.equal(workbook.getWorksheet('Transactions')!.getCell('J6').value, '2026-10-01');
  assert.ok(workbook.getWorksheet('Overview')!.views[0]?.state === 'frozen');
  assert.ok(workbook.getWorksheet('Transactions')!.autoFilter);
  assert.ok(workbook.getWorksheet('Overview')!.pageSetup.printArea);
  const zip = await JSZip.loadAsync(output);
  assert.ok(zip.file('xl/charts/chart1.xml'));
  assert.ok(zip.file('xl/drawings/drawing1.xml'));
  assert.match(await zip.file('xl/charts/chart1.xml')!.async('string'), /1800/);
});

test('review: workbook overall budget and dated payment rows match the frozen snapshot',async()=>{const {approvedFixture}=await import('../src/ui/fixture.js');const {buildSnapshot}=await import('../src/shared/calculations.js');const s=approvedFixture();s.obligations[0].occurrencePayments=[{date:'2026-10-10',status:'reported',cashReflected:false,fundedCents:2500}];const snapshot=buildSnapshot(s,'2026-10','2026-10-06');const output=await createWorkbook(snapshot);const book=new ExcelJS.Workbook();await book.xlsx.load(output as unknown as Parameters<typeof book.xlsx.load>[0]);const budget=book.getWorksheet('Monthly Budget')!;const cents=(cell:string)=>{const v=budget.getCell(cell).value;return typeof v==='number'?Math.round(v*100):0;};assert.deepEqual(budget.getCell('C11').value,{formula:'SUM(C6:C10)+SUM(E6:E10)',result:snapshot.plannedCents!/100});assert.equal([6,7,8,9,10].reduce((n,r)=>n+cents(`C${r}`)+cents(`E${r}`),0),snapshot.plannedCents);assert.equal(budget.getCell('D11').value,snapshot.spendingCents/100);assert.deepEqual(budget.getCell('F11').value,{formula:'C11-D11',result:snapshot.remainingCents!/100});const bills=book.getWorksheet('Bills')!;assert.equal(bills.getCell('F6').value,'reported');assert.equal(bills.getCell('D6').value,25);assert.equal(s.obligations[0].status,'unpaid');});

test('workbook totals are live formulas that pull from the data tabs', async () => {
  const snapshot = fixture();
  snapshot.state.debts = [
    { id: 'd1', name: 'Fictional card A', owner: 'Example', balanceCents: 30000, balanceDate: '2026-10-01', aprPercent: 20, minimumCents: 2500, creditLimitCents: 100000, kind: 'credit', status: 'current' },
    { id: 'd2', name: 'Fictional card B', owner: 'Example', balanceCents: 10000, balanceDate: '2026-10-01', aprPercent: 20, minimumCents: 2500, creditLimitCents: 100000, kind: 'credit', status: 'current', liability: 'authorized-user' } as any
  ];
  const computed = buildSnapshot(snapshot.state, '2026-10', '2026-10-03');
  assert.equal(computed.debtTotalCents, 30000);
  assert.equal(computed.utilizationPercent, 20);
  Object.assign(snapshot, { debtTotalCents: computed.debtTotalCents, utilizationPercent: computed.utilizationPercent, plannedCents: 21000, remainingCents: 21000 - snapshot.spendingCents! });
  snapshot.categories = snapshot.categories.slice(0, 1);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load((await createWorkbook(snapshot)) as unknown as Parameters<typeof workbook.xlsx.load>[0]);
  const overview = workbook.getWorksheet('Overview')!;
  assert.equal(overview.getCell('A17').value, 'Total debt');
  assert.deepEqual(overview.getCell('B17').value, { formula: `SUMIFS('Debt and Credit'!D6:D7,'Debt and Credit'!N6:N7,"<>Authorized user (not household debt)")`, result: 300 });
  assert.deepEqual(overview.getCell('B18').value, { formula: `SUMIFS('Debt and Credit'!D6:D7,'Debt and Credit'!C6:C7,"credit")/SUMIFS('Debt and Credit'!H6:H7,'Debt and Credit'!C6:C7,"credit")`, result: 0.2 });
  const budget = workbook.getWorksheet('Monthly Budget')!;
  assert.equal(budget.getCell('A7').value, 'Overall monthly plan');
  assert.deepEqual(budget.getCell('C7').value, { formula: 'SUM(C6:C6)+SUM(E6:E6)', result: 210 });
  assert.deepEqual(budget.getCell('F7').value, { formula: 'C7-D7', result: (21000 - snapshot.spendingCents!) / 100 });
  assert.deepEqual(workbook.getWorksheet('Assumptions')!.getCell('B9').value, { formula: 'Overview!B6', result: 1173.45 });
});
