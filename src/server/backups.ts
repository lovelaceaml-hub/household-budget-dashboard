import { createCipheriv, createDecipheriv, createHash, randomBytes, randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { DatabaseSync } from 'node:sqlite';

const FORMAT = 'household-budget-logical-v1';
const MANIFEST = 'backup-manifest.json';
const KEYCHAIN_SERVICE = 'Household Budget Dashboard Backup';
const KEYCHAIN_ACCOUNT = 'local-encryption-key-v1';

export interface BackupKeyStore {
  getOrCreateKey(): Buffer;
  getKey(): Buffer;
}

export interface BackupOptions {
  /** An existing, explicitly approved private directory. */
  destinationDir: string;
  keyStore: BackupKeyStore;
  /** The service's full state validator, called before restore changes anything. */
  validateState: (value: unknown) => void;
}

export interface BackupRecord {
  path: string;
  sha256: string;
  createdAt: string;
  kind: 'scheduled' | 'pre-restore';
}

export interface RestoreResult {
  revision: number;
  recoveryBackup: BackupRecord;
}

interface LogicalSnapshot {
  format: typeof FORMAT;
  userVersion: 1;
  state: unknown;
  revision: number;
  syncMeta: unknown;
}

interface EncryptedFile {
  format: typeof FORMAT;
  iv: string;
  tag: string;
  ciphertext: string;
}

interface Manifest {
  format: typeof FORMAT;
  backups: { file: string; sha256: string; createdAt: string; kind: BackupRecord['kind'] }[];
}

function requireDirectory(path: string): string {
  const absolute = resolve(path);
  if (absolute !== path || !statSync(absolute).isDirectory()) throw new Error('Backup destination must be an existing absolute directory');
  return absolute;
}

function key32(key: Buffer): Buffer {
  if (key.length !== 32) throw new Error('Backup encryption key must contain 32 bytes');
  return key;
}

function sha256(data: Buffer): string {
  return createHash('sha256').update(data).digest('hex');
}

function atomicWrite(path: string, data: Buffer): void {
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, data, { flag: 'wx', mode: 0o600 });
    renameSync(temporary, path);
  } finally {
    if (existsSync(temporary)) rmSync(temporary);
  }
}

function readManifest(dir: string): Manifest {
  const path = join(dir, MANIFEST);
  if (!existsSync(path)) return { format: FORMAT, backups: [] };
  const parsed: unknown = JSON.parse(readFileSync(path, 'utf8'));
  if (!parsed || typeof parsed !== 'object' || (parsed as Manifest).format !== FORMAT || !Array.isArray((parsed as Manifest).backups)) {
    throw new Error('Backup manifest is invalid');
  }
  return parsed as Manifest;
}

function validateStateDefault(value: unknown): void {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Backup state is invalid');
  const state = value as Record<string, unknown>;
  if (state.schemaVersion !== 1) throw new Error('Backup state version is unsupported');
  for (const field of ['accounts', 'transactions', 'categories', 'budgetLines', 'paychecks', 'obligations', 'debts', 'creditScores', 'savingsGoals', 'rules', 'checklist']) {
    if (!Array.isArray(state[field])) throw new Error('Backup state is incomplete');
  }
  if (!state.settings || typeof state.settings !== 'object' || Array.isArray(state.settings)) throw new Error('Backup settings are missing');
}

function rejectCredentialFields(value: unknown): void {
  if (!value || typeof value !== 'object') return;
  if (Array.isArray(value)) {
    for (const item of value) rejectCredentialFields(item);
    return;
  }
  for (const [name, child] of Object.entries(value)) {
    if (/(secret|credential|password|token|access.?url|api.?key)/i.test(name)) {
      throw new Error('Backup metadata contains a credential field');
    }
    rejectCredentialFields(child);
  }
}

