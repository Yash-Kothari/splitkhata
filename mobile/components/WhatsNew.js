import { View, Text, Pressable, Modal, ScrollView } from 'react-native';
import { shadowStyle } from '../lib/shadow';

// The "What's new" card: the changes someone has not seen yet, newest first. Drawn only; WelcomeTips decides when.
export default function WhatsNew({ notes, onClose }) {
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View className="flex-1 bg-black/50 items-center justify-center px-5">
        <View
          accessibilityRole="alert"
          className="w-full rounded-2xl bg-paper-card border border-ink/15 px-5 py-5"
          style={{ maxWidth: 380, maxHeight: '80%', ...shadowStyle({ color: '#000000', x: 0, y: 12, blur: 24, opacity: 0.25 }) }}
        >
          <Text className="font-display text-xl text-ink">What's new</Text>
          <ScrollView className="mt-3" style={{ flexGrow: 0 }}>
            {notes.map((note) => (
              <View key={note.version} className="mb-3" style={{ gap: 6 }}>
                <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text">Version {note.version}</Text>
                {note.points.map((point) => (
                  <View key={point} className="flex-row" style={{ gap: 8 }}>
                    <Text className="font-body text-sm text-ledger-green">•</Text>
                    <Text className="font-body text-sm text-muted-text flex-1">{point}</Text>
                  </View>
                ))}
              </View>
            ))}
          </ScrollView>
          <Pressable onPress={onClose} className="min-h-11 rounded-xl bg-ledger-green items-center justify-center mt-2">
            <Text className="font-body-semibold text-sm text-white">Got it</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
