import { ownerOf } from './portfolio';
import { upcomingDates, harvestPlan, realisedGains, computeTax } from './portfolioLedger';
import { summariseInsurance } from './insurance';
import { goalProgress, TRADING_DAYS } from './goals';
import { taxClassOf, fundDetails, lockInMonthsOf } from './portfolioInsights';
import { attentionItems, DATES_DAYS } from './attention';
import useCoverNeed from './useCoverNeed';

// Needs Attention's lines for the person in view, shared by the card on Overview and the count on the tab. `money` formats
// amounts (the card's one hides them when Hide Amounts is on).
export default function useAttention(p, today, money) {
  const cover = useCoverNeed(p, today);
  const owners = p.view ? [p.view] : p.owners;
  const { rows, total } = p.portfolio;
  const sipMonthly = Object.values(p.viewSipPlan || {}).reduce((a, v) => a + (Number(v) || 0), 0) * TRADING_DAYS;
  const tax = {
    rows,
    ledgers: p.ledgers,
    taxClassOf: (f) => taxClassOf(f, p.fundInfo),
    detailsOf: (f) => fundDetails(f, p.fundInfo),
    lockInOf: (f) => lockInMonthsOf(f, p.fundInfo),
    today,
  };
  const withHistory = owners.filter((owner) => p.viewFunds.some((f) => ownerOf(f) === owner && p.ledgers[f.key]));
  return attentionItems({
    nudges: p.nudges,
    premiums: summariseInsurance({ items: p.insuranceDoc?.items || [], owner: p.view, today }).policies,
    goals: (p.goalsDoc?.items || []).map((g) => ({ ...g, ...goalProgress(g, { investments: total.value, sipMonthly, today }) })),
    mix: p.assetMix,
    harvest: withHistory.map((owner) => ({ owner, h: harvestPlan({ ...tax, funds: p.viewFunds, owner }) })),
    // Each person's tax is their own.
    gainsTax: withHistory.map((owner) => ({ owner, tax: computeTax(realisedGains({ funds: p.viewFunds, ledgers: p.ledgers, taxClassOf: tax.taxClassOf, owner, today }).buckets, p.slabPct) })),
    dates: upcomingDates({ ...tax, days: DATES_DAYS }),
    cover,
    today,
    money,
    showOwner: owners.length > 1,
  });
}
