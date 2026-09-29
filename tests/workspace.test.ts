import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyState} from '../src/shared/domain.js';
import {buildSnapshot} from '../src/shared/calculations.js';
import {workspaceSummary} from '../src/shared/workspace.js';
const summary=(state:ReturnType<typeof emptyState>)=>workspaceSummary(state,buildSnapshot(state,'2026-10','2026-10-06'));
test('household payday combines same-date receipts without treating estimates as cash',()=>{
 const s=emptyState();s.paychecks=[{id:'one',date:'2026-10-09',netCents:100000,confirmed:true,received:false,givingWithheldCents:0,allocations:[]},{id:'two',date:'2026-10-09',netCents:30000,confirmed:false,received:false,givingWithheldCents:0,allocations:[]},{id:'later',date:'2026-10-23',netCents:100000,confirmed:false,received:false,givingWithheldCents:0,allocations:[]}];
 const before=JSON.stringify(s),w=summary(s);assert.equal(w.nextPayday,'2026-10-09');assert.equal(w.paycheckCents,130000);assert.equal(w.paycheckEstimated,true);assert.deepEqual(w.paycheckIds,['one','two']);assert.equal(buildSnapshot(s,'2026-10','2026-10-06').availableCents,null);assert.equal(JSON.stringify(s),before);
 s.paychecks[1].netCents=null;assert.equal(summary(s).paycheckCents,null);
});
test('review inbox counts each uncertain movement once across overlapping issues',()=>{
 const s=emptyState();s.transactions=[{id:'unclear',accountId:'fictional',date:'2026-10-01',description:'Fictional purchase',amountCents:-1000,currency:'USD',kind:'expense',status:'posted',source:'simplefin',cashReflected:true,classificationReviewed:false,pendingId:'review-required'}];
 assert.equal(summary(s).reviewCount,1);assert.equal(summary(s).queue.find(x=>x.id==='movements')?.count,1);
 s.transactions[0]={...s.transactions[0],classificationReviewed:true,pendingId:undefined,categoryId:'food'};assert.equal(summary(s).reviewCount,0);
});
test('future-dated, missing and failed balances are never labeled fresh',()=>{
 const s=emptyState();s.accounts=[{id:'a',name:'Fictional',type:'checking',currency:'USD',balanceCents:0,balanceDate:'2026-10-06',complete:true},{id:'b',name:'Future',type:'checking',currency:'USD',balanceCents:0,balanceDate:'2026-10-07',complete:true},{id:'c',name:'Failure',type:'checking',currency:'USD',balanceCents:1000,balanceDate:'2026-10-06',complete:false,error:'Fictional connection error'},{id:'d',name:'Missing date',type:'checking',currency:'USD',balanceCents:null,balanceDate:null,complete:false}];
 assert.equal(summary(s).freshAccounts,1);assert.equal(summary(s).queue.find(x=>x.id==='freshness')?.count,3);
});
