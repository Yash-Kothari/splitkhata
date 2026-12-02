import { View, Text, Pressable } from 'react-native';
import { showTips } from '../lib/tips';
import { RELEASE_NOTES, shownNotes, showWhatsNew } from '../lib/whatsNew';
import { APP_VERSION } from '../lib/version';
import Card from './Card';

// Shared edition, Settings > Account: opens the "How it works" tour again (it may have been switched off), and the release
// notes once there are any.
export default function HowItWorks({ onOpen }) {
  const hasNotes = shownNotes(RELEASE_NOTES, APP_VERSION).length > 0;
  const open = (show) => () => {
    onOpen?.();
    show();
  };
  return (
    <Card className="px-4 py-4">
      <Text className="font-display text-lg text-ink">How It Works</Text>
      <Text className="font-body text-xs text-muted-text mt-1 mb-3">A short tour of Personal, Groups and settling up.</Text>
      <View className="flex-row flex-wrap" style={{ gap: 10 }}>
        <Pressable onPress={open(showTips)} className="min-h-11 rounded-xl border border-ink/15 px-4 items-center justify-center">
          <Text className="font-body-semibold text-sm text-ink">Show the tour</Text>
        </Pressable>
        {hasNotes ? (
          <Pressable onPress={open(showWhatsNew)} className="min-h-11 rounded-xl border border-ink/15 px-4 items-center justify-center">
            <Text className="font-body-semibold text-sm text-ink">What's new</Text>
          </Pressable>
        ) : null}
      </View>
    </Card>
  );
}
