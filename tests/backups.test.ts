import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createEncryptedBackup, restoreEncryptedBackup, type BackupOptions } from '../src/server/backups.js';
import { emptyState } from '../src/shared/domain.js';

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), 'budget-backup-test-'));
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE state (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL, revision INTEGER NOT NULL)');
  db.exec('CREATE TABLE sync_meta (id INTEGER PRIMARY KEY CHECK (id = 1), payload TEXT NOT NULL)');
  db.exec('PRAGMA user_version = 1');
  const state = emptyState();
  db.prepare('INSERT INTO state (id, payload, revision) VALUES (1, ?, 0)').run(JSON.stringify(state));
  db.prepare('INSERT INTO sync_meta (id, payload) VALUES (1, ?)').run(JSON.stringify({ attempts: [] }));
  const key = randomBytes(32);
  const options: BackupOptions = {
    destinationDir: dir,
    keyStore: { getOrCreateKey: () => key, getKey: () => key },
    validateState: (value) => assert.equal((value as { schemaVersion?: number }).schemaVersion, 1),
  };
  return { db, dir, options, cleanup: () => { db.close(); rmSync(dir, { recursive: true, force: true }); } };
}

function stateRow(db: DatabaseSync): { payload: string; revision: number } {
  return db.prepare('SELECT payload, revision FROM state WHERE id = 1').get() as { payload: string; revision: number };
}

test('backup writes encrypted logical state and restores it with retained recovery copy', () => {
  const f = fixture();
  try {
    const backup = createEncryptedBackup(f.db, f.options);
    const raw = readFileSync(backup.path, 'utf8');
    assert.doesNotMatch(raw, /"accounts"|"attempts"|"budgetStart"/);
    assert.deepEqual(readdirSync(f.dir).sort(), ['backup-manifest.json', backup.path.split('/').at(-1)!].sort());
    const changed = emptyState();
    changed.settings.budgetStart = '2026-11';
    f.db.prepare('UPDATE state SET payload = ?, revision = 1 WHERE id = 1').run(JSON.stringify(changed));
    const restored = restoreEncryptedBackup(f.db, backup.path, f.options);
    assert.equal(restored.revision, 2);
    assert.equal(JSON.parse(stateRow(f.db).payload).settings.budgetStart, '2026-10');
    assert.equal(stateRow(f.db).revision, 2);
    assert.equal(restored.recoveryBackup.kind, 'pre-restore');
    assert.ok(readFileSync(restored.recoveryBackup.path, 'utf8').includes('ciphertext'));
  } finally { f.cleanup(); }
});

test('tampered archive and wrong key leave database unchanged', () => {
  const f = fixture();
  try {
    const backup = createEncryptedBackup(f.db, f.options);
    const original = stateRow(f.db);
    const wrong: BackupOptions = { ...f.options, keyStore: { getKey: () => randomBytes(32), getOrCreateKey: () => randomBytes(32) } };
    assert.throws(() => restoreEncryptedBackup(f.db, backup.path, wrong));
    assert.deepEqual(stateRow(f.db), original);
    const bytes = readFileSync(backup.path);
    bytes[bytes.length - 10] ^= 1;
    writeFileSync(backup.path, bytes);
    assert.throws(() => restoreEncryptedBackup(f.db, backup.path, f.options), /hash/);
    assert.deepEqual(stateRow(f.db), original);
  } finally { f.cleanup(); }
});

test('invalid state or database schema prevents replacement and backup', () => {
  const f = fixture();
  try {
    f.db.prepare('UPDATE state SET payload = ? WHERE id = 1').run(JSON.stringify({ schemaVersion: 1 }));
    assert.throws(() => createEncryptedBackup(f.db, f.options), /incomplete/);
    assert.deepEqual(readdirSync(f.dir), []);
    f.db.exec('PRAGMA user_version = 2');
    assert.throws(() => createEncryptedBackup(f.db, f.options), /schema version/);
    assert.deepEqual(readdirSync(f.dir), []);
  } finally { f.cleanup(); }
});

test('sync metadata containing a credential is never archived', () => {
  const f = fixture();
  try {
    f.db.prepare('UPDATE sync_meta SET payload = ? WHERE id = 1').run(JSON.stringify({ accessUrl: 'fictional-secret' }));
    assert.throws(() => createEncryptedBackup(f.db, f.options), /credential field/);
    assert.deepEqual(readdirSync(f.dir), []);
  } finally { f.cleanup(); }
});

test('restore cannot reset the persisted provider request budget',()=>{const f=fixture();try{f.db.prepare('UPDATE sync_meta SET payload=? WHERE id=1').run(JSON.stringify({attemptDays:{'2026-10-01':2}}));const backup=createEncryptedBackup(f.db,f.options);f.db.prepare('UPDATE sync_meta SET payload=? WHERE id=1').run(JSON.stringify({attemptDays:{'2026-10-01':24},lastAttempt:'2026-10-01T12:00:00Z'}));restoreEncryptedBackup(f.db,backup.path,f.options);const meta=JSON.parse((f.db.prepare('SELECT payload FROM sync_meta WHERE id=1').get() as {payload:string}).payload);assert.equal(meta.attemptDays['2026-10-01'],24);assert.equal(meta.lastAttempt,'2026-10-01T12:00:00Z');}finally{f.cleanup();}});
