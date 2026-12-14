# Personal Finance App — Build Instructions

## Step 0: Set up project memory and GitHub (do this before writing any app code)

Claude Code does not remember previous sessions, so this project uses two files
to carry context between sessions. Create both files, set up the GitHub
repository, confirm the open questions below, then stop and show me what you
did before starting on the app.

This prompt is saved in the project folder as `budget-app-prompt.md`. It is
the full specification. Refer back to it whenever a build step needs detail.

### 1. Confirm open questions

Ask me these together, in one message, before creating anything. Suggested
defaults are in brackets. Record my answers in the Decisions Log.

1. **App name** (used for the home-screen icon and page title).
   [Pocket Ledger]
2. **Currency** and whether I'm in the US (affects labels such as 401(k) and
   IRA). [USD, US]
3. **What I invest in.** [US stocks and ETFs with live prices; anything
   else (mutual funds, crypto, 401(k) funds) with prices I enter manually]
4. **Budget features for the first version.** [All of them: transactions,
   monthly category budgets, recurring items, charts]
5. **Repository name.** [`pocket-ledger`]

### 2. Create `CLAUDE.md`

This file is loaded automatically every session. Keep it short (under 70 lines)
and limited to stable rules, not progress. Use this structure:

    # CLAUDE.md

    ## Project
    A personal finance app for one person's iPhone: budgeting (transactions,
    monthly category budgets, recurring items), investments (manual holdings
    with live prices), accounts (savings, mortgage, loans, other assets) and
    net worth. It is a home-screen web app hosted on GitHub Pages and opened
    from an icon on the iPhone home screen. There is no server and no login.

    ## Most important rule: where financial data lives
    - Every piece of real financial data I enter (transactions, balances,
      budgets, holdings, mortgage details, account names, notes, the API
      key) is saved ONLY in the device's on-device browser storage
      (IndexedDB). It is never written into the app's code, never committed
      to git, and never sent anywhere.
    - The repository and the GitHub Pages site are PUBLIC. Anyone can read
      the code. The code must contain no real financial data, no personal
      details and no secrets.
    - If I mention my real numbers in a chat (e.g. "my mortgage is $312,000
      at 6.1%"), do NOT put them in the code, defaults, sample data, tests
      or commit messages. Tell me to enter them in the app instead.
    - Tests and sample data use obviously made-up numbers.
    - The only network request the app may make is to the stock price API,
      and it sends only ticker symbols and the API key, never amounts,
      share counts or any other data.

    ## Repository
    GitHub (public): [URL, filled in during setup]
    Live app URL: [https://<username>.github.io/<repo>/]

    ## Tech stack
    - Plain HTML, CSS and JavaScript (ES modules). No frameworks, no npm
      runtime dependencies, no CDNs, no build step.
    - The app lives in app/ and is published to GitHub Pages by a GitHub
      Actions workflow that I trigger (see "How to run").
    - Data in IndexedDB on the device, with a schema version and migrations.
    - Money stored as integer cents. Never use floating-point for money.
    - Tests: Node's built-in test runner (`node --test`) for all financial
      maths.

    ## Design
    - "Bold Cards" theme (approved mockup direction C), light and dark.
      Every colour, font size, spacing value, radius and shadow lives in
      app/css/theme.css as CSS variables.
    - Never hard-code a colour or size anywhere else; use the variables.
    - Font: Manrope, self-hosted in app/fonts/ (never loaded from the web).
    - Follow the Visual design rules in budget-app-prompt.md.

    ## Session rules (follow every session)
    1. Before doing anything, read PROGRESS.md in full.
    2. Tell me the current status and the next task, and wait for me to
       confirm before starting.
    3. Work on one task at a time.
    4. After each task is finished and working, update PROGRESS.md before
       starting the next one.
    5. If you are about to stop partway through a task, write down in
       PROGRESS.md exactly where you stopped and what the next step is.
    6. Never delete entries from the "Completed" or "Decisions Log" sections
       of PROGRESS.md. Only add to them.
    7. If you want to change a decision recorded in the Decisions Log, ask me
       first.
    8. After every completed task, run the tests, then commit (including the
       PROGRESS.md update) with a clear message and **push to GitHub**.
       Before ending a session, make sure everything is committed and pushed.
    9. Before every commit, check the changes for anything that looks like
       real financial data, personal details or secrets, and that nothing in
       `.gitignore`'s categories is being committed. If in doubt, stop and
       ask me.
    10. Never force-push, rewrite history, or delete branches unless I ask.
    11. Any change to the data schema must come with a migration that keeps
        my existing data. Never make a change that could wipe data on my
        phone.
    12. Only deploy to GitHub Pages when I ask.

    ## How to run
    [Filled in during build step 1: test, local preview, deploy.]

    ## Conventions
    [Coding style, folder structure, naming. Fill in as they are decided.]

### 3. Create `PROGRESS.md`

This is the running log of the project. Use exactly these sections:

    # PROGRESS.md

    ## Current Status
    One or two lines: what state the project is in right now.
    Last updated: [date]

    ## Completed
    - [ ] (none yet). Format: `- [x] Feature name (YYYY-MM-DD): short note`

    ## In Progress
    Task being worked on, what has been done so far, and the exact next step.
    Write "Nothing in progress" if empty.

    ## Next Up
    Ordered list of upcoming tasks, taken from the build plan below.
    Move each task to In Progress when you start it, then to Completed
    when it is done.

    ## Last Deployed
    Date and commit of the version currently live on GitHub Pages.

    ## Decisions Log
    Format: `- YYYY-MM-DD: Decision. Reason.`

    ## Known Issues
    Bugs, shortcuts or things to revisit. Remove an item only once it is fixed,
    and note the fix in Completed.

Pre-fill the Decisions Log with the platform, stack, hosting, data-storage and
privacy choices described in this prompt and my answers to the open questions.
Pre-fill Next Up with the build plan at the end of this prompt.

### 4. Set up git and GitHub

The repository is **public**, because GitHub Pages is only free for public
repositories. That is fine because the code contains no financial data:
all real data lives only on my phone (see "Where financial data lives").

1. Check that **Node.js** is installed (`node --version`, version 20 or
   later). If not, stop and tell me how to install it (Homebrew or
   nodejs.org). Node is used only on my Mac, for running the tests.
2. Initialise a git repository in the project folder.
3. Create a `.gitignore` **before the first commit** that excludes:
   `exports/`, any backup files (`*-backup-*.json`, `*.csv`), any `*.env`
   or local config files, `node_modules/`, OS files (e.g. `.DS_Store`) and
   editor folders.
4. Create a short placeholder `README.md` (app name and one-line
   description, plus a sentence saying all data is stored on the user's
   device). It will be completed in the final build step.
5. Check that the GitHub CLI (`gh`) is installed and that I'm signed in
   (`gh auth status`). If not, stop and tell me exactly what to run. I will
   sign in myself. Never ask for or handle my password or tokens.
6. Create the **public** repository on GitHub, add it as `origin`, make the
   first commit (CLAUDE.md, PROGRESS.md, .gitignore, README.md,
   budget-app-prompt.md) and push it.
7. Record the repository URL in CLAUDE.md and the choices in the Decisions
   Log. (GitHub Pages is switched on in build step 7.)

This repository is created **once**. In every later session, use the
existing remote; never create another repository.

### 5. Confirm
Show me the contents of CLAUDE.md and PROGRESS.md and the repository URL,
then wait for my go-ahead before starting the build plan.

---

## Where financial data lives (most important rule)

This is the core privacy design of the app. Follow it in every step.

- **All real financial data stays on the device.** Everything I enter in
  the app (transactions, budgets, account balances, mortgage details,
  holdings and trades, notes, settings and the API key) is saved only in
  the browser's **on-device storage (IndexedDB)** on the phone where I
  entered it.
- **Never in the code.** The app's code is a public, empty template. It
  must never contain my real numbers, account names, tickers I own or any
  other personal details, whether as defaults, sample data, test fixtures,
  comments or commit messages. If I mention real figures while we're
  working, tell me to enter them in the app instead of adding them to the
  code.
- **Never sent anywhere.** The app has no server and no analytics. The only
  outgoing request is to the stock price API, which receives only ticker
  symbols and the API key.
- **Anyone who opens the public page gets their own empty copy** of the
  app, using their own device's storage. They can never see my data.
- **Each device and browser has separate storage.** The iPhone home-screen
  app, Safari on the same iPhone and a browser on my Mac each have their
  own data. Moving data between them is done only through export/import
  (see Backups).
- **Sample data for development** comes from a "Load demo data" button
  that only appears in local development (not on the live site) and uses
  obviously fictional values. It must never run automatically.
- Add a short line in Settings: "Your data is stored only on this device.
  Export a backup regularly."

---

## Platform and constraints

- **Target:** my iPhone, used as a **home-screen web app** (Safari → Share →
  Add to Home Screen). It opens full-screen from its icon like a normal app.
  Only I use it. No accounts, no logins, no server.
- **Development:** on my Mac. Preview locally with a simple static server
  bound to `127.0.0.1` only (e.g.
  `python3 -m http.server --bind 127.0.0.1 --directory app`), using Safari's
  Responsive Design Mode or Chrome's device toolbar at iPhone sizes.
  Real-phone testing happens after each deploy.
- **No build step.** The files in `app/` are exactly what's published:
  `index.html`, `css/`, `js/` (ES modules), `icons/`, `sw.js` and
  `manifest.webmanifest`.
- **No external code.** No frameworks, chart libraries, CDNs, analytics or
  trackers, and no fonts loaded from the internet. The one font (Manrope,
  open licence) is downloaded once during development and stored in
  `app/fonts/` as woff2 files. Charts are hand-built SVG.
- **Network:** the app works fully offline. The **only** request it ever
  makes is to the stock price API (Finnhub), and only when an API key has
  been entered. Add a Content-Security-Policy meta tag that allows scripts,
  styles, fonts and images from the app itself only, and connections to
  `https://finnhub.io` only.
- **Storage:** IndexedDB, under a clearly app-specific database name. On
  startup, call `navigator.storage.persist()` so iOS is less likely to clear
  it. Don't use `localStorage` for financial data (it is small and less
  reliable); IndexedDB is the store for everything.
- Note: all GitHub Pages project sites under my username share the same
  origin (`<username>.github.io`), so their stored data is not isolated
  from each other. Record this in the Decisions Log.

---

## Hosting and deployment

- The app is hosted on **GitHub Pages** from this public repository.
- Deployment uses a **GitHub Actions workflow** (`.github/workflows/
  deploy.yml`) that:
  1. Runs the tests and stops if any fail.
  2. Checks that `app/` contains no files outside the expected types and no
     obvious secrets.
  3. Publishes only the `app/` folder to GitHub Pages (using GitHub's
     official Pages actions).
- The workflow runs **only when triggered manually** (`workflow_dispatch`),
  never on every push, so work-in-progress commits are never published.
  When I ask for a deploy, run it with `gh workflow run deploy.yml`, wait
  for it to finish, report the result, and update "Last Deployed" in
  PROGRESS.md.
- Before each deploy, bump the version string in `sw.js` so phones pick up
  the update.
- Write short instructions (in README and when first deploying) for adding
  the app to my iPhone home screen.

---

## iPhone layout and behaviour

- **Portrait only**, designed for the smallest current iPhone width first
  (**375×667**, iPhone SE) and scaling up to **430×932** (Pro Max). Test
  every screen at 375×667, 393×852 and 430×932 before marking a step
  complete. Note layout problems in PROGRESS.md under Known Issues.
- Respect the notch and home indicator with `viewport-fit=cover` and
  `env(safe-area-inset-*)` padding.
- **Bottom tab bar** (like a native app) with four tabs: **Overview**,
  **Budget**, **Investments**, **Accounts**. A gear icon in the Overview
  header opens **Settings**.
- Touch targets at least 44px tall. No hover-only interactions.
- Amount fields use `inputmode="decimal"` so the number keypad opens. All
  inputs use a font size of at least 16px so iOS doesn't zoom in on focus.
- Prefer pickers, segmented controls and lists over typing.
- Screens slide or fade in quickly (≤150ms). No page reloads.
- Home-screen setup: web app manifest with `display: standalone`,
  `apple-touch-icon` (180×180 PNG), app name, theme colour matching the
  background in light and dark mode.

---

## Visual design ("Bold Cards")

The approved look is direction **C · Bold Cards** from the design mockups.
It should feel **confident, friendly and polished**: a soft grey background,
white rounded cards, one bold indigo "hero" card, colour-coded categories
with icons, and heavy, rounded numbers. Consistency matters more than
decoration. After each screen is built, compare it against these rules and
fix anything inconsistent before marking the step complete.

### Colour palette

Define these as CSS variables in `app/css/theme.css` and use them
everywhere. Dark mode follows the iPhone's setting (`prefers-color-scheme`).
Don't introduce new colours without asking me.

| Variable                  | Light     | Dark      | Use                                                    |
|---------------------------|-----------|-----------|--------------------------------------------------------|
| `--color-bg`              | `#F2F4F7` | `#0E1017` | Page background                                        |
| `--color-surface`         | `#FFFFFF` | `#181B24` | Cards, list groups, tiles, sheets, tab bar             |
| `--color-border`          | `#E6E9EF` | `#262A36` | Tab bar top border; card borders in dark mode only     |
| `--color-divider`         | `#EEF0F4` | `#20242F` | Lines between rows inside a card                       |
| `--color-track`           | `#EEF0F4` | `#262A36` | Empty part of progress bars                            |
| `--color-text`            | `#141826` | `#F1F3F8` | Main text and numbers                                  |
| `--color-text-secondary`  | `#475067` | `#C3C9D6` | Category names on tiles, header button icons           |
| `--color-text-muted`      | `#5A6378` | `#9AA3B5` | Labels, dates, "/ $600", inactive tabs                 |
| `--color-accent`          | `#3B3FD8` | `#8B8FF5` | Links, active tab, add button, selected states         |
| `--color-accent-soft`     | `#ECEBFD` | `#262A52` | Active tab pill, accent icon tiles                     |
| `--color-on-accent`       | `#FFFFFF` | `#FFFFFF` | Text and icons on accent and hero fills                |
| `--color-hero`            | `#3B3FD8` | `#3B3FD8` | Hero card fill (same in both modes)                    |
| `--color-on-hero-muted`   | `#DCDDFB` | `#DCDDFB` | Labels and unselected pills on the hero card           |
| `--color-positive`        | `#1E7A52` | `#5CC38A` | Gains, income, "$188 left"                             |
| `--color-positive-soft`   | `#E6F6EF` | `#173326` | Positive chip background                               |
| `--color-warning`         | `#9A5B00` | `#E0A33A` | 80–100% of budget used: "$4 left"                      |
| `--color-warning-soft`    | `#FDF3DC` | `#3A2E14` | Warning chip background (chip text `#8A5200` / `#F0C46A`) |
| `--color-negative`        | `#C2341D` | `#F2766B` | Losses, over budget, debts, delete actions             |
| `--color-negative-soft`   | `#FDECE7` | `#3A1C18` | Negative chip background                               |

Also define a pressed shade for accent and negative (about 10% darker in
light mode, 10% lighter in dark mode).

**Category colours.** Each category gets one colour from this fixed set of
eight. Each has a solid colour (bars, stacked-bar segments), a soft tile
background and an icon colour. In dark mode, tiles use the solid colour at
about 18% opacity over the surface, and icons use the solid colour.

| Name   | Solid     | Tile (light) | Icon (light) |
|--------|-----------|--------------|--------------|
| Indigo | `#3B3FD8` | `#ECEBFD`    | `#3B3FD8`    |
| Green  | `#12A37A` | `#E6F6EF`    | `#12805F`    |
| Orange | `#F06A3C` | `#FDEDE4`    | `#C2410C`    |
| Blue   | `#2B9AE3` | `#E5F2FC`    | `#1F6FAE`    |
| Purple | `#9B5DE5` | `#F1EAFE`    | `#7C3AED`    |
| Amber  | `#E8A317` | `#FDF3DC`    | `#A16207`    |
| Teal   | `#14B8A6` | `#E0F7F4`    | `#0F766E`    |
| Pink   | `#E0457B` | `#FDE8EF`    | `#B4235A`    |

Accounts use the same tiles: savings green, investments indigo, property
blue, debts (mortgage, loans, cards) in a negative-soft tile with a
negative-coloured icon.

**Never rely on colour alone** for gains/losses or budget state: always
show a sign (+ / −), an arrow (▲ / ▼) or a word ("left", "over").

### Components (as in the mockups)

- **Screen header**: title at 28px, weight 800, letter-spacing −0.02em,
  44px tall row. On the right, white 44px square buttons with 14px corners
  and a soft shadow: the settings gear on Overview, and the month switcher
  ("‹ Dec 2026 ›", 15px/800) on Budget.
- **Hero card** (Overview net worth, Investments portfolio value): hero
  fill, 28px corners, 22px padding, shadow `0 14px 30px` of the hero
  colour at 28%. Inside: label 14px/600 on-hero-muted; value 38px/800
  white, letter-spacing −0.03em; a change chip (30px tall pill, white at
  18% opacity, 14px/700 white, e.g. "▲ +$3,218.60 · 1.1% this month"); a
  chart with a 2.5px white line, white area fill at 14% and a white dot on
  the latest point; a range selector of four pills (1M, 3M, 1Y, All), the
  selected one white with accent text at 800, the others on-hero-muted.
- **White card**: surface, no border in light mode (border in dark mode),
  shadow `0 1px 3px rgba(20,24,38,0.06)` in light mode only. Corners: 24px
  for summary cards, 22px for list groups, 20px for grid tiles.
- **List row** (accounts, holdings, transactions): 64px tall, inside a
  list group with 16px side padding and divider lines between rows. Left:
  a 40px icon tile (12px corners, soft colour background, 20px coloured
  icon). Then name (16px/700) with a secondary line below (13px, muted).
  Right: amount (16px/700) with a secondary line (13px, in a status colour
  with arrow, or muted).
- **Section header**: 18px/800 title with an accent link on the right
  (14px/700: "See all", "Manage").
- **Budget summary card**: "Spent in December" (14px/600 muted); "$2,960"
  (34px/800) followed by " of $3,250" (16px/600 muted); a 12px stacked bar
  with 3px gaps, one segment per category in its colour, sized by its share
  of spending, outer ends rounded; then a row of 28px pill chips (13px/700):
  a status chip in the soft colour of the overall state ("$290 left · 91%
  used") plus neutral chips on the background colour ("Income $6,450",
  "Saved $650").
- **Category tile** (Budget grid): 2-column grid with 10px gaps; tile
  padding 12px 14px. Top row: 30px icon tile (10px corners) on the left,
  status text on the right (12px/800 in the status colour: "$188 left",
  "$4 left", "$36 over"). Then the name (14px/700, secondary), the amount
  (20px/800) with " / $600" (13px/600 muted), and a 6px bar in the
  category's colour on the track colour (negative colour when over budget).
- **Add button**: 56px rounded square (18px corners), accent fill, white
  plus icon, shadow `0 10px 22px` of the accent colour at 35%, 20px from
  the right edge just above the tab bar. On Budget, Investments and
  Accounts.
- **Tab bar**: surface background with a top border, 84px including the
  home indicator area. Four items: 22px icon above an 11px label. Active
  item: accent colour, label weight 800, and a 56×30 accent-soft pill
  behind the icon. Inactive: muted, weight 600.
- **Sheets** (add/edit forms): slide up from the bottom over a dimmed
  background, 24px top corners, Cancel on the left and Save (accent, 800)
  on the right of the header. Fields are white rows like list rows.
- **Delete**: negative colour, at the bottom of edit sheets, always with a
  confirmation.
- **Charts on white cards**: 2.5px accent line, accent area fill at 12%,
  divider-coloured gridlines, muted labels. Bar charts use category
  colours. Tap a point to see its value.

### Typography

- Font: **Manrope** (open licence), weights 500, 600, 700 and 800, stored
  as woff2 in `app/fonts/` and loaded with `@font-face`. Fallback:
  `-apple-system, system-ui, sans-serif`.
- All numbers use **tabular figures** (`font-variant-numeric:
  tabular-nums`) so amounts line up.
- Type scale in theme.css (rem units): 11px (tab labels), 12px (tile
  status), 13px (secondary lines, chips), 14px (labels, category names,
  links), 16px (body, inputs, row titles), 18px (section headers), 20px
  (tile amounts), 28px (screen titles), 34px (summary figures), 38px (hero
  figure).
- Weights: 500 body, 600 labels, 700 names and amounts, 800 for screen
  titles, big numbers and active states. Big numbers use letter-spacing
  −0.03em.
- Amounts are formatted with `Intl.NumberFormat` using the currency from
  Settings. Negative amounts show a minus sign (−), never brackets.

### Spacing, shape and depth

- Spacing scale: 4, 6, 8, 10, 12, 14, 16, 20, 22, 24, 32px. Use only these
  values. Screen side padding is 20px.
- Corners: 28px hero card, 24px summary cards and sheets, 22px list
  groups, 20px tiles, 14px header buttons, 12px and 10px icon tiles, 18px
  add button, full round for pills, chips and bars.
- Depth: soft shadows in light mode only (card, hero and add-button
  shadows above). Dark mode uses borders instead of shadows. No gradients.

### Icons

- One outline icon set (e.g. Tabler Icons or Lucide), 2px stroke, only
  the icons actually needed, saved in `app/icons/` or inlined. Needed at
  least: tab icons (overview grid, budget pie, investments trend, accounts
  bank), gear, chevrons, plus, and category icons (home, cart, fork and
  knife, bolt, car, repeat, heart, bag, film, gift, piggy bank, briefcase,
  dots). Icons inherit their colour. No emoji as icons.

### Polish

- Every tappable element has a quick pressed state (slightly darker and
  scaled to 0.97, about 100ms).
- Numbers that change (after a price refresh or a new transaction) update
  without flicker.
- Friendly, short empty states ("No transactions this month yet. Tap + to
  add one.").

---

## Version control

- Commit after every completed task with a clear message, then **push to
  GitHub**.
- If a session has to end partway through a task, commit the work so far
  with a message starting `WIP:` and push it.
- If a push fails (no internet, auth expired), tell me, keep working
  locally, and push at the next opportunity. Note unpushed commits in
  PROGRESS.md.
- The repository is public: never commit real financial data, backup or
  export files, personal details or secrets. Check every commit for them.

---

## Data model (initial)

All of this is stored **only in IndexedDB on the device** (see "Where
financial data lives"). All money is stored as **integer cents**. Dates are
stored as `YYYY-MM-DD` strings. Every record has `id`, `createdAt` and
`updatedAt`. The database has a schema version number, and every schema
change ships with a migration that keeps existing data.

- **Settings**: currency, Finnhub API key, last export date, schema
  version.
- **Category**: name (unique), kind (`expense`, `income` or `saving`),
  monthly budget in cents (optional), colour (one of the eight category
  colours), icon (from the category icon set), sort order, archived flag.
  `saving` is for money moved to savings or investments, so it isn't
  counted as spending.
- **Transaction**: date, amount (cents, always positive), category,
  note (optional), recurringId (optional, if created by a recurring item).
- **Recurring item**: name, amount, category, frequency (weekly, every two
  weeks, monthly, yearly), next due date, active flag.
- **Account**: name, type (`checking`, `savings`, `retirement`, `property`,
  `vehicle`, `other asset`, `mortgage`, `loan`, `credit card`,
  `other debt`), asset or liability (derived from type), optional APY for
  savings, sort order, archived flag.
- **Balance entry**: accountId, date, balance in cents. An account's
  current balance is its latest entry.
- **Mortgage details** (one per mortgage account): original principal,
  annual interest rate, term in months, first payment date, monthly
  principal-and-interest payment (calculated, but editable to match my
  statement), monthly escrow amount (optional, tracked separately; it does
  not reduce the balance), and a list of extra principal payments
  (date, amount).
- **Holding**: ticker or name, price source (`live` or `manual`), manual
  price and date (if manual), optional account it belongs to (e.g. my
  IRA), sort order.
- **Lot / trade**: holdingId, type (`buy`, `sell`, `dividend reinvested`,
  `split`), date, shares (decimal, up to 6 places), price per share
  (cents), fees (cents). Splits store a ratio instead of a price.
- **Price cache**: ticker, price (cents), previous close, fetched at.
- **Daily snapshot**: date, net worth, total assets, total liabilities,
  portfolio value, total invested (contributions). At most one per day.

The only things that start in the database on first run are the generic
starter categories listed under Budget. Everything else starts empty.

In this first version, **budget transactions and account balances are
separate**: account balances are updated by hand from statements, and
transactions don't change them. This avoids reconciliation work. Record
this in the Decisions Log; I may ask to link them later.

---

## Budget

- **Month switcher** in the header ("‹ Dec 2026 ›") to move between
  months.
- **Summary card** (see Components): amount spent this month against the
  total of all category budgets, the stacked bar showing where the money
  went, and chips for the budget status ("$290 left · 91% used"),
  **Income**, **Saved / invested** and **Left over** (income − spending −
  saving).
- **Category grid**: each expense category as a tile in the 2-column grid,
  with its icon, colour, amount spent, budget, bar and "$X left / $X over".
  Categories without a budget show the amount spent with no bar. Spending
  in categories with no budget is grouped in an "Unbudgeted" tile.
- Tap a category to see that month's transactions in it.
- **Add transaction** sheet: amount (number keypad opens immediately),
  category (most recently used first), date (defaults to today), note.
  Income/expense is decided by the category's kind.
- Edit and delete transactions (with confirmation).
- **Manage categories** (the "Manage" link above the grid): add, rename,
  pick a colour and icon, set or remove a monthly budget, set kind,
  reorder (▲ / ▼ buttons), archive.
  Deleting a category with transactions requires moving them to another
  category first.
- Starter categories on first run (editable, with no budgets set):
  Groceries, Dining out, Housing, Utilities, Transport, Health, Shopping,
  Entertainment, Subscriptions, Gifts, Other (expense); Salary, Other
  income (income); Savings, Investments (saving). Give each a sensible
  icon, and spread the eight colours so neighbouring tiles differ.

## Recurring items

- A list of recurring items (rent, paycheck, subscriptions) under the
  Budget tab.
- When the app opens, any recurring item whose due date has passed creates
  its transaction(s) automatically (catching up on every missed date) and
  moves its next due date forward. Never create the same one twice.
- Auto-created transactions show a small "recurring" marker and can be
  edited or deleted like any other.
- An "Upcoming" section shows the next 30 days of recurring items.

## Budget charts

- **Spending by category** for the selected month (horizontal bars,
  largest first).
- **Monthly trend**: income vs spending for the last 12 months (bars or
  two lines).

---

## Accounts

- The Accounts tab lists accounts grouped as **Assets** and
  **Liabilities** in list groups (see List row), each with its icon tile,
  current balance and the date it was last updated. Totals for each group
  at the top. Liabilities show a minus sign.
- **Update balance**: tap an account, enter today's balance (or a balance
  for another date). Keep the full history and show it as a small chart on
  the account's screen.
- **Savings with APY**: show a projection ("At 4.1% APY, $12,000 becomes
  about $12,500 in a year") using the latest balance.
- Show a gentle "not updated in 30+ days" label on stale balances.
- Retirement accounts can be either a simple balance I update, or linked
  to holdings in the Investments tab (then the balance comes from those
  holdings).

## Mortgage

- Set up from the mortgage's details (see data model), which I enter in
  the app. Calculate the monthly principal-and-interest payment with the
  standard amortization formula and let me override it to match my
  statement.
- Assume each scheduled payment is made on its due date, and apply extra
  principal payments on their dates. Calculate the **current balance**
  from the schedule.
- **Update from statement**: I can enter the actual balance on a date.
  From then on, the schedule continues from that real balance, so small
  differences never build up.
- Mortgage screen shows: current balance, original amount, percent paid
  off, principal vs interest paid so far, interest remaining if I only pay
  the scheduled amount, payoff date, and the next payment's split between
  principal and interest.
- **Extra payment calculator**: enter an extra monthly amount (or a
  one-off amount) and see the new payoff date, months saved and interest
  saved. It's a what-if only; it doesn't change any data.
- A full **amortization table** (month, payment, principal, interest,
  balance), with past months visually separated from future ones.
- If I have a property account, show **home equity** (property value −
  mortgage balance) on the mortgage screen.
- Unit tests (with made-up figures) must include a known example: $300,000
  at 6.5% for 360 months gives a monthly payment of **$1,896.20**. Also
  test extra payments, statement balance overrides, and the final payment
  (balance reaches exactly zero, never negative).

---

## Investments

- **Hero card** at the top with the portfolio value, today's change chip,
  the growth chart and range selector (see Growth chart), followed by
  total invested and total gain/loss.
- **Holdings list**: each holding as a list row with ticker, shares,
  current price, current value, and gain/loss in money and percent (with
  sign and arrow).
- **Add a holding** with its first buy: ticker (or name for manual
  holdings), price source, date, shares, price per share, fees.
- **Record trades**: buy more, sell, reinvested dividend (adds shares),
  split (multiplies shares). Use the **average cost** method for cost basis
  and realized gains. (This is for tracking only, not tax reporting.
  Say so in small text on the screen.)
- **Manual holdings** (mutual funds, crypto, 401(k) funds, anything the
  API can't price): I enter the price and the date it applies to. Show the
  "as of" date clearly.

### Live prices

- Use **Finnhub's free API** (quote endpoint: current price and previous
  close). Check Finnhub's current documentation before implementing,
  because endpoints and limits can change.
- I enter my API key in **Settings** on the phone. Because the code is
  public, the key must **never** appear in the code or the repository. It
  is stored only in the app's on-device database and is **excluded from
  exports**.
- Requests send only the ticker symbol and the key. Never send share
  counts, values or any other data.
- Fetch prices when the app opens (if the cache is older than 15 minutes)
  and when I pull down or tap Refresh. Throttle to stay well under the
  free tier's rate limit (no more than 30 requests per minute).
- Cache every price with its timestamp. If offline, the key is missing or
  the request fails, show the last cached prices with "Prices as of
  3:42 PM, 12 Dec" and a short, non-alarming message. Never show a blank
  screen or a zero value because a price couldn't be fetched.
- Show a clear message if a ticker isn't recognised.
- If the browser blocks Finnhub requests (CORS), stop and tell me. Don't
  add a proxy server or switch provider without asking.

### Growth chart

- Each time the app opens (at most once a day), save a **daily snapshot**
  of portfolio value and total invested.
- **Portfolio chart** (inside the Investments hero card): value over time
  (solid white line) and total invested (dashed line in on-hero-muted), so
  I can see how much is market growth and how much is my own money.
  Ranges: 1M, 3M, 1Y, All.
- The chart starts from my first day using the app. (Back-filling history
  from historical prices can be a later feature; the free API tier limits
  historical data.)

---

## Overview (home tab)

- **Hero card** (see Components) with **net worth** as the big number:
  total assets (accounts + investments + property) minus total liabilities
  (mortgage, loans, cards), the change since last month, the net worth
  chart from the daily snapshots, and the range selector (1M, 3M, 1Y, All).
- **Accounts** section below it ("See all" opens the Accounts tab): a list
  group of the four largest accounts by balance, each as a list row. The
  brokerage row shows today's change; the home row shows equity (home
  value − mortgage balance); the mortgage row shows the payoff date and
  percent paid off.
- A banner above the Accounts section if a backup is due (see below), if
  the month's budget is over 90% used, or if any balance is stale. Show at
  most one banner at a time, in that order of priority.

---

## Backups

The data lives only on my phone. If I delete the home-screen icon, reset
the phone or switch phones, it's gone unless I've exported it.

- **Export** (in Settings): saves all data as one JSON file named
  `<app-name>-backup-YYYY-MM-DD.json` using the iOS share sheet
  (`navigator.share` with a file, falling back to a download link), so I
  can save it to Files or iCloud Drive. Excludes the API key. Includes a
  format version number.
- Backup files are mine to keep privately. They must never be added to the
  project folder or the repository (`.gitignore` covers them as a safety
  net).
- **Import**: pick a backup file, validate the **whole** file before
  changing anything, show a summary ("Backup from 3 Dec 2026: 412
  transactions, 9 accounts, 6 holdings"), then replace all current data
  after a clear confirmation. Before replacing, keep an automatic copy of
  the current data inside the app so the import can be undone from
  Settings ("Undo last import").
- If the file is invalid, show what's wrong and leave current data
  untouched.
- **CSV export** of transactions (date, category, kind, amount, note) for
  opening in Numbers or Excel.
- **Reminder**: if the last export was more than 14 days ago, show the
  banner on Overview ("Last backup 16 days ago. Back up now"). Tapping it
  starts an export.
- Tests (with made-up data) must cover export → import producing identical
  data.

---

## Offline and updates

- A **service worker** (`app/sw.js`) caches the app's files so it opens
  instantly and works with no connection. It caches code only, never
  financial data (that's already on the device in IndexedDB).
- When a new version has been deployed, show a small banner: "Update
  available. Tap to reload." Never reload on its own while I'm entering
  something.
- The service worker must never cache Finnhub responses (the app's own
  price cache handles that).

---

## Build plan

Work through these in order, one at a time. Each step must be working and
tested (including at the iPhone sizes listed above, in light and dark mode)
before moving on, PROGRESS.md updated, and the work committed and pushed.

1. **Project setup**: folder structure (`app/`, `tests/`), the local
   preview command, the test runner, the Content-Security-Policy, the
   design foundation (`app/css/theme.css` with the light and dark
   palettes, the eight category colours, type scale, spacing, radius and
   shadow variables; Manrope woff2 files in `app/fonts/`; the icon set),
   and the "How to run" section in CLAUDE.md.
2. **Storage layer**: IndexedDB wrapper, schema version and migration
   system, money helpers (cents ↔ display, currency formatting), Settings
   record, `navigator.storage.persist()`, and the local-only "Load demo
   data" button with fictional values. Unit tests for money helpers.
3. **App shell**: bottom tab bar, screen navigation, safe-area handling,
   and the shared components from Visual design (screen header, hero
   card, white cards, list rows, section headers, chips, add button,
   sheets and empty states), checked in light and dark mode.
4. **Categories and transactions**: starter categories, add/edit/delete
   transactions, month view with income/spending/left over.
5. **Monthly budgets**: set budgets per category, budget bars, Unbudgeted
   group, manage categories (rename, reorder, archive, move-then-delete).
6. **Backups**: JSON export/import with validation and undo, CSV export,
   backup reminder. (Done early so my real data is protected from the
   first day I use the app.)
7. **First deploy to my phone**: web app manifest, icons, service worker
   with update banner, the GitHub Actions deploy workflow, turning on
   GitHub Pages, and instructions for adding the app to the home screen.
   Before deploying, check the whole `app/` folder once more for any real
   data or secrets. Deploy, then I test on my iPhone before we continue.
8. **Recurring items** with catch-up and the Upcoming list.
9. **Budget charts**: spending by category and 12-month trend.
10. **Accounts**: assets and liabilities, balance updates with history
    chart, APY projection, stale-balance labels.
11. **Mortgage**: amortization maths (with the tests listed above),
    mortgage screen, statement overrides, extra payment calculator,
    amortization table, home equity.
12. **Investments, manual**: holdings, trades (buy, sell, dividend
    reinvested, split), average cost, gains, manual prices. Unit tests for
    all portfolio maths.
13. **Live prices**: Settings field for the API key, Finnhub fetching,
    throttling, caching and offline fallback.
14. **Portfolio growth chart** with daily snapshots and ranges.
15. **Overview**: net worth, net worth chart, summary cards, banners.
16. **Final README**: what the app does, that all data stays on the
    user's device, how it's hosted, how to test, preview and deploy, how
    to add it to the iPhone home screen, how backups work, and the backup
    file format.

Deploy when I ask after any step from 7 onward, and suggest a deploy after
steps 11, 13 and 15.

[More feature steps may be added before the final README as they are
decided.]