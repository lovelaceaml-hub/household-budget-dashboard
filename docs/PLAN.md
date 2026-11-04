# Private Household Budget Dashboard with SimpleFIN and Excel

## Goal
Give Anthony one private place to plan each paycheck, track monthly spending, manage upcoming obligations, and measure debt and savings progress.

## Approved product
Separate local Mac dashboard; existing Family Budget untouched. Dashboard is master; dated editable Excel snapshots never overwrite master. Start October 2026; historical partial periods clearly incomplete. SimpleFIN primary, CSV and manual fallbacks. Real starting budget is provisional until confirmed income/cash/bills complete. Preserve reported payments once with original status, supplied only through private runtime intake.

Today: available cash, next payday, upcoming bills, missing evidence, freshness, one next action. Monthly category planned/actual/remaining, giving, savings and rollover. Paycheck dates and allocations; rolling 12-month forecast. Bills/subscriptions: due/renewal/cancellation dates, funding, autopay, price changes, annual cost. Transactions: import previews, duplicate handling, splits/refunds/rules, pending/posting reconciliation. BNPL installments. Debt/credit: source-dated balances, APR, minimum, ownership, utilization, score model/date, collection/dispute followups. Savings/emergency/sinking funds. Weekly/monthly checklists and what-if comparisons.

Excel tabs: Overview, Monthly Budget, Transactions, Paychecks, Bills, Subscriptions, BNPL, Debt and Credit, Savings Goals, Assumptions. Formulas/charts/filters/frozen headings/printable summaries/scenario inputs/freshness. Export derived from same computation contract as dashboard.

## Privacy and calculations
React/TypeScript, local service, SQLite integer cents. Loopback only, protected requests. Database in Application Support outside repository/cloud sync. Consistent snapshots and exports in approved private Drive folder. Sanitized source only for Git. No actual personal financial data in docs/tests/screenshots/logs/reviews. No external AI/analytics. No payment, cancellation, contact, dispute submission or bank purchase.

Unknown/stale major inputs block affirmative safe-to-pay. Separate accounting spending from cash flow: internal transfers excluded; purchases counted once, card/BNPL repayments not second spending. Giving split from payroll not double counted. Payment reserved only when not reflected in entered cash. Pending, reported, authorized, bank-cleared, creditor-posted stay distinct. No inferred cure/creditor status from bank debit. Per-account coverage and dates, missing not zero.

SimpleFIN: distinct setup token claimed locally, access URL in Keychain only. Daily sync with startup catch-up, bounded manual refresh, <=24 requests/day persisted; <=90-day windows, five-day overlap. Deduplicate provider IDs, preserve state on errors, expose safe account errors/freshness, pending-posted matching, manual reconciliation. Recurring detection suggests, never confirms future bills. Credential never logged/backed up/exported. User connects later. Fallback manual/CSV always works.

## Models and parallel lanes
Runner: coordinator. Controller Astra medium. Coordinator Astra medium. Writers Sol medium. Critic Sol xhigh. Separate reviewer Astra high. Supporting Luna max. GPT-6 only; no Terra. No fixed lane cap, respect dependencies and disjoint worktrees.

0. Critic alongside foundation (read-only).
1. Foundation: schemas/interfaces/calculations, source intake and fictional fixtures.
2. Design: two local or Stitch directions only with permitted model; explicit selection, clickable complete prototype and approval before production UI.
3. Parallel: SimpleFIN; transactions; calculations; obligations; debt/savings; Excel; launcher/backups; UI after approval.
4. Integration: private intake, parity, functional verification, launcher/backups.
5. One integrated Astra high review. Coordinator may correct directly after exclusive ownership. Rerun tests, no second review. Escalate unresolved findings or failed corrections to Anthony.

## Acceptance
Duplicates/pending transitions/transfers/card and BNPL payments/refunds/giving/partial months/unknown data. Short month/leap year/annual/three-paycheck dates. SimpleFIN revoked access/partial failure/stale balance/interruption/recovery. Workbook parity/recalculation/readability. Reopen and restore. Keyboard and full import-budget-export walkthrough. Synthetic evidence only. No claim budget funded while provisional.

## Build log
- 2026-09-29: User requested implementation of the approved plan. Source folder created fresh; no prior changes. Existing financial apps untouched. Visual fallback decision pending because Stitch generator only offers Gemini and user requires GPT-6.

