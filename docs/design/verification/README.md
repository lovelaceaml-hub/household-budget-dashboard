# Money Desk design verification

The approved target is `money-desk-v1`, approved by Anthony on 2026-09-29, revision 1. The approval note is the exact request: "Approve and build this design". The seven reference PNGs are copied from `docs/design/reference-candidates/` without recapture or editing. Their original SHA-256 values were checked against that directory's manifest before `design:approve` ran. The source prototype is commit `d9041cd4bede0fd9103999f00065079eb75a267c`; the separate frozen-reference milestone is commit `788c584cff35efccf96901eb3ba5c2294c096809`.

The reference target covers the primary screen at 1440 x 900 and 390 x 844, the transactions action on phone, plus empty, loading, recoverable error, and success states on phone. The approved limit is at most 1 percent changed pixels with no masks.

## Run the checker

The project root `package.json` contains these script entries and development dependencies:

```json
{
  "scripts": {
    "design:approve": "node scripts/design-fidelity.mjs approve",
    "design:verify": "node scripts/design-fidelity.mjs verify",
    "design:review": "node scripts/design-fidelity.mjs review"
  },
  "devDependencies": {
    "@playwright/test": "^1.55.0",
    "pixelmatch": "^7.1.0",
    "pngjs": "^7.0.0"
  }
}
```

`design:verify` captures the running app at `http://127.0.0.1:4317` by default. Keep the app in a synthetic fixture mode while capturing. The verifier does not start a server, so it cannot accidentally open the real local runtime database. An isolated server can be selected with `npm run design:verify -- --target-base-url http://127.0.0.1:PORT`.

The target routes use `fixture=money-desk-v1` and the `state` values `action`, `empty`, `loading`, `error`, and `success`. The decisive action uses `state=action#transactions`. Each target view must expose `[data-design-ready]` after its fixture is ready. The target remains the real app route. A static prototype capture is not accepted as an implementation result.

The script uses Playwright's bundled browser when available. To use the installed Chrome executable on this Mac, set `BUDGET_TEST_CHROME` to `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome` before running `design:verify`.

Verification ran against the isolated production build on port 4321. All seven frozen cases pass below one percent. The generated comparison gallery is local under test-results/design-fidelity; measured evidence is summarized in docs/UI-QUALITY-REPORT.md. The readiness probe uses the non-sensitive /api/health identity because private application routes require a browser session. The script requires the approved manifest and images to be committed and clean before verification.
