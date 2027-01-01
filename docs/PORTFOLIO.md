# Portfolio tab: mutual-fund P&L, sync and overlap

An admin-edition-only tab (`FEATURES.portfolio`, off in the shared edition) showing the household's mutual funds:
value, total and daily P&L, how fresh each input is, and how much the funds overlap. Calculation lives in
`mobile/lib/portfolio.js` (pure, tested in `mobile/tests/portfolio.test.mjs`); the data hook is
`mobile/lib/usePortfolio.js`; the screen is `mobile/app/(tabs)/portfolio.js` plus the `Portfolio*` components.

**Personal data never goes in git.** The repo is public. Holdings files live in `portfolio-private/` (git-ignored).
Folio numbers and PAN are never stored; only fund id, units and average cost.

## What is stored (Firestore collection `portfolio`, admin project)

| Document | Holds |
|---|---|
| `catalog` | `{ funds: [{ key, isin, schemeCode, name, short, amc, group: 'zerodha'\|'other', category, holdingsKey, owner?, kind?, symbol?, stockId?, sector? }], benchmark: { schemeCode, name } }`. `owner` is a household member's name (absent = Yash); `kind: 'stock'` marks a share held directly (see Stocks) |
| `sip` | `{ schedule: [{ from, plan: { [fundKey]: rupees put in every day, weekends included } }], plan }`, the plan over time (`plan` is the latest). A setup import with a plain `sipPlan` writes `{ plan }`, read as one entry that always applied |
| `txn_<fundKey>` | `{ fundKey, asOf, items: [{ d: 'YYYY-MM-DD', u: units (+ bought, - sold), a: rupees }] }`, a fund's full history from a detailed CAS |
| `fundinfo` | `{ funds: { [holdingsKey]: { ter, exitLoad: [{ days, pct }], freePct?, lockInMonths?, taxClass?, asset?, asOf } } }` |
| `targets` | `{ mix: { equity, international, debt, gold } \| null, slabPct }`, set in Settings |
| `limits` | `{ items: [{ id, metric: 'adani'\|'amc'\|'category'\|'stock'\|'fund', name?, max }] }`, the concentration caps you saved |
| `networth` | `{ items: [...], log: { 'YYYY-MM-DD': { [owner]: total } } }`, the hand-kept balances (see Net worth) |
| `crypto` | `{ people: { [owner]: { asOf, usdtInr, items } } }`, coins on an exchange (see Crypto) |
| `overlap` | `{ asOf, asOfDate: 'YYYY-MM-DD', holdings: { [holdingsKey]: { [stock]: weightPct } }, names, groups: { adani: [...] }, futures }` |
| `snap_<date>_<source>[_<Owner>]` | one snapshot: `{ date, source: 'kite'\|'cas'\|'kite_stocks'\|'manual', owner?, positions: { [fundKey]: { units, avgCost } } }`. Yash's keep the plain id; anyone else's carries their name so two people's imports on one day never overwrite each other |
| `trade_<date>_<id>` | a purchase or sale you recorded by hand: `{ fundKey, kind: 'buy'\|'sell', date, units, amount }` |
| `nav_<schemeCode>_<year>` | `{ schemeCode, year, series: { 'YYYY-MM-DD': nav } }`. A stock's price points live here too, under its own key `STK_<symbol>` |
| `state` | `{ lastSync: { kite\|cas\|kite_stocks: { date, at }, 'cas:Kruti': ... }, lastNavFetchAt }`; Yash keeps the plain key, anyone else's is `<place>:<Name>` |

A later snapshot replaces earlier positions only for the funds it lists, so a Kite sync (Zerodha funds) leaves the
funds held elsewhere (CAS) as they were. A fund held in two places (same ISIN, two folios) is two catalog entries
with the same `schemeCode` and `holdingsKey`.

## Whose holdings

More than one person can hold something (Yash, and Kruti). Everything is still one portfolio: an `owner` on each catalog fund says
whose it is, and a missing `owner` means Yash, so nothing imported before a second person existed needed migrating. Positions, trades
and the SIP plan are keyed by fund, so they already know whose they are. Two people holding the same fund are two catalog entries
under their own keys that share a `schemeCode` and `holdingsKey` (one NAV history, one overlap entry).

