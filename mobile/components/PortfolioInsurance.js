import { View, Text, Pressable } from 'react-native';
import { FoldCard, Line, Note, Heading } from './PortfolioRows';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { formatShortDate } from '../lib/portfolio';
import { summariseInsurance, typeLabel, PREMIUM_NOTICE_DAYS } from '../lib/insurance';
import PortfolioPaidButton from './PortfolioPaidButton';

const date = (iso) => `${formatShortDate(iso)} ${iso.slice(0, 4)}`;

export default function PortfolioInsurance({ doc, view, today, onEdit, collapsible = false }) {
  const { money } = usePortfolioPrivacy();
  const s = summariseInsurance({ items: doc?.items || [], owner: view, today });
  const next = s.policies[0];
  const paidFor = s.policies.filter((p) => !p.employer);
  const fromWork = s.policies.filter((p) => p.employer);
  return (
    <FoldCard title="Insurance" subtitle="Cover and premium dates" summary={next?.next ? `Next premium ${date(next.next)}` : fromWork.length && !paidFor.length ? 'Cover from employer' : null} collapsible={collapsible}>
      {!s.policies.length ? <Note>Add your policies to see your cover and when premiums are due.</Note> : null}
      {Object.keys(s.cover).length ? (
        <View>
          <Heading>Cover</Heading>
          {Object.entries(s.cover).map(([type, amount]) => (
            <Line key={type} label={typeLabel(type)} value={money(amount)} />
          ))}
        </View>
      ) : null}
      {fromWork.length ? (
        <View>
          <Heading>From Employer</Heading>
          {fromWork.map((p) => (
            <Line key={p.id} label={p.name} sub={[p.name === typeLabel(p.type) ? null : typeLabel(p.type), !view ? p.owner : null, 'Employer'].filter(Boolean).join(' · ')} value={money(p.cover)} />
          ))}
        </View>
      ) : null}
      {paidFor.length ? (
        <View>
          <Heading>Premiums</Heading>
          {paidFor.map((p) => (
            <View key={p.id}>
            <Line
              label={p.name}
              sub={[
                p.name === typeLabel(p.type) ? null : typeLabel(p.type),
                !view ? p.owner : null,
                p.next ? `Due ${date(p.next)}` : 'Premiums finished',
                p.left ? `${p.left} left (${money(p.leftAmount)}), last ${date(p.until)}` : null,
              ].filter(Boolean).join(' · ')}
              value={money(p.premium)}
              valueSub={p.days == null ? null : p.days < 0 ? 'Overdue' : p.days === 0 ? 'Today' : `In ${p.days} day${p.days === 1 ? '' : 's'}`}
              valueTone={p.days != null && p.days <= PREMIUM_NOTICE_DAYS ? 'text-stamp-red' : undefined}
            />
              {(p.days != null && p.days <= PREMIUM_NOTICE_DAYS) || p.paid ? (
                <View className="flex-row flex-wrap gap-2 mt-2">
                  {p.days != null && p.days <= PREMIUM_NOTICE_DAYS ? <PortfolioPaidButton items={doc.items} id={p.id} date={p.next} /> : null}
                  {p.paid ? <PortfolioPaidButton items={doc.items} id={p.id} date={p.paid} undo /> : null}
                </View>
              ) : null}
            </View>
          ))}
          <Line strong label="Premiums a Year" value={money(s.yearly)} />
          <Note>Mark as Paid appears {PREMIUM_NOTICE_DAYS} days before a premium is due. Until you tap it, the premium stays listed and shows as overdue after its date.</Note>
        </View>
      ) : null}
      <Pressable onPress={onEdit} accessibilityRole="button" className="self-start mt-3 min-h-10 px-3.5 rounded-lg border border-ink/15 bg-paper items-center justify-center">
        <Text className="font-body-semibold text-xs text-ink">{s.policies.length ? 'Update Policies' : 'Add a Policy'}</Text>
      </Pressable>
    </FoldCard>
  );
}
