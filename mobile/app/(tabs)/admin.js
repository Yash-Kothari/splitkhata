import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, Pressable, ScrollView } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import { FEATURES } from '../../lib/edition';
import { useGroup } from '../../lib/GroupContext';
import { useAuth } from '../../lib/AuthContext';
import { usePersonalBalances } from '../../lib/usePersonalBalances';
import { subscribeToAllGroups, subscribeToAllDevices, requestDeviceSignOut, removeExpiredDevices, subscribeToOwnName, subscribeToGroupExpenses, subscribeToGroupMembers } from '../../lib/firebase';
import { listPeople, describeEntrySplit, groupDisplayName, pairDisplayName, activeMemberKeys, computeSettlements, formatCurrency, formatDayMonth, deviceFlags } from '../../lib/utils';
import { APP_VERSION } from '../../lib/version';
import { reportError } from '../../lib/errorReporting';
import { confirmAsync, notify } from '../../lib/dialogs';
import { PeopleProvider, usePeople } from '../../lib/PeopleContext';
import AppHeader from '../../components/AppHeader';
import Card from '../../components/Card';
import { DeviceDetails } from '../../components/MyDevices';

// The shared app's owner looking at other people's data. Read only, here and in firestore.shared.rules, except on device
// records: asking a browser to sign out, and clearing records nobody has opened for 7 days.

const caption = 'font-body-semibold text-2xs uppercase tracking-wider text-muted-text';
const empty = 'font-body text-sm text-muted-text';

function Row({ title, detail, onPress, children }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} className="flex-row items-center rounded-xl border border-ink/10 bg-paper px-3.5 py-3 mb-2" style={{ gap: 12 }}>
      <View className="flex-1 min-w-0">
        <Text className="font-body-semibold text-sm text-ink" numberOfLines={1}>{title}</Text>
        {detail ? <Text className="font-body text-2xs text-muted-text">{detail}</Text> : null}
      </View>
      {children || (onPress ? <Text className="font-body-semibold text-ledger-green">›</Text> : null)}
    </Pressable>
  );
}

function Amount({ net, positive, negative }) {
  if (!net) return <Text className="font-body text-xs text-muted-text">settled up</Text>;
  return (
    <View className="items-end">
      <Text className="font-body text-2xs text-muted-text">{net > 0 ? positive : negative}</Text>
      <Text className={`font-mono-bold text-sm ${net > 0 ? 'text-ledger-green' : 'text-stamp-red'}`}>{formatCurrency(Math.abs(net))}</Text>
    </View>
  );
}

function Back({ label, onPress }) {
  return (
    <Pressable onPress={onPress} hitSlop={8} className="self-start">
      <Text className="font-body-semibold text-xs text-ledger-green">← {label}</Text>
    </Pressable>
  );
}

const countOf = (n, one, many) => `${n} ${n === 1 ? one : many}`;

// One group's part of a balance, from the viewed person's side.
const inGroup = (g) => {
  const where = g.kind === 'direct' ? 'Directly' : g.groupName;
  return g.net ? `${where}: ${g.net > 0 ? 'owes them' : 'they owe'} ${formatCurrency(Math.abs(g.net))}` : `${where}: settled`;
};

// The member records of every group, so people can be shown by name.
function useAllMembers(groups) {
  const [members, setMembers] = useState({});
  const key = (groups || []).map((g) => g.id).sort().join('|');
  useEffect(() => {
    if (!key) return undefined;
    const unsubs = key.split('|').map((id) =>
      subscribeToGroupMembers(
        id,
        (docs) => setMembers((prev) => ({ ...prev, [id]: docs })),
        (err) => reportError(err, 'Could not load a group\'s people'),
      ),
    );
    return () => unsubs.forEach((u) => u());
  }, [key]);
  return members;
}

// Account names (profiles) for these Gmails, so someone who is in no group yet still shows by name.
function useProfileNames(emails) {
  const [names, setNames] = useState({});
  const key = [...new Set(emails)].sort().join('|');
  useEffect(() => {
    if (!key) return undefined;
    const unsubs = key.split('|').map((email) => subscribeToOwnName(email, (name) => setNames((prev) => ({ ...prev, [email]: name }))));
    return () => unsubs.forEach((u) => u());
  }, [key]);
  return names;
}

