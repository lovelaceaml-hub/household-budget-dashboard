import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyState, type BudgetState } from '../src/shared/domain.js';
import { createSyncService, type SyncDependencies, type SyncMeta } from '../src/server/simplefin.js';

const access = 'https://user:pass@bridge.simplefin.org/simplefin';
const day = '2026-10-10T12:00:00.000Z';
function fixture(id = 'one', amount = '-12.34') {
  return { id, name: 'Fictional Checking', conn_id: 'fictional-connection', currency: 'USD', balance: '100.00',
    'balance-date': 1_780_000_000, transactions: [{ id: 'tx-' + id, posted: 1_780_000_000, amount, description: 'Fictional Grocer' }] };
}
function response(accounts: unknown[] = [fixture()], errlist: unknown[] = []): Response {
  return new Response(JSON.stringify({ accounts, errlist, connections: [] }), { status: 200 });
}
function harness(fetcher: typeof fetch) {
  let state: BudgetState = emptyState();
  let meta: SyncMeta = { attemptDays: {}, cursorByAccount: {} };
  let credential: string | null = access;
  const deps: SyncDependencies = {
    loadState: async () => structuredClone(state),
    loadSyncMeta: async () => structuredClone(meta),
    saveSyncMeta: async value => { meta = structuredClone(value); },
    commitSync: async (value, valueMeta) => { state = structuredClone(value); meta = structuredClone(valueMeta); },
    credentialStore: { get: async () => credential, set: async value => { credential = value; }, delete: async () => { credential = null; } },
    fetch: fetcher,
    now: () => new Date(day),
  };
  return { deps, state: () => state, meta: () => meta, setMeta: (value: SyncMeta) => { meta = value; }, service: () => createSyncService(deps) };
}

test('imports once, persists cursor with state, and bounds date window', async () => {
  const urls: URL[] = [];
  const h = harness(async input => { urls.push(new URL(String(input))); return response(); });
  assert.equal((await h.service().startupCatchup()).imported, 1);
  assert.equal(h.state().transactions.length, 1);
  assert.equal(h.meta().attemptDays['2026-10-10'], 1);
  assert.equal(h.meta().cursorByAccount[h.state().accounts[0].id], '2026-10-10');
  assert.equal(urls[0].username, '');
  const span = Number(urls[0].searchParams.get('end-date')) - Number(urls[0].searchParams.get('start-date'));
  assert.ok(span > 44 * 86400 && span <= 45 * 86400);
  assert.equal((await h.service().dailySync()).status, 'skipped');
  assert.equal((await h.service().manualRefresh()).status, 'skipped');
});

test('revoked access keeps old records and counts the attempt', async () => {
  let fail = false;
  const h = harness(async () => fail ? new Response('', { status: 403 }) : response());
  await h.service().startupCatchup();
  fail = true;
  const result = await h.service().manualRefresh();
  assert.equal(result.status, 'skipped');
  const m = h.meta(); m.lastAttempt = '2026-10-09T12:00:00.000Z'; h.setMeta(m);
  const failed = await h.service().manualRefresh();
  assert.match(failed.errors[0], /revoked/);
  assert.equal(h.state().transactions.length, 1);
  assert.equal(h.meta().attemptDays['2026-10-10'], 2);
});

test('partial account error preserves previous data and cursor', async () => {
  let partial = false;
  const h = harness(async () => partial ? response([], [{ code: 'act.missingdata', account_id: 'one', msg: 'Private provider details' }]) : response());
  await h.service().startupCatchup();
  const first = h.meta().cursorByAccount[h.state().accounts[0].id];
  const m = h.meta(); m.lastAttempt = '2026-10-09T12:00:00.000Z'; h.setMeta(m);
  partial = true;
  const result = await h.service().manualRefresh();
  assert.equal(result.status, 'error');
  assert.equal(h.state().transactions.length, 1);
  assert.equal(h.meta().cursorByAccount[h.state().accounts[0].id], first);
  assert.ok(!JSON.stringify(result).includes('Private provider details'));
});

