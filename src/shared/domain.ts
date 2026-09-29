/** Money is integer USD cents. Dates use YYYY-MM-DD; timestamps use ISO UTC. */
export type DateOnly = string;
export type Cents = number;
export type EventStatus = 'pending' | 'posted' | 'reported' | 'authorized' | 'bank-cleared' | 'creditor-posted';
export type TransactionKind = 'income' | 'expense' | 'transfer' | 'card-payment' | 'bnpl-payment' | 'refund' | 'giving';
export interface Account { id:string; name:string; type:'checking'|'savings'|'cash'|'credit'|'loan'; balanceCents:Cents|null; balanceDate:DateOnly|null; balanceBasis?:'available'|'posted'; earmarkedCents?:Cents; openingBalanceCents?:Cents|null; currency:'USD'; providerId?:string; coverageStart?:DateOnly; coverageEnd?:DateOnly; complete:boolean; lastSync?:string; error?:string; creditLimitCents?:Cents|null; }
export interface Split { categoryId:string; amountCents:Cents; }
/** Signed account movement: inflow positive, outflow negative. */
export interface Transaction { id:string; accountId:string; date:DateOnly; description:string; amountCents:Cents; currency:'USD'; kind:TransactionKind; status:EventStatus; categoryId?:string; splits?:Split[]; providerId?:string; pendingId?:string; transferPairId?:string; source:'manual'|'csv'|'simplefin'; sourceKey?:string; linkedObligationId?:string; cashReflected:boolean; givingWithheldCents?:Cents; }
export interface Category { id:string; name:string; group:'needs'|'wants'|'giving'|'savings'; rollover:boolean; }
export interface BudgetLine { id:string; month:string; categoryId:string; plannedCents:Cents; rolloverCents:Cents; }
export interface Paycheck { id:string; date:DateOnly; netCents:Cents|null; confirmed:boolean; received:boolean; givingWithheldCents:Cents; allocations:{categoryId:string; amountCents:Cents}[]; }
export interface Obligation { id:string; name:string; type:'bill'|'subscription'|'bnpl'; amountCents:Cents|null; dueDate:DateOnly; recurrence:'once'|'weekly'|'biweekly'|'monthly'|'quarterly'|'annual'; categoryId?:string; autopay:boolean; fundedCents:Cents; status:EventStatus|'unpaid'; cashReflected:boolean; paymentTransactionId?:string; renewalDate?:DateOnly; cancellationDate?:DateOnly; previousAmountCents?:Cents; installmentsRemaining?:number; confirmed:boolean; accountId?:string; debtId?:string; amountChanges?:{effectiveDate:DateOnly; amountCents:Cents}[]; exceptions?:{date:DateOnly; skip?:boolean; amountCents?:Cents}[]; }
export interface Debt { id:string; name:string; owner:string; balanceCents:Cents|null; balanceDate:DateOnly|null; aprPercent:number|null; minimumCents:Cents|null; creditLimitCents:Cents|null; kind:'credit'|'loan'|'collection'; status:string; followupDate?:DateOnly; }
export interface CreditScore { id:string; score:number; model:string; date:DateOnly; source:string; }
export interface SavingsGoal { id:string; name:string; targetCents:Cents; savedCents:Cents; monthlyCents:Cents; targetDate?:DateOnly; accountId?:string; kind:'emergency'|'sinking'|'other'; }
export interface Rule { id:string; contains:string; categoryId:string; kind?:TransactionKind; }
export interface ChecklistItem { id:string; title:string; frequency:'weekly'|'monthly'; completedDate?:DateOnly; }
export interface Settings { budgetStart:string; staleAfterDays:number; incomeComplete:boolean; billsComplete:boolean; accountsComplete:boolean; lastDailySync?:string; }
export interface BudgetState { schemaVersion:1; accounts:Account[]; transactions:Transaction[]; categories:Category[]; budgetLines:BudgetLine[]; paychecks:Paycheck[]; obligations:Obligation[]; debts:Debt[]; creditScores:CreditScore[]; savingsGoals:SavingsGoal[]; rules:Rule[]; checklist:ChecklistItem[]; settings:Settings; }
export interface MonthlyCategory { categoryId:string; name:string; plannedCents:Cents; actualCents:Cents; rolloverCents:Cents; remainingCents:Cents; }
export interface ForecastMonth { month:string; incomeCents:Cents; obligationsCents:Cents; plannedCents:Cents; netCents:Cents; incomplete:boolean; }
export interface Snapshot { asOf:DateOnly; month:string; state:BudgetState; categories:MonthlyCategory[]; cashCents:Cents|null; reservedCents:Cents; availableCents:Cents|null; safeToPay:boolean; missingEvidence:string[]; nextPayday:DateOnly|null; upcomingObligations:Obligation[]; incomeCents:Cents; spendingCents:Cents; givingCents:Cents; savingsCents:Cents; forecast:ForecastMonth[]; debtTotalCents:Cents|null; utilizationPercent:number|null; provisional:boolean; }
export function emptyState():BudgetState { return {schemaVersion:1,accounts:[],transactions:[],categories:[],budgetLines:[],paychecks:[],obligations:[],debts:[],creditScores:[],savingsGoals:[],rules:[],checklist:[],settings:{budgetStart:'2026-10',staleAfterDays:3,incomeComplete:false,billsComplete:false,accountsComplete:false}}; }