function validateSnapshot(value: unknown, validator: (value: unknown) => void): asserts value is LogicalSnapshot {
  if (!value || typeof value !== 'object') throw new Error('Backup content is invalid');
  const snapshot = value as Partial<LogicalSnapshot>;
  if (snapshot.format !== FORMAT || snapshot.userVersion !== 1 || !Number.isSafeInteger(snapshot.revision) || Number(snapshot.revision) < 0) {
    throw new Error('Backup schema is unsupported');
  }
  validateStateDefault(snapshot.state);
  validator(snapshot.state);
  if (!snapshot.syncMeta || typeof snapshot.syncMeta !== 'object' || Array.isArray(snapshot.syncMeta)) {
    throw new Error('Backup sync metadata is invalid');
  }
  rejectCredentialFields(snapshot.syncMeta);
}

function snapshotInTransaction(db: DatabaseSync, validator: (value: unknown) => void): LogicalSnapshot {
  const integrity = db.prepare('PRAGMA integrity_check').get() as Record<string, unknown> | undefined;
  if (!integrity || Object.values(integrity)[0] !== 'ok') throw new Error('Database integrity check failed');
  const version = db.prepare('PRAGMA user_version').get() as Record<string, unknown> | undefined;
  if (Object.values(version ?? {})[0] !== 1) throw new Error('Database schema version is unsupported');
  const stateRow = db.prepare('SELECT payload, revision FROM state WHERE id = 1').get() as { payload: string; revision: number } | undefined;
  const metaRow = db.prepare('SELECT payload FROM sync_meta WHERE id = 1').get() as { payload: string } | undefined;
  if (!stateRow || !metaRow) throw new Error('Database state is incomplete');
  const snapshot: LogicalSnapshot = {
    format: FORMAT,
    userVersion: 1,
    state: JSON.parse(stateRow.payload),
    revision: stateRow.revision,
    syncMeta: JSON.parse(metaRow.payload),
  };
  validateSnapshot(snapshot, validator);
  return snapshot;
}

function encrypt(snapshot: LogicalSnapshot, key: Buffer): Buffer {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key32(key), iv);
  cipher.setAAD(Buffer.from(FORMAT));
  const plaintext = Buffer.from(JSON.stringify(snapshot));
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const file: EncryptedFile = { format: FORMAT, iv: iv.toString('base64'), tag: cipher.getAuthTag().toString('base64'), ciphertext: ciphertext.toString('base64') };
  plaintext.fill(0);
  return Buffer.from(JSON.stringify(file));
}

function decrypt(data: Buffer, key: Buffer, validator: (value: unknown) => void): LogicalSnapshot {
  const file = JSON.parse(data.toString('utf8')) as EncryptedFile;
  if (file.format !== FORMAT || typeof file.iv !== 'string' || typeof file.tag !== 'string' || typeof file.ciphertext !== 'string') {
    throw new Error('Backup file format is invalid');
  }
  const iv = Buffer.from(file.iv, 'base64');
  const tag = Buffer.from(file.tag, 'base64');
  if (iv.length !== 12 || tag.length !== 16) throw new Error('Backup encryption metadata is invalid');
  const decipher = createDecipheriv('aes-256-gcm', key32(key), iv);
  decipher.setAAD(Buffer.from(FORMAT));
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(Buffer.from(file.ciphertext, 'base64')), decipher.final()]);
  try {
    const snapshot: unknown = JSON.parse(plaintext.toString('utf8'));
    validateSnapshot(snapshot, validator);
    return snapshot;
  } finally {
    plaintext.fill(0);
  }
}

function writeBackup(dir: string, snapshot: LogicalSnapshot, key: Buffer, kind: BackupRecord['kind']): BackupRecord {
  const manifest = readManifest(dir);
  const createdAt = new Date().toISOString();
  const file = `${createdAt.replace(/[:.]/g, '-')}-${randomUUID()}.hbbak`;
  const path = join(dir, file);
  const bytes = encrypt(snapshot, key);
  const record: BackupRecord = { path, sha256: sha256(bytes), createdAt, kind };
  atomicWrite(path, bytes);
  try {
    manifest.backups.push({ file, sha256: record.sha256, createdAt, kind });
    atomicWrite(join(dir, MANIFEST), Buffer.from(JSON.stringify(manifest, null, 2)));
  } catch (error) {
    rmSync(path, { force: true });
    throw error;
  }
  return record;
}

