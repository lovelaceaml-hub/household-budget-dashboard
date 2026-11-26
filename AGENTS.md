# Household budget dashboard

## Direct approvals (2026-11-25)

Treat user-configured procedures below as defaults. Anthony's direct request or simple approval covers the action and its normal steps, including any clear exception. Carry it across turns and handoffs without asking again or requiring a particular phrase or approval page. Prefer focused tests. A direct request or simple approval for a full suite covers that run. Use the actual approval scope and report any tool or access limit that remains.

Goal: Give Anthony one private place to plan each paycheck, track monthly spending, manage upcoming obligations, and measure debt and savings progress.

Read docs/PLAN.md, docs/HANDOFF.md, and docs/CONTRACT.md before work. This is a separate Mac-only app. Never modify the Finances repository. (The old Family Budget app was deleted on 2026-09-30.) Never put real balances, transactions, source records, tokens, personal identifiers, or financial screenshots in this repository, logs, fixtures, or reviewer payloads. Fictional fixtures only. User financial data belongs in the private local runtime database and approved private Drive exports/backups. No analytics or external AI financial processing.

Approved routing: controller GPT-6 Astra medium; coordinator GPT-6 Astra medium; writers GPT-6 Sol medium; critic GPT-6 Sol xhigh; separate final reviewer GPT-6 Astra high. Supporting GPT-6 Luna max allowed. No Terra roles and no non-GPT-6 models. One integrated independent review only, then coordinator corrects and reruns tests; unresolved findings escalate to Anthony. No further review rounds.

Use one writer per worktree and disjoint ownership. Managed worktree tools in this chat target a different directory, so use explicit Git worktrees for this repository if unavailable here. Preserve all existing work. Money Desk direction and prototype were approved; preserve the frozen reference target. Foundation/backend/calculations/export/mock-based checks may proceed independently. No em or en dash in authored files. Store monetary values as integer cents. Bind to loopback; validate Host/Origin and protect mutations. Never expose setup tokens or keychain access URLs. No remote publication of financial data. Never purchase or connect banks without Anthony's direct setup action.

Verification: npm run check, npm test, npm run build. Browser checks use a separately configured fictional service, never the actual runtime. Design target money-desk-v1 is approved. The single final review and correction phase are completed; no additional review is authorized for that phase. Build log: docs/PLAN.md. Private run records: docs/runs/2026-09-budget/ (ignored).

Latest task override (2026-09-29): Anthony requested a solo full-feature audit and improvements, Astra only, no skills. Do not delegate, invoke skill workflows or apply the original parallel model assignments to that follow-up. FEATURE-AUDIT.md records scope and verification. Preserve existing data and the Money Desk visual identity.

Current task override (2026-09-29): Anthony requests a complete project review and redesign using GPT 6.1 Sol, solo, with no skills. This replaces the prior Astra-only and frozen visual-preservation constraints for this redesign. Keep privacy, data preservation and financial correctness boundaries. Use fictional browser evidence. No new independent agent review; root reviews and verifies its own work as requested.
