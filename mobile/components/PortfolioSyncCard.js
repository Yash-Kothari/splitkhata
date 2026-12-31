import { View, Text, Pressable } from 'react-native';
import { FoldCard } from './PortfolioRows';
import { formatShortDate, previousWeekday, daysBetween, nudgeTarget, DEFAULT_OWNER, otherFundsLabel } from '../lib/portfolio';
import { todayISO } from '../lib/utils';

// How old the data behind the numbers is, in the three places it comes from, and any reminder that something is due.
// On Overview it folds to one line, and anything due is listed by the Needs Attention card instead; on an empty screen it is
// open with its own reminders. Changing anything (new holdings, the SIP plan) is a setting, so the buttons only point there.
const CHIP = {
  fresh: { box: 'bg-ledger-green/15', text: 'text-ledger-green' },
  stale: { box: 'bg-mustard/20', text: 'text-mustard' },
  old: { box: 'bg-stamp-red/15', text: 'text-stamp-red' },
};

function Chip({ level, children }) {
  const c = CHIP[level] || CHIP.old;
  return (
    <View className={`self-start px-1.5 py-0.5 rounded mt-1 ${c.box}`}>
      <Text className={`font-mono text-2xs ${c.text}`}>{children}</Text>
    </View>
  );
}

function Tile({ label, value, children }) {
  return (
    <View className="rounded-xl border border-ink/10 bg-paper px-3.5 py-2.5" style={{ flexGrow: 1, flexBasis: '30%', minWidth: 110 }}>
      <Text className="font-body-semibold text-2xs uppercase tracking-wider text-muted-text" numberOfLines={2}>{label}</Text>
      <Text className="font-mono-bold text-base text-ink">{value}</Text>
      {children}
    </View>
  );
}

// Each person's own date under a tile, when more than one person's holdings are in view.
function ByOwner({ list }) {
  if (!list || list.length < 2) return null;
  return (
    <Text className="font-body text-2xs text-muted-text mt-1">
      {[...list].sort((x, y) => (y.owner === DEFAULT_OWNER) - (x.owner === DEFAULT_OWNER) || x.owner.localeCompare(y.owner)).map((o) => `${o.owner} ${o.date ? formatShortDate(o.date) : 'never'}`).join(' · ')}
    </Text>
  );
}

function syncChip(s) {
  if (s.level === 'never') return <Chip level="old">Not synced yet</Chip>;
  return <Chip level={s.level}>Synced {s.label}</Chip>;
}

const NUDGE_STYLE = {
  old: 'border-stamp-red/30 bg-stamp-red/10',
  stale: 'border-mustard/40 bg-mustard/10',
};
const NUDGE_HINT = {
  kite: 'Ask Claude to “sync the portfolio”, then paste the result in Settings.',
  cas: 'Give Claude the latest CAS, then paste the file it makes in Settings.',
  stocks: 'Give Claude her latest Kite stock holdings, then paste the file it makes in Settings.',
  overlap: 'Ask Claude to refresh the overlap data, then import the new setup file in Settings.',
  limit: 'Change the limit in Settings if it no longer suits you.',
};
const hintFor = (key) => NUDGE_HINT[key] || (key.startsWith('limit') ? NUDGE_HINT.limit : '');

// What a manual NAV check found, shown under its button.
export function NavCheckResult({ backfill }) {
  if (!backfill.manual || !backfill.lastRunAt || backfill.running) return null;
  if (backfill.failed > 0) {
    return (
      <Text className="font-body text-xs text-stamp-red">
        {backfill.failed} fund{backfill.failed === 1 ? '' : 's'} could not be updated. Try again in a moment.
      </Text>
    );
  }
  return (
    <Text className="font-body text-xs text-muted-text">
      {backfill.updated > 0
        ? `Checked just now: new NAVs found for ${backfill.updated} fund${backfill.updated === 1 ? '' : 's'}.`
        : 'Checked just now: no newer NAVs have been published. Funds publish in the evening, and not on market holidays or weekends.'}
    </Text>
  );
}

