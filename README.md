# Pocket Ledger

A personal finance app for one person's iPhone: budgeting, investments, accounts and
net worth. It is a home-screen web app (opened from an icon on the iPhone home screen),
hosted on GitHub Pages. There is no server and no login.

Live app: https://json116.github.io/pocket-ledger/

## What it does

- **Overview**: net worth (assets minus debts) with its change since last month and a
  chart over time, a reminder banner when something needs attention, and your four
  largest accounts.
- **Budget**: transactions by month (expenses, income, saving, credit card payments),
  monthly budgets per category with progress bars, recurring items that add themselves
  when due, spending charts and a 12-month trend.
- **Investments**: holdings with buys, sells, reinvested dividends and splits; average
  cost basis and gains (for tracking only, not tax reporting); live stock and ETF
  prices from Finnhub, or prices you enter yourself; a chart of value against money
  invested.
- **Accounts**: checking, savings (with an APY projection), retirement, property,
  vehicles, loans, credit cards and other assets or debts, each with its balance
  history. A mortgage gets a full amortization schedule, extra payment calculator and
  home equity. A credit card's balance is worked out from its last statement plus the
  purchases and payments since. A retirement account can take its balance from the
  holdings in it.
- Light and dark appearance (chosen in Settings), US dollars, works offline.

## Your data stays on your device

- Everything you enter is saved only in the browser's on-device storage (IndexedDB) on
  that device. It is never sent to a server, never put in this repository and never
  shared between devices.
- The repository and the website are public, and contain only the app's code: no
  financial data, no personal details and no keys.
- The only network request the app makes is for live prices, to Finnhub. It sends only
  the ticker symbol and your Finnhub API key, never amounts, share counts or anything
  else. With no key (or no live-priced holdings), the app makes no requests at all.
- Your Finnhub API key is stored only on the device and is never included in backups.

Because the data lives only on the device, **export a backup regularly** (see Backups).
If the home-screen app is removed, the phone is reset or you switch phones, the data is
gone unless you have a backup.

## Add it to your iPhone home screen

1. Open https://json116.github.io/pocket-ledger/ in **Safari** on the iPhone.
2. Tap the **Share** button (the square with an arrow), then **Add to Home Screen**.
3. Keep the name "Pocket Ledger" and tap **Add**.
4. From now on, open the app from its home-screen icon. It runs full screen and works
   offline.

The home-screen app keeps its own data, separate from Safari and from any other device.
To move data between them, export a backup on one and import it on the other.

## Live prices (optional)

1. Create a free account at finnhub.io and copy your API key from its dashboard.
2. In the app: **Settings > Live prices > Finnhub API key > Add**, paste the key, Save.

Holdings added with "Live price" are then priced when the app opens (if the prices are
more than 15 minutes old), when you tap Refresh on Investments, or when you pull down
there. Requests are spaced 2 seconds apart, well inside Finnhub's free limits. If a price
can't be fetched (offline, key rejected, too many requests, unknown ticker), the last
price stays in use with its time and a short message; a holding never shows $0 for that
reason. Funds without a ticker (for example 401(k) options) use "Manual price": you enter
the price and the date it applies to.

## Backups

All in **Settings > Backup**:

- **Export backup** saves everything as one file, `pocket-ledger-backup-YYYY-MM-DD.json`,
  through the iPhone share sheet (or a download on a computer). Save it somewhere safe
  off the device. It never includes the Finnhub API key.
- **Import backup** checks the **whole** file before changing anything and shows a
  summary ("Backup from Dec 3, 2026: 412 transactions, 9 accounts, 6 holdings"). After
  you confirm, it replaces all current data. If the file is damaged or not a Pocket
  Ledger backup, it says what is wrong and nothing is changed. Your API key stays as it
  was.
- **Undo last import** puts back the data from just before the last import.
- **Export transactions (CSV)** saves the transactions as
  `pocket-ledger-transactions-YYYY-MM-DD.csv` (Date, Category, Kind, Amount, Note) for
  Numbers or Excel.
- If there has been no backup in over 14 days, the Overview shows "Last backup 16 days
  ago. Back up now"; tap it to export.

Backup files contain your financial data: keep them private, and never add them to this
project folder or repository (`.gitignore` blocks `*-backup-*.json` and `*.csv` as a
safety net).

## Updates

When a new version is published, the app shows "Update available. Tap to reload." It
never reloads on its own, so nothing you are typing is lost. Updates never change or
remove your data: changes to how data is stored are made by migrations that keep
existing data.

## Backup file format

A backup is a single JSON object:

```json
{
  "format": "pocket-ledger-backup",
  "formatVersion": 1,
  "schemaVersion": 4,
  "exportedAt": "2026-12-15T16:45:21.886Z",
  "settings": { "currency": "USD" },
  "data": {
    "categories": [], "transactions": [], "recurring": [], "accounts": [], "balances": [],
    "mortgages": [], "holdings": [], "trades": [], "snapshots": []
  }
}
```

- `formatVersion` is the version of this file layout; a file with a newer format than
  the app knows is refused (update the app first). `schemaVersion` records the app's
  database version when the file was made.
- Money is always a whole number of **cents** (fields ending in `Cents`): `123456` is
  $1,234.56. Debts are stored as positive amounts owed.