- **The tab** has a **Combined | Yash | Kruti** switcher (only drawn when more than one person holds anything), remembered on the
  device and falling back to Combined if the remembered person is gone. Every card computes from the funds in view
  (`fundsForView`, `planForFunds`): summary, charts, allocation, limits, overlap, what-if, projection and the Nifty comparison. The
  history's trading days come from everyone's funds (`calendarFunds`), so one person's line sits on the same dates as the combined one.
- **Sync** is per person (`computeSyncStatus`): a combined view is only as fresh as its stalest part, a reminder names whose
  holdings are stale, and a place nobody in the view uses gets no tile and no reminder.
- **Import** has a **Whose Holdings** choice (a file that names an `owner` selects it; a different choice is refused, and so is a name
  that is not one of the people). An import never overwrites someone else's data: a catalog replaces only that person's funds
  (`mergeCatalog`, which also refuses a key already used by someone else), overlap is added by fund (`mergeOverlap`), a SIP plan
  becomes a dated change that keeps the schedule and the other person's amounts (`mergeSipPlan`; the very first plan is stored plainly
  as before), a Kite list maps an ISIN only to the chosen person's fund, and a position naming another person's fund is refused.
  `buildImportWrites` works all of that out as plain data and `importPortfolioSnapshot` only writes it.

## Stocks

A catalog entry with `kind: 'stock'` is a share held directly (`symbol`, `exchange`, `isin`, `sector`, `group` for where it is held).
Mutual funds behave exactly as before; a stock differs in these ways:

- **Priced at each import.** There is no price feed to ask from a static site, so every import carries a price (Kite's `last_price`,
  or a `prices` map in a file) and saves it as a price point under `STK_<symbol>` in the NAV store. Between imports the price is the
  last one, labelled "price at import", and the stock has no day change and no daily P&L. Before its first price a stock is left out
  of value and put-in alike. The NAV fetch never asks about stocks, and a stock never sets the NAV date or the trading days.
- **No SIP.** The SIP editor and the what-if card list funds only; between imports a stock's shares are only changed by trades you
  record (which need both the number of shares and the amount paid, since there is no price to work one from the other).
- **Kite stocks import** (`source: 'kite_stocks'`): a Kite equity holdings list (rows with an `exchange`) maps by ISIN to that person's
  Zerodha stocks. It is the **complete** list for that person's Zerodha stocks, so a stock missing from it has been sold and is set to
  zero (the preview lists them first; a stock held elsewhere is never touched). A stock with no price is refused. New stocks must be in
  the catalog (a setup-style file with a `catalog` adds them, each needing a `symbol`).
- **Concentration** counts a direct stock as 100% of its own company under the id the funds' disclosures use (`stockId`, default the
  symbol): Largest Single Stock, the Adani group and "stocks you own several ways" include it. Fund house, category and "largest single
  fund" are about funds only, and the benchmark table and Nifty lines skip stocks.
- **Allocation** gains a **Type** view (mutual funds / stocks); a stock's category is its sector and its fund house is "Direct stocks".
- A stock held at another place (not Zerodha) is entered by hand through a `manual` file, which is not a complete list.
- Limits: splits and bonus issues are not adjusted for in a stock's history (it is drawn from snapshot shares), and dividends are not
  captured.

## How the numbers stay current

1. **NAVs, automatically.** Opening the tab finds, per scheme, the last stored NAV date and fetches only the days
   since from the public AMFI mirror `api.mfapi.in` (a date-ranged request, see gotcha below), writing them back.
   It skips schemes that are already at the previous weekday's NAV and re-checks at most every 2 hours; a failed
   run is retried on the next open. **Check NAVs** (on the Sync status card, and in Settings) forces it.
2. **Units, by snapshot.** Units and average cost come from an imported snapshot. Between snapshots they are
   **estimated** from the daily SIP plan (`estimateHolding`). A SIP runs every day, weekends and holidays included, and that money buys at the
   next NAV (`sipBoughtOn`), so a Monday takes three days' money. Each NAV day after the snapshot adds
   `SIP amount / NAV` units and the SIP amount to cost. Rows with such units show a "units est." chip. The next
   snapshot reconciles it, and the import preview shows the drift per fund.