// What this person's own Personal tab and group list show.
function PersonView({ person, groups, devices, nowMs, onBack, onOpenGroup, onSignOutDevice }) {
  const theirs = useMemo(() => groups.filter((g) => (g.memberEmails || []).includes(person.email)), [groups, person.email]);
  const { loading, people, owedToMe, iOwe, net, groupData } = usePersonalBalances(theirs, person.email);
  const { startViewAs } = useAuth();
  const router = useRouter();
  return (
    <>
      <Back label="Everyone" onPress={onBack} />
      <Pressable
        onPress={() => {
          startViewAs({ email: person.email, name: person.name });
          router.replace('/personal');
        }}
        className="min-h-11 rounded-xl bg-ledger-green items-center justify-center px-4"
      >
        <Text className="font-body-semibold text-sm text-white">Open Their App (Read Only)</Text>
      </Pressable>
      <Card className="px-4 py-4">
        <Text className={`${caption} mb-1`}>Viewing as {person.name}</Text>
        <Text className="font-body text-xs text-muted-text mb-2">{person.email}</Text>
        {loading ? (
          <Text className={empty}>Loading...</Text>
        ) : (
          <>
            <Text className={`font-display text-2xl ${net > 0 ? 'text-ledger-green' : net < 0 ? 'text-stamp-red' : 'text-ink'}`}>
              {net > 0 ? `Is owed ${formatCurrency(net)}` : net < 0 ? `Owes ${formatCurrency(-net)}` : 'All settled up'}
            </Text>
            <Text className="font-body text-xs text-muted-text mt-1">
              Owed to them {formatCurrency(owedToMe)} · they owe {formatCurrency(iOwe)}
            </Text>
          </>
        )}
      </Card>

      <Card className="px-4 py-4">
        <Text className="font-display text-lg text-ink mb-2">Balances</Text>
        {loading ? <Text className={empty}>Loading...</Text> : people.length === 0 ? <Text className={empty}>Nothing yet.</Text> : null}
        {loading
          ? null
          : people.map((p) => (
              <Row
                key={p.email}
                title={p.name}
                detail={p.perGroup.map(inGroup).join(' · ')}
              >
                <Amount net={p.net} positive="owes them" negative="they owe" />
              </Row>
            ))}
      </Card>

      <Card className="px-4 py-4">
        <Text className="font-display text-lg text-ink mb-2">Their Devices{devices ? ` (${devices.filter((d) => d.email === person.email).length})` : ''}</Text>
        {devices && !devices.some((d) => d.email === person.email) ? <Text className={empty}>None recorded yet. A browser is listed once it has opened a version that records devices.</Text> : null}
        {(devices || []).filter((d) => d.email === person.email).map((d) => (
          <View key={d.id} className="rounded-xl border border-ink/10 bg-paper px-3.5 py-3 mb-2">
            {d.label ? <Text className="font-body-semibold text-sm text-ink">{d.label}</Text> : null}
            <DeviceDetails device={d} nowMs={nowMs} onSignOut={onSignOutDevice} />
          </View>
        ))}
      </Card>

      <Card className="px-4 py-4">
        <Text className="font-display text-lg text-ink mb-2">Their Groups</Text>
        {theirs.map((g) => (
          <Row
            key={g.id}
            title={groupDisplayName(g, person.email, groupData[g.id]?.memberDocs)}
            detail={g.kind === 'direct' ? 'One-to-one tab' : countOf(g.memberEmails.length, 'person', 'people')}
            onPress={() => onOpenGroup(g.id)}
          />
        ))}
      </Card>
    </>
  );
}

// Entries name people by their Gmail; PeopleProvider turns that into the name to show.
function GroupView({ group, memberDocs, backLabel, onBack }) {
  const activeKeys = useMemo(() => activeMemberKeys(memberDocs, group.memberEmails), [memberDocs, group.memberEmails]);
  return (
    <PeopleProvider memberDocs={memberDocs} activeKeys={activeKeys}>
      <GroupBody group={group} memberDocs={memberDocs} backLabel={backLabel} onBack={onBack} />
    </PeopleProvider>
  );
}

