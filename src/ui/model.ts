import type {BudgetState,Snapshot}from '../shared/domain.js';
export type View='paychecks'|'today'|'transactions'|'budget'|'bills'|'debt'|'savings'|'review'|'connections'|'more';
export interface PanelProps {state:BudgetState;snapshot:Snapshot;month:string;asOf:string;busy:boolean;fixtureMode:boolean;save:(state:BudgetState)=>Promise<void>;refresh:()=>Promise<void>;notify:(message:string)=>void;navigate:(view:View)=>void;}
export const money=(value:number|null|undefined)=>value==null?'Unknown':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(value/100);
export const dateLabel=(value:string|null|undefined)=>value?new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z')):'Unknown';
export const newId=()=>crypto.randomUUID();
export function centsInput(value:FormDataEntryValue|null,unknown=true):number|null{const s=String(value??'').trim();if(!s){if(unknown)return null;return 0;}if(!/^-?\d+(?:\.\d{1,2})?$/.test(s))throw new Error('Enter dollars with no more than two decimal places.');const n=Math.round(Number(s)*100);if(!Number.isSafeInteger(n))throw new Error('Amount is too large.');return n;}
export function showError(error:unknown):string{return error instanceof Error?error.message:'This change could not be saved.';}
