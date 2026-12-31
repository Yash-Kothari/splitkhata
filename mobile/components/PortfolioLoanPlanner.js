import { useState } from 'react';
import { View, Text, TextInput, Pressable } from 'react-native';
import { FoldCard, Line, Note, Heading } from './PortfolioRows';
import PickerField from './PickerField';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { ownerOf } from '../lib/portfolio';
import { itemValue } from '../lib/netWorth';
import { prepaymentPlan, monthAfter } from '../lib/loan';
import { MONTH_NAMES } from '../lib/portfolioPeriod';

const input = 'font-mono text-base text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper';
const label = 'font-body-semibold text-2xs uppercase tracking-wider text-muted-text mb-1';
const num = (text) => Number(String(text).replace(/[\s,]/g, '')) || 0;
const span = (months) => [Math.floor(months / 12) ? `${Math.floor(months / 12)} yr` : null, months % 12 || !months ? `${months % 12} mo` : null].filter(Boolean).join(' ');
const monthName = (m) => `${MONTH_NAMES[Number(m.slice(5, 7)) - 1]} ${m.slice(0, 4)}`;

function Field({ title, value, onChange, placeholder }) {
  return (
    <View>
      <Text className={label}>{title}</Text>
      <TextInput nativeID={`loan-planner-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`} value={value} onChangeText={onChange} keyboardType="decimal-pad" placeholder={placeholder} aria-label={title} className={input} />
    </View>
  );
}

// Starts from the loan as entered in Net Worth; anything typed here is for trying out and is not saved.
function Planner({ loan, today }) {
  const { money, hidden } = usePortfolioPrivacy();
  const owed = Math.round(-itemValue(loan, {}, today).value);
  const [balance, setBalance] = useState(String(owed));
  const [rate, setRate] = useState(loan.interest ? String(loan.interest) : '');
  const [emi, setEmi] = useState(loan.emi ? String(loan.emi) : '');
  const [lump, setLump] = useState('');
  const [extra, setExtra] = useState('');
  const ready = num(balance) > 0 && num(rate) > 0 && num(emi) > 0;
  const paying = num(lump) > 0 || num(extra) > 0;
  const plan = ready ? prepaymentPlan({ balance: num(balance), ratePct: num(rate), emi: num(emi), lumpSum: num(lump), extraMonthly: num(extra) }) : null;
  return (
    <View className="gap-2.5">
      {/* The balance is an amount, so Hide Amounts takes its box away too. */}
      {hidden ? <Note>Amounts are hidden. Show them to change the figures.</Note> : (
        <>
          <Field title="Amount Still Owed (₹)" value={balance} onChange={setBalance} />
          <Field title="Monthly Installment (EMI) (₹)" value={emi} onChange={setEmi} placeholder="The whole amount paid each month" />
        </>
      )}
      <Field title="Interest Rate (% a Year)" value={rate} onChange={setRate} placeholder="7.9" />
      {!hidden ? (
        <>
          <Field title="Pay Extra Once Now (₹)" value={lump} onChange={setLump} placeholder="0" />
          <Field title="Pay Extra Each Month (₹)" value={extra} onChange={setExtra} placeholder="0" />
        </>
      ) : null}
      {!ready ? <Note>Enter the installment and interest rate to see how long the loan has left. Saving them in Net Worth fills them in here.</Note> : null}
      {ready && !plan ? <Note tone="text-stamp-red">This installment does not cover the interest, so the loan would not end.</Note> : null}
      {plan ? (
        <View>
          <Heading>As It Is</Heading>
          <Line label="Paid Off" sub={`${span(plan.now.months)} left`} value={monthName(monthAfter(today, plan.now.months))} />
          <Line label="Interest Still to Pay" value={money(plan.now.interest)} />
          {paying ? (
            <>
              <Heading>Same Installment, Finish Sooner</Heading>
              <Line label="Paid Off" sub={`${span(plan.sooner.monthsSaved)} sooner`} value={monthName(monthAfter(today, plan.sooner.months))} />
              <Line label="Interest Saved" value={money(plan.sooner.saved)} tone="text-ledger-green" />
            </>
          ) : null}
          {plan.lower ? (
            <>
              <Heading>Same End Date, Smaller Installment</Heading>
              <Line label="New Installment" sub={`From the one-time payment alone`} value={money(plan.lower.emi)} />
              <Line label="Interest Saved" value={money(plan.lower.saved)} tone="text-ledger-green" />
            </>
          ) : null}
          <Note>Interest is worked out monthly, so your lender’s figures will differ a little. A change in rate, and any charge for paying early, are not counted.</Note>
        </View>
      ) : null}
    </View>
  );
}

export default function PortfolioLoanPlanner({ doc, view, today, onEdit, collapsible = false }) {
  const loans = (doc?.items || []).filter((i) => i.kind === 'loan' && (!view || ownerOf(i) === view) && itemValue(i, {}, today).value < 0);
  const [id, setId] = useState(null);
  const loan = loans.find((l) => l.id === id) || loans[0] || null;
  const asIs = loan?.interest && loan?.emi ? prepaymentPlan({ balance: -itemValue(loan, {}, today).value, ratePct: Number(loan.interest), emi: Number(loan.emi), lumpSum: 0, extraMonthly: 0 }) : null;
  const summary = !loan ? 'No loan added' : asIs ? `Paid off ${monthName(monthAfter(today, asIs.now.months))}` : 'Add the rate and installment';
  return (
    <FoldCard title="Loan Prepayment" subtitle="What paying extra saves" summary={summary} collapsible={collapsible}>
      {!loan ? (
        <Note>Add your loan in Net Worth to plan with it.</Note>
      ) : (
        <View className="gap-2.5">
          {loans.length > 1 ? <PickerField label="Loan" value={loan.id} options={loans.map((l) => ({ value: l.id, label: l.name }))} onChange={setId} /> : null}
          <Planner key={`${loan.id}:${loan.amount}:${loan.interest}:${loan.emi}`} loan={loan} today={today} />
        </View>
      )}
      <Pressable onPress={onEdit} accessibilityRole="button" className="self-start mt-3 min-h-10 px-3.5 rounded-lg border border-ink/15 bg-paper items-center justify-center">
        <Text className="font-body-semibold text-xs text-ink">{loan ? 'Update the Loan' : 'Add a Loan'}</Text>
      </Pressable>
    </FoldCard>
  );
}
