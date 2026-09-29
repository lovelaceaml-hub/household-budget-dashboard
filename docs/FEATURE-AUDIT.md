# Money Desk completeness and usability pass

Goal: Give Anthony one private place to plan each paycheck, track monthly spending, manage upcoming obligations, and measure debt and savings progress.

Authority: Anthony requested a full feature audit and improvements. Latest instructions: Astra only, work solo, use no skills. Preserve the Money Desk visual identity and actual records. No other agents, new independent review, bank purchases, creditor actions, automatic financial classification or fabricated inputs.

Model and ownership: root GPT-6 Astra, sole writer and verifier. Sequential ownership of all changed files. Baseline 0e23ab8, clean source working tree. Fictional tests and browser evidence only. Actual runtime read-only checks and encrypted checkpoint permitted; no demonstration edits against it.

## Findings and work

| Area | Existing behavior | Improvement for this pass |
| --- | --- | --- |
| Today | Next action overlooks historical imports when October is selected | Guided intake and review counts across imported periods |
| Accounts | All imported accounts displayed as checking before confirmation | Explicit unconfirmed type, quick confirmation, separate source coverage |
| Transactions | Default list hides income/transfers; no search or bulk work | Search, account/date/kind filters, pagination, selected-row category/kind review |
| Classification | Provider signs infer income/expense without review | Explicit review state, guarded safe-to-pay, preserved across sync |
| Rules | CSV rules exist; bank sync ignores them | Apply saved local rules to newly imported bank movements |
| Bills | Long form, anchor dates obscure actual monthly schedule | Calendar with dated occurrences, funding/payment jump, renewal/deadline view |
| Subscriptions | Annual multiplier ignores changes/end dates | Scheduled next-12-month totals and confirmation labels |
| BNPL | Installments stored, schedule hard to inspect | Calendar includes individual installments and bounded remaining schedule |
| Paychecks | One date entered at a time | Preview recurring weekly/biweekly/semimonthly/monthly dates, save drafts |
| Monthly budget | Existing plans and unknowns, no easy reuse | Copy previous plans only into missing rows; preserve explicit unknowns |
| Reviews | Checklists exist but no spending trends | Six-month trend view with coverage and classification warnings |
| Savings | Progress visible, deadline planning absent | Remaining target, required monthly amount and planned completion estimate |
| Debt/credit | Record forms exist, payoff comparisons absent | Isolated repayment estimate with explicit assumptions and missing-input guard |
| Excel | Ten tabs, formulas, chart, scenarios already implemented | Include new review/type state; keep editable snapshot boundary |
| Imports/privacy/backups | Supported with tests and encrypted restore evidence | Preserve, rerun relevant acceptance and private checkpoint |

Full completion of a real budget still requires actual paystubs/paydays, source-confirmed account types, transaction classification, bills and installment schedules. Software must show those gaps and make completing them easier; it must not invent them.

## Verification

Unit tests for confirmation persistence, review gating, payroll calendar clamping, copying only missing plans, bill calendar amounts, savings deadline math and payoff estimates. Fictional end-to-end browser checks on the production build, saved/reopened edits, phone fit and accessibility. Actual state fingerprint unchanged across deployment, no credential output. Update manual/handoff and private source backup.

## Delivered

All improvement rows above are implemented in the existing screens. New tools use the same saved records and calculation functions. No actual classifications, balances, paydays, debts or payment statuses were guessed or changed by this pass. New imported classifications remain reviewable; confirmed classifications and account types survive sync. Failed saves leave saved and displayed records unchanged.

Additional correctness findings resolved: unknown imported account types now suppress the cash total, rules also apply to new bank movements, scheduled subscription costs respect future changes and service end dates, and the connection panel distinguishes saved authorization from initial setup.

## Evidence and limits

- 83 behavioral tests pass, including new planning and compatibility regressions.
- Production build and TypeScript checks pass.
- Original browser import-budget-export, splits, stale Undo, dated payments and checklist journey passes.
- New feature browser journey covers type confirmation, bulk review, visible income, pagination, rejected-save recovery, draft paydays, calendar editing and a non-mutating debt scenario. Saved edits survive reload.
- All eight screens at desktop and phone widths: 16 automated accessibility checks with zero reported violations and zero horizontal overflow. These are automated checks, not a claim of human usability testing.
- Existing performance budgets pass with the added screens; cold starts were measured again against separate fictional databases.
- Actual runtime schema compatibility and unchanged state hash/revision verified before and after deployment. An encrypted checkpoint and a new ten-sheet Excel export were saved privately. Earlier exports were preserved.
- Current fictional screenshots and detailed evidence: design/verification/feature-audit/. Original approved reference images remain unchanged. This user-requested feature expansion intentionally adds content, so old pixel-match results are historical, not claimed for the expanded pages.

No further independent review was run. Anthony specifically requested solo Astra work and no skills. The original build's single independent review remains historical evidence, not an approval of this new diff.

Population follow-up: Anthony authorized use of supplied evidence and transaction patterns. Clear account types and transaction kinds are now filled in privately, with source notes. Future paydays, allowances and recurring reserves are estimated, not empty. Targeted unresolved movements, current lender status and exact installment schedules remain open. Proposed savings targets are unfunded. Safe-to-pay stays blocked by incomplete inputs.
