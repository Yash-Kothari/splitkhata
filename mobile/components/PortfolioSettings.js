import { useEffect, useMemo, useState } from 'react';
import PortfolioPills from './PortfolioPills';
import { getJSON, setJSON } from '../lib/deviceStore';
import { START_HIDDEN_KEY } from '../lib/PortfolioPrivacyContext';
import { View, Text, Pressable, ActivityIndicator } from 'react-native';
import usePortfolio from '../lib/usePortfolio';
import { exportHoldingsCsv } from '../lib/portfolioExport';
import { reportError } from '../lib/errorReporting';
import { formatShortDate, DEFAULT_OWNER } from '../lib/portfolio';
import { DEFAULT_PERSONS } from '../lib/utils';
import PortfolioShell from './PortfolioShell';
import PortfolioSipEditor from './PortfolioSipEditor';
import PortfolioImport from './PortfolioImport';
import PortfolioTargets from './PortfolioTargets';
import PortfolioNetWorthEditor from './PortfolioNetWorthEditor';
import PortfolioGoalsEditor from './PortfolioGoalsEditor';
import PortfolioInsuranceEditor from './PortfolioInsuranceEditor';
import PortfolioCryptoEditor from './PortfolioCryptoEditor';
import PortfolioHealthEditor from './PortfolioHealthEditor';
import { cryptoByOwner } from '../lib/crypto';
import { PortfolioLimitsEditor } from './PortfolioLimits';
import { NavCheckResult } from './PortfolioSyncCard';

// The Portfolio pages of Settings: everything you set up or change now and then (the SIP plan, the limits, new holdings),
// kept off the Portfolio tab itself, which only shows. They read the same data as the tab; the once-per-visit NAV check is
// left to the tab.
function Needs({ loading, hasSetup, children }) {
  if (loading) {
    return (
      <View className="py-10 items-center">
        <ActivityIndicator />
      </View>
    );
  }
  if (!hasSetup) {
    return (
      <PortfolioShell variant="settings" title="Set Up First" subtitle="This page needs your funds, which come from the setup file.">
        <Text className="font-body text-sm text-muted-text">
          Open Import & Export in this section and paste the setup file under Update Holdings. Then come back here.
        </Text>
      </PortfolioShell>
    );
  }
  return children;
}

// Whose holdings an import can be for: the people who already hold something, then the household's members.
const importPeople = (owners) => [...new Set([DEFAULT_OWNER, ...owners, ...DEFAULT_PERSONS])];

export function PortfolioSettingsSip() {
  const p = usePortfolio({ autoBackfill: false });
  return (
    <Needs loading={p.loading} hasSetup={p.hasSetup}>
      <PortfolioSipEditor funds={p.funds} schedule={p.sipSchedule} />
    </Needs>
  );
}

export function PortfolioSettingsLimits() {
  const p = usePortfolio({ autoBackfill: false });
  return (
    <Needs loading={p.loading} hasSetup={p.hasSetup}>
      <PortfolioLimitsEditor limits={p.limits} saved={p.limitsSaved} metrics={p.metrics} />
    </Needs>
  );
}

export function PortfolioSettingsTargets() {
  const p = usePortfolio({ autoBackfill: false });
  return (
    <Needs loading={p.loading} hasSetup={p.hasSetup}>
      <PortfolioTargets targets={p.targets} slabPct={p.slabPct} slabPctByOwner={p.slabPctByOwner} owners={p.owners} />
    </Needs>
  );
}

// Net worth does not need the setup file: balances can be typed in before any fund is added.
export function PortfolioSettingsNetWorth() {
  const p = usePortfolio({ autoBackfill: false });
  const people = useMemo(() => importPeople(p.owners), [p.owners]);
  if (p.loading) {
    return (
      <View className="py-10 items-center">
        <ActivityIndicator />
      </View>
    );
  }
  return <PortfolioNetWorthEditor doc={p.netWorthDoc} rows={p.portfolio.rows} crypto={cryptoByOwner(p.cryptoDoc)} people={people} />;
}

const Spinner = () => (
  <View className="py-10 items-center">
    <ActivityIndicator />
  </View>
);

export function PortfolioSettingsGoals() {
  const p = usePortfolio({ autoBackfill: false });
  const people = useMemo(() => importPeople(p.owners), [p.owners]);
  return p.loading ? <Spinner /> : <PortfolioGoalsEditor doc={p.goalsDoc} people={people} />;
}

