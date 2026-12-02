import { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useAuth } from '../lib/AuthContext';
import { useGroup } from '../lib/GroupContext';
import { checkAccountDeletion } from '../lib/firebase';
import { notify, confirmAsync } from '../lib/dialogs';
import Card from './Card';

// Shared edition: deleting your own account. It is checked first (settled up everywhere, and no group you started that others
// are still in), then confirmed, then done by deleteMyAccount (lib/firebase.js).
export default function DeleteAccount() {
  const { realUser, viewAs, deleteAccount } = useAuth();
  const { groups } = useGroup();
  const [busy, setBusy] = useState(false);
  if (viewAs) return null;

  async function handlePress() {
    if (!realUser) return;
    setBusy(true);
    try {
      const plan = await checkAccountDeletion(realUser, groups || []);
      if (plan.blockers.length) {
        notify('Before You Can Delete Your Account', plan.blockers.map((b) => b.text).join('\n\n'));
        return;
      }
      const going = plan.toDelete.length;
      const ok = await confirmAsync({
        title: 'Delete Your Account?',
        message: [
          'This cannot be undone.',
          'Removed: your name, your devices and your place in every group.',
          going ? `Deleted with you: ${going === 1 ? 'a group' : `${going} groups`} nobody else is in.` : null,
          'Stays: expenses you shared stay for the people you shared them with, so their balances still add up, shown under the first part of your Gmail. One-to-one tabs stay on the other person\'s side.',
          'You can sign in again later with the same Google account as a new person.',
        ].filter(Boolean).join('\n\n'),
        confirmLabel: 'Delete My Account',
      });
      if (!ok) return;
      await deleteAccount(groups || []);
    } catch (err) {
      notify('Could Not Delete Your Account', err?.message || 'Something went wrong. Nothing more was removed than is described above; try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="px-4 py-4">
      <Text className="font-display text-lg text-ink mb-1">Delete Your Account</Text>
      <Text className="font-body text-xs text-muted-text mb-3">
        Removes your name, your devices and your place in every group, and signs you out for good. You need to be settled up everywhere first, and any group you started that other people are still in must be deleted or emptied. Expenses you shared stay for the others.
      </Text>
      <View className="flex-row">
        <Pressable onPress={handlePress} disabled={busy} className="min-h-11 px-4 rounded-xl border border-stamp-red/40 items-center justify-center disabled:opacity-50">
          <Text className="font-body-semibold text-sm text-stamp-red">{busy ? 'Checking...' : 'Delete My Account'}</Text>
        </Pressable>
      </View>
    </Card>
  );
}