test('invalid cents and interrupted commit do not advance cursor; retry is idempotent', async () => {
  let malformed = true;
  const h = harness(async () => response([fixture('one', malformed ? '-12.345' : '-12.34')]));
  assert.equal((await h.service().startupCatchup()).status, 'error');
  assert.equal(h.state().transactions.length, 0);
  assert.deepEqual(h.meta().cursorByAccount, {});
  malformed = false;
  let crash = true;
  const original = h.deps.commitSync;
  h.deps.commitSync = async (state, meta) => { if (crash) throw new Error('simulated crash'); await original(state, meta); };
  assert.equal((await h.service().manualRefresh()).status, 'skipped');
  const m = h.meta(); m.lastAttempt = '2026-10-09T12:00:00.000Z'; h.setMeta(m);
  assert.equal((await h.service().manualRefresh()).status, 'error');
  assert.equal(h.state().transactions.length, 0);
  assert.deepEqual(h.meta().cursorByAccount, {});
  crash = false;
  const m2 = h.meta(); m2.lastAttempt = '2026-10-09T12:00:00.000Z'; h.setMeta(m2);
  assert.equal((await h.service().manualRefresh()).imported, 1);
  const m3 = h.meta(); m3.lastAttempt = '2026-10-09T12:00:00.000Z'; h.setMeta(m3);
  assert.equal((await h.service().manualRefresh()).imported, 0);
  assert.equal(h.state().transactions.length, 1);
});

test('persisted daily cap blocks fetch across service restarts', async () => {
  let calls = 0;
  const h = harness(async () => { calls++; return response(); });
  h.setMeta({ attemptDays: { '2026-10-10': 24 }, cursorByAccount: {} });
  const result = await h.service().startupCatchup();
  assert.equal(result.status, 'error');
  assert.equal(calls, 0);
});

test('setup token claims only explicit action and blocks unsafe hosts', async () => {
  let calls = 0;
  const h = harness(async () => { calls++; return new Response(access); });
  h.deps.credentialStore.get = async () => null;
  await h.service().startupCatchup();
  assert.equal(calls, 0);
  await assert.rejects(() => h.service().claimSetupToken(Buffer.from('http://127.0.0.1/simplefin/claim/x').toString('base64')));
  assert.equal(calls, 0);
  await h.service().claimSetupToken(Buffer.from('https://bridge.simplefin.org/simplefin/claim/fictional').toString('base64'));
  assert.equal(calls, 1);
});

test('failed claim exposes no provider body or credential and leaves Keychain untouched', async () => {
  let stored = false;
  const h = harness(async () => new Response('secret provider details', { status: 403 }));
  h.deps.credentialStore.set = async () => { stored = true; };
  const token = Buffer.from('https://bridge.simplefin.org/simplefin/claim/fictional').toString('base64');
  await assert.rejects(() => h.service().claimSetupToken(token), error => {
    assert.ok(error instanceof Error);
    assert.ok(!error.message.includes('secret provider details'));
    return true;
  });
  assert.equal(stored, false);
});

test('pending to posted candidate stays separate for manual review', async () => {
  let posted = false;
  const h = harness(async () => {
    const account: { transactions: unknown[]; [key: string]: unknown } = fixture();
    account.transactions = posted
      ? [{ id: 'posted-id', posted: 1_780_000_000, amount: '-12.34', description: 'Fictional Grocer' }]
      : [{ id: 'pending-id', posted: 0, transacted_at: 1_780_000_000, pending: true, amount: '-12.34', description: 'Fictional Grocer' }];
    return response([account]);
  });
  await h.service().startupCatchup();
  posted = true;
  const m = h.meta(); m.lastAttempt = '2026-10-09T12:00:00.000Z'; h.setMeta(m);
  await h.service().manualRefresh();
  assert.equal(h.state().transactions.length, 2);
  assert.equal(h.state().transactions.find(t => t.status === 'posted')?.pendingId, 'review-required');
});

test('new account stays incomplete until its type is confirmed', async () => {
  const h = harness(async () => response());
  await h.service().startupCatchup();
  assert.equal(h.state().accounts[0].type, 'checking');
  assert.equal(h.state().accounts[0].complete, false);
  assert.match(h.state().accounts[0].error || '', /account type/);
  h.state().accounts[0].type = 'credit';
  h.state().accounts[0].complete = true;
  h.state().accounts[0].error = undefined;
  const m = h.meta(); m.lastAttempt = '2026-10-09T12:00:00.000Z'; h.setMeta(m);
  await h.service().manualRefresh();
  assert.equal(h.state().accounts[0].type, 'credit');
  assert.equal(h.state().accounts[0].complete, true);
});

