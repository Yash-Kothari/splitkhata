import { useRouter, usePathname } from 'expo-router';
import { View, Pressable, Text, useWindowDimensions } from 'react-native';
import { FEATURES, SHARED_APP_URL } from '../lib/edition';
import { isInstalledApp } from '../lib/homeScreen';
import { useGroup } from '../lib/GroupContext';
import { useAuth } from '../lib/AuthContext';
import { useAttentionCount } from '../lib/attentionStore';
import { useCardsDueCount } from '../lib/cardsDueStore';

const TABS = [
  FEATURES.groups && { href: '/personal', label: '👤 Personal' },
  FEATURES.groups && { href: '/groups', label: '👥 Groups' },
  FEATURES.payments && { href: '/payments', label: '💰 Payments' },
  FEATURES.household && { href: '/household', label: '🏠 Household' },
  FEATURES.travel && { href: '/travel', label: '✈️ Travel' },
  FEATURES.cards && { href: '/cards', label: '💳 Cards' },
  FEATURES.portfolio && { href: '/portfolio', label: '📈 Portfolio' },
  FEATURES.portfolio && !isInstalledApp(window) && { href: SHARED_APP_URL, label: '👥 Shared', external: true },
].filter(Boolean);
const ADMIN_TAB = { href: '/admin', label: '🛡️ Admin' };

// The bottom tab bar is a phone idiom - above 768px, a top segmented
// control (matching the original website's own nav, before it was replaced
// by this app) reads better and doesn't spend the taller viewport on a bar
// glued to the bottom edge. _layout.js hides the real bottom tab bar above
// the same 768px width, so exactly one nav is ever visible.
export default function TopNavBar() {
  const { width } = useWindowDimensions();
  const router = useRouter();
  const pathname = usePathname();
  const { isAdmin } = useGroup();
  const { viewAs } = useAuth();
  const attention = useAttentionCount();
  const cardsDue = useCardsDueCount();
  // Not while viewing as someone: they would not see it.
  const tabs = isAdmin && !viewAs ? [...TABS, ADMIN_TAB] : TABS;

  // One screen would need no navigation.
  if (width < 768 || tabs.length < 2) return null;

  return (
    // No outer max-width/centering here - the root layout (app/_layout.js)
    // already caps and centers everything at md:max-w-5xl, same as
    // AppHeader and every screen's own content.
    <View className="px-3 sm:px-4 pb-3">
      <View className="flex-row gap-1.5 p-1.5 rounded-xl bg-paper border border-ink/10">
        {tabs.map((t) => {
          const active = pathname === t.href;
          return (
            <Pressable
              key={t.href}
              onPress={() => (t.external ? window.open(t.href, '_blank', 'noopener') : router.push(t.href))}
              className={`flex-1 min-h-11 rounded-lg items-center justify-center ${active ? 'bg-ledger-green' : ''}`}
            >
              <Text className={`font-body-semibold text-sm ${active ? 'text-white' : 'text-muted-text'}`}>
                {t.label}
                {t.href === '/portfolio' && attention ? ` (${attention})` : ''}
                {t.href === '/cards' && cardsDue ? ` (${cardsDue})` : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
