import {classifyTransaction} from '../shared/imports.js';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import type { Account, BudgetState, Transaction } from '../shared/domain.js';

const DAY = 86_400_000;
const MAX_BODY = 8_000_000;
const MAX_ATTEMPTS = 24;
const COOLDOWN = 15 * 60_000;
// Bridge currently recommends at most 45 days, below its published 90-day ceiling.
const MAX_WINDOW = 45;
const OVERLAP = 5;
const PROVIDER_ACCOUNT_ERROR = 'SimpleFIN needs attention. Previous balance and transactions were kept.';
const ACCOUNT_TYPE_ERROR = 'Confirm this account type before including it in available cash.';

export interface SyncMeta {
  attemptDays: Record<string, number>;
  cursorByAccount: Record<string, string>;
  lastAttempt?: string;
  lastSuccess?: string;
  lastDailySync?: string;
  lastError?: string;
}
export interface CredentialStore {
  get(): Promise<string | null>;
  set(accessUrl: string): Promise<void>;
  delete(): Promise<void>;
}
export interface SyncDependencies {
  loadState(): Promise<BudgetState>;
  loadSyncMeta(): Promise<SyncMeta>;
  /** Persist the attempt counter before any accounts request. */
  saveSyncMeta(meta: SyncMeta): Promise<void>;
  /** Commit financial state and cursors together in one database transaction. */
  commitSync(state: BudgetState, meta: SyncMeta): Promise<void>;
  credentialStore: CredentialStore;
  fetch: typeof fetch;
  now?: () => Date;
}
export interface SyncResult { status: 'synced' | 'skipped' | 'error'; attempts: number; imported: number; errors: string[]; }

