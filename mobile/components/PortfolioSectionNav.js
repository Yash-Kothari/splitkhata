import { View, Pressable, Text } from 'react-native';

const DOT = {
  red: 'bg-stamp-red',
  amber: 'bg-mustard',
  green: 'bg-ledger-green',
};

// The Portfolio tab's own sections, in the same segmented style as the app's tab bar (TopNavBar), so the page is five short
// screens instead of one long scroll.
export default function PortfolioSectionNav({ sections, active, onChange, badges = null }) {
  return (
    <View className="flex-row gap-1.5 p-1.5 rounded-xl bg-paper border border-ink/10 mb-4">
      {sections.map((s) => {
        const on = s.key === active;
        const badge = !on ? badges?.[s.key] : null;
        return (
          <Pressable
            key={s.key}
            onPress={() => onChange(s.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            className={`flex-1 min-h-10 px-1 rounded-lg items-center justify-center ${on ? 'bg-ledger-green' : ''}`}
          >
            <View className="flex-row items-center justify-center gap-1">
              <Text className={`font-body-semibold text-2xs sm:text-sm ${on ? 'text-white' : 'text-muted-text'}`} numberOfLines={1}>{s.label}</Text>
              {badge && DOT[badge] ? <View className={`w-1.5 h-1.5 rounded-full ${DOT[badge]}`} /> : null}
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
