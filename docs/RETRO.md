# Implementation retrospective

Goal: Give Anthony one private place to plan each paycheck, track monthly spending, manage upcoming obligations, and measure debt and savings progress.

## Delivered and pending

The selected Money Desk design is implemented in a separate local React application with SQLite, protected local requests, SimpleFIN integration, CSV/manual entry, planning and record screens, ten-sheet Excel exports, encrypted backups, and a user LaunchAgent. The actual local app is running. Source-checked starting records and the initial workbook are provisional because current cash, income and obligations remain incomplete. The existing Family Budget app was not changed. Live SimpleFIN authorization remains Anthony's action.

The single substantive Astra high review found 24 issues. All were corrected by the coordinator and two disjoint Sol writers; 72 behavioral tests, the production build, seven frozen comparisons, eight accessibility checks and the full import-budget-export flow pass. No second review occurred. The original saved-state fingerprint remains unchanged. New real Excel export readback passes; fictional scenario recalculation, all ten sheet renders and encrypted restore were verified. The actual service is reopened and read-only startup passes. Private source backup is recorded in the final Build log.

Browser checks are agent execution, not a human no-instructions test. Text input, Tab, Space and Enter used real keyboard events; native dropdowns used selectOption after focus checks because headless arrow selection did not commit reliably. This limitation is explicit rather than described as full keyboard-only verification.

## Decisions and lessons

Anthony chose local browser directions because the default design generator conflicted with the GPT-6-only rule, then selected Money Desk and approved its full prototype. Those approvals remain the visual authority. Parallel writers owned separate worktrees and interfaces were integrated by one coordinator. No real financial data entered source or review evidence.

Protected document routes require a separate non-sensitive health endpoint for automation readiness. The fixture-only screen marker cannot prove the actual app is loaded; the actual startup check used the rendered production home and authenticated data response. Small-text contrast was corrected without changing the approved layout or reference images. These are project-specific notes, not new global rules.

## Routing

Requested: controller and coordinator GPT-6 Astra medium, writers GPT-6 Sol medium, critic GPT-6 Sol xhigh, supporting fidelity tooling GPT-6 Luna max, one final GPT-6 Astra high reviewer. Implementation lanes followed these assignments. No Terra or non-GPT-6 provider was used. The single substantive final review and corrections are recorded in the private run records.

## Survey

Anthony answered the working-dashboard survey with "Yes, keep this direction". Anthony also answered "Keep this workflow" for the two directions, prototype approval, parallel build, and one final review sequence. The friction question remains pending and does not block completion. This confirms the visual direction, not live bank import, financial correctness of missing inputs, or a completed no-instructions task.