function safeHost(host: string): boolean {
  return host === 'bridge.simplefin.org' || host === 'beta-bridge.simplefin.org';
}
function checkedUrl(value: string, claim: boolean): URL {
  let url: URL;
  try { url = new URL(value.trim()); } catch { throw new Error('Invalid SimpleFIN URL'); }
  if (url.protocol !== 'https:' || !safeHost(url.hostname.toLowerCase()) || url.port || url.hash || url.search ||
    (claim ? (url.username !== '' || url.password !== '' || !/^\/simplefin\/claim\/[^/]+$/.test(url.pathname)) :
      (!url.username || !url.password || !/^\/simplefin\/?$/.test(url.pathname)))) {
    throw new Error('SimpleFIN URL must use the approved HTTPS Bridge host');
  }
  return url;
}
function accountUrl(access: string): { url: URL; authorization: string } {
  const parsed = checkedUrl(access, false);
  const authorization = 'Basic ' + Buffer.from(`${decodeURIComponent(parsed.username)}:${decodeURIComponent(parsed.password)}`).toString('base64');
  parsed.username = '';
  parsed.password = '';
  parsed.pathname = parsed.pathname.replace(/\/$/, '') + '/accounts';
  return { url: parsed, authorization };
}
function cents(value: unknown): number {
  if (typeof value !== 'string' || !/^-?(?:0|[1-9]\d{0,12})(?:\.\d{1,2})?$/.test(value)) throw new Error('Invalid money amount');
  const negative = value.startsWith('-');
  const [whole, fractional = ''] = (negative ? value.slice(1) : value).split('.');
  const result = Number(whole) * 100 + Number(fractional.padEnd(2, '0'));
  if (!Number.isSafeInteger(result)) throw new Error('Money amount is out of range');
  return negative ? -result : result;
}
function dateFromEpoch(value: unknown): string {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0 || value > 253_402_300_799) throw new Error('Invalid provider timestamp');
  return new Date(value * 1000).toISOString().slice(0, 10);
}
function validId(value: unknown): value is string { return typeof value === 'string' && value.length > 0 && value.length <= 256; }
function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid SimpleFIN response');
  return value as Record<string, unknown>;
}
function stableId(prefix: string, ...parts: string[]): string {
  return prefix + createHash('sha256').update(JSON.stringify(parts)).digest('hex').slice(0, 32);
}
function parseAccount(raw: unknown, state: BudgetState, now: string): { account: Account; transactions: Transaction[]; providerKey: string } {
  const data = object(raw);
  if (!validId(data.id) || !validId(data.name) || data.currency !== 'USD' || !Array.isArray(data.transactions)) throw new Error('Account data needs review');
  const conn = validId(data.conn_id) ? data.conn_id : 'v1';
  const providerKey = `${conn}:${data.id}`;
  const id = stableId('sfin-account-', conn, data.id);
  const old = state.accounts.find(a => a.id === id || a.providerId === providerKey);
  const localId = old?.id ?? id;
  const hasAvailable = data['available-balance'] !== undefined && data['available-balance'] !== null;
  const balance = cents(hasAvailable ? data['available-balance'] : data.balance);
  const balanceDate = dateFromEpoch(data['balance-date']);
  const typeConfirmed = old?.typeConfirmed ?? (old ? !old.error?.includes('Confirm this account type') : false);
  const complete = old?.complete === true || (typeConfirmed && old?.error === PROVIDER_ACCOUNT_ERROR);
  const account: Account = { ...(old || {}), id:localId, providerId: providerKey, name: data.name, type: old?.type || 'checking',
    typeConfirmed,
    currency: 'USD', balanceCents: balance, balanceDate, balanceBasis: hasAvailable ? 'available' : 'posted',
    complete, lastSync: now, error: !typeConfirmed ? ACCOUNT_TYPE_ERROR : old?.error===PROVIDER_ACCOUNT_ERROR || old?.error===ACCOUNT_TYPE_ERROR ? undefined : old?.error };
  const seen = new Set<string>();
  const transactions: Transaction[] = data.transactions.map(rawTransaction => {
    const tx = object(rawTransaction);
    if (!validId(tx.id) || !validId(tx.description) || seen.has(tx.id)) throw new Error('Transaction data needs review');
    seen.add(tx.id);
    const amount = cents(tx.amount);
    const pending = tx.pending === true || tx.posted === 0;
    if (tx.pending !== undefined && typeof tx.pending !== 'boolean') throw new Error('Transaction status needs review');
    if (pending && tx.posted === 0 && tx.transacted_at === undefined) throw new Error('Pending transaction has no date');
    const date = dateFromEpoch(pending && tx.transacted_at !== undefined ? tx.transacted_at : tx.posted);
    const sourceKey = `${providerKey}:${tx.id}`;
    const existing = state.transactions.find(t => t.sourceKey === sourceKey || t.aliases?.some(a=>a.sourceKey===sourceKey));
    if (pending && existing && ['posted','bank-cleared','creditor-posted'].includes(existing.status)) return existing;
    return { ...(existing || {}), id: existing?.id || stableId('sfin-tx-', providerKey, tx.id), accountId: localId,
      date, description: tx.description, amountCents: amount, currency: 'USD',
      ...(!existing ? classifyTransaction(tx.description,amount,state.rules) : {}),
      kind: existing?.kind || classifyTransaction(tx.description,amount,state.rules).kind, classificationReviewed:existing?.classificationReviewed??false, status: pending ? 'pending' : 'posted',
      providerId: tx.id, source: 'simplefin', sourceKey, cashReflected: date <= balanceDate && (!pending || hasAvailable), cashTreatmentConfirmed:true };
  });
  return { account, transactions, providerKey };
}
function classifyError(status: number): string {
  if (status === 403) return 'SimpleFIN access was revoked or expired. Reconnect to resume syncing.';
  if (status === 402) return 'SimpleFIN requires payment or account action.';
  if (status === 429) return 'SimpleFIN request limit reached. Try again later.';
  return 'SimpleFIN sync failed. Existing data was kept.';
}
function safeProviderErrors(payload: Record<string, unknown>): { global: string[]; byAccount: Set<string>; byConnection: Set<string> } {
  const global: string[] = [];
  const byAccount = new Set<string>();
  const byConnection = new Set<string>();
  const errors = Array.isArray(payload.errlist) ? payload.errlist : [];
  for (const item of errors) {
    const err = object(item);
    if (validId(err.account_id)) byAccount.add(err.account_id);
    else if (validId(err.conn_id)) byConnection.add(err.conn_id);
    else global.push(err.code === 'gen.api' ? 'SimpleFIN rejected the app data request. Existing data was kept.' : err.code === 'gen.auth' ? 'SimpleFIN access needs reauthorization. Existing data was kept.' : 'SimpleFIN reported an account connection error.');
  }
  if (Array.isArray(payload.errors) && payload.errors.length) global.push('SimpleFIN reported an account connection error.');
  return { global, byAccount, byConnection };
}
function copyMeta(meta: SyncMeta): SyncMeta {
  return { ...meta, attemptDays: { ...meta.attemptDays }, cursorByAccount: { ...meta.cursorByAccount } };
}
function isoDay(date: Date): string { return date.toISOString().slice(0, 10); }
function startFor(cursor: string | undefined, today: string): string {
  const start = cursor ? Date.parse(cursor + 'T00:00:00Z') - OVERLAP * DAY : Date.parse(today + 'T00:00:00Z') - (MAX_WINDOW - 1) * DAY;
  const end = Date.parse(today + 'T00:00:00Z') - (MAX_WINDOW - 1) * DAY;
  return new Date(Math.max(start, end)).toISOString().slice(0, 10);
}
function markReviewForPending(state: BudgetState, incoming: Transaction): void {
  if (incoming.status !== 'posted' || incoming.reconciliationReviewed) return;
  const candidates = state.transactions.filter(old => old.accountId === incoming.accountId &&
    (old.status === 'pending' || old.source !== 'simplefin') && old.sourceKey !== incoming.sourceKey && old.amountCents === incoming.amountCents &&
    Math.abs(Date.parse(old.date) - Date.parse(incoming.date)) <= 7 * DAY);
  if (candidates.length) incoming.pendingId = 'review-required';
}
function merge(state: BudgetState, parsed: ReturnType<typeof parseAccount>): number {
  const accountAt = state.accounts.findIndex(a => a.id === parsed.account.id);
  if (accountAt < 0) state.accounts.push(parsed.account); else state.accounts[accountAt] = parsed.account;
  let imported = 0;
  for (const transaction of parsed.transactions) {
    const at = state.transactions.findIndex(t => t.id === transaction.id);
    if (at < 0) { markReviewForPending(state, transaction); state.transactions.push(transaction); imported++; }
    else state.transactions[at] = transaction;
  }
  return imported;
}

