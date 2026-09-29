import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import type {BudgetState,Snapshot} from '../shared/domain.js';
import {buildSnapshot} from '../shared/calculations.js';
import {approvedFixture} from './fixture.js';
import {request} from './api.js';
import type {PanelProps,View} from './model.js';
import Home from './Home.js';
import {Icon} from './Icons.js';
import {workspaceSummary} from '../shared/workspace.js';
import Review from './Review.js';
import Transactions from './Transactions.js';
import Connections from './Connections.js';
import Budget from './Budget.js';
import Obligations from './Obligations.js';
import Debt from './Debt.js';
import Savings from './Savings.js';

const links:[View,string][]=[['today','Overview'],['budget','Monthly budget'],['paychecks','Paychecks'],['transactions','Transactions'],['bills','Bills & subscriptions'],['debt','Debt & credit'],['savings','Savings'],['review','Review & export'],['connections','Accounts & connection']];
const phoneLinks:[View,string][]=[['today','Overview'],['budget','Budget'],['paychecks','Paychecks'],['more','More']];
const screens:Record<string,{symbol:string;title:string;body:string;action:string;go:View|'retry'}>={
  empty:{symbol:'0',title:'No transactions yet',body:'This month has no sample imports. You can add a fictional manual purchase or return to Today.',action:'Add a sample purchase',go:'transactions'},
  loading:{symbol:'…',title:'Checking sample sources',body:'The local preview is showing a loading state. No account is contacted and no financial data is requested.',action:'Continue to Today',go:'today'},
  error:{symbol:'!',title:'Sample refresh unavailable',body:'The previous fictional snapshot remains visible. Retry the demo refresh, or continue with manual entries.',action:'Retry demo refresh',go:'retry'},
  success:{symbol:'✓',title:'Paycheck plan saved',body:'The fictional October 9 allocation is ready for review. Income and the full bill list still need confirmation before a safe-to-pay answer.',action:'Review the snapshot',go:'review'}
};
const localToday=()=>{const parts=new Intl.DateTimeFormat('en-US',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return `${parts.find(p=>p.type==='year')!.value}-${parts.find(p=>p.type==='month')!.value}-${parts.find(p=>p.type==='day')!.value}`;};
const monthTitle=(m:string)=>new Intl.DateTimeFormat('en-US',{month:'long',timeZone:'UTC'}).format(new Date(`${m}-01T12:00:00Z`));
function getView():View{const v=location.hash.slice(1);return v==='more'||links.some(([id])=>id===v)?v as View:'today';}
function StateScreen({kind,navigate}:{kind:string;navigate:(v:View)=>void}){const d=screens[kind];return <div className={`state-screen ${kind}`}><div className="kicker">{kind} state · fictional prototype</div><div className="symbol" aria-hidden="true">{d.symbol}</div><h1>{d.title}</h1><p>{d.body}</p>{kind==='loading'&&<><div className="skeleton long"/><div className="skeleton"/><div className="skeleton short"/></>}<button className="primary" onClick={()=>navigate(d.go==='retry'?'connections':d.go)}>{d.action}</button><button className="quiet" onClick={()=>navigate('today')}>Return to Today</button></div>;}
export default function App(){
  const params=new URLSearchParams(location.search);
  const fixtureMode=['money-desk-v1','approved'].includes(params.get('fixture')??'');
  const [state,setState]=useState<BudgetState|null>(()=>fixtureMode?approvedFixture():null);
  const [revision,setRevision]=useState(0);
  const [month,setMonth]=useState(fixtureMode?'2026-10':localToday().slice(0,7));
  const [asOf,setAsOf]=useState(fixtureMode?'2026-10-06':localToday());
  const snapshot=useMemo(()=>state?buildSnapshot(state,month,asOf):null,[state,month,asOf]);
  const loadEpoch=useRef(0);
  const toastTimer=useRef<number|undefined>(undefined);
  const [view,setView]=useState<View>(getView);
  const [busy,setBusy]=useState(false);
  const [problem,setProblem]=useState('');
  const [conflict,setConflict]=useState(false);
  const [toast,setToast]=useState('');
  const [fixtureScreen,setFixtureScreen]=useState(params.get('state')??'action');
  const initialMonthResolved=useRef(false);
  const notify=useCallback((message:string)=>{setToast(message);window.clearTimeout(toastTimer.current);toastTimer.current=window.setTimeout(()=>setToast(''),6000);},[]);
  const load=useCallback(async()=>{
    const epoch=++loadEpoch.current;
    if(fixtureMode){setState(approvedFixture());setProblem('');return;}
    setBusy(true);
    try{await request('/api/session');const current=await request<{state:BudgetState;revision:number}>('/api/state');if(epoch!==loadEpoch.current)return;setState(current.state);setRevision(current.revision);if(!initialMonthResolved.current){initialMonthResolved.current=true;setMonth(previous=>current.state.settings.budgetStart>previous?current.state.settings.budgetStart:previous);}setProblem('');setConflict(false);}catch(error){if(epoch===loadEpoch.current)setProblem(error instanceof Error?error.message:'The local dashboard could not be loaded.');}finally{if(epoch===loadEpoch.current)setBusy(false);}
  },[fixtureMode]);
  useEffect(()=>{void load();},[load]);
  useEffect(()=>{const sync=()=>{setView(getView());setFixtureScreen(new URLSearchParams(location.search).get('state')??'action');};window.addEventListener('hashchange',sync);window.addEventListener('popstate',sync);return()=>{window.removeEventListener('hashchange',sync);window.removeEventListener('popstate',sync);};},[]);
  const navigate=useCallback((v:View)=>{if(fixtureMode){const url=new URL(location.href);url.searchParams.set('state','action');url.hash=v;history.replaceState(null,'',url);}else if(location.hash!==`#${v}`)history.pushState(null,'',`#${v}`);setFixtureScreen('action');setView(v);window.scrollTo({top:0,behavior:'instant'});requestAnimationFrame(()=>document.querySelector<HTMLElement>('#content')?.focus({preventScroll:true}));},[fixtureMode]);
  const save=useCallback(async(next:BudgetState)=>{
    if(fixtureMode){setState(next);return;}
    ++loadEpoch.current;setBusy(true);
    try{const result=await request<{state:BudgetState;revision:number}>('/api/state','PUT',{state:next,revision});++loadEpoch.current;setRevision(result.revision);setState(result.state);setConflict(false);setProblem('');}
    catch(error){const message=error instanceof Error?error.message:'This edit could not be saved.';setProblem(`This edit was not saved. Your saved records remain unchanged. ${message}`);if(/revision|conflict|stale|budget changed|reload before saving/i.test(message))setConflict(true);throw error;}
    finally{setBusy(false);}
  },[fixtureMode,month,asOf,revision]);
  const refresh=useCallback(async()=>{if(fixtureMode)return;await load();},[fixtureMode,state,month,asOf,load]);
  const props:PanelProps|null=state&&snapshot?{state,snapshot,month,asOf,busy,fixtureMode,save,refresh,notify,navigate}:null;
  const rendered=!!props;
  const summary=state&&snapshot?workspaceSummary(state,snapshot):null;
  const selected=fixtureMode&&screens[fixtureScreen]?fixtureScreen:null;
  return <><a className="skip-link" href="#content" onClick={event=>{event.preventDefault();document.getElementById('content')?.focus();}}>Skip to workspace</a><div className="app" {...(fixtureMode&&rendered?{'data-design-ready':'true'}:{})}><aside className="side"><div className="wordmark"><span className="brand-icon"><Icon name="budget" size={25}/></span><div>Money Desk<small>Your household, in balance</small></div></div><span className="nav-group">Workspace</span><nav className="nav" aria-label={fixtureMode?'Preview sections':'Money Desk sections'}>{links.map(([id,label])=><button type="button" key={id} onClick={()=>navigate(id)} aria-current={view===id?'page':undefined}><Icon name={id}/><span>{label}</span>{id==='transactions'&&!!summary?.reviewCount&&<span className="nav-count" aria-hidden="true">{summary.reviewCount}</span>}</button>)}</nav><div className="side-bottom">{fixtureMode?<><span className="fixture-mark">Fictional prototype</span><p>Local sample only. No account connection or real financial data.</p><a href="/docs/design/directions/index.html">View design directions</a></>:<><p className="privacy-label"><Icon name="lock" size={15}/>Private on your Mac</p><button className="quiet side-refresh" onClick={()=>void refresh()}><Icon name="refresh" size={16}/>Refresh dashboard</button></>}</div></aside><div className="main"><header className="utility"><div><strong>{new Intl.DateTimeFormat('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric',timeZone:'UTC'}).format(new Date(`${asOf}T12:00:00Z`)).toUpperCase()}</strong><span>{monthTitle(month)} planning workspace{busy?' · Saving / loading':''}</span></div>{fixtureMode?<span className="fixture-mark">Fictional prototype</span>:<div className="period-controls"><label className="month-picker">Month <input aria-label="Planning month" type="month" value={month} onChange={e=>{if(/^\d{4}-\d{2}$/.test(e.target.value))setMonth(e.target.value);}}/></label><label className="month-picker">As of <input aria-label="Snapshot date" type="date" value={asOf} onChange={e=>{if(/^\d{4}-\d{2}-\d{2}$/.test(e.target.value))setAsOf(e.target.value);}}/></label></div>}</header><main id="content" tabIndex={-1}>{problem&&<div className="alert" role="alert">{problem} {conflict&&<button className="secondary" onClick={()=>void load()}>Discard edits and load latest</button>}{!state&&<button className="secondary" onClick={()=>void load()}>Retry</button>}</div>}{selected?<StateScreen kind={selected} navigate={navigate}/>:props?view==='today'?<Home {...props}/>:view==='transactions'?<Transactions {...props}/>:view==='budget'||view==='paychecks'?<Budget key={view} {...props} initialTab={view==='paychecks'?'paycheck':'monthly'}/>:view==='bills'?<Obligations {...props}/>:view==='debt'?<Debt {...props}/>:view==='savings'?<Savings {...props}/>:view==='review'?<Review {...props}/>:view==='connections'?<Connections {...props}/>:<><header className="pagehead"><div><div className="kicker">Workspace</div><h1>All money areas</h1><p>Choose a section of {fixtureMode?'this fictional prototype':'your local dashboard'}.</p></div></header><div className="stack panel">{links.map(([id,label])=><button className="secondary" key={id} onClick={()=>navigate(id)}>{label}</button>)}</div></>:<div className="state-screen loading" role="status"><div className="symbol">…</div><h1>Loading your workspace</h1><p>Checking the private local service.</p></div>}</main><footer className="foot">{fixtureMode?'Money Desk is a selected, clickable design prototype. All values, purchases, debts, and statuses are fictional fixtures. Use the connected fictional service to test the Excel export.':'Money Desk is private to this Mac. Check source dates and missing evidence before making payment decisions.'}</footer></div></div><nav className="mobile-nav" aria-label={fixtureMode?'Phone preview sections':'Phone sections'}>{phoneLinks.map(([id,label])=><button type="button" key={id} onClick={()=>navigate(id)} aria-current={view===id||id==='more'&&!['today','budget','paychecks'].includes(view)?'page':undefined}><Icon name={id}/><span>{label}</span>{id==='transactions'&&!!summary?.reviewCount&&<span className="nav-count" aria-hidden="true">{summary.reviewCount}</span>}</button>)}</nav><div className={`toast ${toast?'show':''}`} role="status" aria-live="polite">{toast}</div></>;
}
