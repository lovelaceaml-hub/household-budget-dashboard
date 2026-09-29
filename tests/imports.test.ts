import assert from 'node:assert/strict';
import test from 'node:test';
import {emptyState, type Transaction} from '../src/shared/domain.js';
import {applySplits, classifyTransaction, commitCsv, markRefund, markTransfer, parseCents, parseCsv, parseDate, previewCsv, reconcilePending, resolveCsvReview} from '../src/shared/imports.js';

const options = {accountId: 'checking-fictional', sourceId: 'fictional-credit-union', mapping: {date: 'Date', description: 'Memo', amount: 'Amount', providerId: 'ID', status: 'Status', currency: 'Currency'}};

test('quoted CSV, BOM, embedded newline and exact cents', () => {
  const csv = '\uFEFFDate,Memo,Amount,ID,Status,Currency\r\n2026-10-01,"Market, "+"ignored",-1.00,p1,posted,USD';
  assert.throws(() => parseCsv(csv), /Malformed quote|Text after quote/);
  const valid = '\uFEFFDate,Memo,Amount,ID,Status,Currency\r\n2026-10-01,"Market, ""West""\r\nbranch",-12.34,p1,posted,USD\r\n';
  const parsed = parseCsv(valid);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[1].line, 2);
  assert.equal(parsed[1].cells[1], 'Market, "West"\nbranch');
  const preview = previewCsv(valid, options);
  assert.equal(preview.rows[0].transaction?.amountCents, -1234);
  assert.equal(preview.rows[0].disposition, 'ready');
  assert.equal(parseCents('(1,234.50)'), -123450);
  assert.throws(() => parseCents('12.345'), /Invalid money/);
  assert.throws(() => parseDate('2026-02-29'), /Invalid date/);
  assert.equal(parseDate('2/28/2026', 'us'), '2026-02-28');
});

test('repeat import is idempotent but distinct identical occurrences survive', () => {
  const csv = 'Date,Memo,Amount,ID,Status,Currency\n2026-10-02,Coffee,-4.50,,posted,USD\n2026-10-02,Coffee,-4.50,,posted,USD\n';
  const preview = previewCsv(csv, options);
  assert.equal(preview.rows.length, 2);
  assert.deepEqual(preview.rows.map(row => row.occurrence), [1, 2]);
  assert.notEqual(preview.rows[0].sourceKey, preview.rows[1].sourceKey);
  const first = commitCsv(emptyState(), preview);
  assert.equal(first.inserted, 2);
  assert.equal(first.state.transactions.length, 2);
  const repeated = previewCsv(csv, options, first.state.transactions);
  assert.equal(repeated.batchId, preview.batchId);
  assert.deepEqual(repeated.rows.map(row => row.disposition), ['duplicate', 'duplicate']);
  const second = commitCsv(first.state, preview);
  assert.equal(second.inserted, 0);
  assert.equal(second.state.transactions.length, 2);
});

test('pending to posted uses provider ID and keeps explicit lineage', () => {
  const pendingCsv = 'Date,Memo,Amount,ID,Status,Currency\n2026-10-03,Grocer,-32.10,provider-1,pending,USD\n';
  const postedCsv = 'Date,Memo,Amount,ID,Status,Currency\n2026-10-04,Grocer final,-32.10,provider-1,posted,USD\n';
  const pending = commitCsv(emptyState(), previewCsv(pendingCsv, options)).state;
  const prior = pending.transactions[0];
  const preview = previewCsv(postedCsv, options, pending.transactions);
  assert.equal(preview.rows[0].disposition, 'ready');
  assert.equal(preview.rows[0].replacesId, prior.id);
  const result = commitCsv(pending, preview);
  assert.equal(result.updated, 1);
  assert.equal(result.state.transactions.length, 1);
  assert.equal(result.state.transactions[0].status, 'posted');
  assert.equal(result.state.transactions[0].id, prior.id);
  assert.equal(result.state.transactions[0].originalEvidence?.[0].status, 'pending');
  assert.equal(previewCsv(postedCsv, options, result.state.transactions).rows[0].disposition, 'duplicate');
  assert.equal(previewCsv(pendingCsv, options, result.state.transactions).rows[0].disposition, 'duplicate');
  for(const csv of [pendingCsv+postedCsv.split('\n').slice(1).join('\n'),postedCsv+pendingCsv.split('\n').slice(1).join('\n')]) { const overlap=previewCsv(csv,options,result.state.transactions); assert.ok(overlap.rows.every(r=>r.disposition==='review'||r.disposition==='duplicate'));let reviewed=overlap;for(const row of overlap.rows.filter(r=>r.disposition==='review'))reviewed=resolveCsvReview(reviewed,row.sourceKey!,{action:'skip'},result.state.transactions);const replayed=commitCsv(result.state,reviewed).state;assert.deepEqual(replayed.transactions,result.state.transactions);assert.equal(replayed.transactions[0].status,'posted'); }
});