async function limitedText(response:Response,limit:number):Promise<string>{
 if(!response.body)return ''; const reader=response.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw new Error('SimpleFIN response was too large.');}chunks.push(value);}}finally{reader.releaseLock();}
 return Buffer.concat(chunks).toString('utf8');
}
/** One service instance should be shared by the local server. Persistence serializes attempts across restarts. */
export function createSyncService(deps: SyncDependencies) {
  let inFlight: Promise<SyncResult> | null = null;
  const now = () => deps.now?.() || new Date();
  async function request(access: string, start: string, end: string, accountId?: string): Promise<Record<string, unknown>> {
    const { url, authorization } = accountUrl(access);
    url.searchParams.set('start-date', String(Date.parse(start + 'T00:00:00Z') / 1000));
    url.searchParams.set('end-date', String(Math.floor(Date.parse(end) / 1000)));
    url.searchParams.set('pending', '1');
    url.searchParams.set('version', '2');
    if (accountId) url.searchParams.set('account', accountId);
    const response = await deps.fetch(url.toString(), { method: 'GET', headers: { Authorization: authorization },
      redirect: 'manual', signal: AbortSignal.timeout(20_000) });
    if (!response.ok) throw new Error(classifyError(response.status));
    if (response.type === 'opaqueredirect' || response.status >= 300) throw new Error('SimpleFIN redirect was blocked.');
    const body = await limitedText(response,MAX_BODY);
    if (body.length > MAX_BODY) throw new Error('SimpleFIN response was too large.');
    const payload = object(JSON.parse(body));
    if (!Array.isArray(payload.accounts) || (!Array.isArray(payload.errlist) && !Array.isArray(payload.errors))) throw new Error('Invalid SimpleFIN response');
    return payload;
  }
  async function run(mode: 'manual' | 'daily' | 'startup'): Promise<SyncResult> {
    const timestamp = now();
    const today = isoDay(timestamp);
    let meta = copyMeta(await deps.loadSyncMeta());
    if (mode === 'manual' && meta.lastAttempt && timestamp.getTime() - Date.parse(meta.lastAttempt) < COOLDOWN)
      return { status: 'skipped', attempts: 0, imported: 0, errors: ['Manual refresh is cooling down.'] };
    if (mode !== 'manual' && meta.lastDailySync === today)
      return { status: 'skipped', attempts: 0, imported: 0, errors: [] };
    const access = await deps.credentialStore.get();
    if (!access) return { status: 'skipped', attempts: 0, imported: 0, errors: ['Connect SimpleFIN to sync.'] };
    checkedUrl(access, false);
    const state = structuredClone(await deps.loadState());
    const existing = state.accounts.filter(a => a.providerId);
    // A bounded all-account request discovers newly authorized accounts every sync.
    const targets:(string|undefined)[] = [undefined];
    const errors: string[] = [];
    let imported = 0;
    let attempts = 0;
    async function markFailure(accountIds: string[], connectionIds: string[] = [], all = false): Promise<void> {
      const affected = state.accounts.filter(account => account.providerId && (all ||
        accountIds.includes(account.providerId.split(':').slice(1).join(':')) ||
        connectionIds.includes(account.providerId.split(':')[0])));
      if (!affected.length) return;
      const nextState = structuredClone(state);
      for (const account of nextState.accounts) {
        if (affected.some(item => item.id === account.id)) {
          account.complete = false;
          if (account.error !== ACCOUNT_TYPE_ERROR) account.error = PROVIDER_ACCOUNT_ERROR;
        }
      }
      await deps.commitSync(nextState, meta);
      Object.assign(state, nextState);
    }
    for (const target of targets) {
      meta = copyMeta(await deps.loadSyncMeta());
      const count = meta.attemptDays[today] || 0;
      if (count >= MAX_ATTEMPTS) { errors.push('Daily SimpleFIN request limit reached.'); break; }
      meta.attemptDays = Object.fromEntries(Object.entries(meta.attemptDays).filter(([day]) => day >= new Date(timestamp.getTime() - 7 * DAY).toISOString().slice(0, 10)));
      meta.attemptDays[today] = count + 1;
      meta.lastAttempt = timestamp.toISOString();
      await deps.saveSyncMeta(meta);
      attempts++;
      const matching = target ? existing.find(a => a.providerId?.endsWith(':' + target)) : undefined;
      const earliestCursor = existing.map(a=>meta.cursorByAccount[a.id]).filter(Boolean).sort()[0];
      const start = startFor(matching ? meta.cursorByAccount[matching.id] : earliestCursor, today);
      // Never ask for a future end date: Bridge rejects the entire request.
      const end = timestamp.toISOString();
      try {
        const payload = await request(access, start, end, target);
        const providerErrors = safeProviderErrors(payload);
        errors.push(...providerErrors.global);
        if (providerErrors.byAccount.size || providerErrors.byConnection.size)
          errors.push('A SimpleFIN account needs attention. Existing data was kept.');
        await markFailure([...providerErrors.byAccount], [...providerErrors.byConnection], providerErrors.global.length > 0);
        let anySuccess = false;
        for (const raw of payload.accounts as unknown[]) {
          const candidate = object(raw);
          const providerId = validId(candidate.id) ? candidate.id : '';
          const connId = validId(candidate.conn_id) ? candidate.conn_id : 'v1';
          if (providerErrors.global.length || providerErrors.byAccount.has(providerId) || providerErrors.byConnection.has(connId)) {
            errors.push('A SimpleFIN account needs attention. Existing data was kept.');
            continue;
          }
          let parsed: ReturnType<typeof parseAccount>;
          try { parsed = parseAccount(raw, state, timestamp.toISOString()); }
          catch {
            errors.push('A SimpleFIN account had invalid data. Existing data was kept.');
            if (providerId) await markFailure([providerId]);
            continue;
          }
          const previousAccount = state.accounts.find(a => a.id === parsed.account.id);
          const gap = !!previousAccount?.coverageEnd && previousAccount.coverageEnd < new Date(Date.parse(start+'T00:00:00Z')-DAY).toISOString().slice(0,10);
          parsed.account.coverageStart = gap ? start : previousAccount?.coverageStart || start;
          if (gap) { parsed.account.complete=false; parsed.account.error='History gap requires CSV or manual recovery before confirming completeness.'; }
          parsed.account.coverageEnd = today;
          const nextState = structuredClone(state);
          const countAdded = merge(nextState, parsed);
          const nextMeta = copyMeta(meta);
          nextMeta.cursorByAccount[parsed.account.id] = today;
          nextMeta.lastSuccess = timestamp.toISOString();
          nextMeta.lastError = undefined;
          await deps.commitSync(nextState, nextMeta);
          Object.assign(state, nextState);
          meta = nextMeta;
          imported += countAdded;
          anySuccess = true;
        }
        if (!anySuccess && !providerErrors.global.length && !providerErrors.byAccount.size && !providerErrors.byConnection.size)
          errors.push('SimpleFIN returned no usable accounts. Existing data was kept.');
      } catch (error) {
        errors.push(error instanceof Error && /^(SimpleFIN|Invalid)/.test(error.message) ? error.message : 'SimpleFIN sync failed. Existing data was kept.');
        await markFailure(target ? [target] : [], [], !target);
      }
    }
    meta = copyMeta(await deps.loadSyncMeta());
    if (mode !== 'manual' && attempts && errors.length === 0) meta.lastDailySync = today;
    meta.lastError = errors[0];
    await deps.saveSyncMeta(meta);
    return { status: errors.length ? 'error' : 'synced', attempts, imported, errors };
  }
  const sync = (mode: 'manual' | 'daily' | 'startup'): Promise<SyncResult> => {
    if (inFlight) return inFlight;
    inFlight = run(mode).finally(() => { inFlight = null; });
    return inFlight;
  };
  return {
    sync,
    startupCatchup: () => sync('startup'),
    dailySync: () => sync('daily'),
    manualRefresh: () => sync('manual'),
    /** Call only from the explicit local user setup action. Never call during startup or sync. */
    async claimSetupToken(token: string): Promise<void> {
      if (!/^[A-Za-z0-9+/]+={0,2}$/.test(token) || token.length > 4096) throw new Error('Invalid SimpleFIN setup token');
      const claim = checkedUrl(Buffer.from(token, 'base64').toString('utf8'), true);
      const response = await deps.fetch(claim.toString(), { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(20_000) });
      if (!response.ok) throw new Error(response.status === 403 ? 'SimpleFIN setup token was rejected or already used. Disable it and create a new one.' : classifyError(response.status));
      const access = (await limitedText(response,4096)).trim();
      if (access.length > 4096) throw new Error('Invalid SimpleFIN access response');
      checkedUrl(access, false);
      await deps.credentialStore.set(access);
    },
    disconnect: () => deps.credentialStore.delete(),
  };
}

