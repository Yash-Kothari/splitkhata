import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Redirect } from 'expo-router';
import { View, Text, ScrollView, ActivityIndicator, Pressable, useWindowDimensions } from 'react-native';
import { FEATURES } from '../../lib/edition';
import usePortfolio from '../../lib/usePortfolio';
import useAttention from '../../lib/useAttention';
import { getJSON, setJSON } from '../../lib/deviceStore';
import { useSettingsModal } from '../../lib/SettingsModalContext';
import { PortfolioPrivacyProvider, usePortfolioPrivacy } from '../../lib/PortfolioPrivacyContext';
import { PortfolioFoldContext } from '../../components/PortfolioRows';
import AppHeader from '../../components/AppHeader';
import Card from '../../components/Card';
import PortfolioSectionNav from '../../components/PortfolioSectionNav';
import PortfolioPeopleSwitch from '../../components/PortfolioPeopleSwitch';
import PortfolioSummary from '../../components/PortfolioSummary';
import PortfolioSyncCard from '../../components/PortfolioSyncCard';
import PortfolioFundList from '../../components/PortfolioFundList';
import PortfolioBenchmark from '../../components/PortfolioBenchmark';
import PortfolioAllocation from '../../components/PortfolioAllocation';
import PortfolioLimits from '../../components/PortfolioLimits';
import PortfolioOverlap from '../../components/PortfolioOverlap';
import PortfolioWhatIf from '../../components/PortfolioWhatIf';
import PortfolioProjection from '../../components/PortfolioProjection';
import PortfolioMonth from '../../components/PortfolioMonth';
import PortfolioReturns from '../../components/PortfolioReturns';
import PortfolioAssetMix from '../../components/PortfolioAssetMix';
import PortfolioFees from '../../components/PortfolioFees';
import PortfolioSellPreview from '../../components/PortfolioSellPreview';
import PortfolioGains from '../../components/PortfolioGains';
import PortfolioDates from '../../components/PortfolioDates';
import PortfolioHarvest from '../../components/PortfolioHarvest';
import PortfolioNetWorth from '../../components/PortfolioNetWorth';
import PortfolioCrypto from '../../components/PortfolioCrypto';
import { computeCrypto, cryptoByOwner } from '../../lib/crypto';
import PortfolioEmergencyCover from '../../components/PortfolioEmergencyCover';
import PortfolioIndexCompare from '../../components/PortfolioIndexCompare';
import PortfolioMovers from '../../components/PortfolioMovers';
import PortfolioPnlCalendar from '../../components/PortfolioPnlCalendar';
import PortfolioLoanPlanner from '../../components/PortfolioLoanPlanner';
import PortfolioGoals from '../../components/PortfolioGoals';
import PortfolioInsurance from '../../components/PortfolioInsurance';
import PortfolioHealth from '../../components/PortfolioHealth';
import PortfolioAttention from '../../components/PortfolioAttention';
import PortfolioRisk, { fundRisk } from '../../components/PortfolioRisk';
import PortfolioYearReview from '../../components/PortfolioYearReview';
import PortfolioCalendar from '../../components/PortfolioCalendar';
import { fundDetails, taxClassOf, lockInMonthsOf, aimSips } from '../../lib/portfolioInsights';
import { todayISO } from '../../lib/utils';
import PortfolioSheet from '../../components/PortfolioSheet';
import PortfolioTradeForm from '../../components/PortfolioTradeForm';
import { DailyPnlChart, ValueChart } from '../../components/PortfolioCharts';

// The tab only shows things; changing anything (the SIP plan, the limits, new holdings) is a setting and lives in Settings ->
// Portfolio. Recording a trade is a quick action on the fund list, in a pop-up. Five short sections instead of one long page.
const SECTIONS = [
  { key: 'overview', label: 'Overview' },
  { key: 'funds', label: 'Funds' },
  { key: 'insights', label: 'Insights' },
  { key: 'plan', label: 'Plan' },
  { key: 'health', label: 'Health' },
];

