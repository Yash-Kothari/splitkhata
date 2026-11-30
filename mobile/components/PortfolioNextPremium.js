import { View, Text } from 'react-native';
import Card from './Card';
import { Line } from './PortfolioRows';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { formatShortDate } from '../lib/portfolio';
import { upcomingPremiums } from '../lib/insurance';

// Overview's reminder of the next insurance premium; the full list is the Insurance card under Plan.
export default function PortfolioNextPremium({ doc, view, today }) {
  const { money } = usePortfolioPrivacy();
  const due = upcomingPremiums({ items: doc?.items || [], owner: view, today });
  if (!due.length) return null;
  return (
    <Card className="p-4 mb-4">
      <Text className="font-display text-lg text-ink">Next Premium Due</Text>
      <View>
        {due.map((p) => (
          <Line
            key={p.id}
            label={p.name}
            sub={[`${formatShortDate(p.next)} ${p.next.slice(0, 4)}`, !view ? p.owner : null].filter(Boolean).join(' · ')}
            value={money(p.premium)}
            valueSub={p.days === 0 ? 'Today' : `In ${p.days} day${p.days === 1 ? '' : 's'}`}
            valueTone={p.days <= 14 ? 'text-stamp-red' : undefined}
          />
        ))}
      </View>
    </Card>
  );
}
