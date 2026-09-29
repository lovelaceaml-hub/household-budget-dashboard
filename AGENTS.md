# Household budget dashboard

Goal: Give Anthony one private place to plan each paycheck, track monthly spending, manage upcoming obligations, and measure debt and savings progress.

Read docs/PLAN.md, docs/HANDOFF.md, and docs/CONTRACT.md before work. This is a separate Mac-only app. Never modify Family budget or Finances repositories. Never put real balances, transactions, source records, tokens, personal identifiers, or financial screenshots in this repository, logs, fixtures, or reviewer payloads. Fictional fixtures only. User financial data belongs in the private local runtime database and approved private Drive exports/backups. No analytics or external AI financial processing.

Approved routing: controller GPT-6 Astra medium; coordinator GPT-6 Astra medium; writers GPT-6 Sol medium; critic GPT-6 Sol xhigh; separate final reviewer GPT-6 Astra high. Supporting GPT-6 Luna max allowed. No Terra roles and no non-GPT-6 models. One integrated independent review only, then coordinator corrects and reruns tests; unresolved findings escalate to Anthony. No further review rounds.

Use one writer per worktree and disjoint ownership. Managed worktree tools in this chat target a different directory, so use explicit Git worktrees for this repository if unavailable here. Preserve all existing work. No production UI until direction and prototype approvals. Foundation/backend/calculations/export/mock-based checks may proceed independently. No em or en dash in authored files. Store monetary values as integer cents. Bind to loopback; validate Host/Origin and protect mutations. Never expose setup tokens or keychain access URLs. No remote publication of financial data. Never purchase or connect banks without Anthony's direct setup action.

Verification commands and design target will be recorded as implementation progresses. Build log: docs/PLAN.md. Private run records: docs/runs/2026-09-budget/ (ignored).
