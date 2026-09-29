import {useCallback,useEffect,useRef,useState} from 'react';
import type {BudgetState,Snapshot} from '../shared/domain.js';
import {buildSnapshot} from '../shared/calculations.js';
import {approvedFixture} from './fixture.js';
import {request} from './api.js';
import type {PanelProps,View} from './model.js';
import Home from './Home.js';
import Review from './Review.js';
import Transactions from './Transactions.js';
import Connections from './Connections.js';
import Budget from './Budget.js';
import Obligations from './Obligations.js';
import Debt from './Debt.js';
import Savings from './Savings.js';

const links:[View,string][]=[['today','Today'],['transactions','Transactions'],['budget','Budget / Paychecks'],['bills','Bills + Subscriptions + BNPL'],['debt','Debt / Credit'],['savings','Savings'],['review','Review + Export'],['connections','Connections']];
const phoneLinks:[View,string][]=[['today','Today'],['transactions','Review'],['budget','Budget'],['more','More']];
const screens:Record<string,{symbol:string;title:string;body:string;action:string;go:View|'retry'}>={
  empty:{symbol:'0',title:'No transactions yet',body:'This month has no sample imports. You can add a fictional manual purchase or return to Today.',action:'Add a sample purchase',go:'transactions'},
  loading:{symbol:'…',title:'Checking sample sources',body:'The local preview is showing a loading state. No account is contacted and no financial data is requested.',action:'Continue to Today',go:'today'},
  error:{symbol:'!',title:'Sample refresh unavailable',body:'The previous fictional snapshot remains visible. Retry the demo refresh, or continue with manual entries.',action:'Retry demo refresh',go:'retry'},
  success:{symbol:'✓',title:'Paycheck plan saved',body:'The fictional October 9 allocation is ready for review. Income and the full bill list still need confirmation before a safe-to-pay answer.',action:'Review the snapshot',go:'review'}
};
const localToday=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
const monthTitle=(m:string)=>new Intl.DateTimeFormat('en-US',{month:'long',timeZone:'UTC'}).format(new Date(`${m}-01T12:00:00Z`));
function getView():View{const v=location.hash.slice(1);return links.some(([id])=>id===v)?v as View:'today';}
function StateScreen({kind,navigate}:{kind:string;navigate:(v:View)=>void}){const d=screens[kind];return <div className={`state-screen ${kind}`}><div className="kicker">{kind} state · fictional prototype</div><div className="symbol" aria-hidden="true">{d.symbol}</div><h1>{d.title}</h1><p>{d.body}</p>{kind==='loading'&&<><div className="skeleton long"/><div className="skeleton"/><div className="skeleton short"/></>}<button className="primary" onClick={()=>navigate(d.go==='retry'?'connections':d.go)}>{d.action}</button><button className="quiet" onClick={()=>navigate('today')}>Return to Today</button></div>;}
export default function App(){
  const params=new URLSearchParams(location.search);
  const fixtureMode=['money-desk-v1','approved'].includes(params.get('fixture')??'');
  const [state,setState]=useState<BudgetState|null>(()=>fixtureMode?approvedFixture():null);
  const [snapshot,setSnapshot]=useState<Snapshot|null>(()=>fixtureMode?buildSnapshot(approvedFixture(),'2026-10','2026-10-06'):null);
  const [revision,setRevision]=useState(0);
  const [month,setMonth]=useState(fixtureMode?'2026-10':localToday().slice(0,7));
  const [asOf,setAsOf]=useState(fixtureMode?'2026-10-06':localToday());
  const [view,setView]=useState<View>(getView);
  const [busy,setBusy]=useState(false);
  const [problem,setProblem]=useState('');
  const [conflict,setConflict]=useState(false);
  const [toast,setToast]=useState('');
  const [fixtureScreen,setFixtureScreen]=useState(params.get('state')??'action');
  const initialMonthResolved=useRef(false);
  const notify=useCallback((message:string)=>{setToast(message);window.setTimeout(()=>setToast(''),4500);},[]);
  const load=useCallback(async()=>{
    if(fixtureMode){const seed=approvedFixture();setState(seed);setSnapshot(buildSnapshot(seed,month,asOf));setProblem('');return;}
    setBusy(true);
    try{await request('/api/session');const current=await request<{state:BudgetState;revision:number}>('/api/state');setState(current.state);setRevision(current.revision);if(!initialMonthResolved.current){initialMonthResolved.current=true;if(current.state.settings.budgetStart>month){setMonth(current.state.settings.budgetStart);return;}}const calc=await request<Snapshot>(`/api/snapshot?month=${encodeURIComponent(month)}&asOf=${encodeURIComponent(asOf)}`);setSnapshot(calc);setProblem('');setConflict(false);}catch(error){setProblem(error instanceof Error?error.message:'The local dashboard could not be loaded.');}finally{setBusy(false);}
  },[fixtureMode,month,asOf]);
  useEffect(()=>{void load();},[load]);
  useEffect(()=>{const sync=()=>{setView(getView());setFixtureScreen(new URLSearchParams(location.search).get('state')??'action');};window.addEventListener('hashchange',sync);window.addEventListener('popstate',sync);return()=>{window.removeEventListener('hashchange',sync);window.removeEventListener('popstate',sync);};},[]);
  const navigate=useCallback((v:View)=>{if(fixtureMode){const url=new URL(location.href);url.searchParams.set('state','action');url.hash=v;history.replaceState(null,'',url);}else history.replaceState(null,'',`#${v}`);setFixtureScreen('action');setView(v);window.scrollTo({top:0,behavior:'instant'});requestAnimationFrame(()=>document.querySelector<HTMLElement>('#content')?.focus({preventScroll:true}));},[fixtureMode]);
  const save=useCallback(async(next:BudgetState)=>{
    if(fixtureMode){setState(next);setSnapshot(buildSnapshot(next,month,asOf));return;}
    setBusy(true);
    try{const result=await request<{state:BudgetState;revision:number}>('/api/state','PUT',{state:next,revision});setRevision(result.revision);setState(result.state);setSnapshot(buildSnapshot(result.state,month,asOf));setConflict(false);setProblem('');}
    catch(error){const message=error instanceof Error?error.message:'This edit could not be saved.';setProblem(`This edit was not saved. Your saved records remain unchanged. ${message}`);if(/revision|conflict|stale|budget changed|reload before saving/i.test(message))setConflict(true);throw error;}
    finally{setBusy(false);}
  },[fixtureMode,month,asOf,revision]);
  const refresh=useCallback(async()=>{if(fixtureMode){if(state)setSnapshot(buildSnapshot(state,month,asOf));return;}await load();},[fixtureMode,state,month,asOf,load]);
  const props:PanelProps|null=state&&snapshot?{state,snapshot,month,asOf,busy,fixtureMode,save,refresh,notify,navigate}:null;
  const rendered=!!props;
  const selected=fixtureMode&&screens[fixtureScreen]?fixtureScreen:null;
  return <><div className="app" {...(fixtureMode&&rendered?{'data-design-ready':'true'}:{})}><aside className="side"><div className="wordmark">Money Desk<small>Household control room</small></div><nav className="nav" aria-label={fixtureMode?'Preview sections':'Money Desk sections'}>{links.map(([id,label])=><button type="button" key={id} onClick={()=>navigate(id)} aria-current={view===id?'page':undefined}>{label}</button>)}</nav><div className="side-bottom">{fixtureMode?<><span className="fixture-mark">Fictional prototype</span><p>Local sample only. No account connection or real financial data.</p><a href="/docs/design/directions/index.html">View design directions</a></>:<><p>Private local workspace. Financial records stay on this Mac.</p><button className="quiet side-refresh" onClick={()=>void refresh()}>Refresh dashboard</button></>}</div></aside><div className="main"><header className="utility"><div><strong>{new Intl.DateTimeFormat('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(`${asOf}T12:00:00Z`)).toUpperCase()}</strong><span>{monthTitle(month)} planning workspace</span></div>{fixtureMode?<span className="fixture-mark">Fictional prototype</span>:<div className="period-controls"><label className="month-picker">Month <input aria-label="Planning month" type="month" value={month} onChange={e=>{if(/^\d{4}-\d{2}$/.test(e.target.value))setMonth(e.target.value);}}/></label><label className="month-picker">As of <input aria-label="Snapshot date" type="date" value={asOf} onChange={e=>{if(/^\d{4}-\d{2}-\d{2}$/.test(e.target.value))setAsOf(e.target.value);}}/></label></div>}</header><main id="content" tabIndex={-1}>{problem&&<div className="alert" role="alert">{problem} {conflict&&<button className="secondary" onClick={()=>void load()}>Discard edits and load latest</button>}{!state&&<button className="secondary" onClick={()=>void load()}>Retry</button>}</div>}{selected?<StateScreen kind={selected} navigate={navigate}/>:props?view==='today'?<Home {...props}/>:view==='transactions'?<Transactions {...props}/>:view==='budget'?<Budget {...props}/>:view==='bills'?<Obligations {...props}/>:view==='debt'?<Debt {...props}/>:view==='savings'?<Savings {...props}/>:view==='review'?<Review {...props}/>:view==='connections'?<Connections {...props}/>:<><header className="pagehead"><div><div className="kicker">Workspace</div><h1>All money areas</h1><p>Choose a section of {fixtureMode?'this fictional prototype':'your local dashboard'}.</p></div></header><div className="stack panel">{links.map(([id,label])=><button className="secondary" key={id} onClick={()=>navigate(id)}>{label}</button>)}</div></>:<div className="state-screen loading" role="status"><div className="symbol">…</div><h1>Loading your workspace</h1><p>Checking the private local service.</p></div>}</main><footer className="foot">{fixtureMode?'Money Desk is a selected, clickable design prototype. All values, purchases, debts, and statuses are fictional fixtures. Actual Excel export is pending production implementation.':'Money Desk is private to this Mac. Check source dates and missing evidence before making payment decisions.'}</footer></div></div><nav className="mobile-nav" aria-label={fixtureMode?'Phone preview sections':'Phone sections'}>{phoneLinks.map(([id,label])=><button type="button" key={id} onClick={()=>navigate(id)} aria-current={view===id||id==='more'&&!['today','transactions','budget'].includes(view)?'page':undefined}>{label}</button>)}</nav><div className={`toast ${toast?'show':''}`} role="status" aria-live="polite">{toast}</div></>;
}