test('missing ID pending matches and cross-source duplicates require review', () => {
  const prior: Transaction = {id: 'manual-1', accountId: options.accountId, date: '2026-10-03', description: 'Grocer', amountCents: -3210, currency: 'USD', kind: 'expense', status: 'pending', source: 'manual', cashReflected: true};
  const csv = 'Date,Memo,Amount,ID,Status,Currency\n2026-10-05,Grocer,-32.10,,posted,USD\n';
  const preview = previewCsv(csv, options, [prior]);
  assert.equal(preview.rows[0].disposition, 'review');
  assert.throws(() => commitCsv({...emptyState(), transactions: [prior]}, preview), /requires review/);
  const priorPosted = {...prior, status: 'posted' as const};
  const exact = previewCsv('Date,Memo,Amount,ID,Status,Currency\n2026-10-03,Grocer,-32.10,,posted,USD\n', options, [priorPosted]);
  assert.equal(exact.rows[0].disposition, 'review');
  const resolved = resolveCsvReview(preview, preview.rows[0].sourceKey!, {action: 'replace-pending', pendingId: prior.id}, [prior]);
  const committed = commitCsv({...emptyState(), transactions: [prior]}, resolved);
  assert.equal(committed.updated, 1);
  assert.equal(committed.state.transactions[0].id, prior.id);
});

test('overlapping batches flag identical legitimate rows for explicit resolution', () => {
  const firstCsv = 'Date,Memo,Amount,ID,Status,Currency\n2026-10-02,Coffee,-4.50,,posted,USD\n';
  const secondCsv = 'Date,Memo,Amount,ID,Status,Currency\n2026-10-02,Coffee,-4.50,,posted,USD\n2026-10-03,Bus,-2.50,,posted,USD\n';
  const first = commitCsv(emptyState(), previewCsv(firstCsv, options)).state;
  const second = previewCsv(secondCsv, options, first.transactions);
  assert.equal(second.rows[0].disposition, 'review');
  const approved = resolveCsvReview(second, second.rows[0].sourceKey!, {action: 'import'}, first.transactions);
  const committed = commitCsv(first, approved);
  assert.equal(committed.inserted, 2);
  assert.equal(committed.state.transactions.length, 3);
  const repeated = previewCsv(secondCsv, options, committed.state.transactions);
  assert.deepEqual(repeated.rows.map(row => row.disposition), ['duplicate', 'duplicate']);
});

test('partial row failures are visible while good rows can be selected', () => {
  const csv = 'Date,Memo,Amount,ID,Status,Currency\n2026-10-02,Book,-14.00,,posted,USD\n2026-02-29,Invalid,-9.00,,posted,USD\n2026-10-03,Foreign,-6.00,,posted,CAD\n2026-10-04,Bus,-3.00,,posted,USD\n';
  const preview = previewCsv(csv, options);
  assert.deepEqual(preview.rows.map(row => row.disposition), ['ready', 'error', 'error', 'ready']);
  assert.match(preview.rows[2].reason ?? '', /Unsupported currency/);
  assert.throws(() => commitCsv(emptyState(), preview), /requires review/);
  const selected = [preview.rows[0].sourceKey!, preview.rows[3].sourceKey!];
  const result = commitCsv(emptyState(), preview, selected);
  assert.equal(result.inserted, 2);
  assert.equal(result.state.transactions.length, 2);
});

test('debit and credit mapping, rules, refunds, splits and reconciliation', () => {
  const mapped = {accountId: options.accountId, sourceId: options.sourceId, mapping: {date: 'Date', description: 'Memo', debit: 'Debit', credit: 'Credit'}, rules: [{id: 'rule-1', contains: 'gift', categoryId: 'giving', kind: 'giving' as const}]};
  const csv = 'Date,Memo,Debit,Credit\n2026-10-10,Gift fund,25.00,\n2026-10-11,Salary,,250.50\n';
  const preview = previewCsv(csv, mapped);
  assert.deepEqual(preview.rows.map(row => row.transaction?.amountCents), [-2500, 25050]);
  assert.equal(preview.rows[0].transaction?.kind, 'giving');
  assert.equal(preview.rows[0].transaction?.categoryId, 'giving');
  assert.equal(classifyTransaction('store', 200).kind, 'income');
  const purchase = preview.rows[0].transaction!;
  const split = applySplits(purchase, [{categoryId: 'a', amountCents: -1000}, {categoryId: 'b', amountCents: -1500}]);
  assert.equal(split.splits?.length, 2);
  assert.throws(() => applySplits(purchase, [{categoryId: 'a', amountCents: -1000}]), /must equal/);
  assert.equal(markTransfer(purchase, 'pair-1').kind, 'transfer');
  assert.equal(markRefund({...purchase, amountCents: 2500}, 'a').kind, 'refund');
  const pending = {...purchase, id: 'pending-1', status: 'pending' as const};
  const posted = {...purchase, id: 'posted-1', status: 'posted' as const};
  const reconciled = reconcilePending([pending, posted], pending.id, posted.id);
  assert.equal(reconciled.length, 2);
  assert.equal(reconciled.find(t=>t.id===posted.id)!.pendingId, pending.id);
});

test('a merchant expense rule treats its positive return as a refund',()=>{
 assert.deepEqual(classifyTransaction('Fictional Shop refund',800,[{id:'r',contains:'Fictional Shop',categoryId:'shopping',kind:'expense'}]),{kind:'refund',categoryId:'shopping'});
});
