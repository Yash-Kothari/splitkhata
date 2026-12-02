import { useEffect, useState } from 'react';
import { View, Text, TextInput, Pressable } from 'react-native';
import { useAuth } from '../lib/AuthContext';
import { subscribeToMyDevices, nameDevice, removeDevice } from '../lib/firebase';
import { getDeviceId } from '../lib/deviceInfo';
import { describeDevice, deviceFlags } from '../lib/utils';
import { APP_VERSION } from '../lib/version';
import { notify, confirmAsync } from '../lib/dialogs';
import { reportError } from '../lib/errorReporting';
import Card from './Card';

const input = 'font-body text-sm text-ink border border-ink/15 rounded-xl px-3 py-2.5 bg-paper h-11';

export const formatWhen = (ms) =>
  ms ? new Date(ms).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'just now';

// One browser's details, as the person and the owner both see them.
export function DeviceDetails({ device, nowMs, onSignOut }) {
  const flags = deviceFlags(device, APP_VERSION, nowMs);
  return (
    <>
      <Text className="font-body text-xs text-ink">{describeDevice(device)} · {device.kind}</Text>
      <Text className="font-body text-2xs text-muted-text">
        Splitkhata v{device.appVersion} · {device.origin} · last open {formatWhen(device.lastSeenMs)} · first signed in {formatWhen(device.firstSeenMs)}
      </Text>
      {flags.length ? <Text className="font-body-semibold text-2xs text-stamp-red mt-0.5">{flags.join(' · ')}</Text> : null}
      {device.signOutRequestedMs ? <Text className="font-body-semibold text-2xs text-muted-text mt-0.5">Sign-out asked {formatWhen(device.signOutRequestedMs)}; it happens when that browser is open</Text> : null}
      {onSignOut ? (
        <Pressable onPress={() => onSignOut(device)} className="self-start min-h-8 mt-1.5 justify-center rounded-lg border border-stamp-red/40 px-3 py-1.5">
          <Text className="font-body-semibold text-xs text-stamp-red">{device.signOutRequestedMs ? 'Ask again' : 'Sign out this device'}</Text>
        </Pressable>
      ) : null}
    </>
  );
}

// Shared edition: the browsers you are signed in from, with their app version. Name one, or remove one you no longer use.
export default function MyDevices() {
  const { user, viewAs } = useAuth();
  const email = String(user?.email || '').toLowerCase();
  const [devices, setDevices] = useState(null);
  const [editing, setEditing] = useState(null); // { id, deviceId, label }
  const [now] = useState(() => Date.now());
  const thisId = getDeviceId();

  useEffect(() => (email ? subscribeToMyDevices(email, setDevices, (err) => reportError(err, 'Could not load your devices')) : undefined), [email]);

  async function saveName() {
    try {
      await nameDevice(email, editing.deviceId, editing.label);
      setEditing(null);
    } catch (err) {
      notify('Could Not Rename', err?.message || 'Something went wrong.');
    }
  }

  async function remove(d) {
    const ok = await confirmAsync({
      title: 'Remove this device from the list?',
      message: `${describeDevice(d)}${d.label ? ` (${d.label})` : ''}. This only takes it off the list; it comes back the next time that browser opens Splitkhata signed in. To sign a device out, use that browser.`,
      confirmLabel: 'Remove',
    });
    if (!ok) return;
    try {
      await removeDevice(email, d.deviceId);
    } catch (err) {
      notify('Could Not Remove', err?.message || 'Something went wrong.');
    }
  }

  return (
    <Card className="px-4 py-4">
      <Text className="font-display text-lg text-ink mb-1">Your Devices</Text>
      <Text className="font-body text-xs text-muted-text mb-3">
        The browsers signed in to your account, and the Splitkhata version each one is on. A browser shows up here once it has opened the app.
      </Text>
      {devices === null ? <Text className="font-body text-sm text-muted-text">Loading...</Text> : null}
      {(devices || []).map((d) => (
        <View key={d.id} className="rounded-xl border border-ink/10 bg-paper px-3.5 py-3 mb-2">
          <View className="flex-row items-center justify-between" style={{ gap: 8 }}>
            <Text className="font-body-semibold text-sm text-ink flex-1" numberOfLines={1}>
              {d.label || describeDevice(d)}
              {d.deviceId === thisId ? <Text className="font-body text-xs text-ledger-green"> · This device</Text> : null}
            </Text>
            {viewAs ? null : (
              <View className="flex-row" style={{ gap: 10 }}>
                <Pressable onPress={() => setEditing(editing?.id === d.id ? null : { id: d.id, deviceId: d.deviceId, label: d.label || '' })} hitSlop={6}>
                  <Text className="font-body-semibold text-xs text-ledger-green">Name</Text>
                </Pressable>
                {d.deviceId === thisId ? null : (
                  <Pressable onPress={() => remove(d)} hitSlop={6}>
                    <Text className="font-body-semibold text-xs text-stamp-red">Remove</Text>
                  </Pressable>
                )}
              </View>
            )}
          </View>
          <DeviceDetails device={d} nowMs={now} />
          {editing?.id === d.id ? (
            <View className="flex-row mt-2" style={{ gap: 8 }}>
              <TextInput value={editing.label} onChangeText={(v) => setEditing({ ...editing, label: v })} placeholder="e.g. Work laptop" maxLength={40} className={`${input} flex-1`} />
              <Pressable onPress={saveName} className="h-11 px-4 rounded-xl bg-ledger-green items-center justify-center">
                <Text className="font-body-semibold text-white text-sm">Save</Text>
              </Pressable>
            </View>
          ) : null}
        </View>
      ))}
    </Card>
  );
}
