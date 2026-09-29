import type { BudgetState, Rule, Split, Transaction, TransactionKind } from './domain.js';

/** CSV imports are previews first. Only ready rows selected by the caller are committed. */
export interface CsvMapping {
  date: string;
  description: string;
  amount?: string;
  debit?: string;
  credit?: string;
  currency?: string;
  providerId?: string;
  status?: string;
  kind?: string;
  categoryId?: string;
}
export interface CsvOptions {
  accountId: string;
  sourceId: string;
  mapping: CsvMapping;
  dateFormat?: 'iso' | 'us';
  defaultStatus?: 'posted' | 'pending';
  rules?: Rule[];
}
export type PreviewDisposition = 'ready' | 'duplicate' | 'review' | 'error';
export interface PreviewRow {
  line: number;
  occurrence: number;
  disposition: PreviewDisposition;
  reason?: string;
  transaction?: Transaction;
  /** Stable across repeat imports of the same normalized row. */
  sourceKey?: string;
  /** Present only when the same provider ID explicitly links pending to posted. */
  replacesId?: string;
  approvedSeparate?: boolean;
}
export interface CsvPreview { batchId: string; rows: PreviewRow[]; headers: string[]; }
export interface CommitResult { state: BudgetState; inserted: number; updated: number; skipped: number; }
export type ReviewResolution = {action: 'import'} | {action: 'skip'} | {action: 'replace-pending'; pendingId: string};

function fingerprint(value: string): string {
  // FNV-1a 64 bit is a stable identifier, not a security hash.
  let hash = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(value)) {
    hash ^= BigInt(byte);
    hash = BigInt.asUintN(64, hash * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, '0');
}

interface ParsedRow { cells: string[]; line: number; }
/** Parse RFC-style quoted CSV, including escaped quotes, embedded newlines, BOM and CRLF. */
export function parseCsv(input: string): ParsedRow[] {
  const text = input.replace(/^\uFEFF/, '');
  const rows: ParsedRow[] = [];
  let cells: string[] = [];
  let cell = '';
  let quoted = false;
  let closedQuote = false;
  let line = 1;
  let rowLine = 1;
  let any = false;
  const push = () => { cells.push(cell); cell = ''; closedQuote = false; };
  const finish = () => { push(); rows.push({cells, line: rowLine}); cells = []; rowLine = line; any = false; };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') { quoted = false; closedQuote = true; }
      else if (c === '\r' && text[i + 1] === '\n') { cell += '\n'; i++; line++; }
      else { cell += c; if (c === '\n' || c === '\r') line++; }
      any = true;
      continue;
    }
    if (c === '"') {
      if (cell.length || closedQuote) throw new Error(`Malformed quote on line ${line}`);
      quoted = true; any = true;
    } else if (c === ',') { push(); any = true; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      line++;
      finish();
    } else {
      if (closedQuote && c !== ' ' && c !== '\t') throw new Error(`Text after quote on line ${line}`);
      if (!closedQuote) cell += c;
      any = true;
    }
  }
  if (quoted) throw new Error(`Unclosed quote on line ${rowLine}`);
  if (any || cells.length || cell) finish();
  return rows;
}

export function parseCents(input: string): number {
  const value = input.trim();
  const match = /^(\()?[+-]?\$?((?:\d{1,3}(?:,\d{3})+)|\d+)(?:\.(\d{1,2}))?(\))?$/.exec(value);
  if (!match || Boolean(match[1]) !== Boolean(match[4])) throw new Error('Invalid money amount');
  const digits = match[2].replace(/,/g, '');
  const cents = Number(digits) * 100 + Number((match[3] ?? '').padEnd(2, '0'));
  if (!Number.isSafeInteger(cents)) throw new Error('Money amount exceeds safe range');
  return value.startsWith('-') || Boolean(match[1]) ? -cents : cents;
}

export function parseDate(input: string, format: 'iso' | 'us' = 'iso'): string {
  const value = input.trim();
  const match = format === 'iso' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(value) : /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value);
  if (!match) throw new Error('Invalid date');
  const year = Number(format === 'iso' ? match[1] : match[3]);
  const month = Number(format === 'iso' ? match[2] : match[1]);
  const day = Number(format === 'iso' ? match[3] : match[2]);
  const check = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || check.getUTCFullYear() !== year || check.getUTCMonth() + 1 !== month || check.getUTCDate() !== day) throw new Error('Invalid date');
  return `${year.toString().padStart(4, '0')}-${month.toString().padStart(2, '0')}-${day.toString().padStart(2, '0')}`;
}