export function PortfolioSettingsInsurance() {
  const p = usePortfolio({ autoBackfill: false });
  const people = useMemo(() => importPeople(p.owners), [p.owners]);
  return p.loading ? <Spinner /> : <PortfolioInsuranceEditor doc={p.insuranceDoc} people={people} />;
}

export function PortfolioSettingsCrypto() {
  const p = usePortfolio({ autoBackfill: false });
  return p.loading ? <Spinner /> : <PortfolioCryptoEditor doc={p.cryptoDoc} />;
}

export function PortfolioSettingsHealth() {
  const p = usePortfolio({ autoBackfill: false });
  return p.loading ? <Spinner /> : <PortfolioHealthEditor doc={p.healthDoc} />;
}

// A choice kept on this device only, not shared with the household.
function ThisDevice() {
  const [startHidden, setStartHidden] = useState(null);
  useEffect(() => {
    let live = true;
    getJSON(START_HIDDEN_KEY, false).then((v) => live && setStartHidden(Boolean(v)));
    return () => {
      live = false;
    };
  }, []);
  if (startHidden == null) return null;
  return (
    <PortfolioShell variant="settings" title="On This Device" subtitle="Handy for a phone you open in public.">
      <Text className="font-body text-sm text-ink">Portfolio opens with amounts hidden</Text>
      <PortfolioPills
        options={[[false, 'No'], [true, 'Yes']]}
        value={startHidden}
        onChange={(v) => {
          setStartHidden(v);
          setJSON(START_HIDDEN_KEY, v);
        }}
      />
    </PortfolioShell>
  );
}

export function PortfolioSettingsData() {
  const p = usePortfolio({ autoBackfill: false });
  const people = useMemo(() => importPeople(p.owners), [p.owners]);
  if (p.loading) {
    return (
      <View className="py-10 items-center">
        <ActivityIndicator />
      </View>
    );
  }
  const rows = p.portfolio.rows;
  return (
    <View className="gap-4">
      <ThisDevice />
      <PortfolioImport
        funds={p.funds}
        existing={{ catalog: p.catalogDoc, overlap: p.overlapData, sip: p.sipDoc, state: p.stateDoc }}
        people={people}
        heldKeys={p.portfolio.rows.map((r) => r.key)}
        cryptoDoc={p.cryptoDoc}
        snapshots={p.snapshots}
        navByCode={p.navByCode}
        sipPlan={p.sipPlan}
        sipSchedule={p.sipSchedule}
        trades={p.trades}
      />

      {p.hasSetup ? (
        <PortfolioShell
          variant="settings"
          title="NAVs"
          subtitle="Prices fill in by themselves whenever you open Portfolio. Check now to look for anything newer."
        >
          <Text className="font-body text-sm text-ink">
            Latest NAV on file: <Text className="font-mono-bold">{p.sync.navDate ? formatShortDate(p.sync.navDate) : 'none yet'}</Text>
          </Text>
          <View className="flex-row">
            <Pressable
              onPress={p.refreshNavs}
              disabled={p.backfill.running}
              className="min-h-10 px-3.5 rounded-lg bg-ledger-green items-center justify-center disabled:opacity-50"
            >
              <Text className="font-body-semibold text-xs text-white">{p.backfill.running ? 'Checking...' : 'Check NAVs'}</Text>
            </Pressable>
          </View>
          <NavCheckResult backfill={p.backfill} />
        </PortfolioShell>
      ) : null}

      {p.hasSetup ? (
        <PortfolioShell variant="settings" title="Export" subtitle="Your holdings as a spreadsheet: one line per fund, with units, cost, value and P&L.">
          <View className="flex-row">
            <Pressable
              onPress={() => exportHoldingsCsv(rows).catch((err) => reportError(err, 'Could not export the holdings'))}
              disabled={rows.length === 0}
              className="min-h-10 px-3.5 rounded-lg bg-ledger-green items-center justify-center disabled:opacity-50"
            >
              <Text className="font-body-semibold text-xs text-white">Holdings CSV ({rows.length})</Text>
            </Pressable>
          </View>
        </PortfolioShell>
      ) : null}
    </View>
  );
}
