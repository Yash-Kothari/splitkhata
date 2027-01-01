import { View } from 'react-native';
import { FoldCard, Line, Note, Heading, FundLines } from './PortfolioRows';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import useHealthData from '../lib/useHealthData';
import { cardBills } from '../lib/useCardBills';
import { moneyCalendar, CALENDAR_DAYS } from '../lib/moneyCalendar';
import { upcomingDates } from '../lib/portfolioLedger';
import { loansOf, settingsOf } from '../lib/health';
import { formatShortDate } from '../lib/portfolio';
import { MONTH_NAMES } from '../lib/portfolioPeriod';
import { goalsFor, wantedOn } from '../lib/goals';

const date = (iso) => `${formatShortDate(iso)} ${iso.slice(0, 4)}`;
const when = (days) => (days < 0 ? 'Overdue' : days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`);

// Everything dated in one list: what falls due, matures or changes in the next three months, then what repeats.
export default function PortfolioCalendar({ p, today, taxClassFor, detailsFor, lockInFor, collapsible = false }) {
  const { money } = usePortfolioPrivacy();
  const data = useHealthData();
  const items = p.netWorthDoc?.items || [];
  const events = moneyCalendar({
    policies: p.insuranceDoc?.items || [],
    bills: data.ready ? cardBills(data, p.view, today) : [],
    items,
    goals: goalsFor(p.goalsDoc?.items, p.view).map((g) => ({ ...g, target: wantedOn(g, today, settingsOf(p.healthDoc).inflationPct) })),
    dates: upcomingDates({ rows: p.portfolio.rows, ledgers: p.ledgers, taxClassOf: taxClassFor, detailsOf: detailsFor, lockInOf: lockInFor, today, days: CALENDAR_DAYS }),
    owner: p.view,
    today,
  });
  const emis = loansOf({ items, owner: p.view, today }).filter((l) => l.monthly > 0);
  const sipPerDay = Object.values(p.viewSipPlan || {}).reduce((a, v) => a + (Number(v) || 0), 0);
  const months = [...new Set(events.map((e) => e.date.slice(0, 7)))];
  return (
    <FoldCard title="Money Calendar" subtitle={`The next ${CALENDAR_DAYS} days`} summary={events.length ? `Next: ${events[0].kind} on ${date(events[0].date)}` : 'Nothing dated coming up'} collapsible={collapsible}>
      {!data.ready ? <Note>Loading card bills…</Note> : null}
      {months.map((m) => (
        <View key={m}>
          <Heading>
            {MONTH_NAMES[Number(m.slice(5, 7)) - 1]} {m.slice(0, 4)}
          </Heading>
          <FundLines
            first={12}
            items={events.filter((e) => e.date.startsWith(m)).map((e) => ({ ...e, short: e.name }))}
            render={(e) => <Line key={e.key} label={e.short} sub={`${e.kind} · ${date(e.date)} · ${when(e.days)}`} value={e.amount == null ? '' : money(e.amount)} />}
          />
        </View>
      ))}
      {emis.length || sipPerDay > 0 ? <Heading>Every Month</Heading> : null}
      {emis.map((l) => (
        <Line key={l.id} label={l.name} sub="Loan installment" value={money(l.monthly)} />
      ))}
      {sipPerDay > 0 ? <Line label="SIPs" sub="Every day" value={`${money(sipPerDay)} a day`} /> : null}
      <Note>Unit changes are grouped by month; Upcoming Dates lists them fund by fund. Add a maturity date to a deposit or PPF in Net Worth to see it here. Card bills are those billed and not marked paid.</Note>
    </FoldCard>
  );
}
