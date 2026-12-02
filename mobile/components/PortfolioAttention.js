import { useEffect } from 'react';
import { Text, Pressable } from 'react-native';
import Card from './Card';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import useAttention from '../lib/useAttention';
import { setAttentionCount } from '../lib/attentionStore';

const STYLE = {
  old: 'border-stamp-red/30 bg-stamp-red/10',
  stale: 'border-mustard/40 bg-mustard/10',
  info: 'border-ink/10 bg-paper',
};

// Overview's list of what deserves a look. Each line opens the section that explains it, or the setting that fixes it.
export default function PortfolioAttention({ p, today, onSection, onSettings }) {
  const { money } = usePortfolioPrivacy();
  const items = useAttention(p, today, money);
  // The tab's count follows what is listed here.
  useEffect(() => setAttentionCount(items.length), [items.length]);

  return (
    <Card className="p-4 mb-4">
      <Text className="font-display text-lg text-ink mb-2">Needs Attention</Text>
      {items.length === 0 ? <Text className="font-body text-sm text-muted-text">Nothing needs a look right now.</Text> : null}
      {items.map((i) => (
        <Pressable
          key={i.key}
          onPress={() => (i.settings ? onSettings(i.settings) : onSection(i.section))}
          accessibilityRole="button"
          className={`flex-row items-center gap-2 rounded-xl border px-3.5 py-2.5 mb-2 ${STYLE[i.level]}`}
        >
          <Text className="font-body text-sm text-ink flex-1">{i.text}</Text>
          <Text className="font-body-semibold text-sm text-ledger-green">→</Text>
        </Pressable>
      ))}
    </Card>
  );
}
