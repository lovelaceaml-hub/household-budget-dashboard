# Performance Quality Report

- **Result:** Pass
- **Measured:** 2026-09-29T20:44:09.746Z
- **Target:** http://127.0.0.1:4321/
- **Cold-start strategy:** measured-samples
- **Cold-start evidence:** Four separate synthetic service processes started against new private temporary databases, timed from spawn through listening readiness.
- **Cold-start measured on:** 2026-09-29
- **Cold-start evidence file:** docs/design/verification/cold-start.json

| Route | Metric | Actual | Limit | Result |
| --- | --- | ---: | ---: | --- |
| primary-phone | lcpP75Ms | 1016.00 | <= 2500.00 | Pass |
| primary-phone | inpP75Ms | 72.00 | <= 200.00 | Pass |
| primary-phone | clsP75 | 0.00 | <= 0.10 | Pass |
| primary-phone | dynamicTtfbP95Ms | 7.70 | <= 800.00 | Pass |
| primary-phone | primaryDataP75Ms | 1460.50 | <= 1500.00 | Pass |
| primary-phone | initialJavaScriptBytes | 115083.00 | <= 307200.00 | Pass |
| primary-phone | initialTransferBytes | 123114.00 | <= 2097152.00 | Pass |
| primary-phone | repeatLcpP75Ms | 192.00 | <= 2500.00 | Pass |
| primary-phone | repeatInpP75Ms | 16.00 | <= 200.00 | Pass |
| primary-phone | repeatClsP75 | 0.00 | <= 0.10 | Pass |
| primary-phone | repeatDynamicTtfbP95Ms | 1.60 | <= 800.00 | Pass |
| primary-phone | repeatPrimaryDataP75Ms | 701.70 | <= 1500.00 | Pass |
| primary-desktop | lcpP75Ms | 120.00 | <= 2500.00 | Pass |
| primary-desktop | inpP75Ms | 72.00 | <= 200.00 | Pass |
| primary-desktop | clsP75 | 0.00 | <= 0.10 | Pass |
| primary-desktop | dynamicTtfbP95Ms | 1.10 | <= 800.00 | Pass |
| primary-desktop | primaryDataP75Ms | 540.10 | <= 1500.00 | Pass |
| primary-desktop | initialJavaScriptBytes | 115083.00 | <= 307200.00 | Pass |
| primary-desktop | initialTransferBytes | 123114.00 | <= 2097152.00 | Pass |
| primary-desktop | repeatLcpP75Ms | 36.00 | <= 2500.00 | Pass |
| primary-desktop | repeatInpP75Ms | 24.00 | <= 200.00 | Pass |
| primary-desktop | repeatClsP75 | 0.00 | <= 0.10 | Pass |
| primary-desktop | repeatDynamicTtfbP95Ms | 1.10 | <= 800.00 | Pass |
| primary-desktop | repeatPrimaryDataP75Ms | 534.90 | <= 1500.00 | Pass |
| load | errorCount | 0.00 | <= 0.00 | Pass |
| load | loadP95Ms | 0.96 | <= 1200.00 | Pass |
| load | slowdownRatio | 0.29 | <= 2.00 | Pass |
| cold-start | coldStartP95Ms | 415.91 | <= 1500.00 | Pass |

## Representative load

- **Concurrent users:** 1
- **Errors / 5xx:** 0
- **p95 response:** 0.96 ms
- **Baseline p95:** 3.28 ms
- **Slowdown ratio:** 0.29

This development measurement supports, but does not replace, field Core Web Vitals and provider monitoring from real production use.
