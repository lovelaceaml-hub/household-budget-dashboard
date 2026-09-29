# Performance Quality Report

- **Result:** Pass
- **Measured:** 2026-09-29T19:16:01.228Z
- **Target:** http://127.0.0.1:4321/
- **Cold-start strategy:** measured-samples
- **Cold-start evidence:** Four separate synthetic service processes started against new private temporary databases, timed from spawn through listening readiness.
- **Cold-start measured on:** 2026-09-29
- **Cold-start evidence file:** docs/design/verification/cold-start.json

| Route | Metric | Actual | Limit | Result |
| --- | --- | ---: | ---: | --- |
| primary-phone | lcpP75Ms | 984.00 | <= 2500.00 | Pass |
| primary-phone | inpP75Ms | 64.00 | <= 200.00 | Pass |
| primary-phone | clsP75 | 0.00 | <= 0.10 | Pass |
| primary-phone | dynamicTtfbP95Ms | 3.50 | <= 800.00 | Pass |
| primary-phone | primaryDataP75Ms | 1441.90 | <= 1500.00 | Pass |
| primary-phone | initialJavaScriptBytes | 112354.00 | <= 307200.00 | Pass |
| primary-phone | initialTransferBytes | 117981.00 | <= 2097152.00 | Pass |
| primary-phone | repeatLcpP75Ms | 192.00 | <= 2500.00 | Pass |
| primary-phone | repeatInpP75Ms | 16.00 | <= 200.00 | Pass |
| primary-phone | repeatClsP75 | 0.00 | <= 0.10 | Pass |
| primary-phone | repeatDynamicTtfbP95Ms | 1.20 | <= 800.00 | Pass |
| primary-phone | repeatPrimaryDataP75Ms | 691.80 | <= 1500.00 | Pass |
| primary-desktop | lcpP75Ms | 100.00 | <= 2500.00 | Pass |
| primary-desktop | inpP75Ms | 64.00 | <= 200.00 | Pass |
| primary-desktop | clsP75 | 0.00 | <= 0.10 | Pass |
| primary-desktop | dynamicTtfbP95Ms | 1.60 | <= 800.00 | Pass |
| primary-desktop | primaryDataP75Ms | 545.40 | <= 1500.00 | Pass |
| primary-desktop | initialJavaScriptBytes | 112354.00 | <= 307200.00 | Pass |
| primary-desktop | initialTransferBytes | 117981.00 | <= 2097152.00 | Pass |
| primary-desktop | repeatLcpP75Ms | 28.00 | <= 2500.00 | Pass |
| primary-desktop | repeatInpP75Ms | 16.00 | <= 200.00 | Pass |
| primary-desktop | repeatClsP75 | 0.00 | <= 0.10 | Pass |
| primary-desktop | repeatDynamicTtfbP95Ms | 1.00 | <= 800.00 | Pass |
| primary-desktop | repeatPrimaryDataP75Ms | 529.00 | <= 1500.00 | Pass |
| load | errorCount | 0.00 | <= 0.00 | Pass |
| load | loadP95Ms | 0.78 | <= 1200.00 | Pass |
| load | slowdownRatio | 0.19 | <= 2.00 | Pass |
| cold-start | coldStartP95Ms | 415.91 | <= 1500.00 | Pass |

## Representative load

- **Concurrent users:** 1
- **Errors / 5xx:** 0
- **p95 response:** 0.78 ms
- **Baseline p95:** 4.04 ms
- **Slowdown ratio:** 0.19

This development measurement supports, but does not replace, field Core Web Vitals and provider monitoring from real production use.
