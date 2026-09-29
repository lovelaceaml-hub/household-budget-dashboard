# Money Desk clickable prototype

Goal: Give Anthony one private place to plan each paycheck, track monthly spending, manage upcoming obligations, and measure debt and savings progress.

Anthony selected Money Desk on September 29, 2026. This directory is the selected runtime-neutral prototype, before production UI. It preserves the chosen charcoal sidebar, light work canvas, leaf budget surface, compact date grid, system typography, and phone bottom navigation. The same fictional fixture as the directions is in `fixture.json`. The prototype's local browser state resets on reload. No account, credential, or real financial data is accepted or sent anywhere.

Open `index.html` through a local static server. The entry also works from a local file path, except some browser download settings may affect the fictional CSV. All resources are local and relative. There are no external assets, packages, fonts, analytics, or network requests.

## Primary journey

1. Today shows the next action, source freshness, budget remaining, protected cash, and upcoming dates.
2. Transactions lets the user categorize three fictional imports, then confirm them. It also has a manual sample form and filter.
3. Budget / Paychecks assigns the October 9 fictional paycheck to due obligations and shows remaining paycheck money. A second tab shows October planned, recorded, and remaining spending.
4. Review + Export checks the journey and downloads a fictional CSV preview. The specified editable Excel workbook is pending production implementation.

Bills, subscriptions, BNPL, debt, savings, and connection states have representative local interactions. Changes and confirmations are only in browser memory. An Undo control appears for a changed sample goal; category and paycheck confirmations have direct undo actions. The SimpleFIN setup field is read-only and contains a fixed fake value. Simulate connection never makes a provider request.

## Deterministic state URLs

These URLs are relative to this directory and can be captured at 1440 x 900 and 390 x 844. Query state overrides the content but keeps the selected visual system.

| State | URL | What it demonstrates |
| --- | --- | --- |
| Action | `index.html?state=action` | Today with a dominant next step |
| Empty | `index.html?state=empty` | No transactions, with a manual-entry recovery path |
| Loading | `index.html?state=loading` | Local source check in progress |
| Error | `index.html?state=error` | Recoverable sample refresh failure |
| Success | `index.html?state=success` | Fictional paycheck allocation saved |

The working journey is deterministic on first load and interactive afterward. The error state retry returns to Connections with the sample feed restored. The success state is also reachable from Review.

## Asset decision

System fonts and locally authored CSS are the visual assets. Controls use text labels. Imagery, external icons, component templates, and animation would not improve the chosen first-success journey. This is an explicit no-external-asset decision for the prototype, subject to the later adoption gate if Anthony requests a material change.
