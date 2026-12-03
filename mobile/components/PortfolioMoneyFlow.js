import { useState } from 'react';
import { View, Text } from 'react-native';
import { FoldCard, Line, Note, Heading } from './PortfolioRows';
import PortfolioPills from './PortfolioPills';
import LineChart, { useChartColors } from './PortfolioLineChart';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { moneyFlow, fyDate, inFinancialYear } from '../lib/moneyFlow';
import { financialYear } from '../lib/portfolioLedger';
import { MONTH_NAMES } from '../lib/portfolioPeriod';

const monthName = (m) => `${MONTH_NAMES[Number(m.slice(5, 7)) - 1].slice(0, 3)} ${m.slice(0, 4)}`;
const PARTS = [
  ['spend', 'Spending', 'bg-stamp-red'],
  ['loan', 'Loan', 'bg-mustard'],
  ['invested', 'Invested', 'bg-ledger-green'],
  ['left', 'Left in Bank', 'bg-ink/30'],
];
export const FY_OPTIONS = [
  ['this', 'This Year'],
  ['last', 'Last Year'],
];

// One bar a month: how the pay was used. A month that used more than the pay fills the bar with what went out.
function Bar({ row }) {
  const shown = PARTS.map(([key, , colour]) => [key, colour, Math.max(0, row[key])]);
  const whole = Math.max(row.pay, shown.reduce((a, x) => a + x[2], 0)) || 1;
  return (
    <View className="flex-row h-3 rounded-full overflow-hidden bg-ink/10 mt-1">
      {shown.map(([key, colour, v]) => (
        <View key={key} className={colour} style={{ width: `${(v / whole) * 100}%` }} />
      ))}
    </View>
  );
}

export default function PortfolioMoneyFlow({ spend, income, flows, emi, addEmi, today, collapsible = false }) {
  const { money, signed } = usePortfolioPrivacy();
  const c = useChartColors();
  const [which, setWhich] = useState('this');
  const [selected, setSelected] = useState(null);
  const all = moneyFlow({ spend, income, flows, emi, addEmi });
  const fy = financialYear(fyDate(which, today));
  const rows = all.filter((r) => inFinancialYear(r.month, fy));
  // The line covers the last 12 full months whichever year is picked, oldest first.
  const line = all.slice(0, 12).reverse();
  const sel = selected != null && selected < line.length ? selected : line.length - 1;
  const latest = all[0];
  return (
    <FoldCard
      title="Money Flow"
      subtitle="Pay, spending, investing and what stays"
      summary={!income.complete ? 'Add monthly pay' : latest ? `${monthName(latest.month)}: ${signed(latest.left)} left` : 'Needs a full month'}
      collapsible={collapsible}
    >
      {!income.complete ? <Note>Add the monthly take-home pay of {income.missing.join(' and ')} in Settings to see this.</Note> : null}
      {income.complete && !all.length ? <Note>This needs at least one full month of Household entries.</Note> : null}
      {all.length ? (
        <View>
          <PortfolioPills options={FY_OPTIONS} value={which} onChange={setWhich} />
          <View className="flex-row flex-wrap mt-2" style={{ gap: 10 }}>
            {PARTS.map(([key, label, colour]) => (
              <View key={key} className="flex-row items-center gap-1">
                <View className={colour} style={{ width: 10, height: 10, borderRadius: 3 }} />
                <Text className="font-body text-2xs text-muted-text">{label}</Text>
              </View>
            ))}
          </View>
          {rows.length === 0 ? <Note>No full months recorded in {fy.label}.</Note> : null}
          {rows.map((r) => (
            <View key={r.month} className="py-1.5 border-b border-ink/10">
              <View className="flex-row justify-between gap-3">
                <Text className="font-body-semibold text-sm text-ink">{monthName(r.month)}</Text>
                <Text className={`font-mono-bold text-xs ${r.left < 0 ? 'text-stamp-red' : 'text-ink'}`}>{signed(r.left)} left</Text>
              </View>
              <Bar row={r} />
              <Text className="font-body text-2xs text-muted-text mt-0.5">
                {[`Pay ${money(r.pay)}`, `Spent ${money(r.spend)}`, r.loan >= 1 ? `Loan ${money(r.loan)}` : null, `Invested ${money(r.invested)}`].filter(Boolean).join(' · ')}
              </Text>
            </View>
          ))}
          {line.length > 1 ? (
            <View>
              <Heading>Savings Rate, Last {line.length} Months</Heading>
              <LineChart
                zeroLine
                series={[{ key: 'rate', color: c.gain, width: 2, values: line.map((r) => r.rate) }]}
                xLabels={[monthName(line[0].month), monthName(line[line.length - 1].month)]}
                formatY={(v) => `${Math.round(v)}%`}
                selected={sel}
                onSelect={setSelected}
                labelOf={(i) => `${monthName(line[i].month)}: ${Math.round(line[i].rate)}%`}
              />
              <Line label={monthName(line[sel].month)} value={`${Math.round(line[sel].rate)}% kept`} />
            </View>
          ) : null}
          <Note>Today&apos;s pay and installment are used for every month. Invested is mutual fund buying less redemptions; EPF is not in it, as pay is take-home.</Note>
        </View>
      ) : null}
    </FoldCard>
  );
}
