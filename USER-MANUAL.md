# Household Budget Dashboard

Open the [local dashboard](http://127.0.0.1:4317) using the Mac launcher. The installed local service starts at login and stays running when its launcher window closes. If another app occupies port 4317, the launcher leaves it alone and reports the conflict.

Use the sidebar on a wide window or the bottom tabs and More on a narrow window. The month defaults to October 2026 until that month begins. Choose Month for historical periods and As of for the observation date.

## Financial records

Start with current cash and its observation date. Choose whether the balance is available (already includes bank holds) or posted. Record earmarked money, the cash buffer and essentials allowance. Mark coverage complete only after checking the relevant account period. Unknown balances, plans or major inputs keep the dashboard provisional.

Plan each paycheck using confirmed dates and take-home amounts. Giving withheld by payroll is recorded separately so it is not deducted from cash twice. Monthly spending counts purchases and refunds. Internal transfers and card, loan or BNPL principal repayments affect cash flow without counting the purchase again. Record fees and interest as expenses.

Bills retain reported, authorized, bank-cleared and creditor-posted states. A bank debit does not establish creditor receipt or cure status. Link a recorded payment to its obligation and state whether it is reflected in current cash. Autopay funding accounts must have enough money independently of total household cash.

Monthly recurrence clamps to the last day of shorter months. February 29 becomes February 28 in non-leap years. No holiday or weekend shifts are assumed. Price changes apply from their effective date and explicit exceptions remain separate.

## Imports and sync

CSV import previews rows before saving. Map date, description and signed amount (or debit/credit columns) to a selected account. Duplicate and uncertain matches require review; confirm pending-to-posted matches explicitly when provider IDs change. The same batch can be reimported without adding its transactions again.

Connect SimpleFIN only with a newly issued setup token entered in the local app. The token is claimed only by that explicit action; the resulting access URL stays in Keychain. Startup catch-up and daily refresh happen while the Mac and service run. Manual refresh has a cooldown; daily request attempts are capped. Failed sync keeps existing records and displays stale or incomplete evidence. Check account types after the first import.

## Export and recovery

The dashboard is the master record. A dated Excel workbook is an editable snapshot, with ten tabs, formulas, source dates, chart and isolated scenario inputs. Workbook edits do not overwrite the dashboard. Missing values stay unknown.

Private storage must be configured before exporting or backing up. Backups are transactionally consistent encrypted logical SQLite snapshots, created in memory without plaintext temporary database files. They include financial state, revision and non-secret sync metadata. The encryption key stays in Keychain, outside the backup. Restore checks the checksum, encryption, schema and full state, then preserves an encrypted recovery backup before replacement. Restore cannot reconnect a bank without its Keychain credentials.

Keep access to the Mac Keychain when migrating machines. A backup without its encryption key cannot be decrypted. No payments, cancellations, disputes or purchases are performed by this app.

## Daily workflow

1. Review Today for missing evidence and the next action. In Connections, expand Accounts and balance evidence to update dated balances and coverage. Expand Planning settings for the cash buffer and essentials allowance; blank stays unknown.
2. Review purchases in Transactions. Principal repayments and transfers stay in the detailed editor with their original status. Use Import CSV to preview a file before committing it. Rules can suggest categories; recurring suggestions become unconfirmed obligations only after you explicitly add them.
3. In Budget / Paychecks, select the needs a paycheck should cover, then Save allocation. A known estimate may be planned provisionally, but the app does not treat the bill as paid or safe-to-pay. Use Monthly budget for editable category plans and 12 month outlook and what-if to compare isolated changes.
4. Manage due dates, installments and renewals in Bills + Subscriptions + BNPL; record ownership and source dates in Debt / Credit; maintain savings targets in Savings. Authorized-user cards are tracked separately from household debt liability.
5. In Review + Export, export the current editable workbook or create an encrypted backup. Restoring requires selecting an existing verified backup and checking the replacement confirmation. The current dashboard is backed up before replacement.

If a save says the budget changed, your edits remain visible. Choose Discard edits and load latest to recover, then reapply the intended change. The current app is a single-household workspace; separate tabs can conflict.

## Dated payments, receipt matching, and recovery

In Bills, edit a schedule and open **Dated funding and payments** to record each installment or monthly payment separately. The original recurrence date stays unchanged. A cancel-by date is a reminder; only a confirmed service end stops renewals. Link payments from the correct funding account. A partial payment leaves the remaining amount protected.

Imported or manually entered movements may need a cash-treatment decision. In Transactions, open the detailed editor and confirm whether the movement is already included in the dated balance. Review suspected duplicates using **Merge same movement** only when both records describe one movement; the earlier local identity and reported evidence are retained. Different amounts need correction or separate entries. A discovered bank source can be linked to an existing manual account under Connections, followed by coverage and transaction review.

Link a received paycheck to its matching income transaction in Manage paychecks. Other received paychecks continue to count, while future receipts do not count in an earlier snapshot. Monthly rollover can be entered only against verified unused prior-month funds, after enabling the category's rollover option. The overall monthly remaining amount includes uncategorized spending.

Review includes editable weekly and monthly checklists. Marking a task records the chosen snapshot date. A new period requires a new completion. Undo is unavailable after newer records arrive or an import commits, protecting those records from an older edit.

Export saves the workbook in the configured private output folder. **Show saved file in Finder** reveals that original. **Download a browser copy** is a separate choice and follows the browser's download destination.

### Initial bank history

SimpleFIN imports up to45 days per request with a five-day overlap on later syncs. Older gaps need CSV or manual records before confirming history completeness. A saved connection does not confirm account types or transaction categories; review those before relying on budget totals.

## Improved daily workflow

1. Start on Today. The setup checklist includes older imported records even when October is the planning month. Follow the highlighted next action.
2. In Connections, confirm each imported account type. This changes its classification only; history completeness is separate. A saved SimpleFIN connection does not need another setup token for ordinary refreshes.
3. In Transactions, search by merchant, filter by account/kind/date, and select the visible page or individual rows. Choose a category and/or movement kind, then save and review the selected entries. Income, transfers and repayments are visible. Splits and possible duplicate matches require individual review. Classifying a transfer or repayment prevents it from being counted as ordinary spending.
4. In Budget / Paychecks, preview a pay schedule and save draft dates. Confirm actual dates and take-home amounts separately. Existing paycheck dates are preserved. Copy previous category plans only into missing rows; explicit unknowns and rollover are not overwritten.
5. In Bills, use the monthly calendar (phone agenda) to open a scheduled obligation. Review the individual dated payment separately from its repeating schedule. Subscription totals reflect scheduled price changes and confirmed service end dates. A cancellation deadline is still a reminder, not an instruction to cancel.

Review + Export contains six-month spending trends and visible review checklists. Partial periods and unclassified imports remain clearly provisional. Savings shows remaining targets and required monthly contributions. Debt includes a separate constant-APR payoff estimate; it does not authorize a payment or establish available cash. Excel includes the imported classification-review status and whether account type is confirmed.

If a save is rejected, the prior saved records remain displayed. Resolve the message or reload the latest records before editing again. An Undo from an earlier revision cannot replace newer imports.

## Populated estimates

Money Desk can contain a starting plan based on supplied documents and observed bank patterns. Read the source note alongside an estimated bill, paycheck or category allowance to see its basis. An estimated payday appears on Today; draft income contributes to the estimated forecast but never to confirmed available cash. Draft paycheck assignments can be edited without claiming the paycheck is guaranteed or received.

Monthly payment reserves with unknown schedules use a funding checkpoint, not a contractual due date. Replace them with the actual remaining installments when available. Merchant categories are editable, and unclear person-to-person movements or check payees remain in targeted review. Proposed savings goals do not represent money already set aside.

The Excel export includes source notes and separate confirmed and estimated forecast columns. Its edits stay in that dated workbook.