test('connection errors and invalid account data mark existing accounts incomplete', async () => {
  let mode: 'good' | 'connection' | 'invalid' = 'good';
  const h = harness(async () => mode === 'connection'
    ? response([], [{ code: 'con.auth', conn_id: 'fictional-connection', msg: 'secret' }])
    : response([mode === 'invalid' ? fixture('one', '1.234') : fixture()]));
  await h.service().startupCatchup();
  h.state().accounts[0].complete = true;
  h.state().accounts[0].error = undefined;
  let m = h.meta(); m.lastAttempt = '2026-10-09T12:00:00.000Z'; h.setMeta(m);
  mode = 'connection';
  await h.service().manualRefresh();
  assert.equal(h.state().accounts[0].complete, false);
  assert.match(h.state().accounts[0].error || '', /needs attention/);
  m = h.meta(); m.lastAttempt = '2026-10-09T12:00:00.000Z'; h.setMeta(m);
  mode = 'invalid';
  await h.service().manualRefresh();
  assert.equal(h.state().accounts[0].complete, false);
  assert.equal(h.state().transactions.length, 1);
});

test('global provider error marks all old accounts incomplete', async () => {
  let broken = false;
  const h = harness(async () => broken ? response([], [{ code: 'gen.auth', msg: 'private text' }]) : response());
  await h.service().startupCatchup();
  h.state().accounts[0].complete = true;
  h.state().accounts[0].error = undefined;
  const m = h.meta(); m.lastAttempt = '2026-10-09T12:00:00.000Z'; h.setMeta(m);
  broken = true;
  const result = await h.service().manualRefresh();
  assert.equal(result.status, 'error');
  assert.equal(h.state().accounts[0].complete, false);
  assert.ok(!JSON.stringify(result).includes('private text'));
});

test('only explicit Bridge hosts are accepted', async () => {
  let called = false;
  const h = harness(async () => { called = true; return response(); });
  h.deps.credentialStore.get = async () => 'https://u:p@evil.simplefin.org/simplefin';
  await assert.rejects(() => h.service().startupCatchup(), /approved HTTPS Bridge host/);
  assert.equal(called, false);
});

test('pending provider holds reflect available balances but remain reserved against posted balances',async()=>{for(const available of [false,true]){const raw:any=fixture();raw.transactions=[{id:'pending',posted:0,transacted_at:1780000000,pending:true,amount:'-12.34',description:'Fictional hold'}];if(available)raw['available-balance']='87.66';const h=harness(async()=>response([raw]));await h.service().startupCatchup();assert.equal(h.state().transactions[0].cashReflected,available);assert.equal(h.state().accounts[0].balanceBasis,available?'available':'posted');}});