3. **The sync status card** shows the last Kite sync, the last CAS import and the newest NAV date, each with a
   fresh (up to 1 day) / stale (up to 7) / old state, so a stale figure is never mistaken for a live one. The CAS
   is monthly instead: fresh for the whole month it was dated or imported in, due from the 1st of the next. Values
   and P&L of those funds still follow the latest NAVs every day.

4. **Your own trades, recorded in the app.** A lump sum or a redemption outside the SIPs is the main thing that
   makes the estimate wrong. **Record a trade** takes the fund, bought or sold, the date and the amount (the units are
   worked out at the NAV on or before that date; type the units from your statement for an exact figure) or the units.
   A sale takes units out at the running average cost. A trade counts only after the latest snapshot's date, so the
   next Kite sync or CAS, which already contains it, never double-counts it. Recorded trades can be removed from the
   list under the form, and the import preview counts them in the estimate it compares against.
5. **Reminders.** Needs Attention on Overview says so when the Kite holdings are more than 7 days old (SIP estimates cover
   the days before that), no CAS has been imported or dated this month (from the 1st), the overlap data (`overlap.asOfDate`) is more than 45 days
   old, or a limit you saved is breached, with what to ask Claude for.

## Where things live

The tab only **shows**; anything you set up or change now and then is a **setting** and lives in **Settings -> Portfolio**,
like the rest of the app (a reminder or button on the tab opens the right Settings page directly).

- **Portfolio tab**, four short sections in the app's segmented style: **Overview** (summary with Hide amounts,
  monthly change, sync status and reminders, daily P&L, value against what you put in), **Funds** (the fund list with **Record a trade**, a pop-up, and Fund vs
  Nifty 50), **Insights** (allocation donut, limits as read-only bars, overlap) and **Plan** (SIP what-if, long-term illustration).
- **Settings -> Portfolio -> SIP plan:** edit the daily SIP plan. **Limits:** set the caps. **Targets & Tax:** the asset mix you want and your slab rate. **Import & export:** Update
  holdings (the setup file the first time, then Kite and CAS snapshots), Check NAVs, and the holdings CSV.

## Top of Overview

- **Headline.** Under the P&L, the yearly return (XIRR) and the equity funds against the same money in the benchmark
  (`lib/useIndexSeries.js`, shared with the Insights card). A line is left out until there is enough history.
- **Needs Attention** (`lib/attention.js`, tested in `tests/attention.test.mjs`) lists only what can be acted on: sync
  reminders and breached limits you saved, premiums from 5 days before they are due until marked paid, advance tax, life
  or health cover gaps, goals behind, asset mix 5 points or more off target, and tax-free long-term gain from ₹1,000 in
  the 60 days before 31 March. Unit dates stay on Plan. Each line opens its section or setting.
- **Sync Status** folds to one line; its reminders show on Needs Attention instead.
- Amounts of ₹100 and up are shown without paise on this tab (`formatRupeesRounded`); editors keep them.
- The Ask button is hidden here, since it only answers questions about the ledgers.

## The wider picture

- **Money Flow** (Health): pay, spending, installment, fund buying less redemptions and what is left, per month for this or
  last financial year, with a 12-month savings-rate line (`lib/moneyFlow.js`). Today's pay is used for every month.
- **Year in Review** (Insights) and the **capital gains CSV**, one line per purchase lot (`lib/gainsReport.js`). Capital
  Gains, Annual figures and Money Flow can show this or last financial year.
- **Advance tax:** from ₹10,000 of estimated tax on gains booked, Needs Attention names the next installment date.
- **Fair comparisons** (`lib/fairBenchmark.js`): Indian equity funds are set against Nifty Smallcap 250, Midcap 150,
  Nifty 500, Pharma or the portfolio's benchmark. Their NAVs are fetched and stored like a fund's.
- **Risk** (`lib/risk.js`): worst fall, worst month and yearly swing over the last year, from daily gains so money in or
  out does not count. The worst fall also shows in the headline.
- **Money Calendar** (Plan, `lib/moneyCalendar.js`): 90 days of premiums, card bills, maturities (optional on FD and PPF
  entries), goal and tax dates and unit changes (one line per kind per month), then installments and SIPs.