export default function PortfolioSyncCard({ sync, backfill, estimatedCount, hasSetup, nudges = [], onOpenSettings, onRefreshNavs, collapsible = false }) {
  const today = todayISO();
  const expected = previousWeekday(today);
  const navCurrent = sync.navDate && sync.navDate >= expected;
  const navGap = sync.navDate ? daysBetween(sync.navDate, today) : null;
  const weekendGap = Boolean(sync.navDate && !navCurrent && navGap != null && navGap <= 3);

  const due = [sync.kiteUsed !== false ? sync.kite : null, sync.stocksUsed ? sync.stocks : null].some((s) => s && (s.level === 'old' || s.level === 'never')) || (sync.casUsed !== false && sync.cas?.due);
  const summary = backfill.running ? 'Updating NAVs...' : `${due ? 'Update due' : 'Nothing due'} · NAVs up to ${sync.navDate ? formatShortDate(sync.navDate) : 'none yet'}`;

  return (
    <FoldCard title="Sync Status" subtitle="When each part of these numbers was last brought up to date" summary={summary} collapsible={collapsible}>

      {nudges.map((n) => (
        <Pressable
          key={n.key}
          onPress={() => onOpenSettings(nudgeTarget(n.key))}
          accessibilityRole="button"
          className={`rounded-xl border px-3.5 py-2.5 mb-3 ${NUDGE_STYLE[n.level] || NUDGE_STYLE.stale}`}
        >
          <Text className="font-body-semibold text-sm text-ink">{n.text}</Text>
          <Text className="font-body text-xs text-muted-text mt-0.5">{hintFor(n.key)}</Text>
          <Text className="font-body-semibold text-xs text-ledger-green mt-1">Open Settings →</Text>
        </Pressable>
      ))}

      <View className="flex-row flex-wrap gap-2">
        {sync.kiteUsed !== false ? (
          <Tile label="Zerodha (Kite)" value={sync.kiteDate ? formatShortDate(sync.kiteDate) : 'Never'}>
            {syncChip(sync.kite)}
            <ByOwner list={sync.kiteByOwner} />
          </Tile>
        ) : null}
        {sync.stocksUsed ? (
          <Tile label="Stocks (Kite)" value={sync.stocksDate ? formatShortDate(sync.stocksDate) : 'Never'}>
            {syncChip(sync.stocks)}
            <ByOwner list={sync.stocksByOwner} />
          </Tile>
        ) : null}
        {sync.casUsed !== false ? (
          <Tile label={`${otherFundsLabel(sync.casByOwner.map((o) => o.owner))} (CAS)`} value={sync.casDate ? formatShortDate(sync.casDate) : 'Never'}>
            {syncChip(sync.cas)}
            <ByOwner list={sync.casByOwner} />
          </Tile>
        ) : null}
        <Tile label="NAVs Up To" value={sync.navDate ? formatShortDate(sync.navDate) : 'None yet'}>
          {backfill.running ? (
            <Chip level="stale">Updating...</Chip>
          ) : navCurrent ? (
            <Chip level="fresh">Up to date</Chip>
          ) : weekendGap ? (
            <Chip level="fresh">Market closed</Chip>
          ) : (
            <Chip level="stale">Behind</Chip>
          )}
        </Tile>
      </View>

      {hasSetup && sync.kite.days > 0 && estimatedCount > 0 ? (
        <Text className="font-body text-xs text-muted-text mt-3">
          Units bought since {formatShortDate(sync.kiteDate)} are estimated from your SIP plan until the next Kite sync.
        </Text>
      ) : null}

      <View className="flex-row flex-wrap gap-2 mt-3">
        <Pressable onPress={() => onOpenSettings('portfolioData')} className="min-h-9 px-3.5 rounded-lg bg-ledger-green items-center justify-center">
          <Text className="font-body-semibold text-xs text-white">{hasSetup ? 'Update Holdings' : 'Set Up'}</Text>
        </Pressable>
        {hasSetup ? (
          <Pressable
            onPress={onRefreshNavs}
            disabled={backfill.running}
            className="min-h-9 px-3.5 rounded-lg border border-ink/15 bg-paper items-center justify-center disabled:opacity-50"
          >
            <Text className="font-body-semibold text-xs text-ink">{backfill.running ? 'Checking...' : 'Check NAVs'}</Text>
          </Pressable>
        ) : null}
      </View>
      <View className="mt-2">
        <NavCheckResult backfill={backfill} />
      </View>
    </FoldCard>
  );
}
