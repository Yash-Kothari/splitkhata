import { useMemo } from 'react';
import { computePortfolio, planForFunds, ownerOf } from './portfolio';
import { goalProgress, goalsFor, retirementMoney, SIP_DAYS_A_MONTH } from './goals';
import { settingsOf } from './health';
import useAssetPrices from './useAssetPrices';

// The goals to show for the person in view, each worked out from the money of whose it is (everyone's for a shared goal),
// whichever person the tab is showing. Used by the Goals card and Needs Attention, so the two agree.
export default function useGoalResults(p, today) {
  const { funds, snapshots, navByCode, sipPlan, sipSchedule, trades } = p;
  const rows = useMemo(
    () => (p.view === null && p.portfolio?.rows ? p.portfolio.rows : computePortfolio({ funds, snapshots, navByCode, sipPlan, sipSchedule, trades }).rows),
    [p.view, p.portfolio?.rows, funds, snapshots, navByCode, sipPlan, sipSchedule, trades],
  );
  const items = p.netWorthDoc?.items || [];
  const { inflationPct } = settingsOf(p.healthDoc);
  const prices = useAssetPrices({ nps: items.some((i) => i.holdings?.length) });
  return goalsFor(p.goalsDoc?.items, p.view).map((g) => {
    const mine = (x) => !g.owner || ownerOf(x) === g.owner;
    const investments = rows.filter(mine).reduce((a, r) => a + r.value, 0);
    const perDay = Object.values(planForFunds(sipPlan, funds.filter(mine))).reduce((a, v) => a + (Number(v) || 0), 0);
    const retirement = retirementMoney({ items, owner: g.owner || null, prices, today });
    return { ...g, ...goalProgress(g, { investments, sipMonthly: perDay * SIP_DAYS_A_MONTH, retirement, inflationPct, today }) };
  });
}
