import { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable } from 'react-native';
import { useAuth } from '../lib/AuthContext';
import { subscribeToOwnName, setOwnName } from '../lib/firebase';
import { googleFirstName } from '../lib/utils';
import { notify } from '../lib/dialogs';
import Card from './Card';

const input = 'font-body text-sm text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper h-11';

// Shared edition: your name, which belongs to your account: it is what everyone sees you as, in every group and
// one-to-one tab, and changing it here changes it everywhere (profiles/{your Gmail}).
export default function MyName() {
  const { user, viewAs } = useAuth();
  const [name, setName] = useState(null); // the saved name; null until known
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const email = String(user?.email || '').toLowerCase();

  useEffect(() => (email ? subscribeToOwnName(email, setName) : undefined), [email]);

  async function save() {
    setSaving(true);
    try {
      await setOwnName(email, draft);
      setEditing(false);
    } catch (err) {
      notify('Could Not Rename', err?.message || 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  }

  const shown = name || googleFirstName(user);
  return (
    <Card className="px-4 py-4">
      <Text className="font-display text-lg text-ink mb-1">Your Name</Text>
      <Text className="font-body text-xs text-muted-text mb-3">
        This is how everyone you share expenses with sees you, in every group and one-to-one tab. It starts as your Google first name.
      </Text>
      {editing ? (
        <View className="flex-row gap-2">
          <TextInput value={draft} onChangeText={setDraft} placeholder="Your name" maxLength={40} className={`${input} flex-1`} />
          <Pressable onPress={save} disabled={saving || !draft.trim()} className="h-11 px-5 rounded-xl bg-ledger-green items-center justify-center disabled:opacity-50">
            <Text className="font-body-semibold text-white text-sm">{saving ? 'Saving...' : 'Save'}</Text>
          </Pressable>
          <Pressable onPress={() => setEditing(false)} className="h-11 px-4 rounded-xl border border-ink/15 items-center justify-center">
            <Text className="font-body-semibold text-xs text-muted-text">Cancel</Text>
          </Pressable>
        </View>
      ) : (
        <View className="flex-row items-center justify-between">
          <Text className="font-body-semibold text-base text-ink flex-1" numberOfLines={1}>{shown}</Text>
          {viewAs ? null : (
            <Pressable
              onPress={() => {
                setDraft(shown);
                setEditing(true);
              }}
              hitSlop={6}
              className="px-3.5 py-2 rounded-lg border border-ink/15"
            >
              <Text className="font-body-semibold text-xs text-ink">Change</Text>
            </Pressable>
          )}
        </View>
      )}
    </Card>
  );
}
