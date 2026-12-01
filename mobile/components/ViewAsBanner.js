import { View, Text, Pressable } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../lib/AuthContext';
import { useGroup } from '../lib/GroupContext';

// Shown above everything while the owner is looking at the app as someone else (see AuthContext.startViewAs).
export default function ViewAsBanner() {
  const { viewAs, stopViewAs } = useAuth();
  const { selectGroup } = useGroup();
  const router = useRouter();
  if (!viewAs) return null;
  return (
    <View className="px-4 py-2 bg-stamp-red/15 border-b border-stamp-red/40 flex-row items-center justify-between" style={{ gap: 12 }}>
      <Text className="font-body-semibold text-xs text-ink flex-1" numberOfLines={2}>
        Viewing as {viewAs.name} ({viewAs.email}) · read only
      </Text>
      <Pressable
        onPress={() => {
          stopViewAs();
          selectGroup(null);
          router.replace('/admin');
        }}
        hitSlop={8}
        className="min-h-9 px-3 rounded-lg bg-ink items-center justify-center"
      >
        <Text className="font-body-semibold text-xs text-paper">Exit</Text>
      </Pressable>
    </View>
  );
}