export function createEncryptedBackup(db: DatabaseSync, options: BackupOptions): BackupRecord {
  const dir = requireDirectory(options.destinationDir);
  const key = key32(options.keyStore.getOrCreateKey());
  db.exec('BEGIN IMMEDIATE');
  try {
    const snapshot = snapshotInTransaction(db, options.validateState);
    const record = writeBackup(dir, snapshot, key, 'scheduled');
    db.exec('COMMIT');
    return record;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export function restoreEncryptedBackup(db: DatabaseSync, backupPath: string, options: BackupOptions): RestoreResult {
  const dir = requireDirectory(options.destinationDir);
  const absolute = resolve(backupPath);
  if (absolute !== backupPath || resolve(absolute, '..') !== dir) throw new Error('Backup must be in the approved destination');
  const manifest = readManifest(dir);
  const entry = manifest.backups.find((item) => join(dir, item.file) === absolute);
  if (!entry) throw new Error('Backup is not listed in the manifest');
  const bytes = readFileSync(absolute);
  if (sha256(bytes) !== entry.sha256) throw new Error('Backup hash does not match the manifest');
  const key = key32(options.keyStore.getKey());
  const target = decrypt(bytes, key, options.validateState);
  db.exec('BEGIN IMMEDIATE');
  try {
    const current = snapshotInTransaction(db, options.validateState);
    const recoveryBackup = writeBackup(dir, current, key, 'pre-restore');
    const restoredRevision = Math.max(current.revision, target.revision) + 1;
    db.prepare('UPDATE state SET payload = ?, revision = ? WHERE id = 1').run(JSON.stringify(target.state), restoredRevision);
    const currentMeta = current.syncMeta as Record<string, any>;
    const restoredMeta = target.syncMeta as Record<string, any>;
    const days = new Set([...Object.keys(currentMeta.attemptDays ?? {}), ...Object.keys(restoredMeta.attemptDays ?? {})]);
    restoredMeta.attemptDays = Object.fromEntries([...days].map(day => [day, Math.max(currentMeta.attemptDays?.[day] ?? 0, restoredMeta.attemptDays?.[day] ?? 0)]));
    if (currentMeta.lastAttempt && (!restoredMeta.lastAttempt || currentMeta.lastAttempt > restoredMeta.lastAttempt)) restoredMeta.lastAttempt = currentMeta.lastAttempt;
    db.prepare('UPDATE sync_meta SET payload = ? WHERE id = 1').run(JSON.stringify(restoredMeta));
    db.exec('COMMIT');
    return { revision: restoredRevision, recoveryBackup };
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export class MacKeychainBackupKeyStore implements BackupKeyStore {
  getKey(): Buffer {
    let encoded: string;
    try {
      encoded = execFileSync('/usr/bin/security', ['find-generic-password', '-s', KEYCHAIN_SERVICE, '-a', KEYCHAIN_ACCOUNT, '-w'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch (error) {
      if ((error as { status?: number }).status === 44) throw new Error('Backup key is missing from macOS Keychain');
      throw new Error('Backup key could not be read from macOS Keychain');
    }
    return key32(Buffer.from(encoded, 'base64'));
  }

  getOrCreateKey(): Buffer {
    try {
      return this.getKey();
    } catch (error) {
      if (!(error instanceof Error) || error.message !== 'Backup key is missing from macOS Keychain') throw error;
      const key = randomBytes(32);
      const command = `add-generic-password -U -s ${JSON.stringify(KEYCHAIN_SERVICE)} -a ${KEYCHAIN_ACCOUNT} -w ${key.toString('base64')}\n`;
      execFileSync('/usr/bin/security', ['-q','-i'], { input: command, stdio: ['pipe', 'ignore', 'ignore'] });
      return key;
    }
  }
}