/** macOS Keychain storage. The access URL is delivered on stdin, never as a process argument. */
export function createKeychainCredentialStore(service = 'Household Budget Dashboard SimpleFIN'): CredentialStore {
  if (!/^[A-Za-z0-9 ._-]{1,100}$/.test(service)) throw new Error('Invalid Keychain service name');
  const account = 'simplefin-access';
  async function command(args: string[], input?: string): Promise<{ code: number; output: string }> {
    return new Promise((resolve, reject) => {
      const child = spawn('/usr/bin/security', args, { stdio: ['pipe', 'pipe', 'pipe'] });
      let output = '';
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', chunk => { output += chunk; });
      child.stderr.resume();
      child.on('error', reject);
      child.on('close', code => resolve({ code: code ?? 1, output }));
      child.stdin.end(input);
    });
  }
  return {
    async get() {
      const result = await command(['find-generic-password', '-a', account, '-s', service, '-w']);
      if (result.code !== 0) return null;
      return result.output.trimEnd();
    },
    async set(accessUrl) {
      const canonical = checkedUrl(accessUrl, false).toString();
      // security interactive mode reads its command from stdin. The access URL never enters argv.
      const line = `add-generic-password -a ${account} -s ${JSON.stringify(service)} -U -w ${JSON.stringify(canonical)}\n`;
      const result = await command(['-q', '-i'], line);
      if (result.code !== 0) throw new Error('Could not save SimpleFIN access in Keychain.');
    },
    async delete() {
      const result = await command(['delete-generic-password', '-a', account, '-s', service]);
      if (result.code !== 0) throw new Error('Could not remove SimpleFIN access from Keychain.');
    },
  };
}