- **Tab count:** the Portfolio tab shows how many insurance premiums are overdue or due within 5 days and not marked
  paid (`PremiumsDueBadge`). It shares `components/DueBadge.js`, `lib/dueCounts.js` and the notice period
  (`lib/dueNotice.js`) with the Cards tab's count.
- **Words** such as XIRR and exit load can be tapped for one line (`PortfolioExplain`).
- **Hide Amounts at start** is a per-device choice in Settings → Portfolio → Import & Export.
- **Net worth by type:** months saved from now on keep their make-up (`p` on each month record); earlier months do not.

## Finding things on a phone

- The section bar stays in view while scrolling (`stickyHeaderIndices`).
- **Funds** can be sorted by value, today or return (remembered per device); holdings under 1% fold into one line when a
  group has two or more; estimated units are noted once per group. **Preview a Sale** on a row opens Sell Preview first on
  Plan with that fund picked (it is otherwise folded).
- **Portfolio Value** starts open and has a **Gain** view (value less money put in).
- **Annual Return** shows the strongest and weakest three until asked for all. On the headline, the Zerodha and Other Funds
  rows show their yearly return (`computeReturns().byGroup`).
- Needs Attention also raises life cover below need and a missing health policy (`lib/useCoverNeed.js`).
- Cover above three times the need reads "Over 3×".

## Fund tags, losses and aimed SIPs

- **Funds** rows use the short name (the full one shows on tapping). An Indian equity fund 1 point or more behind Nifty 50
  over a year is tagged.
- **Tax Harvest Planner** also lists units at a loss per person (`lossPlan`): the oldest run of unlocked units with the
  biggest loss, split by short and long term, with this year's booked gain and the set-off rules.
- **Same SIP, Aimed at Your Targets** (Asset Mix, `aimSips`): today's daily total split so a year of it moves toward the
  targets without selling. A class with no SIP fund is reported, never filled with a fund the app picks. **SIP What-If**
  can load it. It is arithmetic, not a recommendation.

## Planning cards

All of these use the same holdings, NAVs and overlap data, and fold on a phone like the other charts.

- **SIP plan (Settings).** Rupees a day per fund, saved as a dated schedule. A change applies from the date you pick (today by
  default), so days before it keep the plan they ran under and their estimated units do not move. The first edit of a
  plain plan keeps the old one in force up to the day before.
- **Limits (shown in Insights, set in Settings).** Caps on Adani group, a fund house, a category, the largest single stock and the largest single fund,
  each shown as a bar against its limit (ok below 85%, near from 85%, breach above). Until you save your own they are
  suggestions and raise no alerts; once saved, a breach also appears in the reminders at the top.
- **SIP what-if.** Today, your current plan and a plan you try, after 3 months, 1 year or 3 years of SIPs, with prices
  held still, so it shows the effect of the SIP choice alone. It reuses the overlap data, so its shares are a floor.
- **Charts.** Four line/donut charts share one chart (`PortfolioLineChart`: axis labels from `formatY`, a faint guide and dots on the
  tapped point, taps on invisible columns) and one pill toggle (`PortfolioPills`), so Hide Amounts only has to mask one place.
  *Portfolio value* draws value against **put in** (dashed) over 1M / 3M / 6M / 1Y; put in is `computeHistory().invested`, the cost of the
  units held (snapshot cost, plus SIP and buys since, minus sales at the average cost), so its newest point equals the Invested
  figure. *Allocation* is a donut by category, fund house or fund (`computeAllocation`; beyond 6 slices the small ones fold into
  "Others"; tap a legend row, not a slice). *Fund vs Nifty* draws percent change since the start of 1M / 3M / 6M / 1Y
  (`computeRelativeLines`) with the three largest funds on and a chip for each other fund. *Long-term illustration* draws the three
  cases and the put-in line. A window the stored NAVs do not reach says so instead of drawing from a wrong start.
- **Fund vs Nifty 50.** Each fund's NAV-to-NAV return over 1 month, 3 months, 6 months and 1 year next to the benchmark
  index fund's (`catalog.benchmark`, stored and backfilled like any fund) and the gap. These are fund returns, not
  what you earned on your own purchases; a dash means the stored history does not reach back that far.
