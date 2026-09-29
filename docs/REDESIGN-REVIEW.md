# Money Desk redesign and project review

Goal: Give Anthony one private place to plan each paycheck, track monthly spending, manage upcoming obligations, and measure debt and savings progress.

## Authority and working model

Date: 2026-09-29. Model: GPT 6.1 Sol. Effort: inherited session setting. Owner and reviewer: the solo controller. Agents: none. Skills: none. Anthony explicitly requested a complete review and redesign using the newer model. This authorizes the new visual system and supersedes the earlier frozen visual target for this task. The original reference images remain historical evidence. This is a controller review and functional verification, not an independent security audit or human usability study.

## Review scope and decisions

| Area | Review and resulting behavior |
| --- | --- |
| Navigation and loading | Separate Overview, Monthly budget and Paychecks. Browser back works. State and calculations use one loaded revision. Older reloads cannot replace a newer saved result. Date changes recalculate without another record fetch. |
| Overview | Next household payday comes first. Same-date receipts combine, with estimates labeled. Cash, protected needs and account freshness stay separate from category allowance. Known shortages are labeled cash shortfalls. |
| Monthly budget | Planned, recorded and remaining category amounts are visible together. Evidence is available under Planning basis. Editing, verified rollover, budget reuse and isolated scenarios remain available. |
| Paychecks | Visible receipt selector. Bills before the following payday are shown first; existing assignments remain visible. All upcoming bills can be expanded. Allocating funds never marks a bill paid. |
| Transactions | Imports, manual purchases, filters, pagination, bulk classification, splits, rules and cross-source reconciliation remain available. Needs review includes missing categories as well as movement and duplicate uncertainty. Undo stays visible outside collapsed forms. |
| Bills and subscriptions | Monthly calendar and phone agenda remain. The bill register identifies the original schedule anchor. Unconfirmed autopay is labeled as needing confirmation. Editors preserve dated payments, renewal reminders, annual costs, price changes, exceptions and installment details. |
| Debt, credit and savings | Dated balances and ownership stay explicit. Editors are compact; credit scores and contributions have separate controls. Goal edits retain their source notes. Payoff and goal timing estimates remain separate from cash availability. |
| Review and Excel | A targeted inbox groups unresolved records. Transaction counts are unique. Saved draft paycheck assignments are visible even when income is estimated. Checklists, trends, ten-tab Excel export and encrypted recovery remain available. |
| Local service and storage | Reviewed HTTP/session/CSRF protections, request validation, SQLite revisions and atomic sync commits. Existing loopback, Keychain, private database and encrypted backup boundaries remain. No real records enter design evidence or source control. |
| SimpleFIN | Reviewed claim validation, allowed HTTPS hosts, bounded responses, rate persistence, overlapping import windows, duplicate preservation and failure recovery. Existing connection is preserved. No provider refresh was requested for redesign verification. |
| Calculations and workbook | Shared accounting rules remain authoritative: transfers and repayments, pending holds, source completeness, income matching, refunds, giving, recurrence and rollover. Workbook data derives from the same snapshot. No schema migration or financial population change is part of this redesign. |
| Mac delivery | Existing app-specific launcher and login service remain. Other financial apps are outside this task. Source-only private backup and private encrypted data snapshots remain separate. |

## Corrections made during verification

- Preserved source notes during goal edits.
- Moved Undo outside compact forms so it remains available after a save.
- Corrected navigation badge accessibility, skip-link focus, summary target sizes and muted text contrast.
- Removed a redundant nested pay-schedule disclosure and fixed the automated dated-payment selector.
- Updated fictional checks to the new navigation and new overview elements. Financial assertions were preserved.
- The goal-edit test initially changed server state without reloading the open page; it now reloads before checking the newly seeded fictional goal.

## Verification outcome

88 behavioral tests and the production build pass. Nine sections at desktop and phone widths pass accessibility and overflow checks; four interface states pass. The import-budget-export journey and expanded feature checks pass. Performance budgets pass on the local synthetic service. The new private ten-tab workbook matches the snapshot and recalculates after two editable inputs change in memory. Encrypted backup restores with matching state in memory. The actual financial payload/revision match the checkpoint, and all nine actual sections load through read-only browser verification.

## Evidence

- [Redesign results](design/verification/sol61/results.json): desktop and phone screens, goal save/reopen and source-note preservation, keyboard skip, browser back, rapid month changes and four interface states.
- [Functional journey](design/verification/ui-functional.json): CSV preview/commit, signed splits, revision-safe Undo, dated allocations, checklist and explicit export download.
- [Feature results](design/verification/feature-audit/results.json): imported account typing, bulk review, rejected saves, pagination, draft pay schedule, bill editor and isolated debt scenario.
- [Performance report](design/verification/performance/report.md): local synthetic desktop and phone measurements. No real-user field metrics are claimed.
- [Before and after](design/verification/sol61/compare.html): fictional visual comparison. No real financial screenshots.

The private runtime fingerprint, private workbook parity and encrypted restore results remain in private storage rather than this repository. Verification of the actual app is read-only. The active database is not seeded or restored during testing.

## Practical limits

Estimated income, amounts, installment reserves and incomplete historical coverage stay provisional. Bank clearing does not prove creditor posting or lender status. Evidence that requires a current paystub, bill or creditor statement cannot be manufactured from transaction patterns. The dashboard is the master record; Excel edits stay in that dated copy. The app runs while the Mac is available and does not execute payments, cancellations or creditor communications.
