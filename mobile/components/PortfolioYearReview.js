import { useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { FoldCard, Line, Note, HISTORY_NEEDED } from './PortfolioRows';
import PortfolioPills from './PortfolioPills';
import { FY_OPTIONS } from './PortfolioMoneyFlow';
import { PeriodStatus } from './PortfolioPeriod';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { gainClass, signedPct } from './PortfolioSummary';
import usePeriodHistory from '../lib/usePeriodHistory';
import { fyDate } from '../lib/moneyFlow';
import { financialYear } from '../lib/portfolioLedger';
import { yearInReview, periodReturn, gainLines, gainsCsv } from '../lib/gainsReport';
import { monthlyNetWorth } from '../lib/netWorth';
import { downloadCsv } from '../lib/portfolioExport';
import { MONTH_NAMES } from '../lib/portfolioPeriod';

const monthName = (m) => `${MONTH_NAMES[Number(m.slice(5, 7)) - 1].slice(0, 3)} ${m.slice(0, 4)}`;

function Year({ p, owners, taxClassFor, on, today }) {
  const { money, signed } = usePortfolioPrivacy();
  const fy = financialYear(on);
  const to = fy.end > today ? today : fy.end;
  const period = useMemo(() => ({ from: fy.start, to }), [fy.start, to]);
  const past = usePeriodHistory(period, { funds: p.viewFunds, ledgers: p.ledgers, navByCode: p.navByCode });
  const review = yearInReview({ funds: p.viewFunds, ledgers: p.ledgers, taxClassOf: taxClassFor, owners, flows: p.flows.byMonth, slabPct: p.slabPct, slabPctFor: p.slabPctFor, on });
  const ret = past.history ? periodReturn({ history: past.history, funds: p.viewFunds, ledgers: p.ledgers, to }) : null;
  const worth = monthlyNetWorth({ months: p.netWorthDoc?.months, log: p.netWorthDoc?.log, owners }).points.filter((x) => x.month >= fy.start.slice(0, 7) && x.month <= fy.end.slice(0, 7));
  const lines = gainLines({ funds: p.viewFunds, ledgers: p.ledgers, taxClassOf: taxClassFor, owners, on });
  return (
    <View className="mt-2">
      <PeriodStatus result={past} />
      <Line label="Put In" sub={`SIPs ${money(review.sip)} · other buying ${money(review.other)}`} value={money(review.sip + review.other)} />
      <Line label="Taken Out" value={money(review.out)} />
      <Line label="Funds Grew By" sub="Rise in value, new money aside" value={ret ? signed(ret.gain) : '-'} tone={ret ? gainClass(ret.gain) : 'text-muted-text'} />
      <Line label="Annual Return (XIRR)" sub={fy.end > today ? 'So far, as a yearly rate' : null} value={ret?.rate != null ? signedPct(ret.rate) : '-'} tone={ret?.rate != null ? gainClass(ret.rate) : 'text-muted-text'} />
      <Line label="Gains Booked" value={signed(review.gain)} tone={gainClass(review.gain)} />
      <Line label="Estimated Tax on Them" value={money(review.tax)} />
      <Line
        label="Net Worth Change"
        sub={worth.length > 1 ? `${monthName(worth[0].month)} to ${monthName(worth[worth.length - 1].month)}` : 'Needs two saved months'}
        value={worth.length > 1 ? signed(worth[worth.length - 1].value - worth[0].value) : '-'}
        tone={worth.length > 1 ? gainClass(worth[worth.length - 1].value - worth[0].value) : 'text-muted-text'}
      />
      <Pressable
        onPress={() => downloadCsv(gainsCsv(lines), `capital-gains-${fy.label}.csv`)}
        disabled={!lines.length}
        accessibilityRole="button"
        className="self-start mt-3 min-h-10 px-3.5 rounded-lg border border-ink/15 bg-paper items-center justify-center disabled:opacity-50"
      >
        <Text className="font-body-semibold text-xs text-ink">{lines.length ? 'Download Capital Gains (CSV)' : 'No Redemptions This Year'}</Text>
      </Pressable>
      <Note>
        Mutual funds only. The file lists every purchase lot used by each redemption, for your tax filing; check it against the fund houses&apos; capital gains statements. It has real amounts even when amounts are
        hidden here.
      </Note>
    </View>
  );
}

export default function PortfolioYearReview({ p, owners, taxClassFor, today, collapsible = false }) {
  const [which, setWhich] = useState('this');
  const on = fyDate(which, today);
  const tracked = p.viewFunds.some((f) => p.ledgers[f.key]);
  return (
    <FoldCard title="Year in Review" subtitle="The financial year at a glance, and your gains file" summary={`Financial year ${financialYear(on).label}`} collapsible={collapsible}>
      {!tracked ? (
        <Note>{HISTORY_NEEDED}</Note>
      ) : (
        <View>
          <PortfolioPills options={FY_OPTIONS} value={which} onChange={setWhich} />
          <Year key={which} p={p} owners={owners} taxClassFor={taxClassFor} on={on} today={today} />
        </View>
      )}
    </FoldCard>
  );
}