- **Long-term illustration.** Compounding arithmetic from today's value and a monthly SIP at a low, middle and high
  yearly return you set, optionally with a yearly SIP increase and an inflation rate. A headline tile gives the middle
  case at your horizon (what you put in versus what growth added, and the value in today's money); a one-line-per-year
  table shows the three cases, switchable between future rupees and today's money (`summariseProjection`), under a chart of the
  three cases and the money put in (always in future rupees). It is not a forecast.
- **Hide amounts.** One switch (remembered on this device) that turns every rupee amount and unit count on the tab
  into dots; percentages stay.
- **Export CSV (Settings).** The holdings table (with an Owner column) as a CSV download.

Daily P&L uses the units held at the previous close, so a day's own SIP purchase never counts as profit. The value
chart before the first snapshot assumes that snapshot's units (it says so under the chart).

## Analysis cards

Engine: `lib/portfolioLedger.js` (lots, XIRR, tax) and `lib/portfolioInsights.js` (mix, fees, drawdown, month, SIP check);
tests in `tests/portfolioLedger.test.mjs`. Mutual funds only; direct stocks have no transaction history here.

- **Ledger.** First-in-first-out lots from the imported history. After its date, `fundLedger` adds SIP and recorded trades and
  matches each later snapshot's units: a shortfall trims the newest SIP estimates, any other difference becomes a purchase or
  sale at that day's NAV. Those entries are estimates and the cards say so; importing a newer history replaces them.
- **Annual Return (Insights).** XIRR per fund and overall (sold funds count in the total). Nothing under 90 days.
- **Sell Preview and Gains This Year (Plan).** Rules in `TAX` (FY 2026-27, resident individual, before surcharge): equity funds
  20% within 12 months, else 12.5% above ₹1.25 lakh a year; debt units bought from April 2023 at the slab rate; other funds
  12.5% after 24 months, else slab; 4% cess. The exemption is per person. Not modelled: surcharge, STT, stamp duty, loss
  carry-forward, pre-February-2018 grandfathering (flagged), shares sold directly, load rules that differ for older units.
  Free units (`freePct`) are that share of the units still inside the load period, ignoring earlier use. Locked-in units
  (`lockInMonths`, 36 for an ELSS fund by default) are left out of a redemption. **Re-check the rules
  after each Budget.**
- **Asset Mix (Insights).** Classes come from `fundinfo.asset`, else the category and name. Targets and the slab rate are in
  Settings -> Portfolio -> Targets & Tax.
- **Fund Fees (Insights).** Expense ratio times value, from `fundinfo`. Funds without one are listed.
- **Monthly Change (Overview).** Last three months market movement (daily P&L), SIP invested, other purchases and withdrawals (`monthlyFlows`), plus the SIP
  check: units between the two latest imports against what the plan expects, flagged beyond 2.5 days of SIP.
- **Off the high.** A fund's row shows how far it is below the highest stored NAV (about a year).
- **Upcoming Dates (Plan).** `upcomingDates`: for units already held, what changes in the next 90 days (`UPCOMING_DAYS`):
  turning long term (the day after 12 months for equity, 24 for other funds; never for debt bought from April 2023), the
  exit load falling a step, or a lock-in ending. One line per fund and change with the first and last date, and value and
  gain at the latest NAV. Changes to units still locked in on that day are left out. Future SIP purchases are not included.
- **Tax Harvest Planner (Plan).** `harvestPlan`, per person: room left is ₹1.25 lakh less this year's long-term equity gain
  (a booked long-term loss adds to it). Only equity-class funds, and only each fund's run of long-term, unlocked units from
  the oldest, since units leave first in first out. Funds with the most gain per rupee redeemed come first, and the last
  is cut to fit. Gains on directly held shares also use the limit and are not counted. It only calculates; nothing is placed.

## Looking back

Monthly Change, Daily P&L and Portfolio Value can show an earlier month (or, for the value chart, a whole year) back to the
first purchase. `lib/portfolioPeriod.js` works each day out from the transaction histories. Prices older than the stored
ones are fetched when a period is picked and kept for that visit only. For a fund that took over another scheme, give its
catalog entry `mergedFrom: { schemeCode, date, oldUnitsPerUnit }`: before that date the converted units are priced from the
old scheme. When every holding in view has a history, the recent
charts use the same method.

## Net worth

Overview card; balances are entered in Settings -> Portfolio -> Net Worth. Logic in `lib/netWorth.js`,
tests in `tests/netWorth.test.mjs`. Stored in one document, `portfolio/networth`: `items` and `log` (totals per person on
each day an entry was saved, used for "since <date>").

- **Counted:** funds and stocks from the Portfolio, plus EPF, NPS, gold, PPF, deposits, savings, other, less loans.
- **Monthly amounts can change.** `monthly` holds from the entry's date; editing the amount asks **New Amount Applies
  From** and records it in `changes`, which may be dated ahead (`monthlyOn`).
- **EPF, PPF, others:** typed balance plus the optional monthly amount for each whole month since its date (an estimate;
  interest is not added). A loan's monthly figure is principal repaid. EPFO offers no public way to read a balance.
- **NPS:** units per scheme from the CRA statement times the price from npsnav.in (a community service, not official), or a
  typed balance. The price saved with the entry is used if the service cannot be reached.
- **Gold:** grams times the price per gram you type, then moved by the Nippon India ETF Gold BeES NAV (mfapi.in) from that
  day. Typing a new rate restarts from there. Gold funds and ETFs already in the portfolio must not be entered again.
  An optional amount paid (the total for those grams) shows profit and loss; no yearly return, which would need each purchase.
- Entries are flagged when due (`STALE_DAYS`). Only public scheme codes are sent to the price services.

## Net worth over time

The Net Worth card saves this month's figure for each person in view (`networth.months`, one `{ d, v }` per person) whenever
the tab is opened with every holding priced; the latest figure in a month stands for it. Days on which balances were updated
count too. A month in which the tab was never opened has no figure, and none is worked out afterwards. A month missing one
of the people in view is left out of their combined line.

## Emergency cover

Ready money (liquid, overnight and money market funds, plus Savings balances) divided by the average Household spend of the
last 3, 6 or 12 full months (`lib/emergencyCover.js`). For one person it is their share of the entries and their own money.
Loan repayments from Net Worth can be added, for when they are not recorded as expenses. Trips are not counted.

## Crypto

Coins held on an exchange (Binance) are kept apart from the funds and stocks (`lib/crypto.js`, tested in
`tests/crypto.test.mjs`), so they never enter the mutual-fund P&L, XIRR, tax, overlap, limits or SIP figures. They are
counted in **Net Worth** (its own Crypto part) and shown as a **Crypto** card on Overview, with a Crypto line under the
summary (no combined total there: Net Worth is where everything is added together). The headline Current Value, Total P&L and Day Change stay funds and stocks only.

- **Document `crypto`:** `{ people: { [owner]: { asOf, usdtInr, items: [{ asset, qty, priceUsdt, wallets, invested? }] } } }`.
- **Prices change only on import.** Each import carries every coin's price in USDT; the rupee value of one USDT is in the
  file or typed in the preview (the last one is filled in). The card says the prices' date and warns after 7 days.
- **Import file** (Settings -> Portfolio -> Import & Export, made by Claude in `portfolio-private/`):
  `{ "source": "crypto", "owner": "Yash", "asOf": "YYYY-MM-DD", "usdtInr": 0, "holdings": [{ "asset", "qty", "priceUsdt", "wallet?", "invested?" }] }`
  (leave `usdtInr` out to type it). It is that person's complete list: a coin missing from it is removed, and one coin in
  two wallets becomes one line. Invested amounts typed earlier are kept, and the preview asks you to check them where the
  quantity changed.
- **Settings -> Portfolio -> Crypto:** the rupee rate and the amount invested in each coin. P&L counts only coins with an
  amount.
- **Getting the figures** (a Claude session with Binance's MCP server, `https://agent.binance.com/mcp/agentic`): grant
  only the Account permission and use read tools only; never trade, transfer or move anything. As seen on 30 Nov 2026 the
  main account's Spot list was readable (`LD` rows look like Flexible Earn); its Funding, Locked Earn, staking and
  futures wallets, cost basis, trade history and an INR price were not.

## P&L views

All in Insights, from the transaction histories.

- **Same Money in the Index** repeats every purchase and sale in the benchmark fund on the same day (`lib/indexCompare.js`);
  debt funds can be left out. Taxes and exit loads are ignored. Index prices are fetched back to the first purchase.
- **What Moved It** ranks funds by their latest day's change, or their share of a month (`byFund` in `computePeriodHistory`).
- **P&L Calendar** shows each trading day of a month (`lib/pnlCalendar.js`).

## Planners and policies

All in Plan. Goals and policies are typed in Settings -> Portfolio and stored as `portfolio/goals` and `portfolio/insurance`.

- **Loan Prepayment** (`lib/loan.js`): monthly interest on the balance. A loan entry in Net Worth may carry `emi` and
  `interest`; with both, its balance comes down by the principal part each month and `monthly` is dropped.
- **Goals** (`lib/goals.js`; each has a graph of the projected money by year against the amount wanted, `goalPath`): what is set aside and added each month, grown at an assumed return. A goal can include EPF,
  PPF and NPS balances and their monthly amounts (`includeRetirement`, `retirementMoney`). An amount marked "at today's prices" (`inflate`) rises until the goal date at the Financial Health inflation rate (`wantedAfter`); goals saved without the mark stay fixed. A goal is one person's (`owner`) or shared, and is measured against that money
  whichever person the tab shows (`lib/useGoalResults.js`). "Current SIPs" is the daily
  plan times 365/12.
- **Insurance** (`lib/insurance.js`): cover by kind, premiums a year, next due dates. A policy may name its last premium,
  after which it costs nothing. Policy numbers are not stored. Cover **Paid by Employer** (`employer` on the policy) has
  only an amount: it counts as cover, with no premium, due date or reminder.

A premium shows on Overview's **Needs Attention** from 5 days before it is due (`PREMIUM_NOTICE_DAYS`, the card bills' notice) until **Mark as Paid** is
tapped (there or on the Insurance card, which can undo it). The mark is `paid` on the policy: the due date it covers. After
the date it shows as overdue; dates before 1 Dec 2026 (`PAID_FROM`) are taken as paid.

## Health

The tab's **Health** section (`lib/health.js`, tested in `tests/health.test.mjs`; `components/PortfolioHealth*.js`;
`lib/useHealthData.js` loads the expense and card records only while it is open). It shows arithmetic on what is recorded,
not advice. With one investor the section has its own **person | person | Both** switcher; otherwise the tab's switcher.

