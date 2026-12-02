import { View } from 'react-native';
import Explain from './PortfolioExplain';
import { FoldCard, FundLines, Line, Note, Heading, HISTORY_NEEDED } from './PortfolioRows';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { formatShortDate } from '../lib/portfolio';
import { upcomingDates, UPCOMING_DAYS } from '../lib/portfolioLedger';
import { gainClass } from './PortfolioSummary';

const date = (iso) => `${formatShortDate(iso)} ${iso.slice(0, 4)}`;
const SECTIONS = [
  ['longTerm', 'Turning Long Term'],
  ['exitLoad', 'Exit Load Falling'],
  ['unlock', 'Lock-In Ending'],
];

// The next three months for units already held: when they turn long term, pay less exit load or leave a lock-in.
export default function PortfolioDates({ rows, ledgers, taxClassFor, detailsFor, lockInFor, multi, today, collapsible = false }) {
  const { money, signed } = usePortfolioPrivacy();
  const tracked = rows.some((r) => ledgers[r.key]);
  const d = upcomingDates({ rows, ledgers, taxClassOf: taxClassFor, detailsOf: detailsFor, lockInOf: lockInFor, today });
  const noLoad = rows.filter((r) => ledgers[r.key] && !Array.isArray(detailsFor(r).exitLoad)).length;
  const missing = rows.filter((r) => !ledgers[r.key] && r.kind !== 'stock').length;
  const when = (e) => (e.first === e.last ? `On ${date(e.first)}` : `${date(e.first)} to ${date(e.last)}`);
  const sub = (e) => [when(e), e.kind === 'exitLoad' ? `${e.from}% → ${e.to}%` : null, multi ? e.owner : null].filter(Boolean).join(' · ');
  const next = [...d.longTerm, ...d.exitLoad, ...d.unlock].map((e) => e.first).sort()[0];
  return (
    <FoldCard
      title="Upcoming Dates"
      subtitle={`The next ${UPCOMING_DAYS} days for units you hold`}
      summary={!tracked ? 'Needs transaction history' : next ? `Next on ${date(next)}` : 'Nothing coming up'}
      collapsible={collapsible}
    >
      {!tracked ? (
        <Note>{HISTORY_NEEDED}</Note>
      ) : (
        <View>
          {d.count === 0 ? <Note>Nothing changes for your units before {date(d.until)}.</Note> : null}
          {SECTIONS.filter(([k]) => d[k].length).map(([k, title]) => (
            <View key={k}>
              <Heading>{title}</Heading>
              <FundLines
                items={d[k]}
                render={(e) => <Line key={e.id} label={e.short} sub={sub(e)} value={money(e.value)} valueSub={`${signed(e.gain)} gain`} valueTone={gainClass(e.gain)} />}
              />
            </View>
          ))}
          <Explain terms={['longTerm', 'exitLoad', 'lockIn']} />
          {d.count > 0 ? <Note>Value and gain are at the latest NAV. Where a range is shown, the units change over day by day.</Note> : null}
          {d.estimated ? <Note tone="text-mustard">Some of these units are estimated entries after the statement date.</Note> : null}
          {noLoad ? <Note tone="text-mustard">Exit load dates are missing for {noLoad} {noLoad === 1 ? 'fund' : 'funds'} with no fund details imported.</Note> : null}
          {missing ? <Note tone="text-mustard">{missing} {missing === 1 ? 'fund has' : 'funds have'} no transaction history and {missing === 1 ? 'is' : 'are'} not counted.</Note> : null}
        </View>
      )}
    </FoldCard>
  );
}