test('review: every refresh discovers accounts while preserving request budget',async()=>{let calls=0;const urls:URL[]=[];const h=harness(async input=>{urls.push(new URL(String(input)));return response(++calls===1?[fixture()]:[fixture(),fixture('two')]);});await h.service().startupCatchup();h.setMeta({...h.meta(),lastAttempt:'2026-10-09T12:00:00.000Z'});await h.service().manualRefresh();assert.equal(h.state().accounts.length,2);assert.equal(urls[1].searchParams.has('account'),false);assert.equal(h.meta().attemptDays['2026-10-10'],2);});
test('review: long interruption cannot claim continuous history',async()=>{const h=harness(async()=>response());await h.service().startupCatchup();const account=h.state().accounts[0];account.complete=true;account.error=undefined;account.coverageStart='2025-01-01';account.coverageEnd='2026-01-01';h.setMeta({...h.meta(),lastAttempt:'2026-01-01T12:00:00.000Z',cursorByAccount:{[account.id]:'2026-01-01'}});await h.service().manualRefresh();assert.equal(h.state().accounts[0].complete,false);assert.match(h.state().accounts[0].error!,/History gap/);assert.ok(h.state().accounts[0].coverageStart!>'2026-01-01');});
test('review: manual provider duplicates require review and original evidence survives subsequent sync',async()=>{const h=harness(async()=>response());await h.service().startupCatchup();const incoming=h.state().transactions[0];h.state().transactions=[];h.state().transactions.push({...incoming,id:'manual-evidence',source:'manual',sourceKey:undefined,status:'reported',kind:'loan-payment'});h.setMeta({...h.meta(),lastAttempt:'2026-10-09T12:00:00.000Z'});await h.service().manualRefresh();assert.equal(h.state().transactions.length,2);assert.equal(h.state().transactions.find(t=>t.source==='simplefin')!.pendingId,'review-required');});
test('review: oversized provider stream is cancelled before full buffering',async()=>{let cancelled=false,pulls=0;const h=harness(async()=>new Response(new ReadableStream({pull(c){pulls++;c.enqueue(new Uint8Array(2_000_001));},cancel(){cancelled=true;}})));const result=await h.service().startupCatchup();assert.equal(result.status,'error');assert.equal(cancelled,true);assert.ok(pulls<=5);assert.equal(h.state().transactions.length,0);});
test('review: delayed pending provider replay cannot downgrade a posted record',async()=>{let pending=false;const h=harness(async()=>{const a=fixture();if(pending)a.transactions=[{...a.transactions[0],posted:0,pending:true,transacted_at:1780000000} as typeof a.transactions[number]];return response([a]);});await h.service().startupCatchup();const id=h.state().transactions[0].id;h.state().transactions[0].kind='loan-payment';pending=true;h.setMeta({...h.meta(),lastAttempt:'2026-10-09T12:00:00.000Z'});await h.service().manualRefresh();assert.equal(h.state().transactions.length,1);assert.equal(h.state().transactions[0].id,id);assert.equal(h.state().transactions[0].status,'posted');assert.equal(h.state().transactions[0].kind,'loan-payment');});


test('Bridge request ends at the current instant, never a future midnight', async () => {
  let captured: URL | undefined;
  const h = harness(async input => {
    captured = new URL(String(input));
    const end = Number(captured.searchParams.get('end-date'));
    const span = end - Number(captured.searchParams.get('start-date'));
    return end > Date.parse(day) / 1000 || span > 45 * 86400
      ? response([], [{code:'gen.api',msg:'Requested date range exceeds the recommended window'}])
      : response();
  });
  const result = await h.service().startupCatchup();
  assert.equal(result.status, 'synced');
  assert.equal(Number(captured!.searchParams.get('end-date')), Math.floor(Date.parse(day) / 1000));
  assert.ok(Number(captured!.searchParams.get('end-date')) - Number(captured!.searchParams.get('start-date')) <= 45 * 86400);
  assert.equal(h.state().accounts.length, 1);
});

test('API request failures are not mislabeled as bank connection failures', async () => {
  const h = harness(async () => response([], [{code:'gen.api',msg:'PRIVATE PROVIDER MESSAGE'}]));
  const result = await h.service().startupCatchup();
  assert.match(result.errors[0], /app data request/);
  assert.ok(!result.errors.join(' ').includes('PRIVATE PROVIDER MESSAGE'));
});

test('saved rules apply to new bank movements and explicit reviews survive refresh',async()=>{
 const h=harness(async()=>response());h.state().categories=[{id:'food',name:'Food',group:'needs',rollover:false}];
 const description=fixture().transactions[0].description;h.state().rules=[{id:'r',contains:description,categoryId:'food',kind:'giving'}];
 await h.service().startupCatchup();assert.equal(h.state().transactions[0].categoryId,'food');assert.equal(h.state().transactions[0].kind,'giving');assert.equal(h.state().transactions[0].classificationReviewed,false);assert.equal(h.state().accounts[0].typeConfirmed,false);
 h.state().transactions[0].classificationReviewed=true;h.state().accounts[0].type='savings';h.state().accounts[0].typeConfirmed=true;h.state().accounts[0].error=undefined;
 h.setMeta({...h.meta(),lastAttempt:'2026-10-09T12:00:00.000Z'});await h.service().manualRefresh();assert.equal(h.state().transactions[0].classificationReviewed,true);assert.equal(h.state().accounts[0].type,'savings');assert.equal(h.state().accounts[0].typeConfirmed,true);assert.equal(h.state().accounts[0].complete,false);assert.equal(h.state().accounts[0].error,undefined);
});
