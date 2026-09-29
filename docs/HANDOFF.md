# Current implementation

Goal: Give Anthony one private place to plan each paycheck, track monthly spending, manage upcoming obligations, and measure debt and savings progress.

Money Desk is running at http://127.0.0.1:4317/ using the separate Mac LaunchAgent. Anthony approved the prototype and confirmed the working direction. Family Budget and Finances were untouched. The October starting budget is populated from supported private source records and remains provisional: current cash, income and obligations still require intake. No bank is connected. Enter a separate SimpleFIN setup token directly in Connections, never chat. Institution coverage and live import remain unverified until then.

The single substantive GPT-6 Astra high review found 24 issues. The coordinator corrected all 24 and reran affected checks without a second review. Corrections were not re-reviewed. Final correction commit: f364bcea8ec1a46fff9ed9dc5cf7a88786db0ecc. Build and 72 behavioral tests pass; complete fictional import-budget-export journey, persisted edits, dated bill occurrences, checklist, exact signed splits, stale Undo protection, seven frozen visual comparisons, eight automated accessibility checks and performance pass. Native dropdown selection used a documented automation fallback after focus checks; the journey was not exclusively keyboard driven or a human usability test.

All ten fictional workbook tabs and chart were rendered. A scenario edit recalculates with zero formula errors. The new real dated export passed ten-sheet readback and preserves the earlier export. Real runtime schema and financial-state fingerprint match the pre-correction checkpoint; read-only actual browser startup confirms October, protected data access, no fixture content and no browser errors. Incomplete inputs prevent an affirmative extra-payment result.

Active SQLite stays outside Git and cloud sync. Encrypted private Drive snapshot restore was verified in memory with matching state and unchanged active data. Secrets remain in Keychain and are excluded from backups. Root created another encrypted checkpoint before correction. Private output paths, source records, review result, matrix and ledger are outside Git or in ignored docs/runs/2026-09-budget/.

See PLAN.md, CONTRACT.md, USER-MANUAL.md and UI-QUALITY-REPORT.md. Never test or seed the actual runtime. New automated browser checks must use a separate fictional service. The original plan permits one independent review only; do not launch another for this completed correction phase.
