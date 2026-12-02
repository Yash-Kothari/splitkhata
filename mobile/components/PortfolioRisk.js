import { View } from 'react-native';
import { FoldCard, Line, Note } from './PortfolioRows';
import Explain from './PortfolioExplain';
import { riskOf, RISK_MIN_DAYS } from '../lib/risk';
import { computeHistory, isStock, formatShortDate } from '../lib/portfolio';
import { MONTH_NAMES } from '../lib/portfolioPeriod';

const date = (iso) => `${formatShortDate(iso)} ${iso.slice(0, 4)}`;

// The last year's ride, for the mutual funds (shares have no daily prices here).
export function fundRisk(p) {
  const funds = p.viewFunds.filter((f) => !isStock(f));
  if (funds.length === p.viewFunds.length) return riskOf(p.history);
  return riskOf(computeHistory({ funds, calendarFunds: p.funds, snapshots: p.snapshots, navByCode: p.navByCode, sipPlan: p.sipPlan, sipSchedule: p.sipSchedule, trades: p.trades, days: 365 }));
}

export default function PortfolioRisk({ risk, collapsible = false }) {
  return (
    <FoldCard
      title="Risk"
      subtitle="How rough the last year was"
      summary={risk ? `Worst fall ${Math.abs(risk.drawdown.pct).toFixed(1)}%` : 'Not enough history yet'}
      collapsible={collapsible}
      defaultOpen
    >
      {!risk ? (
        <Note>This needs at least {RISK_MIN_DAYS} days of prices.</Note>
      ) : (
        <View>
          <Line
            strong
            label="Worst Fall from a High"
            sub={risk.drawdown.from ? `${date(risk.drawdown.from)} to ${date(risk.drawdown.to)}` : 'No fall'}
            value={`${risk.drawdown.pct.toFixed(1)}%`}
            tone={risk.drawdown.pct < 0 ? 'text-stamp-red' : 'text-ink'}
          />
          <Line
            label="Worst Month"
            sub={`${MONTH_NAMES[Number(risk.worstMonth.month.slice(5, 7)) - 1]} ${risk.worstMonth.month.slice(0, 4)}`}
            value={`${risk.worstMonth.pct > 0 ? '+' : ''}${risk.worstMonth.pct.toFixed(1)}%`}
          />
          <Line label="Yearly Swing" sub="Typical up or down" value={`±${risk.volatility.toFixed(1)}%`} />
          <Explain terms={['drawdown', 'volatility']} />
          <Note>Mutual funds only, since {date(risk.since)}. Money added or taken out is left out. A calm year says little about the next fall.</Note>
        </View>
      )}
    </FoldCard>
  );
}
