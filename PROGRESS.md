# PROGRESS.md

## Current Status
Step 0 done: CLAUDE.md, PROGRESS.md and the public GitHub repo are set up. App code not started.
Last updated: 2026-12-14

## Completed
- [x] Step 0: project memory and GitHub setup (2026-12-14): CLAUDE.md, PROGRESS.md, .gitignore, README placeholder, public repo Json116/pocket-ledger

## In Progress
Nothing in progress

## Next Up
1. Project setup: folders (app/, tests/), local preview command, test runner, Content-Security-Policy, design foundation (theme.css, Manrope woff2, icon set), "How to run" in CLAUDE.md
2. Storage layer: IndexedDB wrapper, schema version + migrations, money helpers, Settings record, storage.persist(), local-only "Load demo data" button; money helper tests
3. App shell: tab bar, navigation, safe areas, shared components (header, hero card, cards, list rows, section headers, chips, add button, sheets, empty states), light + dark
4. Categories and transactions: starter categories, add/edit/delete transactions, month view
5. Monthly budgets: per-category budgets, bars, Unbudgeted group, manage categories
6. Backups: JSON export/import with validation and undo, CSV export, backup reminder
7. First deploy: manifest, icons, service worker + update banner, deploy workflow, enable GitHub Pages, home-screen instructions; final data/secrets check
8. Recurring items with catch-up and the Upcoming list
9. Budget charts: spending by category, 12-month trend
10. Accounts: assets/liabilities, balance updates with history chart, APY projection, stale labels
11. Mortgage: amortization maths + tests, mortgage screen, statement overrides, extra payment calculator, amortization table, home equity
12. Investments, manual: holdings, trades, average cost, gains, manual prices; portfolio maths tests
13. Live prices: API key setting, Finnhub fetching, throttling, caching, offline fallback
14. Portfolio growth chart with daily snapshots and ranges
15. Overview: net worth, net worth chart, summary cards, banners
16. Final README

## Last Deployed
Never deployed.

## Decisions Log
- 2026-12-14: App name "Pocket Ledger", repository "pocket-ledger". User's choice (default).
- 2026-12-14: Currency USD, US user (401(k), IRA labels). User's choice.
- 2026-12-14: Investments: US stocks and ETFs with live prices; mutual funds, crypto and 401(k) funds with manually entered prices. User's choice.
- 2026-12-14: First version includes all budget features: transactions, monthly category budgets, recurring items, charts. User's choice.
- 2026-12-14: Platform: iPhone home-screen web app (standalone), portrait only, 375×667 to 430×932. Single user, no accounts or server.
- 2026-12-14: Stack: plain HTML/CSS/JS ES modules; no frameworks, npm runtime deps, CDNs or build step; hand-built SVG charts. Keeps the app small, offline-capable and free of external code.
- 2026-12-14: Hosting: GitHub Pages from a public repo, deployed only by a manually triggered GitHub Actions workflow (workflow_dispatch). Pages is free only for public repos; manual trigger keeps WIP unpublished.
- 2026-12-14: All financial data stored only in on-device IndexedDB; never in code, git or any network request. Public code is an empty template.
- 2026-12-14: Money stored as integer cents; dates as YYYY-MM-DD. Avoids floating-point errors.
- 2026-12-14: Tests use Node's built-in runner (node --test), with obviously made-up figures. Node v24.14.0 available on the Mac.
- 2026-12-14: Only network request is Finnhub's free quote API, sending ticker symbols and API key only. API key stored on device, excluded from exports. CSP restricts connections to https://finnhub.io.
- 2026-12-14: All GitHub Pages project sites under json116.github.io share one origin, so their browser storage is not isolated from each other. Accepted; avoid hosting untrusted sites under this account.
- 2026-12-14: In v1, budget transactions and account balances are separate (balances updated by hand). Avoids reconciliation work; may link later.
- 2026-12-14: Investment cost basis uses the average cost method, for tracking only (not tax reporting).
- 2026-12-14: Design: "Bold Cards" (direction C), light and dark, all tokens in app/css/theme.css; Manrope self-hosted.

## Known Issues
None yet.