function GroupBody({ group, memberDocs, backLabel, onBack }) {
  const { label } = usePeople();
  const [entries, setEntries] = useState(null);
  useEffect(
    () => subscribeToGroupExpenses(group.id, setEntries, (err) => reportError(err, 'Could not load this group\'s expenses')),
    [group.id],
  );
  const keys = (memberDocs || []).filter((m) => m.name && m.email).map((m) => String(m.email).toLowerCase());
  // The same lines the group's own screen lists.
  const lines = entries && keys.length ? computeSettlements(entries, 'household', keys, 'amount', { keepOrder: true }) : [];

  return (
    <>
      <Back label={backLabel} onPress={onBack} />
      <Card className="px-4 py-4">
        <Text className="font-display text-xl text-ink mb-1">{pairDisplayName(group, memberDocs)}</Text>
        {(memberDocs || []).map((m) => (
          <Text key={m.email || m.name} className="font-body text-xs text-muted-text">
            {m.name} · {m.email}
            {group.memberEmails.includes(String(m.email || '').toLowerCase()) ? '' : ' (no longer in the group)'}
          </Text>
        ))}
      </Card>

      <Card className="px-4 py-4">
        <Text className="font-display text-lg text-ink mb-2">Who Owes Whom</Text>
        {entries === null ? <Text className={empty}>Loading...</Text> : lines.length === 0 ? <Text className={empty}>All settled up.</Text> : null}
        {lines.map((l) => (
          <Text key={`${l.debtor}|${l.creditor}`} className="font-body text-sm text-ink mb-1">
            {label(l.debtor)} owes {label(l.creditor)} <Text className="font-mono-bold">{formatCurrency(l.amount)}</Text>
          </Text>
        ))}
      </Card>

      <Card className="px-4 py-4">
        <Text className="font-display text-lg text-ink mb-2">Entries{entries ? ` (${entries.length})` : ''}</Text>
        {entries && entries.length === 0 ? <Text className={empty}>No entries.</Text> : null}
        {(entries || []).map((e) => (
          <Row
            key={e.id}
            title={e.note ? `${e.category} · ${e.note}` : e.category}
            detail={`${formatDayMonth(e.date)} · ${describeEntrySplit(e, label)}`}
          >
            <Text className="font-mono-bold text-sm text-ink">{formatCurrency(e.amount)}</Text>
          </Row>
        ))}
      </Card>
    </>
  );
}