const kinds: TransactionKind[] = ['income', 'expense', 'transfer', 'card-payment', 'loan-payment', 'bnpl-payment', 'refund', 'giving'];
export function classifyTransaction(description: string, amountCents: number, rules: Rule[] = []): {kind: TransactionKind; categoryId?: string} {
  const rule = rules.find(item => item.contains.trim() && description.toLocaleLowerCase().includes(item.contains.trim().toLocaleLowerCase()));
  const kind=rule?.kind ?? (amountCents >= 0 ? 'income' : 'expense');
  return {kind:kind==='expense'&&amountCents>0?'refund':kind, categoryId: rule?.categoryId};
}

function normalizedDescription(value: string): string { return value.trim().replace(/\s+/g, ' '); }
function sameMovement(a: Transaction, b: Transaction): boolean {
  return a.accountId === b.accountId && a.date === b.date && a.amountCents === b.amountCents && normalizedDescription(a.description).toLocaleLowerCase() === normalizedDescription(b.description).toLocaleLowerCase();
}
function sourceRowKey(sourceId: string, batchId: string, transaction: Transaction): string {
  return `csv:${fingerprint(JSON.stringify([sourceId, batchId, transaction.accountId, transaction.date, transaction.description.toLocaleLowerCase(), transaction.amountCents, transaction.currency, transaction.providerId ?? '', transaction.status]))}`;
}

