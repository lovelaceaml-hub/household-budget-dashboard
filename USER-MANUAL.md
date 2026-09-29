# Household Budget Dashboard

Open the [local dashboard](http://127.0.0.1:4317) after starting the Mac launcher. If another app occupies port 4317, the launcher leaves it alone and reports the conflict.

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