- 2026-09-29: User explicitly selected local browser previews instead of Stitch. Sol medium designer in isolated worktree; no production UI authorization yet. Sol XHigh critic completed read-only critique. Accepted rulings sent to coordinator: balance basis and pending holds, per-account completeness, duplicate/replacement policy, clamp recurrence without bank-day assumptions, atomic cursor/rate persistence, encrypted consistent snapshots, immutable Excel export and protected private GET routes.

- 2026-09-29: Anthony selected Money Desk explicitly. Full selected prototype now in progress. Both direction previews passed isolated browser interaction and responsive checks. No production UI yet.

- 2026-09-29: Full Money Desk clickable prototype completed and browser-tested at desktop and phone widths; explicit prototype approval requested. Backend integration reports 45 passing fictional tests. Root initialized private runtime from the handoff and configured private Drive storage; original records unchanged. No personal values entered source, screenshots, or reviewer payloads. Actual bank connection remains unconfigured.

## Frozen design targets

- Target money-desk-v1, approved by Anthony 2026-09-29: "Approve and build this design".
- Selected Money Desk documented in docs/DESIGN.md. Committed directions and prototype under docs/design/, prototype source d9041cd integrated 5d4db76.
- Frozen references: docs/design/reference-candidates/manifest.json and seven SHA-256 verified PNGs. Phone390x844 and desktop1440x900, locale en-US, timezone America/Los_Angeles, reduced motion, viewport screenshots, fictional fixture.
- Required primary phone/desktop, decisive transactions phone, empty/loading/error/success phone states. Production uses same real components with a fictional fixture, never separate static markup to pass comparisons.
- Material deviations return to Anthony; non-material accessibility fixes allowed.

- 2026-09-29: Prototype approval received. Production UI lanes authorized. Backend reports49 tests and zero dependency audit findings. Real private snapshot restored in memory with matching state hash and active data unchanged.

- 2026-09-29: Root exported the private October starting workbook from the validated runtime after synthetic ten-sheet rendering and scenario recalculation checks. Ten-sheet readback succeeded with no error values, and incomplete cash remained null/provisional. Actual encrypted snapshot restore verified in memory; active state unchanged. The empty test recovery artifact was removed after verifying it held no records. Four production UI lanes launched after approval.

- 2026-09-29: All production panels integrated into the real React build. Fifty fictional backend tests pass; isolated phone primary journey completed with no browser errors or overflow. Formal seven-state fidelity, accessibility, performance, private installation and final review remain in progress.

- 2026-09-29: Root installed the separate user LaunchAgent and verified the real local app at port4317. Authenticated October home loaded without errors or fixture data; financial state hash unchanged. Provisional cash protections retained and automatic encrypted backup reported saved. No live financial screenshots captured.

- 2026-09-29: Anthony confirmed the working dashboard matches the desired direction: "Yes, keep this direction". No material design changes requested.

- 2026-09-29: Seven frozen-reference comparisons pass without replacing references; all eight screens pass automated accessibility checks and phone fit. Synthetic browser journey preserved categorization and paycheck allocations after reload and downloaded Excel. Production-build performance passes after removing startup layout shift. One-user load reflects the Mac-only audience; no 50-user or real field-metric claim.

- 2026-09-29: One substantive independent GPT-6 Astra high review completed against commit7af0b41 using manifest-verified inline source and fictional image evidence. A prior isolation setup attempt inspected no files. Final review reported8 blocking,15 important and1 optional finding. Coordinator now has exclusive corrective ownership and will rerun affected checks without another review. Financial/runtime files were mechanically inaccessible to the reviewer; temporary payload removed after hash verification.

- 2026-09-29: All24 substantive review findings corrected by the coordinator and two disjoint Sol medium writers. Correction commit f364bce, build and72 tests pass. Complete fictional browser import-budget-export, stale Undo protection, signed split typing, dated occurrences, checklists, workbook recalculation, seven frozen comparisons and performance pass. Native dropdowns used the documented selectOption automation fallback after keyboard focus checks; no claim of exclusively keyboard-driven or human testing. No second review. No unresolved findings.

- 2026-09-29: Root confirmed unchanged actual state hash/revision and backward-compatible schema, exported a new dated ten-sheet private workbook without replacing the first, reopened only this app's LaunchAgent, and passed actual read-only October startup. Provisional safe-to-pay guard retained. Private encrypted restore already passed with unchanged active state; no live bank authorization/import is claimed. Anthony confirmed keeping the two-choice/prototype/parallel-build/single-review workflow.

- 2026-09-29: Source-only privacy checks passed. Created the private lovelaceaml-hub/household-budget-dashboard backup repository. Financial records, credentials, runtime data and private review records remain excluded. Verified PRIVATE visibility and exact remote/local commit parity after push. Actual state hash/revision remained unchanged after restart; automatic backup status is saved. Old task-owned design preview servers stopped.