export function previewCsv(csv: string, options: CsvOptions, existing: readonly Transaction[] = []): CsvPreview {
  if (!options.accountId.trim() || !options.sourceId.trim()) throw new Error('Account and source are required');
  const parsed = parseCsv(csv);
  if (!parsed.length) throw new Error('CSV is empty');
  const headers = parsed[0].cells.map(value => value.trim());
  if (new Set(headers).size !== headers.length || headers.some(value => !value)) throw new Error('CSV headers must be distinct and nonempty');
  const mapping = options.mapping;
  const required = [mapping.date, mapping.description, ...(mapping.amount ? [mapping.amount] : [mapping.debit, mapping.credit])];
  if (Boolean(mapping.amount) === Boolean(mapping.debit || mapping.credit) || required.some(value => !value || !headers.includes(value))) throw new Error('Amount mapping must use one signed amount or both debit and credit columns');
  for (const name of Object.values(mapping)) if (name && !headers.includes(name)) throw new Error(`Missing CSV column: ${name}`);
  const index = (name: string | undefined) => name ? headers.indexOf(name) : -1;
  const get = (cells: string[], name: string | undefined) => name ? cells[index(name)] ?? '' : '';
  const seen = new Map<string, number>();
  const rows: PreviewRow[] = [];
  const batchId = `csv-batch:${fingerprint(JSON.stringify([options.sourceId, options.accountId, parsed.map(row => row.cells)]))}`;
  for (const record of parsed.slice(1)) {
    if (record.cells.every(value => !value.trim())) continue;
    const line = record.line;
    if (record.cells.length !== headers.length) { rows.push({line, occurrence: 0, disposition: 'error', reason: 'Column count differs from header'}); continue; }
    try {
      const date = parseDate(get(record.cells, mapping.date), options.dateFormat);
      const description = normalizedDescription(get(record.cells, mapping.description));
      if (!description) throw new Error('Description is required');
      const amountCents = mapping.amount ? parseCents(get(record.cells, mapping.amount)) : parseDebitCredit(get(record.cells, mapping.debit), get(record.cells, mapping.credit));
      if (amountCents === 0) throw new Error('Zero movement requires review');
      const currency = get(record.cells, mapping.currency).trim().toUpperCase() || 'USD';
      if (currency !== 'USD') throw new Error(`Unsupported currency: ${currency}`);
      const providerId = get(record.cells, mapping.providerId).trim() || undefined;
      const statusText = get(record.cells, mapping.status).trim().toLowerCase();
      if (statusText && statusText !== 'pending' && statusText !== 'posted') throw new Error('Unsupported status');
      const status = (statusText || options.defaultStatus || 'posted') as 'pending' | 'posted';
      const kindText = get(record.cells, mapping.kind).trim().toLowerCase();
      if (kindText && !kinds.includes(kindText as TransactionKind)) throw new Error('Unsupported transaction kind');
      const classification = classifyTransaction(description, amountCents, options.rules);
      const kind = (kindText || classification.kind) as TransactionKind;
      const categoryId = get(record.cells, mapping.categoryId).trim() || classification.categoryId;
      const transaction: Transaction = {id: '', accountId: options.accountId, date, description, amountCents, currency: 'USD', kind, status, source: 'csv', cashReflected: false, cashTreatmentConfirmed:false, ...(providerId ? {providerId} : {}), ...(categoryId ? {categoryId} : {})};
      const baseKey = sourceRowKey(options.sourceId, batchId, transaction);
      const occurrence = (seen.get(baseKey) ?? 0) + 1;
      seen.set(baseKey, occurrence);
      const sourceKey = `${baseKey}:${occurrence}`;
      transaction.id = `tx:${fingerprint(sourceKey)}`;
      transaction.sourceKey = sourceKey;
      const exact = existing.find(item => item.accountId === transaction.accountId && (item.sourceKey === sourceKey || item.aliases?.some(a=>a.sourceKey===sourceKey)));
      const sameProvider = providerId ? existing.filter(item => item.accountId === transaction.accountId && item.providerId === providerId) : [];
      let disposition: PreviewDisposition = 'ready';
      let reason: string | undefined;
      let replacesId: string | undefined;
      if (exact) { disposition = 'duplicate'; reason = 'This source occurrence was already imported'; }
      else if (sameProvider.length > 1) { disposition = 'review'; reason = 'Provider ID matches multiple transactions'; }
      else if (sameProvider.length === 1) {
        const prior = sameProvider[0];
        if (prior.status === 'pending' && status === 'posted' && prior.amountCents === amountCents) { replacesId = prior.id; transaction.pendingId = prior.id; }
        else { disposition = 'review'; reason = 'Provider ID has conflicting transaction details or status'; }
      } else {
        const similar = existing.filter(item => item.accountId === transaction.accountId && sameMovement(item, transaction));
        const pendingCandidate = existing.some(item => item.accountId === transaction.accountId && item.status === 'pending' && status === 'posted' && item.amountCents === amountCents && normalizedDescription(item.description).toLocaleLowerCase() === description.toLocaleLowerCase() && Math.abs(Date.parse(item.date) - Date.parse(date)) <= 7 * 86400000);
        if (existing.some(item=>item.accountId===transaction.accountId&&item.amountCents===transaction.amountCents&&Math.abs(Date.parse(item.date)-Date.parse(transaction.date))<=7*86400000) || pendingCandidate || similar.some(item => item.sourceKey !== sourceKey)) {
          disposition = 'review'; reason = 'Possible match from another batch, source or pending state';
        }
        if (providerId && rows.some(item => item.transaction?.providerId === providerId && item.transaction.accountId === transaction.accountId)) {
          disposition = 'review'; reason = 'Provider ID repeats within this batch';
        }
      }
      rows.push({line, occurrence, disposition, ...(reason ? {reason} : {}), transaction, sourceKey, ...(replacesId ? {replacesId} : {})});
    } catch (error) { rows.push({line, occurrence: 0, disposition: 'error', reason: error instanceof Error ? error.message : 'Invalid row'}); }
  }
  return {batchId, rows, headers};
}

/** A person explicitly resolves an ambiguous preview row before commit. */
export function resolveCsvReview(preview: CsvPreview, sourceKey: string, resolution: ReviewResolution, existing: readonly Transaction[]): CsvPreview {
  const row = preview.rows.find(item => item.sourceKey === sourceKey);
  if (!row || row.disposition !== 'review' || !row.transaction) throw new Error('Review row not found');
  const transaction = row.transaction;
  const providerConflict = transaction.providerId && existing.some(item => item.accountId === transaction.accountId && item.providerId === transaction.providerId);
  let replacement: PreviewRow;
  if (resolution.action === 'skip') replacement = {...row, disposition: 'duplicate', reason: 'Skipped after review'};
  else if (resolution.action === 'import') {
    if (providerConflict) throw new Error('Provider ID is already in use');
    replacement = {...row, disposition: 'ready', approvedSeparate:true, reason: 'Approved as separate transaction'};
  } else {
    const prior = existing.find(item => item.id === resolution.pendingId);
    if (!prior || transaction.status !== 'posted' || prior.accountId !== transaction.accountId || prior.amountCents !== transaction.amountCents) throw new Error('Pending match is invalid');
    if (providerConflict && !existing.some(item => item.id === prior.id && item.providerId === transaction.providerId)) throw new Error('Provider ID belongs to another transaction');
    replacement = {...row, disposition: 'ready', reason: 'Pending match approved', replacesId: prior.id, transaction: {...transaction, pendingId: prior.id}};
  }
  return {...preview, rows: preview.rows.map(item => item === row ? replacement : item)};
}