- **Document `health`:** `{ income: { [person]: monthly take-home }, settings: { multiple, returnPct, inflationPct,
  coverYears, taxPct, addEmi, includeTrips }, months: { 'YYYY-MM': { [person | 'Both']: { d, v: scores } } } }`. Pay and
  assumptions are set in **Settings -> Portfolio -> Financial Health** (defaults: 25 times, 10%, 6%, 10 years, 12.5%).
- **Spending:** full months only, from Household (a person's share) and, unless switched off, trips (shared with each
  trip's guests, cash counted once as on the Travel tab).
- **Health Scorecard:** savings rate (20%+), emergency cover (6 months+, same choice as the Overview card), installments to
  pay (40% or less), debt to assets (50% or less), life cover to need (100%+), a health policy recorded. This month's
  figures are saved when the section is viewed with complete prices.
- **Savings Rate:** pay less spending and loan installments over the last 3 full months, using today's pay for each.
- **Financial Independence:** months until assets less loans reach the multiple of a year's spending; assets grow at the
  return, the target and monthly additions (SIPs x 365/12, EPF/NPS and other monthly amounts) rise with inflation.
- **Cover Check:** loans plus N years of spending against `term` and `life` policies; health policies listed apart.
- **Everything You Own:** by asset (NPS split by scheme letter E/C/G; a fund with no letter but "Equity" in its name counts as equity) and by how soon it can be used.
- **Next 30 Days:** premiums, loan installments, billed unpaid card bills and SIPs against the savings entered.
- **Prepay or Invest:** a lump sum either prepays the loan (freed installments invested) or is invested, compared on the
  original end date after tax on gains, with the return at which they match.

## Backup

Settings -> Export -> Full Backup includes the `portfolio` collection apart from fund prices, which can be fetched again.

## Importing (the only way holdings reach the database)

Production data is changed by the signed-in user, not by automation. **Settings -> Portfolio -> Import & export** takes pasted
JSON (on the website there are also **Paste from clipboard** and **Choose file** buttons), shows a preview (funds changed, units before and after, drift against the SIP estimate, warnings), and writes
only when you press **Confirm import**. Two shapes are accepted:

- Kite's mutual-fund holdings array as returned (`[{ tradingsymbol, quantity, average_price, ... }]`), stamped with
  the "Holdings as of" date and matched to the Zerodha funds by ISIN.
- A snapshot object: `{ asOf, source, positions: [{ key, units, avgCost }], catalog?, overlap?, sipPlan? }`, used
  for the first setup and for a CAS statement (funds held outside Zerodha). `catalog`, `overlap` and `sipPlan`
  replace the stored ones when present. Edit `sipPlan` and import again whenever the SIPs change.

## Syncing from Kite (a Claude session)

Kite is only reachable through the Kite MCP server inside a Claude session, never from the app, so the sync is two
steps:

1. In a Claude session in this repo with the Kite connector enabled (server `https://mcp.kite.trade/mcp`; log in to
   Kite in the browser when asked, the Kite session lasts until about 6 AM the next day), ask for **"sync the
   portfolio"**. Claude reads the mutual-fund holdings and saves the raw `data` array to
   `portfolio-private/kite-YYYY-MM-DD.json`. Only units and average cost are used; Kite's `last_price` is ignored
   because it was found to be days stale.
   Claude also copies the file to the clipboard (`pbcopy`) so the next step is one paste.
2. Open Settings -> Portfolio -> Import & export -> **Paste from clipboard**, check the preview and Confirm.

Funds held outside Zerodha come from a CAS statement (MFCentral / CAMS / KFintech). Give Claude the PDF (it can be read
with `pdftotext -layout`; the password is the PAN, which Claude does not need if you export it unlocked) and it writes a
snapshot object with `source: 'cas'` and `asOf` set to the statement date, the same shape as `cas-*.json` in
`portfolio-private/`. Import it the same way. A CAS also lists the Zerodha demat funds, which makes a handy
cross-check of the Kite units. A fully redeemed fund drops off a CAS, so give it 0 units in the file: a held fund
the file leaves out keeps its old units, and the import preview warns about it. Claude never writes to the live
database.

## Transaction history and fund details

Both are pasted into the same Update Holdings box and told apart by `source`.

- **History:** request a **Detailed** CAS (camsonline.com -> "CAS - CAMS+KFintech", or MFCentral) from a date before your
  first investment, with zero-balance folios, and give Claude the PDF. Units held in demat (Zerodha Coin) may be missing
  from it: add Console -> Reports -> Tradebook -> Mutual funds as CSV. It writes `portfolio-private/txn-YYYY-MM-DD.json`:
  `{ source: 'transactions', asOf, owner?, transactions: [{ key | isin, group?, date, type: 'sip'|'buy'|'sell', units, amount }] }` (`sip` marks a SIP installment).
  Switches are a sale of one fund and a purchase of the other; reinvested dividends and bonus units are purchases. Each fund's
  rows must start at its first purchase. No folio numbers or PAN. Import replaces those funds' history and saves their closing
  units as a snapshot.
- **Fund details:** `{ source: 'fundinfo', asOf, funds: { [key | isin]: { ter?, exitLoad?, freePct?, lockInMonths?, taxClass?, asset? } } }`; merged by
  fund. Refresh monthly.

## Gotchas

- **mfapi.in leaves the CORS header off replies it serves from its cache.** A bare `/mf/<code>` is cached and then
  fails in a browser ("blocked by CORS policy") for some schemes and not others. `startDate`/`endDate` requests are
  answered fresh, return only the missing rows, and are what the backfill uses. Requests are two at a time with
  retries because the mirror rate-limits bursts.
- The headline value uses each fund's newest NAV (liquid funds also publish on weekends), while the value chart
  uses equity trading days, so the chart's last point can differ from the headline by a weekend's liquid-fund move.
- Overlap uses each fund's top 15-20 disclosed holdings (aggregator data, refreshed by hand by re-importing
  `overlap`), so every overlap figure is a floor. Futures positions are listed but not counted.
- Only the signed-in household accounts can read the collection (the one rule in `firestore.rules` covers it), so
  both partners see the same portfolio.
