import { View, Text, Pressable } from 'react-native';
import PortfolioPaidButton from './PortfolioPaidButton';
import Card from './Card';

const STYLE = {
  old: 'border-stamp-red/30 bg-stamp-red/10',
  stale: 'border-mustard/40 bg-mustard/10',
};

// Overview's list of what can be acted on now. Each line opens the section that explains it, or the setting that fixes it.
export default function PortfolioAttention({ p, items = [], onSection, onSettings }) {
  if (items.length === 0) {
    return (
      <View className="rounded-xl border border-ledger-green/25 bg-ledger-green/10 px-3.5 py-2.5 mb-4 flex-row items-center gap-2">
        <Text className="font-mono-bold text-xs text-ledger-green">✓</Text>
        <Text className="font-body-medium text-xs text-ledger-green flex-1">All clear · nothing needs a look right now.</Text>
      </View>
    );
  }

  return (
    <Card className="p-4 mb-4">
      <Text className="font-display text-lg text-ink mb-2">Needs Attention</Text>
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
