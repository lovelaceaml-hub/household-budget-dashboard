# Hosting decision

Local-only single-user application served on 127.0.0.1:4317. No public deploy, remote network bind, phone access, custom domain or hosting bill. Mac launcher starts local service; occupied port fails clearly without terminating another process. SQLite active database in Application Support. Native macOS user and filesystem permissions plus same-origin request/session protection form the local access boundary.

SimpleFIN is an outbound-only explicitly approved data provider, credentials in Keychain. Daily polling and startup catch-up require the Mac to be awake. Browser assets are bundled locally. No analytics or external AI financial processing. No auto-purchase.

Private Drive receives exported workbooks and consistent encrypted backups; never the open database. Source-only private Git backup after classification. Local runtime data excluded from source, previews and review. Single household concurrency; no 50-user load test applies. Verify startup, local response speed, offline fallback and readable failures.
