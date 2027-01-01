import { createContext, useContext, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import Card from './Card';
import FoldHeader from './FoldHeader';
import { nameTwins } from '../lib/portfolio';

// Lets a section toggle every FoldCard open or shut at once on mobile.
export const PortfolioFoldContext = createContext(null);

// Whether a card is open, and its toggle. The card's own choice holds until the section opens or shuts them all again.
export function useFold(defaultOpen = false) {
  const signal = useContext(PortfolioFoldContext);
  const [local, setLocal] = useState({ open: defaultOpen, tick: signal?.tick || 0 });
  const open = signal && signal.tick > local.tick ? signal.open : local.open;
  return [open, () => setLocal({ open: !open, tick: signal?.tick || 0 })];
}

// Pieces the Portfolio analysis cards share: the folding card, a label / value line and a caption.
export function FoldCard({ title, subtitle, summary, collapsible = false, defaultOpen = false, children }) {
  const [open, toggle] = useFold(defaultOpen);
  const isOpen = !collapsible || open;
  return (
    <Card className="p-4 mb-4">
      <FoldHeader
        title={title}
        subtitle={subtitle}
        summary={summary}
        collapsible={collapsible}
        open={isOpen}
        onToggle={toggle}
      />
      {isOpen ? <View>{children}</View> : null}
    </Card>
  );
}

export function Line({ label, sub, value, valueSub, tone = 'text-ink', valueTone = 'text-muted-text', strong = false }) {
  return (
    <View className="flex-row items-start justify-between gap-3 py-1.5 border-b border-ink/10">
      <View className="flex-1 min-w-0">
        <Text className={`${strong ? 'font-body-semibold' : 'font-body'} text-sm text-ink`} numberOfLines={2}>{label}</Text>
        {sub ? <Text className="font-body text-2xs text-muted-text">{sub}</Text> : null}
      </View>
      <View className="items-end shrink-0">
        <Text className={`font-mono-bold text-sm ${tone}`}>{value}</Text>
        {valueSub ? <Text className={`font-mono text-2xs ${valueTone}`}>{valueSub}</Text> : null}
      </View>
    </View>
  );
}

export function Note({ children, tone = 'text-muted-text' }) {
  return <Text className={`font-body text-2xs mt-2 ${tone}`}>{children}</Text>;
}

export function Heading({ children }) {
  return <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text mt-3 mb-1">{children}</Text>;
}

// A long list of funds, cut to the first few until asked for. A name held in two places is told apart (see nameTwins).
export function FundLines({ items, first = 6, render }) {
  const [all, setAll] = useState(false);
  const named = nameTwins(items);
  return (
    <View>
      {(all ? named : named.slice(0, first)).map(render)}
      {named.length > first ? (
        <Pressable onPress={() => setAll((v) => !v)} accessibilityRole="button" className="self-start mt-2 min-h-8 px-3 rounded-lg border border-ink/15 bg-paper items-center justify-center">
          <Text className="font-body-semibold text-xs text-ink">{all ? 'Show Fewer' : `Show All ${named.length}`}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export const HISTORY_NEEDED = 'This needs your transaction history. Give Claude a detailed CAS (all years), then paste the file it makes in Settings → Portfolio → Import & Export.';
