import { View, Text } from 'react-native';
import { FoldCard, Line, Note, Heading } from './PortfolioRows';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { formatShortDate } from '../lib/portfolio';
import { gainClass } from './PortfolioSummary';
import { useState } from 'react';
import PortfolioPeriod, { PeriodStatus } from './PortfolioPeriod';
import usePeriodHistory from '../lib/usePeriodHistory';
import { monthlyChanges } from '../lib/portfolioInsights';

const MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const nameOf = (m) => `${MONTH[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

// Each recent month's change in value, split into what the market did and what you put in or took out; and whether the
// SIP units expected between the last two imports arrived.
export default function PortfolioMonth({ months, flows, sipChecks = [], funds = [], ledgers = {}, navByCode = {}, since = null, latestNavDate = null, collapsible = false }) {
  const { money, signed } = usePortfolioPrivacy();
  const [period, setPeriod] = useState(null);
  const past = usePeriodHistory(period, { funds, ledgers, navByCode });
  const short = sipChecks.filter((c) => c.isShort);
  if (!months.length && !sipChecks.length && !since) return null;
  const lead = months[0];
  const key = period ? `${period.year}-${String(period.month).padStart(2, '0')}` : null;
  const shown = period ? monthlyChanges(past.history, 100).filter((m) => m.month === key) : months;
  return (
    <FoldCard
      title="Monthly Change"
      subtitle="Market movement, SIPs and withdrawals"
      summary={short.length ? `${short.length} SIP${short.length === 1 ? '' : 's'} may have missed` : lead ? `Market ${signed(lead.market)} this month` : null}
      collapsible={collapsible}
      defaultOpen={short.length > 0}
    >
      <PortfolioPeriod period={period} onChange={setPeriod} since={since} />
      {period ? <PeriodStatus result={past} /> : null}
      {period && past.history && !shown.length ? <Note>Nothing to show for this month.</Note> : null}
      {shown.map((m, i) => {
        const f = flows.byMonth[m.month] || { sip: 0, other: 0, out: 0 };
        // Before this date, what went into funds without a history is not known.
        const gap = flows.knownFrom && flows.knownFrom.slice(0, 7) >= m.month;
        return (
          <View key={m.month} className="mb-2">
            <Heading>{nameOf(m.month)}</Heading>
            <Line label="Value" sub={`${formatShortDate(m.from)} to ${formatShortDate(m.to)}`} value={money(m.end)} valueSub={`from ${money(m.start)}`} />
            {!period && i === 0 && latestNavDate && m.to && m.to < latestNavDate && m.to.slice(0, 7) === latestNavDate.slice(0, 7) ? (
              <Note>To last equity close ({formatShortDate(m.to)}); later weekend liquid-fund move to {formatShortDate(latestNavDate)} is excluded.</Note>
            ) : null}
            <Line label="Market Movement" value={signed(m.market)} tone={gainClass(m.market)} />
            <Line label="SIP Invested" value={money(f.sip)} />
            {f.other >= 1 ? <Line label="Other Purchases" value={money(f.other)} /> : null}
            <Line label="Withdrawn" value={money(f.out)} />
            {gap ? <Note>Counted from {formatShortDate(flows.knownFrom)} only. Import your transaction history for the whole month.</Note> : null}
            {f.estimated ? <Note>Includes estimates from your SIP plan and later imports.</Note> : null}
          </View>
        );
      })}
      {!period && sipChecks.length ? (
        <View>
          <Heading>SIP Check</Heading>
          {short.length === 0 ? (
            <Text className="font-body text-sm text-ink">
              {sipChecks.length === 1 ? 'The 1 SIP' : `All ${sipChecks.length} SIPs`} with two imports to compare got the expected units.
            </Text>
          ) : (
            short.map((c) => (
              <Line
                key={c.key}
                label={c.short}
                sub={`${formatShortDate(c.from)} to ${formatShortDate(c.to)}, ${c.days} SIP days`}
                value={`${money(c.missingRupees)} short`}
                tone="text-stamp-red"
              />
            ))
          )}
          {short.length ? <Note>Fewer units arrived than the SIP plan expects. Check that the SIP went through, or update the plan in Settings.</Note> : null}
        </View>
      ) : null}
    </FoldCard>
  );
}