- 2026-09-29 follow-up: User reported live connection error. Root investigated using quota-counted diagnostics without exposing credentials or financial data. The first keyword-only diagnosis suggested future dates; the sanitized full API message established a 45-day recommended range warning while accounts were returned. Model/effort: controller GPT-6 Astra medium, bounded sequential fix, no additional independent review (one-review plan preserved). Changed history window to at most45 days and upper bound from tomorrow midnight to current instant; added provider regression and safe API-specific error text. Existing saved connection retained.

- 2026-09-29 follow-up verification: All20 focused SimpleFIN tests pass, TypeScript and production build pass. Live sync now completes without a provider error; original manual records retained. Actual dashboard read-only smoke and fresh encrypted post-import backup passed. No credentials or financial records entered source. The upper-bound test was adjusted from exact90 days to the safer45-day ceiling.

- 2026-09-29: Anthony requested a full completeness/usability pass, Astra only, solo, and then no skills. Root completed FEATURE-AUDIT.md without other agents: guided intake, explicit imported type/classification review, bulk/filter/search/pagination, local bank rules, pay-date generator, budget reuse, bill calendar, scheduled annual costs, trends, goal timing and isolated debt scenario.83 tests, original and expanded browser journeys,16 responsive accessibility checks and performance pass. Actual record fingerprint unchanged, new encrypted checkpoint and ten-sheet private export created. No new independent review or financial guesses.

- 2026-09-29 population follow-up: Goal remains "Give Anthony one private place to plan each paycheck, track monthly spending, manage upcoming obligations, and measure debt and savings progress." Model: GPT-6 Astra. Effort: medium. Agents: none. Review: no further independent review, per user solo override and original single-review limit. User authorized filling supplied records and clear transaction patterns. Root owns all affected source files and private runtime edits.
- Added optional evidence notes, draft forecast income and projected net separate from confirmed income, estimated payday display, editable provisional allocations, preserved reconciliation evidence, and positive merchant refunds. Private intake was saved atomically against its prior revision after validating original bank amounts, dates, statuses and balances. No lender status was inferred. Unknown schedule reserves are labeled planning checkpoints.
- Verification:85 tests and production build passed. Original fictional import-budget-export passed. Focused fictional estimate/draft-allocation test exposed mobile grid overflow; root corrected the enclosing forecast layout and reran successfully. Private ten-sheet export matches the snapshot; encrypted backup restored in memory with matching state and unchanged active database. Detailed private population and verification records remain in the approved output directory.

## GPT 6.1 Sol redesign update

Goal: Give Anthony one private place to plan each paycheck, track monthly spending, manage upcoming obligations, and measure debt and savings progress.

Model: GPT 6.1 Sol. Effort: inherited session setting. Agents: none. Reviewer: solo controller under Anthony's current override; no new independent review. Skills: none. Anthony authorized a complete redesign, superseding the earlier frozen visual target for this task. Root owns the entire source change sequentially.

- Reviewed screens, shared accounting/import rules, local request protections, SQLite revisions, SimpleFIN recovery, workbook generation, encrypted backups and Mac launch scripts.
- Redesigned Overview around the next household payday; split monthly and paycheck routes; added a focused review inbox, compact editors, remaining category amounts and visible estimate evidence.
- Preserved saved financial records, source notes and statuses. No schema change or provider refresh was requested. Browser evidence uses fictional data only.
- Verification and corrected findings are recorded in REDESIGN-REVIEW.md and the fictional evidence files it links. Final verification is recorded in the current handoff.

- Final redesign verification: 88 behavioral tests; production build; full fictional import-budget-export and feature journeys; 18 desktop/phone redesigned screen checks; four states; estimated payroll/draft allocation; keyboard skip, browser back and rapid month switching; local performance budgets all pass. New private workbook parity and editable formula recalculation pass. Encrypted backup restores in memory with matching state. Actual payload/revision unchanged and all nine actual sections pass read-only smoke. No new independent review or provider refresh requested.

- 2026-11-03 review: Anthony requested a code and organization review from a Claude cloud session with Haiku helpers. Findings, dependency status, docs drift, Finances relation, cloud options, workbook formula audit and secrets scan are in docs/reviews/2026-11-03-review.md. Changed: saved rules no longer replace a category chosen on a manual entry; vite and source-map-js security updates; .nvmrc, CLAUDE.md and .gitignore guards. Focused checks only (type check, build, 3 of 11 test files). No runtime, LaunchAgent, real data or provider contact.
