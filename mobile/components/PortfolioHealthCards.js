import { useState } from 'react';
import { View, Text, TextInput, Pressable } from 'react-native';
import { FoldCard, Line, Note, Heading } from './PortfolioRows';
import PickerField from './PickerField';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { formatShortDate } from '../lib/portfolio';
import { prepayOrInvest } from '../lib/health';
import { monthAfter } from '../lib/loan';
import { MONTH_NAMES } from '../lib/portfolioPeriod';

// The cards of the Health section. They only show what lib/health.js worked out.
const monthName = (m) => `${MONTH_NAMES[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;
const date = (iso) => `${formatShortDate(iso)} ${iso.slice(0, 4)}`;
const span = (months) => [Math.floor(months / 12) ? `${Math.floor(months / 12)} yr` : null, months % 12 || !months ? `${months % 12} mo` : null].filter(Boolean).join(' ');
const pct = (n) => `${Math.round(n)}%`;
// Cover many times the need reads as a mistake ("2895%"), so past three times it is just said to be more.
const coverPct = (n) => (n > 300 ? 'Over 3×' : pct(n));

function Action({ title, onPress }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" className="self-start mt-3 min-h-10 px-3.5 rounded-lg border border-ink/15 bg-paper items-center justify-center">
      <Text className="font-body-semibold text-xs text-ink">{title}</Text>
    </Pressable>
  );
}

const Big = ({ children, tone = 'text-ink' }) => <Text className={`font-mono-bold text-2xl ${tone}`}>{children}</Text>;
const Caption = ({ children }) => <Text className="font-body text-xs text-muted-text">{children}</Text>;

function Bar({ label, value, share, money }) {
  return (
    <View className="mb-2">
      <View className="flex-row items-center justify-between gap-3">
        <Text className="font-body text-sm text-ink flex-1">{label}</Text>
        <Text className="font-mono-bold text-xs text-ink">{share.toFixed(1)}%</Text>
      </View>
      <View className="h-2 rounded-full bg-ink/10 mt-1 overflow-hidden">
        <View className="h-full rounded-full bg-ledger-green" style={{ width: `${Math.min(100, share)}%` }} />
      </View>
      <Text className="font-body text-2xs text-muted-text mt-0.5">{money(value)}</Text>
    </View>
  );
}

// ---------- scorecard ----------

export function HealthScorecard({ scores, months, who, onEdit, collapsible }) {
  const { money } = usePortfolioPrivacy();
  const show = (s, value) => {
    if (s.unit === 'rupees') return money(value);
    if (s.unit === 'months') return `${value.toFixed(1)} months`;
    return s.key === 'lifeCover' ? coverPct(value) : pct(value);
  };
  const measured = scores.filter((s) => s.ok != null);
  const met = measured.filter((s) => s.ok).length;
  const past = Object.keys(months || {})
    .filter((m) => months[m]?.[who])
    .sort()
    .slice(-6)
    .reverse();
  const brief = (v) =>
    [v.savingsRate != null ? `Saved ${pct(v.savingsRate)}` : null, v.emergencyMonths != null ? `Cover ${v.emergencyMonths.toFixed(1)} mo` : null, v.debtToAssets != null ? `Debt ${pct(v.debtToAssets)}` : null, v.lifeCover != null ? `Life ${coverPct(v.lifeCover)}` : null]
      .filter(Boolean)
      .join(' · ');
  return (
    <FoldCard title="Health Scorecard" subtitle="Against common rules of thumb" summary={`${met} of ${measured.length} met`} collapsible={collapsible} defaultOpen>
      <Big>{met} of {measured.length} met</Big>
      <View className="mt-1">
        {scores.map((s) => (
          <Line
            key={s.key}
            label={s.label}
            sub={`Mark: ${s.mark}`}
            value={s.value != null ? show(s, s.value) : s.missing || '-'}
            tone={s.ok == null ? (s.key === 'healthCover' ? 'text-stamp-red' : 'text-muted-text') : s.ok ? 'text-ledger-green' : 'text-stamp-red'}
            valueSub={s.ok == null ? null : s.ok ? 'Met' : 'Not met'}
          />
        ))}
      </View>
      {past.length ? (
        <View>
          <Heading>Month by Month</Heading>
          {past.map((m) => (
            <View key={m} className="py-1 border-b border-ink/10">
              <Text className="font-body-semibold text-xs text-ink">{monthName(m)}</Text>
              <Text className="font-body text-2xs text-muted-text">{brief(months[m][who].v)}</Text>
            </View>
          ))}
        </View>
      ) : null}
      <Note>The marks are general rules of thumb, not advice about your situation.</Note>
      <Action title="Pay & Assumptions" onPress={onEdit} />
    </FoldCard>
  );
}

// ---------- savings rate ----------

export function SavingsRate({ savings, income, sips, settings, onEdit, collapsible }) {
  const { money, signed } = usePortfolioPrivacy();
  const [showAll, setShowAll] = useState(false);
  const rate = savings.average;
  return (
    <FoldCard title="Savings Rate" subtitle="How much of your pay you keep" summary={rate == null ? null : `${pct(rate)} kept`} collapsible={collapsible}>
      {!income.complete ? <Note>Add the monthly take-home pay of {income.missing.join(' and ')} to see this.</Note> : null}
      {income.complete && !savings.rows.length ? <Note>This needs at least one full month of Household entries.</Note> : null}
      {rate != null ? (
        <View>
          <Big tone={rate < 0 ? 'text-stamp-red' : 'text-ink'}>{pct(rate)}</Big>
          <Caption>
            {signed(savings.averageKept)} kept a month on {money(income.total)}, over the last {Math.min(3, savings.rows.length)} full months
          </Caption>
          {sips > 0 ? <Line label="Current SIPs" sub={sips <= savings.averageKept ? 'Part of what is kept' : 'More than what is kept'} value={`${money(sips)} a month`} /> : null}
          {sips > savings.averageKept ? <Note tone="text-mustard">The SIPs come to more than this shows as kept. Check the pay entered, or whether spending is counted twice.</Note> : null}
          <Heading>By Month</Heading>
          {(showAll ? savings.rows : savings.rows.slice(0, 6)).map((r) => (
            <Line
              key={r.month}
              label={monthName(r.month)}
              sub={[`Home ${money(r.home)}`, r.trips >= 1 ? `Trips ${money(r.trips)}` : null, r.loan >= 1 ? `Loan ${money(r.loan)}` : null].filter(Boolean).join(' · ')}
              value={pct(r.rate)}
              valueSub={signed(r.kept)}
              tone={r.rate < 0 ? 'text-stamp-red' : 'text-ink'}
            />
          ))}
          {savings.rows.length > 6 ? (
            <Pressable onPress={() => setShowAll((v) => !v)} accessibilityRole="button" className="self-start mt-1.5 min-h-8 px-3 rounded-lg border border-ink/15 bg-paper items-center justify-center">
              <Text className="font-body-semibold text-xs text-ink">{showAll ? 'Show Fewer' : `Show All ${savings.rows.length}`}</Text>
            </Pressable>
          ) : null}
          <Note>
            Today&apos;s pay and installments are used for every month. Spending is what is recorded in Household{settings.includeTrips ? ' and Travel' : ''}, so anything not entered counts as saved. {settings.addEmi ? 'Loan installments are added on top.' : 'Loan installments are taken to be in spending already.'}
          </Note>
        </View>
      ) : null}
      <Action title="Pay & Assumptions" onPress={onEdit} />
    </FoldCard>
  );
}

// ---------- financial independence ----------

export function Independence({ fi, additions, yearlySpend, monthsUsed, settings, today, onEdit, collapsible }) {
  const { money } = usePortfolioPrivacy();
  const when = fi?.months == null ? null : fi.months === 0 ? 'Reached' : `${span(fi.months)}, around ${monthName(monthAfter(today, fi.months))}`;
  return (
    <FoldCard title="Financial Independence" subtitle="When savings could cover spending" summary={fi ? `${pct(fi.pct)} of the way` : null} collapsible={collapsible}>
      {!fi ? (
        <Note>This needs at least one full month of Household entries.</Note>
      ) : (
        <View>
          <Big>{pct(fi.pct)}</Big>
          <Caption>of {money(fi.target)}</Caption>
          <View className="h-2 rounded-full bg-ink/10 my-2 overflow-hidden">
            <View className="h-full rounded-full bg-ledger-green" style={{ width: `${fi.pct}%` }} />
          </View>
          <Line label="Owned, Less Loans" value={money(fi.now)} />
          <Line label="Yearly Spending" sub={`From ${monthsUsed} full month${monthsUsed === 1 ? '' : 's'}`} value={money(yearlySpend)} />
          <Line label="Going In Each Month" sub={`SIPs ${money(additions.sips)} · EPF, NPS & others ${money(additions.balances)}`} value={money(additions.total)} />
          <Line label="Time to Get There" value={when || 'Not within 60 years'} strong />
          {monthsUsed < 12 ? <Note tone="text-mustard">Less than a year of spending is recorded, so yearly costs may be missing.</Note> : null}
          <Note>
            Target: {settings.multiple} times a year&apos;s spending, loan installments aside. Assumes {settings.returnPct}% a year on everything owned, {settings.inflationPct}% inflation, and monthly additions that rise with it. An illustration, not a forecast.
          </Note>
        </View>
      )}
      <Action title="Change Assumptions" onPress={onEdit} />
    </FoldCard>
  );
}

// ---------- cover ----------

export function CoverCheck({ cover, settings, collapsible }) {
  const { money } = usePortfolioPrivacy();
  return (
    <FoldCard title="Cover Check" subtitle="Is the cover enough?" summary={cover ? `Life ${coverPct(cover.pct ?? 0)} of need` : null} collapsible={collapsible}>
      {!cover ? (
        <Note>This needs at least one full month of Household entries.</Note>
      ) : (
        <View>
          <Heading>Life</Heading>
          <Line label="Loans Still Owed" value={money(cover.owed)} />
          <Line label={`${settings.coverYears} Years of Spending`} value={money(cover.family)} />
          <Line label="Total to Cover" value={money(cover.need)} strong />
          <Line label="Life Cover Recorded" sub={cover.hasTerm ? `Of which term ${money(cover.term)}` : 'No term policy recorded'} value={money(cover.life)} />
          <Line label="Short By" value={money(cover.gap)} tone={cover.gap > 0 ? 'text-stamp-red' : 'text-ledger-green'} strong />
          <Line label="After What Could Be Sold" sub={`${money(cover.usable)} in savings and investments that are not locked`} value={money(cover.gapAfterSavings)} />
          <Heading>Health</Heading>
          {cover.hasHealth ? <Line label="Health Cover Recorded" value={money(cover.health)} /> : <Note tone="text-stamp-red">No health policy is recorded.</Note>}
          <Note>Only policies typed in Settings count, so add any employer cover you rely on. The years of spending are your own assumption.</Note>
        </View>
      )}
    </FoldCard>
  );
}

// ---------- everything owned ----------

export function WholeMix({ mix, collapsible }) {
  const { money } = usePortfolioPrivacy();
  const lead = mix.classes.slice().sort((a, b) => b.value - a.value)[0];
  return (
    <FoldCard title="Everything You Own" subtitle="By type and by access" summary={lead ? `${lead.label} ${pct(lead.pct)}` : null} collapsible={collapsible}>
      {!mix.total ? (
        <Note>Nothing recorded yet.</Note>
      ) : (
        <View>
          <Big>{money(mix.total)}</Big>
          <Caption>Before loans</Caption>
          <Heading>What It Is In</Heading>
          {mix.classes.map((c) => (
            <Bar key={c.key} label={c.label} value={c.value} share={c.pct} money={money} />
          ))}
          <Heading>How Soon You Could Use It</Heading>
          {mix.access.map((c) => (
            <Bar key={c.key} label={c.label} value={c.value} share={c.pct} money={money} />
          ))}
          <Note>Within Days: savings and liquid funds. Can Be Sold: other funds, stocks, crypto, gold and deposits, which may cost tax or a penalty. Locked: EPF, PPF, NPS and tax-saver funds. Hybrid funds follow the fund details you imported.</Note>
        </View>
      )}
    </FoldCard>
  );
}

// ---------- next 30 days ----------

export function NextDays({ coming, collapsible }) {
  const { money, signed } = usePortfolioPrivacy();
  return (
    <FoldCard title="Next 30 Days" subtitle="Known payments and your savings" summary={`${money(coming.total)} going out`} collapsible={collapsible}>
      <Big>{money(coming.total)}</Big>
      <Caption>Up to {date(coming.until)}</Caption>
      <View className="mt-1">
        {coming.items.map((i) => (
          <Line key={i.id} label={i.name} sub={[i.kind, i.date ? date(i.date) : 'Within the month'].join(' · ')} value={money(i.amount)} />
        ))}
        {!coming.items.length ? <Note>Nothing known is due.</Note> : null}
        {coming.bank == null ? (
          <Note tone="text-mustard">Add your savings balance in Net Worth to compare.</Note>
        ) : (
          <>
            <Line label="Savings Entered" value={money(coming.bank)} />
            <Line label={coming.left < 0 ? 'Short By' : 'Left Over'} value={signed(coming.left)} tone={coming.left < 0 ? 'text-stamp-red' : 'text-ledger-green'} strong />
          </>
        )}
      </View>
      <Note>Card bills are those billed and not marked paid, including shared cards. Pay coming in, spending outside these and statements not yet out are not counted.</Note>
    </FoldCard>
  );
}

// ---------- prepay or invest ----------

const input = 'font-mono text-base text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper';
const num = (text) => Number(String(text).replace(/[\s,]/g, '')) || 0;

function Field({ title, value, onChange }) {
  return (
    <View>
      <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1">{title}</Text>
      <TextInput nativeID={`health-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} value={value} onChangeText={onChange} keyboardType="decimal-pad" aria-label={title} className={input} />
    </View>
  );
}

