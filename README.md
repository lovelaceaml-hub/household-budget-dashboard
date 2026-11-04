# Household Budget Dashboard

One private place to plan paychecks, track monthly spending, manage obligations, and measure debt and savings progress.

- [Private source backup](https://github.com/lovelaceaml-hub/household-budget-dashboard)
- [Local app](http://127.0.0.1:4317), available while the local launcher runs.
- [Populated budget](http://127.0.0.1:4317/#budget), with editable estimates and evidence notes.
- [GPT 6.1 Sol redesign review](docs/REDESIGN-REVIEW.md)
- [Paycheck planner](http://127.0.0.1:4317/#paychecks)
- [Feature audit and improvements](docs/FEATURE-AUDIT.md)
- [User manual](USER-MANUAL.md)
- [Approved plan](docs/PLAN.md)
- [Current handoff](docs/HANDOFF.md)
- [Data and API contract](docs/INTERFACES.md)

The installed Mac LaunchAgent keeps the local app running after the launcher window closes and starts it at login. Use [Start Household Budget](scripts/Start%20Household%20Budget.command) to open it. Development checks use Node 24 (see `.nvmrc`): `npm run check`, `npm run build`, `npm test`, `npm run ui:verify`, and `npm run redesign:verify`. The app binds only to 127.0.0.1:4317. An occupied port fails without terminating another app.

The active SQLite database lives in the user's Library/Application Support/Household Budget Dashboard folder. It is never stored in this repository. Runtime config.json in that folder can contain an existing approved private Drive folder as privateOutputDir. Exported workbooks and encrypted backups go there. Secrets live in macOS Keychain. No bank connection exists until the user explicitly enters a setup token locally.

Source and examples are fictional. Do not commit real financial records, screenshots, exports, credentials or local runtime configuration. The current React interface implements Anthony's authorized GPT 6.1 Sol redesign. Earlier approved references remain historical evidence. [Verification evidence](docs/UI-QUALITY-REPORT.md) records visual, accessibility, functional, performance and workbook checks.