function AdminScreen() {
  const [groups, setGroups] = useState(null);
  const [personEmail, setPersonEmail] = useState(null);
  const [groupId, setGroupId] = useState(null);
  const [devices, setDevices] = useState(null);
  const [onlyOld, setOnlyOld] = useState(false);
  const [now] = useState(() => Date.now());
  useEffect(() => subscribeToAllGroups(setGroups, (err) => reportError(err, 'Could not load every group')), []);
  useEffect(() => subscribeToAllDevices(setDevices, (err) => reportError(err, 'Could not load the devices')), []);

  // Records nobody has opened for 7 days are cleared as you look. Each is tried once; the rules refuse one that has just
  // been refreshed. (There is no server to do this on a schedule, so it happens when this tab opens.)
  const triedExpiry = useRef(new Set());
  useEffect(() => {
    if (!devices) return;
    const fresh = devices.filter((d) => !triedExpiry.current.has(d.id));
    fresh.forEach((d) => triedExpiry.current.add(d.id));
    if (fresh.length) removeExpiredDevices(fresh, Date.now()).catch((err) => reportError(err, 'Could not clear old devices'));
  }, [devices]);

  // Devices worth a look: running an older version than this build, or not opened for a few days.
  const flaggedDevices = (devices || []).filter((d) => deviceFlags(d, APP_VERSION, now).length);
  const oldVersionCount = flaggedDevices.filter((d) => deviceFlags(d, APP_VERSION, now).some((f) => f.startsWith('older'))).length;
  const unusedCount = flaggedDevices.filter((d) => deviceFlags(d, APP_VERSION, now).some((f) => f.startsWith('not open'))).length;

  async function signOutDevice(d) {
    const ok = await confirmAsync({
      title: 'Sign this device out?',
      message: `${d.email} on ${d.os || 'a device'}. It signs out while that browser is open and online, or the next time it opens. The person can sign in again straight away.`,
      confirmLabel: 'Sign out',
    });
    if (!ok) return;
    try {
      await requestDeviceSignOut(d.id);
    } catch (err) {
      notify('Could Not Ask', err?.message || 'Something went wrong.');
    }
  }
  const members = useAllMembers(groups);
  const people = useMemo(() => listPeople(groups, members), [groups, members]);
  const deviceNames = useProfileNames((devices || []).map((d) => d.email));
  const person = people.find((p) => p.email === personEmail) || null;
  const group = (groups || []).find((g) => g.id === groupId) || null;

  let body;
  if (groups === null) {
    body = <Text className={empty}>Loading...</Text>;
  } else if (group) {
    body = <GroupView key={group.id} group={group} memberDocs={members[group.id]} backLabel={person ? person.name : 'Everyone'} onBack={() => setGroupId(null)} />;
  } else if (person) {
    body = <PersonView key={person.email} person={person} groups={groups} devices={devices} nowMs={now} onBack={() => setPersonEmail(null)} onOpenGroup={setGroupId} onSignOutDevice={signOutDevice} />;
  } else {
    body = (
      <>
        <Card className="px-4 py-4">
          <Text className="font-display text-lg text-ink mb-1">People ({people.length})</Text>
          <Text className="font-body text-xs text-muted-text mb-3">Tap someone to see their balances, or open the whole app as they see it. Nothing can be changed.</Text>
          {people.map((p) => (
            <Row key={p.email} title={p.name} detail={`${p.email} · ${countOf(p.groupCount, 'group or tab', 'groups and tabs')}`} onPress={() => setPersonEmail(p.email)} />
          ))}
        </Card>
        <Card className="px-4 py-4">
          <View className="flex-row items-center justify-between mb-1">
            <Text className="font-display text-lg text-ink">All Devices{devices ? ` (${devices.length})` : ''}</Text>
            <Pressable onPress={() => setOnlyOld((v) => !v)} hitSlop={6}>
              <Text className="font-body-semibold text-xs text-ledger-green">{onlyOld ? 'Show all' : `Only ones needing attention (${flaggedDevices.length})`}</Text>
            </Pressable>
          </View>
          <Text className="font-body text-xs text-muted-text mb-3">
            Every browser signed in to the app, newest first, against the current version (v{APP_VERSION}). Red: an older version, or not open for 3 days. A device not opened for 7 days is removed from this list automatically.
          </Text>
          {flaggedDevices.length ? (
            <Text className="font-body-semibold text-xs text-stamp-red mb-3">
              {[oldVersionCount ? `${oldVersionCount} on an older version` : null, unusedCount ? `${unusedCount} not open for 3+ days` : null].filter(Boolean).join(' · ')}. The reason is in red on each one.
            </Text>
          ) : devices && devices.length ? (
            <Text className="font-body text-xs text-muted-text mb-3">Nothing needs attention.</Text>
          ) : null}
          {devices === null ? <Text className={empty}>Loading...</Text> : null}
          {devices && !devices.length ? <Text className={empty}>None recorded yet.</Text> : null}
          {onlyOld && devices && devices.length && !flaggedDevices.length ? <Text className={empty}>No device is flagged.</Text> : null}
          {(devices || [])
            .filter((d) => !onlyOld || deviceFlags(d, APP_VERSION, now).length)
            .map((d) => (
              <View key={d.id} className="rounded-xl border border-ink/10 bg-paper px-3.5 py-3 mb-2">
                <Text className="font-body-semibold text-sm text-ink" numberOfLines={1}>
                  {deviceNames[d.email] || people.find((p) => p.email === d.email)?.name || d.email}
                </Text>
                <Text className="font-body text-2xs text-muted-text">{d.email}</Text>
                {d.label ? <Text className="font-body text-xs text-ink">{d.label}</Text> : null}
                <DeviceDetails device={d} nowMs={now} onSignOut={signOutDevice} />
              </View>
            ))}
        </Card>
        <Card className="px-4 py-4">
          <Text className="font-display text-lg text-ink mb-2">All Groups ({groups.length})</Text>
          {groups.map((g) => (
            <Row key={g.id} title={pairDisplayName(g, members[g.id])} detail={g.kind === 'direct' ? 'One-to-one tab' : countOf(g.memberEmails.length, 'person', 'people')} onPress={() => setGroupId(g.id)} />
          ))}
        </Card>
      </>
    );
  }

  return (
    <View className="flex-1 bg-paper">
      <AppHeader badge="🛡️ Admin" />
      <ScrollView contentContainerStyle={{ paddingTop: 16, paddingBottom: 32 }}>
        <View className="px-4" style={{ gap: 12 }}>{body}</View>
      </ScrollView>
    </View>
  );
}

// Shared edition only, and only for an account listed as admin.
export default function Admin() {
  const { isAdmin } = useGroup();
  const { viewAs } = useAuth();
  if (!FEATURES.groups) return <Redirect href="/household" />;
  if (isAdmin === null) return null;
  if (!isAdmin || viewAs) return <Redirect href="/personal" />;
  return <AdminScreen />;
}
