import { View, Text, Pressable } from 'react-native';
import PortfolioPaidButton from './PortfolioPaidButton';
import Card from './Card';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import useAttention from '../lib/useAttention';

const STYLE = {
  old: 'border-stamp-red/30 bg-stamp-red/10',
  stale: 'border-mustard/40 bg-mustard/10',
  info: 'border-ink/10 bg-paper',
};

// Overview's list of what deserves a look. Each line opens the section that explains it, or the setting that fixes it.
export default function PortfolioAttention({ p, today, onSection, onSettings }) {
  const { money } = usePortfolioPrivacy();
  const items = useAttention(p, today, money);

  return (
    <Card className="p-4 mb-4">
      <Text className="font-display text-lg text-ink mb-2">Needs Attention</Text>
      {items.length === 0 ? <Text className="font-body text-sm text-muted-text">Nothing needs a look right now.</Text> : null}
      {items.map((i) => (
        // The button sits beside the line, not inside it: a button cannot hold another on the web.
        <View key={i.key} className={`rounded-xl border mb-2 ${STYLE[i.level]}`}>
          <Pressable onPress={() => (i.settings ? onSettings(i.settings) : onSection(i.section))} accessibilityRole="button" className="flex-row items-center gap-2 px-3.5 py-2.5">
            <Text className="font-body text-sm text-ink flex-1">{i.text}</Text>
            <Text className="font-body-semibold text-sm text-ledger-green">→</Text>
          </Pressable>
          {i.paid ? (
            <View className="px-3.5 pb-2.5">
              <PortfolioPaidButton items={p.insuranceDoc?.items || []} id={i.paid.id} date={i.paid.date} />
            </View>
          ) : null}
        </View>
      ))}
    </Card>
  );
}
