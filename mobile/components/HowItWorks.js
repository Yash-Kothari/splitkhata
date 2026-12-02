import { View, Text, Pressable } from 'react-native';
import { showTips } from '../lib/tips';
import Card from './Card';

// Shared edition, Settings > Account: opens the "How it works" card again (it may have been switched off).
export default function HowItWorks({ onOpen }) {
  return (
    <Card className="px-4 py-4">
      <Text className="font-display text-lg text-ink">How It Works</Text>
      <Text className="font-body text-xs text-muted-text mt-1 mb-3">A short tour of Personal, Groups and settling up.</Text>
      <View className="flex-row">
        <Pressable
          onPress={() => {
            onOpen?.();
            showTips();
          }}
          className="min-h-11 rounded-xl border border-ink/15 px-4 items-center justify-center"
        >
          <Text className="font-body-semibold text-sm text-ink">Show the tour</Text>
        </Pressable>
      </View>
    </Card>
  );
}
