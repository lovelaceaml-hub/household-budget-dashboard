import type {BudgetState,Snapshot}from '../shared/domain.js';
export type View='paychecks'|'today'|'transactions'|'budget'|'bills'|'debt'|'savings'|'review'|'connections'|'more';
export interface PanelProps {state:BudgetState;snapshot:Snapshot;month:string;asOf:string;busy:boolean;fixtureMode:boolean;save:(state:BudgetState)=>Promise<void>;refresh:()=>Promise<void>;notify:(message:string)=>void;navigate:(view:View)=>void;}
export const money=(value:number|null|undefined)=>value==null?'Unknown':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(value/100);
export const dateLabel=(value:string|null|undefined)=>value?new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'}).format(new Date(value+'T12:00:00Z')):'Unknown';
export const newId=()=>crypto.randomUUID();
/** Parses typed dollars into integer cents from the digit string. Accepts a leading $ and thousands commas. */
export function centsInput(value:FormDataEntryValue|null,unknown=true):number|null{
  const raw=String(value??'').trim();
  if(!raw){if(unknown)return null;return 0;}
  const match=/^(-?)\$?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(raw);
  if(!match)throw new Error('Enter dollars like 1200 or 1,200.50, with no more than two decimal places.');
  const whole=match[2].replaceAll(',',''),fraction=(match[3]??'').padEnd(2,'0');
  const digits=BigInt(whole)*100n+BigInt(fraction);
  if(digits>BigInt(Number.MAX_SAFE_INTEGER))throw new Error('Amount is too large.');
  const n=Number(digits);
  return match[1]==='-'&&n!==0?-n:n;
}
export function showError(error:unknown):string{return error instanceof Error?error.message:'This change could not be saved.';}
