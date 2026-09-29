# Money Desk

Open [Money Desk](http://127.0.0.1:4317/). The separate Mac service starts at login and stays running after the launcher closes. Sidebar sections appear on wide windows; Overview, Budget, Paychecks and More appear on phones. Use Month for the planning period and As of for the observation date.

## Your daily route

1. Start with [Overview](http://127.0.0.1:4317/#today). See the next household payday, upcoming obligations, monthly spending and the next useful action. Multiple receipts on one date combine. Estimated pay stays labeled and never becomes confirmed cash.
2. Open [Paychecks](http://127.0.0.1:4317/#paychecks). Select the receipt to plan. Bills before the following payday appear first; expand all upcoming bills when needed. Category assignments and cash reserves are available separately. Save allocation assigns needs without marking them paid. Draft income can be planned provisionally.
3. Open [Monthly budget](http://127.0.0.1:4317/#budget). Compare planned, recorded and remaining category amounts. Planning basis shows the source behind an estimate. Expand the category editor to change allowances. Blank means unknown; zero means intentionally zero. Reuse copies only missing rows. Rollover requires complete prior coverage and verified unused funds.
4. Use [Review and export](http://127.0.0.1:4317/#review) to resolve the targeted inbox, complete weekly/monthly checklists, see spending trends and save a dated editable workbook.

Cash observed, protected cash and category allowance describe different things. Unknown balances, stale evidence, unclear movements or missing major inputs prevent an affirmative extra-payment result. A known shortage is shown as a cash shortfall. Estimates remain useful planning inputs while their evidence is incomplete.

## Transactions and imports

[Transactions](http://127.0.0.1:4317/#transactions) shows income, purchases, giving, refunds, transfers and repayments. Filter by account, kind, date or merchant. Needs review includes missing categories, uncertain movement kinds and possible duplicate matches. Select individual rows or the current page, choose a category/kind and save the review. Amounts and bank records are retained.

Detailed entry supports signed splits, payment status, source account, cash treatment and linked pending movements. Splits must add exactly to the signed transaction amount. Internal transfers and card, loan and BNPL principal repayments affect cash flow without counting the original purchase again. Record fees and interest as expenses. Giving withheld before net pay is separate from giving paid from deposited cash.

Import CSV previews before saving. Map date, description and signed amount (or debit/credit columns) to the source account. Review duplicates and uncertain matches before committing. A repeated batch does not add its imported rows again. Rules can suggest categories. Recurring suggestions require confirming future amounts and dates before becoming obligations.

Use Merge same movement only when both entries describe one transaction. It preserves the earlier identity and original reported evidence. Different amounts require a correction or separate records. A pending-to-posted transition is explicitly reviewed when identifiers change. Confirm whether manual or CSV movements are already included in the dated account balance.

Undo is available after an edit. It expires when newer records or imports arrive, preventing an older snapshot from replacing newer information. Rejected saves retain the previously saved state. Resolve the conflict or choose Discard edits and load latest before editing again.

## Bills, debt and goals

[Bills and subscriptions](http://127.0.0.1:4317/#bills) includes BNPL, renewals, annual costs and a monthly calendar (agenda on phones). The bill register displays the original schedule anchor; the calendar expands its repeating dates. Edit a bill to maintain price changes, schedule exceptions and dated funding/payments. Each due date keeps its own payment status, funding account and linked bank transaction. Unknown installment reserves use a planning checkpoint, not a contractual due date.

Monthly recurrence clamps to the last day of shorter months. No holiday/weekend shift is assumed. Cancellation deadlines are reminders; only a confirmed service end stops renewals. Unknown autopay stays labeled as needing confirmation. Autopay accounts need enough cash individually.

[Debt and credit](http://127.0.0.1:4317/#debt) preserves dated balances, APR, minimums, ownership, utilization, follow-ups and credit scores with their model/source. Authorized-user cards do not become household payment liabilities. Bank clearing does not establish creditor posting, cure amounts or current lender status. The payoff comparison assumes a constant APR and does not authorize a payment.

[Savings](http://127.0.0.1:4317/#savings) shows emergency and sinking funds, progress, target dates and contribution estimates. Edit a goal or expand Record a contribution. Recording progress does not transfer money in the bank. Goal edits retain their planning source notes.

## Accounts and SimpleFIN

[Accounts and connection](http://127.0.0.1:4317/#connections) shows connection status, account typing and source evidence. A saved connection does not need a new setup token for ordinary refreshes. Connect or replace SimpleFIN only with a new one-use token entered directly in the app; the field clears immediately and the resulting credential stays in Mac Keychain.

The service performs startup catch-up and daily checks while the Mac runs. Manual refresh has a cooldown and request attempts are capped. Retrieval uses windows of up to 45 days with a five-day overlap. Older gaps need CSV/manual history. A refresh does not guarantee newer bank data. Failed connections preserve records and show errors, rather than replacing balances with zero.

Expand Accounts and balance evidence to update dates and coverage. Choose available balance when it includes pending holds, or posted balance when it does not. Account type confirmation and history completeness are separate. Mark complete only after checking balances, dates, coverage and errors. Planning settings hold cash buffer and essentials allowance; blank stays unknown.

## Excel and recovery

Export saves privately and offers Show saved file in Finder. Download a browser copy is a separate choice. Excel contains Overview, Monthly Budget, Transactions, Paychecks, Bills, Subscriptions, BNPL, Debt and Credit, Savings Goals and Assumptions, with formulas, dates, filters, printable summaries and scenario inputs. The dashboard is the master record; workbook changes stay in that dated copy.

Backups are consistent encrypted snapshots containing financial state, revision and non-secret sync metadata. The encryption key remains in Keychain, outside backups. Restore verifies integrity, encryption, schema and state, then preserves a recovery backup before replacing the dashboard. It requires selecting a listed backup and explicitly confirming replacement. Preserve the Mac Keychain when migrating machines; an encrypted backup alone cannot recover its key or reconnect a bank.

Active SQLite stays outside Git and cloud sync. Exports and encrypted snapshots go to the configured private destination. The app performs no payments, cancellations, purchases, disputes or creditor communications.