function parseDebitCredit(debit: string, credit: string): number {
  if (!debit.trim() && !credit.trim()) throw new Error('Debit or credit is required');
  if (debit.trim() && credit.trim()) throw new Error('Debit and credit both contain amounts');
  if (debit.trim()) {
    const cents = parseCents(debit);
    if (cents < 0) throw new Error('Debit must be unsigned');
    return -cents;
  }
  const cents = parseCents(credit);
  if (cents < 0) throw new Error('Credit must be unsigned');
  return cents;
}

/** Refuses review and error rows. Commit stays idempotent against current state. */
export function commitCsv(state: BudgetState, preview: CsvPreview, selectedSourceKeys?: readonly string[]): CommitResult {
  const selected = selectedSourceKeys ? new Set(selectedSourceKeys) : undefined;
  const transactions = [...state.transactions];
  let inserted = 0, updated = 0, skipped = 0;
  for (const row of preview.rows) {
    if (selected && (!row.sourceKey || !selected.has(row.sourceKey))) { skipped++; continue; }
    if (row.disposition === 'duplicate') { skipped++; continue; }
    if (row.disposition !== 'ready' || !row.transaction) throw new Error(`CSV line ${row.line} requires review or correction`);
    if (transactions.some(item => (item.sourceKey === row.sourceKey || item.aliases?.some(a=>a.sourceKey===row.sourceKey)) && item.accountId === row.transaction!.accountId)) { skipped++; continue; }
    if (row.replacesId) {
      const at = transactions.findIndex(item => item.id === row.replacesId);
      if (at < 0 || transactions[at].accountId !== row.transaction.accountId || transactions[at].amountCents !== row.transaction.amountCents || (row.transaction.providerId && transactions.some((item, index) => index !== at && item.accountId === row.transaction!.accountId && item.providerId === row.transaction!.providerId))) throw new Error(`CSV line ${row.line} pending match changed`);
      transactions[at] = mergeEvidence(transactions[at], cashTreatment(row.transaction,state));
      updated++;
    } else {
      if (transactions.some(item => item.id === row.transaction!.id || (row.transaction!.providerId && item.accountId === row.transaction!.accountId && item.providerId === row.transaction!.providerId) || (!row.approvedSeparate && item.accountId === row.transaction!.accountId && item.status === 'pending' && row.transaction!.status === 'posted' && item.amountCents === row.transaction!.amountCents && normalizedDescription(item.description).toLocaleLowerCase() === normalizedDescription(row.transaction!.description).toLocaleLowerCase() && Math.abs(Date.parse(item.date) - Date.parse(row.transaction!.date)) <= 7 * 86400000))) throw new Error(`CSV line ${row.line} conflicts with current transactions`);
      transactions.push(cashTreatment(row.transaction,state)); inserted++;
    }
  }
  return {state: {...state, transactions}, inserted, updated, skipped};
}

/** Manual changes keep the import identity intact and require exact signed split totals. */
export function applySplits(transaction: Transaction, splits: readonly Split[]): Transaction {
  if (!splits.length || splits.some(split => !split.categoryId.trim() || !Number.isSafeInteger(split.amountCents) || Math.sign(split.amountCents) !== Math.sign(transaction.amountCents))) throw new Error('Invalid splits');
  if (splits.reduce((sum, split) => sum + split.amountCents, 0) !== transaction.amountCents) throw new Error('Split amounts must equal transaction amount');
  return {...transaction, categoryId: undefined, splits: splits.map(split => ({...split}))};
}

export function markTransfer(transaction: Transaction, pairId?: string): Transaction {
  return {...transaction, kind: 'transfer', categoryId: undefined, splits: undefined, ...(pairId ? {transferPairId: pairId} : {})};
}

export function markRefund(transaction: Transaction, categoryId: string): Transaction {
  if (transaction.amountCents <= 0 || !categoryId.trim()) throw new Error('Refund must be a positive movement with category');
  return {...transaction, kind: 'refund', categoryId, splits: undefined};
}

