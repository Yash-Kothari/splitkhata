import { useEffect, useState } from 'react';
import { View, Text, Pressable, Modal } from 'react-native';
import { registerConfirmHost } from '../lib/dialogs';
import { shadowStyle } from '../lib/shadow';

// Draws the app's confirmation questions (confirmAsync in lib/dialogs.js). One host, mounted once at the root; questions
// asked while one is open wait their turn.
export default function ConfirmHost() {
  const [queue, setQueue] = useState([]);
  const current = queue[0] || null;

  useEffect(
    () =>
      registerConfirmHost(
        (question) =>
          new Promise((resolve) => {
            setQueue((q) => [...q, { ...question, resolve }]);
          }),
      ),
    [],
  );

  function answer(ok) {
    if (!current) return;
    current.resolve(ok);
    setQueue((q) => q.slice(1));
  }

  if (!current) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={() => answer(false)}>
      <Pressable className="flex-1 bg-black/50 items-center justify-center px-5" onPress={() => answer(false)}>
        <Pressable
          onPress={(e) => e.stopPropagation()}
          accessibilityRole="alert"
          className="w-full rounded-2xl bg-paper-card border border-ink/15 px-5 py-5"
          style={{ maxWidth: 380, ...shadowStyle({ color: '#000000', x: 0, y: 12, blur: 24, opacity: 0.25 }) }}
        >
          <Text className="font-display text-lg text-ink">{current.title}</Text>
          {current.message ? <Text className="font-body text-sm text-muted-text mt-2">{current.message}</Text> : null}
          <View className="flex-row mt-5" style={{ gap: 10 }}>
            <Pressable onPress={() => answer(false)} className="flex-1 min-h-11 rounded-xl border border-ink/15 items-center justify-center">
              <Text className="font-body-semibold text-sm text-ink">Cancel</Text>
            </Pressable>
            <Pressable
              onPress={() => answer(true)}
              className={`flex-1 min-h-11 rounded-xl items-center justify-center ${current.destructive ? 'bg-stamp-red' : 'bg-ledger-green'}`}
            >
              <Text className="font-body-semibold text-sm text-white">{current.confirmLabel}</Text>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}
