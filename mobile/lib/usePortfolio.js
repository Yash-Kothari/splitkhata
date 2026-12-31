import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { subscribeToPortfolio, savePortfolioNavs, markPortfolioNavFetched } from './firebase';
import { reportError } from './errorReporting';
import { todayISO } from './utils';
import {
  buildNavByCode,
  planNavFetch,
  parseMfapiHistory,
  newNavPointsByYear,
  computePortfolio,
  latestPositions,
  computeHistory,
  computeOverlap,
  classifySync,
  computeSyncStatus,
  ownersOf,
  fundsForView,
  planForFunds,
  isStock,
  syncNudges,
  normalizeSipSchedule,
  sipPlanAt,
  computeMetrics,
  evaluateLimits,
  limitNudges,
  computeBenchmarkTable,
  DEFAULT_LIMITS,
  addDaysISO,
} from './portfolio';
import { buildLedgers, computeReturns, monthlyFlows, TAX } from './portfolioLedger';
import { computePeriodHistory, firstTradeDate, mergerOf } from './portfolioPeriod';
import { computeAssetMix, computeFees, computeDrawdowns, monthlyChanges, checkSips } from './portfolioInsights';
import { indexFor, indexesNeeded } from './fairBenchmark';

// The public AMFI mirror. NAVs are free and keyless; only the fund's scheme code is ever sent.
const NAV_API = 'https://api.mfapi.in/mf';
// A fund house publishes the NAV late in the evening, so opening the tab many times in a day would otherwise
// re-check every fund each time for a NAV that is not out yet.
const MIN_RECHECK_MS = 2 * 60 * 60 * 1000;
// The mirror rate-limits bursts, and its error replies carry no CORS header, so the browser reports a refused
// request as a network failure. Two at a time with a retry each keeps a full first fill (about 20 funds) reliable.
const CONCURRENCY = 2;
const ATTEMPTS = 4;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Asks only for the days since the last stored NAV. That is also what keeps this working in a browser: the mirror
// leaves the CORS header off replies it serves from its own cache (a bare /mf/<code> is cached, so it fails
// there), while a date-ranged request is answered fresh and is a few rows instead of the fund's whole history.
export async function fetchScheme(code, from, to) {
  let lastError;
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    if (attempt > 0) await sleep(1500 * attempt);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    try {
      const res = await fetch(`${NAV_API}/${code}?startDate=${from}&endDate=${to}`, { signal: controller.signal });
      if (!res.ok) {
        const err = Object.assign(new Error(`NAV service answered ${res.status} for scheme ${code}`), {
          noRetry: res.status >= 400 && res.status < 500 && res.status !== 429,
        });
        throw err;
      }
      const json = await res.json();
      return parseMfapiHistory(json?.data);
    } catch (err) {
      lastError = err;
      if (err?.noRetry) throw err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastError;
}

// Everything the Portfolio tab shows, plus the NAV backfill: when the tab opens it finds, per fund, the last NAV
// date already stored and fetches only the days since, writing them back so the next open starts from there.
// `view` is whose holdings to show (a person's name), or null for everyone together; the NAV check always covers every fund.
// `autoBackfill: false` is for the Settings pages: they read the same data but leave the once-per-visit NAV check to the
// Portfolio tab (the Check NAVs button still works).
export default function usePortfolio({ autoBackfill = true, view = null } = {}) {
  const [docs, setDocs] = useState(null);
  const [backfill, setBackfill] = useState({ running: false, done: 0, total: 0, failed: 0, updated: 0, manual: false, lastRunAt: null });
  const startedRef = useRef(false);

  useEffect(
    () =>
      subscribeToPortfolio(setDocs, (err) => {
        reportError(err, 'Could not load the portfolio');
        setDocs({});
      }),
    [],
  );

  const funds = useMemo(() => docs?.catalog?.funds || [], [docs]);
  const snapshots = useMemo(
    () =>
      Object.entries(docs || {})
        .filter(([id]) => id.startsWith('snap_'))
        .map(([, d]) => d),
    [docs],
  );
  const navByCode = useMemo(() => buildNavByCode(docs), [docs]);
  // The SIP plan is a dated schedule; `sipPlan` is the one in force today.
  const sipSchedule = useMemo(() => normalizeSipSchedule(docs?.sip), [docs]);
  const today = todayISO();
  const sipPlan = useMemo(() => sipPlanAt(sipSchedule, today), [sipSchedule, today]);
  const benchmark = docs?.catalog?.benchmark || null;
  const limitsSaved = docs?.limits?.items || null;
  const overlapData = docs?.overlap || null;
  // Newest first, for the list under the trade form.
  const trades = useMemo(
    () =>
      Object.entries(docs || {})
        .filter(([id]) => id.startsWith('trade_'))
        .map(([id, d]) => ({ id, fundKey: d.fundKey, kind: d.kind, date: d.date, units: Number(d.units), amount: Number(d.amount) }))
        .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)),
    [docs],
  );

  // Who is in view: every calculation below runs on these funds and their share of the SIP plan.
  const owners = useMemo(() => ownersOf(funds), [funds]);
  // A remembered person who is no longer on the portfolio falls back to everyone, rather than an empty screen.
  const activeView = view && owners.includes(view) ? view : null;
  const viewFunds = useMemo(() => fundsForView(funds, activeView), [funds, activeView]);
  const viewSipPlan = useMemo(() => planForFunds(sipPlan, viewFunds), [sipPlan, viewFunds]);

  // Trades of the funds in view (the trade form lists them; another person's would show as bare keys).
  const viewTrades = useMemo(() => {
    const keys = new Set(viewFunds.map((f) => f.key));
    return trades.filter((t) => keys.has(t.fundKey));
  }, [trades, viewFunds]);

  const histories = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(docs || {})
          .filter(([id]) => id.startsWith('txn_'))
          .map(([, d]) => [d.fundKey, d]),
      ),
    [docs],
  );
  const fundInfo = useMemo(() => docs?.fundinfo?.funds || {}, [docs]);
  const targets = docs?.targets?.mix || null;
  const slabPct = docs?.targets?.slabPct ?? TAX.slabDefault;
  const slabPctByOwner = useMemo(() => docs?.targets?.slabPctByOwner || {}, [docs]);
  const slabPctFor = useCallback(
    (owner) => (owner && slabPctByOwner[owner] != null ? Number(slabPctByOwner[owner]) : slabPct),
    [slabPctByOwner, slabPct],
  );

  const portfolio = useMemo(
    () => computePortfolio({ funds: viewFunds, snapshots, navByCode, sipPlan, sipSchedule, trades }),
    [viewFunds, snapshots, navByCode, sipPlan, sipSchedule, trades],
  );
  const overlap = useMemo(() => (overlapData ? computeOverlap(overlapData, portfolio.rows) : null), [overlapData, portfolio.rows]);
  const metrics = useMemo(() => computeMetrics(portfolio.rows, overlap), [portfolio.rows, overlap]);
  const limits = limitsSaved || DEFAULT_LIMITS;
  const evaluatedLimits = useMemo(() => evaluateLimits(limits, metrics), [limits, metrics]);
  // Every holding in view has a price, so its total is the whole of it.
  const allPriced = useMemo(() => {
    const held = latestPositions(snapshots);
    return viewFunds.every((f) => !(Number(held[f.key]?.units) > 0) || navByCode[String(f.schemeCode)]?.length);
  }, [viewFunds, snapshots, navByCode]);
  const benchmarkTable = useMemo(
    () => computeBenchmarkTable({ rows: portfolio.rows, navByCode, benchmarkCode: benchmark?.schemeCode, benchmarkName: benchmark?.name || 'Nifty 50', indexOf: (r) => indexFor(r, fundInfo) }),
    [portfolio.rows, navByCode, benchmark, fundInfo],
  );

  // Purchase lots per fund, for the funds whose transaction history has been imported.
  const ledgers = useMemo(
    () => buildLedgers({ funds, histories, snapshots, trades, navByCode, sipPlan, sipSchedule, today }),
    [funds, histories, snapshots, trades, navByCode, sipPlan, sipSchedule, today],
  );
  // The last year, for the charts. With a transaction history for every holding it shows the units really held each day;
  // otherwise it is worked out from the imported snapshots, which hold units flat before the first one.
  const complete = useMemo(
    () =>
      viewFunds.length > 0 &&
      viewFunds.every((f) => (!isStock(f) && ledgers[f.key]) || !snapshots.some((s) => Number(s.positions?.[f.key]?.units) > 0)) &&
      // The old scheme's prices are not stored, so a merger inside the year is left to the snapshots.
      !viewFunds.some((f) => mergerOf(f)?.date > addDaysISO(today, -365)),
    [viewFunds, snapshots, ledgers, today],
  );
  const history = useMemo(() => {
    if (!complete) return computeHistory({ funds: viewFunds, calendarFunds: funds, snapshots, navByCode, sipPlan, sipSchedule, trades, days: 365 });
    return computePeriodHistory({ funds: viewFunds, ledgers, navByCode, from: addDaysISO(today, -365), to: today });
  }, [complete, viewFunds, funds, snapshots, navByCode, sipPlan, sipSchedule, trades, ledgers, today]);
  const since = useMemo(() => firstTradeDate(viewFunds, ledgers), [viewFunds, ledgers]);
  const returns = useMemo(() => computeReturns({ rows: portfolio.rows, funds: viewFunds, ledgers, today }), [portfolio.rows, viewFunds, ledgers, today]);
  const assetMix = useMemo(
    () => computeAssetMix({ rows: portfolio.rows, funds: viewFunds, info: fundInfo, targets, plan: viewSipPlan }),
    [portfolio.rows, viewFunds, fundInfo, targets, viewSipPlan],
  );
  const fees = useMemo(() => computeFees({ rows: portfolio.rows, info: fundInfo }), [portfolio.rows, fundInfo]);
  const drawdowns = useMemo(() => computeDrawdowns({ rows: portfolio.rows, navByCode }), [portfolio.rows, navByCode]);
  const months = useMemo(() => monthlyChanges(history, 3), [history]);
  const flows = useMemo(
    () => monthlyFlows({ funds: viewFunds, histories, snapshots, trades, navByCode, sipPlan, sipSchedule, today }),
    [viewFunds, histories, snapshots, trades, navByCode, sipPlan, sipSchedule, today],
  );
  const sipChecks = useMemo(
    () => checkSips({ funds: viewFunds, snapshots, navByCode, sipPlan, sipSchedule, trades }),
    [viewFunds, snapshots, navByCode, sipPlan, sipSchedule, trades],
  );
  const syncState = docs?.state;
  const sync = useMemo(() => {
    const fresh = computeSyncStatus({ funds, snapshots, state: syncState, view: activeView, today });
    return { ...fresh, navDate: portfolio.navDate || null, nav: classifySync(portfolio.navDate || null, today) };
  }, [funds, snapshots, syncState, activeView, portfolio.navDate, today]);

  const hasSetup = funds.length > 0;
  // Limits only raise an alert once you have saved your own; until then they are suggestions.
  const nudges = useMemo(
    () => [
      ...syncNudges({ sync, hasSetup, overlapDate: overlapData?.asOfDate || null, today }),
      ...(limitsSaved ? limitNudges(evaluatedLimits) : []),
    ],
    [sync, hasSetup, overlapData, today, limitsSaved, evaluatedLimits],
  );
  // The benchmark's NAVs are stored and backfilled like a fund's, so it needs no separate path.
  // Stocks are priced at imports (there is no price feed to ask), so only mutual funds are fetched.
  const navTargets = useMemo(() => {
    const mf = funds.filter((f) => !isStock(f));
    // So are the index funds each equity fund is fairly compared with.
    const indexes = indexesNeeded(mf, fundInfo).map((i) => ({ key: `__index_${i.schemeCode}`, schemeCode: i.schemeCode }));
    return benchmark ? [...mf, { key: '__benchmark', schemeCode: benchmark.schemeCode }, ...indexes] : mf;
  }, [funds, benchmark, fundInfo]);

  const backfillRunningRef = useRef(false);
  const runBackfill = useCallback(
    async (force = false) => {
      if (!docs || funds.length === 0 || backfillRunningRef.current) return;
      const lastFetch = docs.state?.lastNavFetchAt?.toMillis?.() ?? 0;
      if (!force && Date.now() - lastFetch < MIN_RECHECK_MS) return;
      backfillRunningRef.current = true;
      try {
      const today = todayISO();
      // A manual check asks for anything newer than what is stored; the automatic one only for what should be out by now.
      const plan = planNavFetch(navTargets, navByCode, today, 400, force ? today : undefined);
      if (plan.length === 0) {
        if (force) {
          markPortfolioNavFetched().catch((err) => reportError(err, 'Could not save the NAV check time'));
          setBackfill({ running: false, done: 0, total: 0, failed: 0, updated: 0, manual: true, lastRunAt: Date.now() });
        }
        return;
      }
      setBackfill({ running: true, done: 0, total: plan.length, failed: 0, updated: 0, manual: force, lastRunAt: null });
      const queue = [...plan];
      let done = 0;
      let failed = 0;
      let updated = 0;
      // Fetched first, saved together at the end: saving fund by fund redrew every number on the tab each time.
      const fetched = [];
      const worker = async () => {
        for (let item = queue.shift(); item; item = queue.shift()) {
          try {
            const series = await fetchScheme(item.schemeCode, item.from, todayISO());
            const { byYear, count } = newNavPointsByYear(series, item.from, todayISO());
            if (count > 0) fetched.push({ code: item.schemeCode, byYear });
          } catch (err) {
            failed += 1;
            if (failed === 1) reportError(err, 'Could not fetch the latest NAVs');
          }
          done += 1;
          await sleep(250);
        }
      };
      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, plan.length) }, worker));
      await Promise.all(
        fetched.map(({ code, byYear }) =>
          savePortfolioNavs(code, byYear).then(
            () => {
              updated += 1;
            },
            (err) => {
              failed += 1;
              if (failed === 1) reportError(err, 'Could not save the latest NAVs');
            },
          ),
        ),
      );
      // A failed run is not marked as checked, so the next open tries again.
      if (failed === 0) await markPortfolioNavFetched().catch((err) => reportError(err, 'Could not save the NAV check time'));
      setBackfill({ running: false, done, total: plan.length, failed, updated, manual: force, lastRunAt: Date.now() });
      } finally {
        backfillRunningRef.current = false;
      }
    },
    [docs, funds, navTargets, navByCode],
  );

  // Once per visit, as soon as the fund list and stored NAVs have loaded.
  useEffect(() => {
    if (!autoBackfill || !docs || funds.length === 0 || startedRef.current) return;
    startedRef.current = true;
    runBackfill(false);
  }, [autoBackfill, docs, funds.length, runBackfill]);

  return {
    loading: docs === null,
    hasSetup,
    funds,
    viewFunds,
    owners,
    view: activeView,
    snapshots,
    trades,
    viewTrades,
    nudges,
    sipSchedule,
    limits,
    limitsSaved: Boolean(limitsSaved),
    evaluatedLimits,
    metrics,
    overlapData,
    catalogDoc: docs?.catalog || null,
    sipDoc: docs?.sip || null,
    stateDoc: docs?.state || null,
    benchmark,
    benchmarkTable,
    navByCode,
    sipPlan,
    viewSipPlan,
    portfolio,
    history,
    // The first purchase in view, when there is a history to look back through.
    since,
    overlap,
    overlapAsOf: overlapData?.asOf || null,
    sync,
    backfill,
    histories,
    ledgers,
    returns,
    fundInfo,
    targets,
    slabPct,
    slabPctByOwner,
    slabPctFor,
    netWorthDoc: docs?.networth || null,
    cryptoDoc: docs?.crypto || null,
    goalsDoc: docs?.goals || null,
    insuranceDoc: docs?.insurance || null,
    healthDoc: docs?.health || null,
    allPriced,
    assetMix,
    fees,
    drawdowns,
    months,
    flows,
    sipChecks,
    refreshNavs: () => runBackfill(true),
  };
}
