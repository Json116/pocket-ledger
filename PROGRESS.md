# PROGRESS.md

## Current Status
Build steps 1–7 done and deployed to https://json116.github.io/pocket-ledger/ (budgeting, categories, budgets, backups; offline home-screen app). Next: user tests on the iPhone (see Known Issues checklist), then step 8, recurring items.
Last updated: 2026-12-15

## Completed
- [x] Step 0: project memory and GitHub setup (2026-12-14): CLAUDE.md, PROGRESS.md, .gitignore, README placeholder, public repo Json116/pocket-ledger
- [x] Step 1: Project setup (2026-12-14): app/ + tests/ folders, `npm test` (node --test, 12 tests), `npm start` preview on 127.0.0.1:8000, CSP meta tag, app/css/theme.css (light/dark palette, 8 category colours, type/spacing/radius/shadow tokens), base.css, Manrope 500–800 woff2 self-hosted, Lucide icon sprite (23 icons), temporary foundation preview page; checked at 375/393/430 widths in light and dark
- [x] Theme change (2026-12-14): light by default; dark only via in-app toggle (data-theme="dark" on <html>, saved in localStorage, applied by js/theme-init.js before first paint); js/theme.js getTheme/setTheme; temporary switch on preview page; tests updated (14)
- [x] Settings screen, first version (2026-12-14): gear on Overview opens Settings; Appearance > Theme Light/Dark segmented control (removed the home-page switch); "Your data is stored only on this device" line; css/settings.css (screen header, header button, section header, list group, list row, segmented control); js/settings.js; checked at 375/393/430, light and dark; 15 tests
- [x] Step 2: Storage layer (2026-12-14): IndexedDB wrapper js/db.js (get/getAll/getAllByIndex/count/put/remove, atomic writeMany, countAll); js/schema.js with append-only MIGRATIONS (v1 creates all 11 stores from the data model); js/money.js (parseMoney, centsToDecimalString, formatMoney with − sign and +/− options, sumCents); js/dates.js; js/records.js (ids, timestamps); Settings record js/settings-store.js (currency USD, API key, last export date, schema version); navigator.storage.persist() on startup, status shown in Settings > Data with record counts; local-only Settings > Developer: Load demo data (fictional, confirm, replaces all but settings) and Delete all data; js/app.js entry with storage error banner; 37 tests; checked in WebKit (stores created, demo load/reload/delete, dev tools hidden on non-local host) at 375/393/430, light and dark
- [x] Step 3: App shell (2026-12-14): bottom tab bar (Overview, Budget, Investments, Accounts) with active pill; hash routing without reloads (js/route.js, js/shell.js; #/settings from the gear, dev-only #/gallery); safe areas (top on screens, home indicator under tab bar); add button on Budget/Investments/Accounts (opens placeholder sheets for now); components in js/ui/components.js + css/components.css (screen header, header button, month switcher, hero card with range pills, white cards, section header, list group/rows, icon tiles + category colours, chips, empty state, segmented control, buttons, form field rows); sheets and iOS-style confirmations in js/ui/sheet.js (slide-up, dimmed background, Cancel/Save, Enter saves, Escape/scrim closes, Delete always confirmed, background inert); Settings rebuilt on the components; component gallery for checking; preview page removed; 43 tests; WebKit checks of every screen at 375/393/430 in light and dark (navigation, tab highlight, month switcher, sheet focus/validation/delete/escape, nothing hidden behind the tab bar, no overflow)

- [x] Step 4: Categories and transactions (2026-12-15): starter categories (15, spec list, colours spread so grid neighbours differ) added by schema migration v2 only when there are no categories; js/starter-categories.js, js/categories.js (display order, picker order = most recently used first, archived hidden), js/transactions.js (month loading via the date index, validation, save/delete, summarize: income, spent, saved, left over, spending per category); Budget tab: month switcher, summary card ("Spent in December", stacked bar by category, Income / Saved / Left over chips), transaction list (note or category, category · date, −$ spending, +$ income, "Saved" for savings), add/edit sheet (amount keypad focused on add, category, date defaulting to today, note, inline error messages), delete with confirmation; after saving, the view moves to the transaction's month; demo data and Delete all data reuse the starter categories; 56 tests; WebKit checks: fresh install, add/edit/delete, month switching, reload, demo data, at 375/393/430 in light and dark (no overflow, no clipped text)
- [x] Step 5: Monthly budgets (2026-12-15): js/budgets.js (budgetStatus ok/warning 80–100%/over, budgetGrid, barPercent); Budget summary shows "of $total budget" and a status chip ("$1,110 left · 64% used" / "$36 over"); category grid (2 columns, icon, "$X left / $X over" in status colours, amount / budget, bar in category colour, negative when over) plus an Unbudgeted tile; tap a tile for that month's transactions in a sheet (edit from there, list refreshes); Manage categories screen (#/categories, under the Budget tab): sections Expenses / Income / Saving & investing / Archived, ▲ / ▼ reorder, add/edit sheet (name, type, monthly budget, colour swatches, icon grid), archive/unarchive, delete (unused: confirm; used: choose a category to move its transactions and recurring items to, then confirm; one database transaction); openSheet cancelLabel option for view-only sheets; setChildren() DOM helper; 70 tests; WebKit checks of every flow at 375/393/430 in light and dark (no overflow or clipped text)
- [x] Step 6: Backups (2026-12-15): js/backup.js (format pocket-ledger-backup v1: formatVersion, schemaVersion, exportedAt, currency, all data stores except the price cache; never the API key; whole-file validation with readable messages, up to 10 listed; summary "Backup from Dec 15, 2026: 49 transactions, 3 accounts, 0 holdings"; CSV of transactions with formula-safe fields and UTF-8 BOM; 14-day reminder text); js/backup-store.js (export, import and undo, each one database transaction; import keeps this device's API key and last export date); schema migration v3 adds the importUndo store; db.js writeMany restore option (keeps ids and timestamps exactly); js/ui/share.js (iOS share sheet with file, else download; "Backup ready" sheet when the browser needs a fresh tap); js/backup-actions.js; Settings > Backup (Export backup, Export transactions (CSV), Import backup, Undo last import, last backup date); Overview reminder banner (tap to export); openSheet onClose option; 84 tests incl. export -> import identical data and .gitignore covering export files; WebKit checks: real-database round trip identical (timestamps included), invalid and non-JSON files leave data untouched, cancel at confirm, undo restores pre-import data, API key not exported, fresh-tap share path, banner states, 375/393/430 light and dark
- [x] Step 7: First deploy setup (2026-12-15): app/manifest.webmanifest (standalone, portrait, icons 192/512 + maskable); app icon (assets-src/app-icon.svg, the pie-chart glyph in white on hero indigo) rendered to app/icons/apple-touch-icon.png (180), icon-192.png, icon-512.png; home-screen meta tags; theme-color meta follows the in-app Light/Dark choice (theme-init.js before first paint, theme.js on switch); app/sw.js caches the app's own files only (cache-first, navigations get the cached index, other origins never touched), versioned per deploy; js/updates.js registers it (not on the local preview unless ?sw=1) and shows "Update available. Tap to reload." (never reloads by itself; checks again when the app is resumed); .github/workflows/deploy.yml (workflow_dispatch only: tests, stamp commit id into sw.js, publish app/); README with home-screen, backup and update instructions; final check of app/ for real data and secrets (clean); 91 tests; WebKit checks: offline open, font offline, update banner, tap to update, old cache removed, theme colour light/dark

## In Progress
Nothing in progress

## Next Up
(Numbers match the build plan in budget-app-prompt.md.)
4. Categories and transactions: starter categories, add/edit/delete transactions, month view
5. Monthly budgets: per-category budgets, bars, Unbudgeted group, manage categories
6. Backups: JSON export/import with validation and undo, CSV export, backup reminder
7. First deploy: manifest (theme-color must follow the in-app theme, not the system), icons, service worker + update banner, deploy workflow, enable GitHub Pages, home-screen instructions; final data/secrets check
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
2026-12-15: commit 1360dde (steps 1–7), workflow run 49568567955. GitHub Pages enabled (source: GitHub Actions). Checked live: loads, offline works, service worker version 1360ddee97a6, dev tools and gallery hidden.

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
- 2026-12-14: Icons: Lucide (ISC licence, 2px outline) as one SVG sprite, app/icons/icons.svg, used via <use>. Only needed icons included.
- 2026-12-14: Manrope from Fontsource (latin subset), static woff2 per weight 500/600/700/800, OFL licence file alongside.
- 2026-12-14: package.json holds dev scripts only (npm test, npm start); no dependencies. Tests named *.test.js so plain `node --test` finds them.
- 2026-12-14: Extra theme tokens beyond the spec table: --text-15 (month switcher), --border-width, --scrim (dimmed background behind sheets), hero overlays (white at 18%/14%). All derived from spec descriptions.
- 2026-12-14: Light theme by default; dark only when chosen with an in-app Settings toggle, not from the phone's setting. User's choice; replaces the spec's prefers-color-scheme rule. The choice is a display preference kept in localStorage (pocket-ledger-theme) so it can be applied before the page draws; no financial data in localStorage.
- 2026-12-14: The Light/Dark switch lives in Settings (Appearance > Theme), not on the home screen. User's choice.
- 2026-12-14: Dimmed layer behind sheets stays dark navy (light: rgba(20,24,38) family at 40%; dark: black at 55%). User approved.
- 2026-12-14: Data field naming: money fields end in Cents (amountCents, budgetCents, balanceCents); dates "YYYY-MM-DD" in local time; ids are random UUIDs; timestamps are ISO strings. Account APY stored as apyPercent (a plain number, not money).
- 2026-12-14: Schema v1 creates every store in the data model up front (settings, categories, transactions, recurring, accounts, balances, mortgages, holdings, trades, prices, snapshots). Later changes are new migrations appended in schema.js; existing ones are never edited. Category name uniqueness will be checked in code (case-insensitive), not by an index.
- 2026-12-14: Developer tools (Load demo data, Delete all data) appear only on 127.0.0.1/localhost and refuse to run elsewhere. Demo data replaces everything except Settings, after a confirmation.
- 2026-12-14: Formatting passes exact decimal strings to Intl.NumberFormat (no float conversion); negatives use "−" (U+2212).
- 2026-12-14: Navigation uses hash routes (#/budget etc.) so a reload keeps the current screen; no page reloads. Settings highlights the Overview tab.
- 2026-12-14: Tab bar = 50px content + home indicator inset (84px on Face ID iPhones). On iPhone SE (no home indicator) it gets 8px bottom room instead (58px), because 50px looked cramped.
- 2026-12-14: Hero range pills: selected pill text uses the hero colour (#3B3FD8, same as light accent) so it reads on white in dark mode too.
- 2026-12-14: UI is built with small DOM helpers (h(), icon()) that only create text nodes; innerHTML is banned (test enforced) so typed names/notes can never run as code.
- 2026-12-14: Add buttons open "Coming soon" placeholder sheets until their build steps (4, 10, 12).
- 2026-12-14: Visual checks use Playwright WebKit installed in a temporary folder outside the project (no Chrome on the Mac); not a project dependency.
- 2026-12-15: Starter categories are added by schema migration v2 (data only, no store changes), and only if the categories store is empty, so existing data is never touched and they are added once. Developer "Delete all data" puts them back, like a fresh install.
- 2026-12-15: Transaction rows: spending shown as −$, income as +$ with an "Income" label, savings as plain $ with a "Saved" label (sign or word, never colour alone). Summary card figures and chips are whole dollars as in the mockup; rows show cents.
- 2026-12-15: Category picker is a native select (iOS wheel), most recently used first (last 6 months of transactions), then the rest in display order; labels are just the category names.
- 2026-12-15: The add sheet opens straight from the tap using category data cached on the last draw, because iOS only opens the keypad when focus happens inside the tap.
- 2026-12-15: The "Tap a category to see its transactions" view comes with the category grid in step 5.
- 2026-12-15: Budget grid: each active expense category WITH a budget gets its own tile; spending in every other expense category (no budget, archived or unknown) is combined in one "Unbudgeted" tile (amount, "No budget", no bar), shown only when it has spending. Reading of the spec's two lines on unbudgeted categories; easy to change.
- 2026-12-15: Budget status: "warning" from 80% used up to and including 100% ("$0 left"), "over" above 100%. Overall status compares all spending (including unbudgeted) with the total of all budgets. Amounts on tiles/chips are whole dollars, except under $1 (so "$0.40 left" isn't shown as "$0 left").
- 2026-12-15: Only expense categories have budgets; switching a category to income or saving removes its budget. Budgets must be more than zero; empty means no budget.
- 2026-12-15: Archived categories: hidden from the grid, the total budget and the transaction picker; their past transactions keep them (and count as Unbudgeted). Unarchiving puts the category at the end of its list.
- 2026-12-15: Deleting a used category moves its transactions (and any recurring items) to a chosen category and deletes it in one database transaction, after a confirmation.
- 2026-12-15: Category icons available: the 14 from the spec's icon list (no new icons added).
- 2026-12-15: Backups hold every data store except the price cache (fetched again) and never the Finnhub API key; only the currency from Settings. Importing keeps this device's API key and last export date. The light/dark choice is not in backups.
- 2026-12-15: "Undo last import" keeps one copy (from just before the latest import) in a new importUndo store (schema migration v3); undoing deletes the copy. Import and undo each run as one database transaction, so a failure changes nothing.
- 2026-12-15: Imported records keep their original ids and timestamps (writeMany restore option), so export -> import gives identical data.
- 2026-12-15: Backup reminder shows "No backup yet. Back up now" when there has never been an export and there is data (transactions, accounts or holdings); otherwise after more than 14 days. Starter categories alone don't trigger it.
- 2026-12-15: CSV amounts are positive decimals (12.50) with a Kind column (expense/income/saving); text starting with = + - @ gets a leading ' so spreadsheet apps never run it as a formula.
- 2026-12-15: Dates shown in US style ("Dec 3, 2026"), not the spec's "3 Dec 2026" example, to match the US labels decision.
- 2026-12-15: Each deploy gets a new service worker version: the workflow replaces __BUILD_VERSION__ in app/sw.js with the commit id (a one-line sed at deploy time; the code itself has no build step). The service worker's file list is written out in sw.js and a test checks it matches app/ exactly.
- 2026-12-15: No service worker on the local preview (files change constantly); add ?sw=1 to test offline/updates locally.
- 2026-12-15: Status bar style "default" for the home-screen app (content starts below the status bar). theme-color follows the in-app theme. To check on the iPhone in dark mode.
- 2026-12-15: App icon: the Budget tab's pie chart (Lucide) in white on the hero indigo, full bleed; source in assets-src/app-icon.svg (not published).

## Known Issues
- Settings > Data shows whether the browser granted persistent storage. In the headless test browser it says "Not protected"; check what the iPhone home-screen app reports after the first deploy (step 7).
- Dark mode: indigo category icons (#3B3FD8 on an 18% indigo tile) have low contrast. This follows the spec ("icons use the solid colour"); revisit if hard to see on the phone.
- To check on the iPhone after the first deploy: status bar look in light and dark (in-app theme), keypad on Add transaction, safe areas, offline open, update banner, storage "Protected" in Settings > Data, backup share sheet and import from Files.
- Backups on the iPhone: the share sheet and Files picker can only be tested on the phone (after step 7). Headless WebKit offers navigator.share but never completes it, so the automated checks use the download path and a stubbed share.
- Visual checks: Playwright screenshots log "Refused to apply a stylesheet" CSP messages. They come from Playwright's own screenshot styling (one per screenshot), not from the app; plain page loads and interactions log none.