- Dates are local calendar dates, `"YYYY-MM-DD"`. Times (`exportedAt`, `createdAt`,
  `updatedAt`) are ISO 8601 in UTC.
- Records have a string `id` (snapshots are keyed by `date` instead) and usually
  `createdAt` / `updatedAt`.
- The price cache is not included (prices are fetched again), and neither is the API
  key or any other setting except the currency.

Records in `data`:

| List | Fields |
|---|---|
| `categories` | `name`, `kind` (`expense`, `income`, `saving`, `transfer` = credit card payment), `budgetCents` (monthly, or null), `color`, `icon`, `sortOrder`, `archived` |
| `transactions` | `date`, `amountCents` (always positive; the category's kind says which way it goes), `categoryId`, `note`, `recurringId` (if added by a recurring item), `cardAccountId` (the credit card it was paid with, or the card a payment went to) |
| `recurring` | `name`, `amountCents`, `categoryId`, `frequency` (`weekly`, `biweekly`, `monthly`, `yearly`), `startDate`, `nextDueDate`, `active`, `cardAccountId` |
| `accounts` | `name`, `type` (`checking`, `savings`, `retirement`, `property`, `vehicle`, `other asset`, `mortgage`, `loan`, `credit card`, `other debt`), `apyPercent` (savings), `sortOrder`, `archived` |
| `balances` | `accountId`, `date`, `balanceCents`: balance history, one per account per day (for a mortgage, statement balances; for a card, statement balances) |
| `mortgages` | `accountId`, `principalCents`, `ratePercent`, `termMonths`, `firstPaymentDate`, `paymentCents`, `escrowCents`, `propertyAccountId` (the home, for equity), `extraPayments` (`[{ date, amountCents }]`) |
| `holdings` | `ticker` (or a name, for manual prices), `priceSource` (`live` or `manual`), `manualPriceCents`, `manualPriceDate`, `accountId` (or null), `sortOrder`, `archived` |
| `trades` | `holdingId`, `type` (`buy`, `sell`, `dividend` = reinvested dividend, `split`), `date`, `sharesMicro` (shares in millionths: `12500000` = 12.5 shares), `priceCents` (per share), `feesCents`; a split has `ratioTo` and `ratioFrom` (2:1 = 2 new shares for each 1) instead of shares and price |
| `snapshots` | `date`, `netWorthCents`, `assetsCents`, `liabilitiesCents`, `portfolioCents`, `investedCents`: one per day, for the charts |

On import, every record's key fields, amounts and dates are checked, and so are the links
between records (a transaction's category, a balance's account, a trade's holding, and so
on), including that a holding's trades never sell more shares than were held.

## Development

Plain HTML, CSS and JavaScript (ES modules). No frameworks, no runtime dependencies, no
CDNs and no build step. `package.json` holds only scripts.

```
app/                 the whole app, published as-is
  index.html         entry page (strict Content Security Policy)
  sw.js              service worker: offline copy of the app's own files
  manifest.webmanifest, icons/, fonts/ (Manrope, self-hosted)
  css/               theme.css (every colour, size and spacing as variables), base,
                     components, charts, shell
  js/
    app.js           start-up: open storage, catch up recurring items, prices, snapshot
    db.js schema.js  IndexedDB wrapper; schema and append-only migrations
    money.js dates.js integer cents and local dates
    *.js             app logic (transactions, budgets, recurring, accounts, mortgage,
                     cards, investments, prices, snapshots, overview, backup)
    screens/         one module per screen
    ui/              h()/icon() DOM helpers, components, sheets, charts
tests/               node --test, all with made-up data
scripts/sw-files.js  writes the service worker's list of files
assets-src/          source of the app icon
```

### Run the tests

```sh
npm test
```

Uses Node's built-in test runner (Node 20 or later). All financial maths is tested:
budgets, recurring dates, amortization, card balances, average cost and gains, price
handling, net worth and snapshots, and backup export, checking and import.

### Preview on your computer

```sh
npm start
```

Then open http://127.0.0.1:8000 (served from `app/`, on this computer only). Use Safari's
Responsive Design Mode to check iPhone sizes (375×667, 393×852 and 430×932) in light and
dark. On the local preview only, **Settings > Developer** can load made-up demo data,
delete all data in that browser, or open the component gallery (`#/gallery`). The demo
data replaces whatever is in that browser, never anything on your phone.

After adding or removing files in `app/`, run `npm run sw-files` so the service worker
caches them for offline use (a test checks this).

### Rules the code follows

- Money is integer cents everywhere (`money.js`); shares are integer millionths.
- No inline styles or scripts and no `innerHTML`: elements are built with `h()` and
  `icon()`.
- Every colour, font size, spacing, radius and shadow comes from `css/theme.css`.
- Every database change is a new migration appended in `schema.js` that keeps existing
  data; old migrations are never edited.
- No real financial data, personal details or keys in code, tests, sample data or commit
  messages.

## Hosting and deploying

The app is hosted on GitHub Pages from this repository. Deploys are started by hand only;
pushing to the repository never deploys.

```sh
gh workflow run deploy.yml
```

The workflow (`.github/workflows/deploy.yml`) runs the tests, stamps the commit id into
`sw.js` (so installed apps see "Update available"), and publishes the `app/` folder.
