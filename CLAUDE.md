# CLAUDE.md

## Project
Pocket Ledger: a personal finance app for one person's iPhone: budgeting (transactions, monthly
category budgets, recurring items), investments (manual holdings with live prices), accounts
(savings, mortgage, loans, other assets) and net worth. A home-screen web app on GitHub Pages,
opened from an iPhone home-screen icon. No server, no login. USD, US labels (401(k), IRA).
Full spec: budget-app-prompt.md.

## Most important rule: where financial data lives
- All real financial data I enter (transactions, balances, budgets, holdings, mortgage details,
  account names, notes, the API key) is saved ONLY in the device's IndexedDB. Never written into
  the code, never committed to git, never sent anywhere.
- The repository and GitHub Pages site are PUBLIC. Code contains no real financial data, no
  personal details and no secrets.
- If I mention real numbers in chat (e.g. "my mortgage is $312,000 at 6.1%"), do NOT put them in
  code, defaults, sample data, tests or commit messages. Tell me to enter them in the app instead.
- Tests and sample data use obviously made-up numbers.
- The only network request is to the stock price API (Finnhub), sending only ticker symbols and
  the API key, never amounts, share counts or any other data.

## Repository
GitHub (public): https://github.com/Json116/pocket-ledger
Live app URL: https://json116.github.io/pocket-ledger/

## Tech stack
- Plain HTML, CSS, JavaScript (ES modules). No frameworks, npm runtime deps, CDNs or build step.
- App lives in app/, published to GitHub Pages by a manually triggered GitHub Actions workflow.
- Data in IndexedDB on the device, with a schema version and migrations.
- Money stored as integer cents. Never use floating-point for money.
- Tests: Node's built-in runner (`node --test`) for all financial maths.

## Design
- "Bold Cards" theme (mockup direction C), light and dark. Every colour, font size, spacing,
  radius and shadow lives in app/css/theme.css as CSS variables; never hard-code them elsewhere.
- Light by default. Dark only when chosen with the in-app Settings toggle, never from the
  phone's setting (overrides the spec's prefers-color-scheme rule; see Decisions Log).
- Font: Manrope, self-hosted in app/fonts/ (never loaded from the web).
- Follow the Visual design rules in budget-app-prompt.md.

## Session rules (follow every session)
1. Before doing anything, read PROGRESS.md in full.
2. Tell me the current status and next task; wait for my confirmation before starting.
3. Work on one task at a time.
4. After each task is finished and working, update PROGRESS.md before starting the next.
5. If stopping partway through a task, write in PROGRESS.md exactly where and the next step.
6. Never delete entries from "Completed" or "Decisions Log" in PROGRESS.md; only add.
7. Ask me before changing any decision recorded in the Decisions Log.
8. After every completed task: run tests, commit (including PROGRESS.md) with a clear message
   and **push to GitHub**. Before ending a session, everything is committed and pushed.
9. Before every commit, check for anything resembling real financial data, personal details or
   secrets, and that nothing in .gitignore's categories is committed. If in doubt, stop and ask.
10. Never force-push, rewrite history or delete branches unless I ask.
11. Every data schema change ships with a migration that keeps existing data. Never risk wiping
    data on my phone.
12. Only deploy to GitHub Pages when I ask.

## How to run
- Tests: `npm test` (runs `node --test`; test files are `tests/*.test.js`).
- Preview: `npm start`, then open http://127.0.0.1:8000 (Python static server, 127.0.0.1 only).
  Check 375×667, 393×852 and 430×932, light and dark (Safari Responsive Design Mode).
- Deploy (from build step 7, only when I ask): `gh workflow run deploy.yml`.

## Conventions
- app/: index.html, css/ (theme.css = tokens, base.css = element basics), js/ (ES modules),
  fonts/ (Manrope woff2 + OFL), icons/icons.svg (Lucide sprite, ISC licence).
- Icons: `<svg class="icon"><use href="icons/icons.svg#name"/></svg>`; add new ones to the sprite.
- No inline `style=""` attributes or inline scripts (the CSP blocks them).
- package.json holds scripts only; never add runtime dependencies.
