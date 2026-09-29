import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, chmodSync } from 'node:fs';
import { dirname } from 'node:path';
import { emptyState, type BudgetState } from '../shared/domain.js';
import { validateState } from '../shared/validation.js';
export class ConflictError extends Error {}
export class BudgetDatabase {
 readonly db:DatabaseSync;
 constructor(path:string){if(path!==':memory:'){mkdirSync(dirname(path),{recursive:true,mode:0o700});}this.db=new DatabaseSync(path);this.db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;');const v=this.db.prepare('PRAGMA user_version').get() as {user_version:number};if(v.user_version>1)throw new Error('Database version is newer than this app');this.db.exec('CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL, revision INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS sync_meta (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL); PRAGMA user_version=1;');this.db.prepare('INSERT OR IGNORE INTO state VALUES(1,?,0)').run(JSON.stringify(emptyState()));this.db.prepare('INSERT OR IGNORE INTO sync_meta VALUES(1,?)').run('{}');if(path!==':memory:')chmodSync(path,0o600);}
 load(){const row=this.db.prepare('SELECT payload,revision FROM state WHERE id=1').get() as {payload:string;revision:number};return {state:validateState(JSON.parse(row.payload)),revision:row.revision};}
 save(input:unknown,expectedRevision:number){const state=validateState(input);if(!Number.isSafeInteger(expectedRevision))throw new ConflictError();const result=this.db.prepare('UPDATE state SET payload=?,revision=revision+1 WHERE id=1 AND revision=?').run(JSON.stringify(state),expectedRevision);if(result.changes!==1)throw new ConflictError();return this.load();}
 loadSyncMeta<T=Record<string,unknown>>():T {return JSON.parse((this.db.prepare('SELECT payload FROM sync_meta WHERE id=1').get() as {payload:string}).payload);}
 saveSyncMeta(meta:unknown){this.db.prepare('UPDATE sync_meta SET payload=? WHERE id=1').run(JSON.stringify(meta));}
 commitSync(state:BudgetState,meta:unknown,expectedRevision:number){this.db.exec('BEGIN IMMEDIATE');try{const out=this.save(state,expectedRevision);this.saveSyncMeta(meta);this.db.exec('COMMIT');return out;}catch(e){this.db.exec('ROLLBACK');throw e;}}
 close(){this.db.close();}
}