export function PrepayOrInvest({ loans, settings, collapsible }) {
  const { money, hidden } = usePortfolioPrivacy();
  const usable = loans.filter((l) => l.ratePct > 0 && l.emi > 0);
  const [id, setId] = useState(null);
  const [lump, setLump] = useState('100000');
  const [rate, setRate] = useState(null);
  const loan = usable.find((l) => l.id === id) || usable[0] || null;
  const returnPct = rate ?? String(settings.returnPct);
  const r = loan ? prepayOrInvest({ balance: loan.owed, ratePct: loan.ratePct, emi: loan.emi, lump: num(lump), returnPct: num(returnPct), taxPct: settings.taxPct }) : null;
  return (
    <FoldCard
      title="Prepay or Invest"
      subtitle="The same money, two ways"
      summary={!loan ? 'No loan added' : r ? `${r.difference >= 0 ? 'Investing' : 'Prepaying'} ahead by ${money(Math.abs(r.difference))}` : null}
      collapsible={collapsible}
    >
      {!loan ? (
        <Note>Add your loan with its installment and interest rate in Net Worth.</Note>
      ) : (
        <View className="gap-2.5">
          {usable.length > 1 ? <PickerField label="Loan" value={loan.id} options={usable.map((l) => ({ value: l.id, label: l.name }))} onChange={setId} /> : null}
          {hidden ? <Note>Amounts are hidden. Show them to change the amount.</Note> : <Field title="Amount (₹)" value={lump} onChange={setLump} />}
          <Field title="Assumed Return if Invested (% a Year)" value={returnPct} onChange={setRate} />
          {!r ? <Note tone="text-mustard">Enter an amount below what is still owed.</Note> : null}
          {r ? (
            <View>
              <Heading>Prepay the Loan</Heading>
              <Line label="Interest Saved" value={money(r.interestSaved)} />
              <Line label="Finishes Sooner By" value={span(r.monthsSaved)} />
              <Line label={`Worth After ${span(r.months)}`} sub="Freed installments, invested" value={money(r.prepay.wealth)} />
              <Heading>Invest It Instead</Heading>
              <Line label={`Worth After ${span(r.months)}`} sub="The amount, invested" value={money(r.invest.wealth)} />
              <Heading>Comparison</Heading>
              <Line label={r.difference >= 0 ? 'Investing Ends Ahead By' : 'Prepaying Ends Ahead By'} value={money(Math.abs(r.difference))} strong />
              {r.breakEvenPct != null ? <Line label="Return at Which They Match" value={`${r.breakEvenPct.toFixed(1)}% a year`} /> : null}
              <Note>
                Loan at {loan.ratePct}%. Tax of {settings.taxPct}% is taken on investment gains. The loan rate is certain and a return is not. Home loan tax benefits and prepayment charges are left out.
              </Note>
            </View>
          ) : null}
        </View>
      )}
    </FoldCard>
  );
}