/** Explicit user resolution for a suspected pending and posted pair without a shared provider ID. */
export function reconcilePending(transactions: readonly Transaction[], pendingId: string, postedId: string): Transaction[] {
  const pending = transactions.find(item => item.id === pendingId);
  const posted = transactions.find(item => item.id === postedId);
  if (!pending || !posted || pending.id === posted.id || pending.status !== 'pending' || posted.status !== 'posted' || pending.accountId !== posted.accountId || pending.amountCents !== posted.amountCents) throw new Error('Pending and posted transactions do not reconcile');
  return transactions.map(item => item.id === postedId ? {...item, pendingId} : item);
}

/** An import cannot assert that a movement after the balance observation is reflected. */
function cashTreatment(t:Transaction,state:BudgetState):Transaction {
 const a=state.accounts.find(a=>a.id===t.accountId);
 const confirmed=!!a?.balanceDate&&t.date<a.balanceDate&&t.status==='posted';
 return {...t,cashReflected:confirmed,cashTreatmentConfirmed:confirmed};
}
export function mergeEvidence(prior:Transaction,incoming:Transaction):Transaction {
 return {...incoming,id:prior.id,kind:prior.kind,categoryId:prior.categoryId,splits:prior.splits,sourceNote:prior.sourceNote??incoming.sourceNote,classificationReviewed:prior.classificationReviewed??incoming.classificationReviewed,
 linkedObligationId:prior.linkedObligationId,transferPairId:prior.transferPairId,pendingId:undefined,reconciliationReviewed:true,
 aliases:[...(prior.aliases??[]),...(incoming.aliases??[]),...(prior.sourceKey?[{sourceKey:prior.sourceKey}]:[])],
 originalEvidence:[...(prior.originalEvidence??[]),{date:prior.date,status:prior.status,description:prior.description,source:prior.source}]};
}
/** Explicit same-movement decision, preserving local references and original reported evidence. */
export function mergeTransactionEvidence(state:BudgetState,priorId:string,incomingId:string):BudgetState {
 const prior=state.transactions.find(t=>t.id===priorId),incoming=state.transactions.find(t=>t.id===incomingId);
 if(!prior||!incoming||prior.id===incoming.id||prior.accountId!==incoming.accountId||prior.amountCents!==incoming.amountCents||Math.abs(Date.parse(prior.date)-Date.parse(incoming.date))>7*86400000)throw new Error('Movements do not match. Correct the evidence or retain separate entries.');
 const remap=(id:string|undefined)=>id===incomingId?priorId:id;
 return {...state,transactions:state.transactions.filter(t=>t.id!==incomingId).map(t=>t.id===priorId?mergeEvidence(prior,incoming):{...t,pendingId:remap(t.pendingId),transferPairId:remap(t.transferPairId)}),
 obligations:state.obligations.map(o=>({...o,paymentTransactionId:remap(o.paymentTransactionId),occurrencePayments:o.occurrencePayments?.map(x=>({...x,paymentTransactionId:remap(x.paymentTransactionId)}))})),
 paychecks:state.paychecks.map(p=>({...p,receiptTransactionId:remap(p.receiptTransactionId)}))};
}

export function linkProviderAccount(state:BudgetState,providerAccountId:string,manualAccountId:string):BudgetState {
 const source=state.accounts.find(a=>a.id===providerAccountId),target=state.accounts.find(a=>a.id===manualAccountId);
 if(!source?.providerId||!target||target.providerId||source.id===target.id)throw new Error('Choose a discovered source and an existing manual account.');
 const remap=(id:string|undefined)=>id===source.id?target.id:id;
 const transactions=state.transactions.map(t=>({...t,accountId:remap(t.accountId)!}));
 for(const t of transactions)if(t.source==='simplefin'&&transactions.some(x=>x.id!==t.id&&x.source!=='simplefin'&&x.accountId===t.accountId&&x.amountCents===t.amountCents&&Math.abs(Date.parse(x.date)-Date.parse(t.date))<=7*86400000))t.pendingId='review-required';
 return {...state,accounts:state.accounts.filter(a=>a.id!==source.id).map(a=>a.id===target.id?{...source,id:target.id,name:target.name,type:target.type,complete:false,error:'Confirm account type, balance and history coverage after linking.',earmarkedCents:target.earmarkedCents}:a),transactions,
 obligations:state.obligations.map(o=>({...o,accountId:remap(o.accountId),occurrencePayments:o.occurrencePayments?.map(x=>({...x,accountId:remap(x.accountId)}))})),savingsGoals:state.savingsGoals.map(g=>({...g,accountId:remap(g.accountId)}))};
}