// Two columns on a wide screen (like Household's main area and side rail), one column on a phone.
function Columns({ wide, left, right }) {
  if (!wide) {
    return (
      <View>
        {left}
        {right}
      </View>
    );
  }
  return (
    <View className="flex-row" style={{ gap: 16, alignItems: 'flex-start' }}>
      <View style={{ flex: 1, minWidth: 0 }}>{left}</View>
      <View style={{ flex: 1, minWidth: 0 }}>{right}</View>
    </View>
  );
}

const VIEW_KEY = 'portfolio_view';

function PortfolioScreen() {
  // Whose holdings are shown (a person's name, or null for everyone together), remembered on this device.
  const [view, setView] = useState(null);
  const [viewLoaded, setViewLoaded] = useState(false);
  useEffect(() => {
    let cancelled = false;
    getJSON(VIEW_KEY, null).then((stored) => {
      if (cancelled) return;
      setView(stored || null);
      setViewLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const changeView = (next) => {
    setView(next);
    setJSON(VIEW_KEY, next);
  };
  const p = usePortfolio({ view });
  const { money, hidden, toggle } = usePortfolioPrivacy();
  const { open: openSettings } = useSettingsModal();
  const { width } = useWindowDimensions();
  // Same rule as the other tabs: above 1024px there is room for two columns and the charts stay open; on a phone they fold.
  const isWide = width >= 1024;
  const fold = !isWide;
  const [section, setSection] = useState('overview');
  const [foldSignal, setFoldSignal] = useState({ open: false, tick: 0 });
  const [trading, setTrading] = useState(false);
  // The fund a sale preview was asked for from its row; it puts Sell Preview first on Plan until another section is picked.
  const [saleFor, setSaleFor] = useState('');
  const scroller = useRef(null);
  const today = todayISO();
  const attentionItems = useAttention(p, today, money);
  const tabBadges = useMemo(() => {
    const out = {};
    if (attentionItems.some((i) => i.level === 'old')) out.overview = 'red';
    else if (attentionItems.some((i) => i.level === 'stale')) out.overview = 'amber';
    if (attentionItems.some((i) => i.section === 'plan')) out.plan = 'green';
    return out;
  }, [attentionItems]);
  // A line on Needs Attention opens another section, from its top.
  const showSection = (key) => {
    setSaleFor('');
    setSection(key);
    setFoldSignal({ open: false, tick: 0 });
    scroller.current?.scrollTo({ y: 0, animated: false });
  };
  const taxClassFor = useCallback((fund) => taxClassOf(fund, p.fundInfo), [p.fundInfo]);
  const detailsFor = useCallback((fund) => fundDetails(fund, p.fundInfo), [p.fundInfo]);
  const lockInFor = useCallback((fund) => lockInMonthsOf(fund, p.fundInfo), [p.fundInfo]);
  const riskFor = useMemo(
    () => (p.loading || !p.hasSetup ? null : fundRisk(p)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [p.loading, p.hasSetup, p.viewFunds, p.funds, p.snapshots, p.navByCode, p.sipPlan, p.sipSchedule, p.trades, p.history],
  );

  const sync = (
    <PortfolioSyncCard
      key="sync"
      sync={p.sync}
      backfill={p.backfill}
      estimatedCount={p.portfolio.estimatedCount}
      hasSetup={p.hasSetup}
      nudges={p.hasSetup && p.portfolio.rows.length ? [] : p.nudges}
      collapsible={p.hasSetup && p.portfolio.rows.length > 0}
      onOpenSettings={(tab) => openSettings(tab)}
      onRefreshNavs={p.refreshNavs}
    />
  );

  const previewSaleOf = (key) => {
    showSection('plan');
    setSaleFor(key);
  };

  // The screen's blocks, one per child of the scroll view, so the section bar can stay in view.
  let blocks;
  let sticky;
  let body;
  // Until the remembered person has been read, show nothing but the spinner, so the tab never flashes the wrong view first.
  if (p.loading || !viewLoaded) {
    body = (
      <View className="py-16 items-center">
        <ActivityIndicator />
      </View>
    );
  } else if (!p.hasSetup || p.portfolio.rows.length === 0) {
    // Someone's view can be empty while the others are not (a person whose funds have no prices yet): the switcher stays, so
    // there is always a way back to everyone.
    const emptyView = p.hasSetup && p.owners.length > 1;
    body = (
      <View>
        {p.owners.length > 1 ? (
          <View className="mb-3">
            <PortfolioPeopleSwitch owners={p.owners} view={p.view} onChange={changeView} />
          </View>
        ) : null}
        {sync}
        <Card className="p-4 mb-4">
          <Text className="font-display text-lg text-ink mb-1">Nothing here yet</Text>
          <Text className="font-body text-sm text-muted-text">
            {emptyView
              ? `${p.view ? `${p.view} has` : 'There are'} no holdings with prices yet. NAVs fill in by themselves each time you open this tab; if this stays empty, check that the latest import for ${p.view || 'everyone'} has been confirmed in Settings.`
              : 'Open Settings → Portfolio → Import & export and paste the setup file to add your funds, units and SIP plan. After that, NAVs fill in by themselves each time you open this tab, and a fresh Kite snapshot keeps the units exact.'}
          </Text>
        </Card>
      </View>
    );
  } else {
    // Memoized risk figures shared between the Overview headline and Insights.
    const past = { funds: p.viewFunds, ledgers: p.ledgers, navByCode: p.navByCode, since: p.since };
    const coins = section === 'overview' || section === 'insights' ? computeCrypto(p.cryptoDoc, { owner: p.view, today }) : null;
    const cryptoAll = cryptoByOwner(p.cryptoDoc);
    const risk = section === 'overview' || section === 'insights' ? riskFor : null;
    const summary = (
      <PortfolioSummary
        key="summary"
        risk={risk}
        portfolio={p.portfolio}
        view={p.view}
        crypto={coins}
        cryptoAll={cryptoAll}
        netWorthDoc={p.netWorthDoc}
        today={today}
        returns={p.returns}
        funds={p.viewFunds}
        ledgers={p.ledgers}
        benchmark={p.benchmark}
      />
    );
    const attention = (
      <PortfolioAttention
        key="attention"
        p={p}
        items={attentionItems}
        onSection={showSection}
        onSettings={openSettings}
      />
    );
    const crypto = coins?.rows?.length ? (
      <PortfolioCrypto key="crypto" crypto={coins} multi={coins.rates.length > 1} onEdit={() => openSettings('portfolioCrypto')} collapsible={fold} />
    ) : null;
    const daily = <DailyPnlChart key="daily" history={p.history} {...past} collapsible={fold} />;
    const value = <ValueChart key="value" history={p.history} {...past} collapsible={fold} />;
    const netWorth = (
      <PortfolioNetWorth
        key="networth"
        doc={p.netWorthDoc}
        rows={p.portfolio.rows}
        crypto={cryptoByOwner(p.cryptoDoc)}
        owners={p.owners}
        view={p.view}
        today={todayISO()}
        ready={p.allPriced && !p.backfill.running}
        fundInfo={p.fundInfo}
        onEdit={() => openSettings('portfolioNetWorth')}
        collapsible={fold}
      />
    );
    const month = <PortfolioMonth key={`month:${p.view || 'all'}`} months={p.months} flows={p.flows} sipChecks={p.sipChecks} latestNavDate={p.portfolio.navDate} {...past} collapsible={fold} />;
    const emergency = (
      <PortfolioEmergencyCover
        key="emergency"
        doc={p.netWorthDoc}
        rows={p.portfolio.rows}
        view={p.view}
        today={todayISO()}
        onEdit={() => openSettings('portfolioNetWorth')}
        collapsible={fold}
      />
    );
    // Today's SIP total split toward the asset targets, shown in Asset Mix and offered to SIP What-If.
    const aim = aimSips({ rows: p.portfolio.rows, funds: p.viewFunds, info: p.fundInfo, targets: p.targets, plan: p.viewSipPlan });
    const sell = (
      <PortfolioSellPreview
        key={`sell:${p.view || 'all'}:${saleFor}`}
        rows={p.portfolio.rows}
        funds={p.funds}
        ledgers={p.ledgers}
        taxClassFor={taxClassFor}
        detailsFor={detailsFor}
        lockInFor={lockInFor}
        slabPct={p.slabPct}
        slabPctFor={p.slabPctFor}
        startKey={saleFor}
        today={todayISO()}
        collapsible={fold}
      />
    );
    const renderSection = () => {
      if (section === 'health') {
        return <PortfolioHealth p={p} today={today} wide={isWide} columns={Columns} onEdit={() => openSettings('portfolioHealth')} />;
      }
      if (section === 'overview') {
        return isWide ? (
          <Columns wide left={[summary, attention, crypto, netWorth, sync]} right={[daily, value, month, emergency]} />
        ) : (
          <View>{[summary, attention, daily, value, crypto, netWorth, month, sync, emergency]}</View>
        );
      }
      if (section === 'funds') {
        return (
          <Columns
            wide={isWide}
            left={<PortfolioFundList portfolio={p.portfolio} view={p.view} returns={p.returns.funds} drawdowns={p.drawdowns} benchmarkTable={p.benchmarkTable} fundInfo={p.fundInfo} onTrade={() => setTrading(true)} ledgers={p.ledgers} onSale={previewSaleOf} />}
            right={<PortfolioBenchmark table={p.benchmarkTable} benchmark={p.benchmark} rows={p.portfolio.rows} navByCode={p.navByCode} collapsible={fold} />}
          />
        );
      }
      if (section === 'insights') {
        return (
          <Columns
            wide={isWide}
            left={
              <>
                <PortfolioReturns returns={p.returns} collapsible={fold} />
                <PortfolioRisk risk={risk} collapsible={fold} />
                <PortfolioYearReview key={`year:${p.view || 'all'}`} p={p} owners={p.view ? [p.view] : p.owners} taxClassFor={taxClassFor} today={today} collapsible={fold} />
                <PortfolioIndexCompare key={`index:${p.view || 'all'}`} funds={p.viewFunds} ledgers={p.ledgers} rows={p.portfolio.rows} benchmark={p.benchmark} collapsible={fold} />
                <PortfolioMovers key={`movers:${p.view || 'all'}`} rows={p.portfolio.rows} funds={p.viewFunds} ledgers={p.ledgers} navByCode={p.navByCode} since={p.since} collapsible={fold} />
                <PortfolioPnlCalendar key={`calendar:${p.view || 'all'}`} funds={p.viewFunds} ledgers={p.ledgers} navByCode={p.navByCode} since={p.since} collapsible={fold} />
              </>
            }
            right={
              <>
                <PortfolioAllocation key={p.view || 'all'} rows={p.portfolio.rows} byPerson={p.owners.length > 1 && !p.view} hasStocks={p.portfolio.byKind.stocks.count > 0} collapsible={fold} defaultOpen />
                <PortfolioAssetMix
                  mix={p.assetMix}
                  aim={aim}
                  rows={p.portfolio.rows}
                  crypto={cryptoByOwner(p.cryptoDoc)}
                  netWorthDoc={p.netWorthDoc}
                  fundInfo={p.fundInfo}
                  view={p.view}
                  today={today}
                  collapsible={fold}
                  onEdit={() => openSettings('portfolioTargets')}
                />
                <PortfolioLimits evaluated={p.evaluatedLimits} saved={p.limitsSaved} collapsible={fold} defaultOpen onEdit={() => openSettings('portfolioLimits')} />
                <PortfolioOverlap overlap={p.overlap} asOfDate={p.overlapData?.asOfDate} collapsible={fold} />
                <PortfolioFees fees={p.fees} collapsible={fold} />
              </>
            }
          />
        );
      }
      return (
        <Columns
          wide={isWide}
          left={
            <>
              {saleFor ? sell : null}
              <PortfolioCalendar p={p} today={today} taxClassFor={taxClassFor} detailsFor={detailsFor} lockInFor={lockInFor} collapsible={fold} />
              <PortfolioGains
                funds={p.viewFunds}
                owners={p.view ? [p.view] : p.owners}
                ledgers={p.ledgers}
                taxClassFor={taxClassFor}
                slabPct={p.slabPct}
                slabPctFor={p.slabPctFor}
                today={today}
                collapsible={fold}
              />
              <PortfolioHarvest
                rows={p.portfolio.rows}
                funds={p.viewFunds}
                owners={p.view ? [p.view] : p.owners}
                ledgers={p.ledgers}
                taxClassFor={taxClassFor}
                detailsFor={detailsFor}
                lockInFor={lockInFor}
                today={today}
                collapsible={fold}
              />
              <PortfolioDates
                rows={p.portfolio.rows}
                ledgers={p.ledgers}
                taxClassFor={taxClassFor}
                detailsFor={detailsFor}
                lockInFor={lockInFor}
                multi={p.owners.length > 1 && !p.view}
                today={today}
                collapsible={fold}
              />
              {saleFor ? null : sell}
            </>
          }
          right={
            <>
              <PortfolioLoanPlanner doc={p.netWorthDoc} view={p.view} today={today} onEdit={() => openSettings('portfolioNetWorth')} collapsible={fold} />
              <PortfolioGoals p={p} today={today} onEdit={() => openSettings('portfolioGoals')} collapsible={fold} />
              <PortfolioInsurance doc={p.insuranceDoc} view={p.view} today={today} onEdit={() => openSettings('portfolioInsurance')} collapsible={fold} />
              <PortfolioWhatIf
                key={`whatif:${JSON.stringify(p.viewSipPlan)}`}
                portfolio={p.portfolio}
                funds={p.viewFunds}
                overlapData={p.overlapData}
                metrics={p.metrics}
                sipPlan={p.viewSipPlan}
                aim={aim}
                collapsible={fold}
              />
              <PortfolioProjection key={`projection:${JSON.stringify(p.viewSipPlan)}`} portfolio={p.portfolio} sipPlan={p.viewSipPlan} collapsible={fold} />
            </>
          }
        />
      );
    };
    const showBulkFold = fold && (section === 'insights' || section === 'plan');
    const allExpanded = foldSignal.tick > 0 && foldSignal.open;
    blocks = [
      <View key="people" className="flex-row items-center gap-2 mb-3">
        <View className="flex-1 min-w-0">
          <PortfolioPeopleSwitch owners={p.owners} view={p.view} onChange={changeView} />
        </View>
        <Pressable
          onPress={toggle}
          accessibilityRole="button"
          accessibilityLabel={hidden ? 'Show Amounts' : 'Hide Amounts'}
          className="min-h-9 px-3 rounded-xl border border-ink/15 bg-paper items-center justify-center shrink-0"
        >
          <Text className="font-body-semibold text-xs text-ink">{hidden ? '👁 Show' : '🙈 Hide'}</Text>
        </Pressable>
      </View>,
      <View key="nav" className="bg-paper pt-1">
        <PortfolioSectionNav sections={SECTIONS} active={section} onChange={showSection} badges={tabBadges} />
      </View>,
      <PortfolioFoldContext.Provider key="section" value={foldSignal}>
        {showBulkFold ? (
          <View className="flex-row justify-end mb-2">
            <Pressable
              onPress={() => setFoldSignal((s) => ({ open: !(s.tick > 0 && s.open), tick: s.tick + 1 }))}
              accessibilityRole="button"
              className="min-h-8 px-3 rounded-lg border border-ink/15 bg-paper items-center justify-center"
            >
              <Text className="font-body-semibold text-2xs text-muted-text">{allExpanded ? 'Collapse All' : 'Expand All'}</Text>
            </Pressable>
          </View>
        ) : null}
        {renderSection()}
      </PortfolioFoldContext.Provider>,
    ];
    sticky = [1];
  }

  return (
    <View className="flex-1 bg-paper">
      <AppHeader badge="📈 Portfolio" />
      <ScrollView ref={scroller} stickyHeaderIndices={sticky} contentContainerStyle={{ paddingTop: 16, paddingBottom: 32, paddingHorizontal: 16 }} keyboardShouldPersistTaps="handled">
        {blocks || body}
      </ScrollView>
      <PortfolioSheet visible={trading} onClose={() => setTrading(false)}>
        <PortfolioTradeForm funds={p.viewFunds} navByCode={p.navByCode} rows={p.portfolio.rows} soldKeys={p.portfolio.soldKeys} trades={p.viewTrades} onClose={() => setTrading(false)} />
      </PortfolioSheet>
    </View>
  );
}

// Not part of every edition (see lib/edition.js): where this tab is switched off, its URL goes to Household and
// none of its subscriptions ever start.
export default function Portfolio() {
  if (!FEATURES.portfolio) return <Redirect href="/household" />;
  return (
    <PortfolioPrivacyProvider>
      <PortfolioScreen />
    </PortfolioPrivacyProvider>
  );
}
