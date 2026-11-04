# Current redesign authority

Anthony requested a complete GPT 6.1 Sol redesign on 2026-09-29, solo and without skills. The current visual system and behavioral review are documented in [REDESIGN-REVIEW.md](REDESIGN-REVIEW.md). The prior frozen target below remains historical.

# Design decision

Direction: Money Desk. Selected explicitly by Anthony on 2026-09-29: "Money Desk (recommended): compact sidebar and bill calendar".

Local browser fallback was explicitly approved on 2026-09-29 to honor GPT-6-only routing. Stitch was not used. Full prototype approval remains pending; direction approval alone does not authorize production UI. (Historical: the prototype was approved later on 2026-09-29, see below.)

Direction evidence: docs/design/directions/money-desk/index.html and docs/design/directions/evidence/. Comparison entry: docs/design/directions/index.html. Canonical viewports: 1440x900 and 390x844. Both directions browser-tested with no horizontal overflow; category validation, allocation arithmetic, export demo and incomplete source blocking passed.

Visual contract: charcoal sidebar, pale sage canvas, compact calendar-led workspace, lime emphasis and native sans-serif type. Preserve hierarchy, dense useful tables, explicit source status and one dominant next action. Phone composes stacked actions and bottom navigation. No external visual assets. Fictional fixtures only.

Full prototype: docs/design/prototype/index.html (in preparation). Frozen manifest and production target pending explicit prototype approval. (Historical: approved 2026-09-29 as money-desk-v1, see below.)

## Full prototype approved

Anthony approved on 2026-09-29 with exact response: "Approve and build this design". Target money-desk-v1. Source prototype commit d9041cd (integrated as 5d4db76). Seven reference images and SHA-256 hashes in docs/design/reference-candidates/manifest.json are frozen; the directory name describes their origin, status is approved. No material visual deviations authorized. Actual React components must match using fictional fixture data, never a static prototype bypass.
