import { useEffect, useRef, useState } from 'react';
import { View, ActivityIndicator } from 'react-native';
import PortfolioPills from './PortfolioPills';
import { HealthScorecard, SavingsRate, Independence, CoverCheck, WholeMix, NextDays, PrepayOrInvest } from './PortfolioHealthCards';
import useHealthData from '../lib/useHealthData';
import PortfolioMoneyFlow from './PortfolioMoneyFlow';
import useAssetPrices from '../lib/useAssetPrices';
import { savePortfolioHealthMonth } from '../lib/firebase';
import { reportError } from '../lib/errorReporting';
import { getJSON, setJSON } from '../lib/deviceStore';
import { DEFAULT_OWNER, ownerOf, planForFunds } from '../lib/portfolio';
import { cryptoByOwner } from '../lib/crypto';
import { computeEmergencyCover } from '../lib/emergencyCover';
import { cardBills } from '../lib/useCardBills';
import {
  settingsOf,
  spendByMonth,
  loansOf,
  incomeOf,
  savingsRate,
  wholeMix,
  independence,
  monthlyAdditions,
  coverCheck,
  nextDays,
  scorecard,
  healthRecord,
} from '../lib/health';

const CHOICE_KEY = 'portfolio_health_person';
const EVERYONE = 'Both';

function Spinner() {
  return (
    <View className="py-16 items-center">
      <ActivityIndicator />
    </View>
  );
}

// The Health section. With more than one person holding investments the tab's own switcher says whose figures these are
// (`view`); otherwise the section has its own, since pay and spending belong to people either way.
export default function PortfolioHealth({ p, today, onEdit, wide, columns: Columns }) {
  const data = useHealthData();
  const [choice, setChoice] = useState(null);
  const [emergencyChoice, setEmergencyChoice] = useState(null);
  useEffect(() => {
    let live = true;
    getJSON(CHOICE_KEY, DEFAULT_OWNER).then((stored) => live && setChoice(stored));
    // The same months and instalment choice as the Emergency Cover card, so the two always agree.
    getJSON('portfolio_emergency', null).then((stored) => live && setEmergencyChoice({ count: 3, withEmi: true, ...(stored || {}) }));
    return () => {
      live = false;
    };
  }, []);
  const items = p.netWorthDoc?.items || [];
  const prices = useAssetPrices({ gold: items.some((i) => i.kind === 'gold'), nps: items.some((i) => i.holdings?.length) });
  if (!data.ready || choice == null || !emergencyChoice) return <Spinner />;

  const { members } = data;
  const ownSwitch = p.owners.length < 2;
  const picked = members.includes(choice) || choice === EVERYONE ? choice : members[0];
  const owner = ownSwitch ? (picked === EVERYONE ? null : picked) : p.view;
  const who = owner || EVERYONE;
  const mine = (x) => !owner || ownerOf(x) === owner;

  const settings = settingsOf(p.healthDoc);
  const rows = p.portfolio.rows.filter(mine);
  const crypto = cryptoByOwner(p.cryptoDoc).filter(mine);
  const policies = p.insuranceDoc?.items || [];
  const loans = loansOf({ items, owner, today });
  const emi = loans.reduce((a, l) => a + l.monthly, 0);
  const sipPerDay = Object.values(planForFunds(p.sipPlan, p.funds.filter(mine)) || {}).reduce((a, v) => a + (Number(v) || 0), 0);
  const months = spendByMonth({ ...data, owner, today, includeTrips: settings.includeTrips });
  // Money Flow can look back over last financial year too.
  const flowMonths = spendByMonth({ ...data, owner, today, includeTrips: settings.includeTrips, count: 24 });
  // With one investor, the funds' flows are theirs and nobody else's.
  const theirs = !owner || !ownSwitch || p.owners.includes(owner);
  const yearlySpend = months.length ? (months.reduce((a, m) => a + m.total, 0) / months.length) * 12 : 0;
  const income = incomeOf(p.healthDoc, owner ? [owner] : members);
  const savings = savingsRate({ months, income, emi, addEmi: settings.addEmi });
  const mix = wholeMix({ rows, crypto, items, info: p.fundInfo, prices, owner, today });
  const usable = mix.access.filter((a) => a.key === 'ready' || a.key === 'sellable').reduce((a, x) => a + x.value, 0);
  const additions = monthlyAdditions({ sipPerDay, items, owner });
  const fi = independence({ assets: mix.total, loans, yearlySpend, monthlyAdd: additions.total, ...settings });
  const cover = yearlySpend > 0 ? coverCheck({ policies, loans, yearlySpend, coverYears: settings.coverYears, usable, owner, today }) : null;
  const emergency = computeEmergencyCover({ rows, items, entries: data.household, members, owner, today, ...emergencyChoice });
  const owed = loans.reduce((a, l) => a + l.owed, 0);
  const scores = scorecard({ rate: savings.average, emergencyMonths: emergency.cover, emi, income, owed, assets: mix.total, cover });

  const bills = cardBills(data, owner, today);
  const coming = nextDays({ policies, loans, bills, sipPerDay, items, owner, today });

  const collapsible = !wide;
  // A month is saved only from complete prices.
  const complete = p.allPriced && !p.backfill.running && (!items.some((i) => i.kind === 'gold') || prices.gold) && (!items.some((i) => i.holdings?.length) || prices.nps);
  const cards = {
    left: (
      <>
        <HealthScorecard scores={scores} months={p.healthDoc?.months} who={who} onEdit={onEdit} collapsible={collapsible} />
        <PortfolioMoneyFlow spend={flowMonths} income={income} flows={theirs ? p.flows.byMonth : {}} emi={emi} addEmi={settings.addEmi} today={today} collapsible={collapsible} />
        <SavingsRate savings={savings} income={income} sips={additions.sips} settings={settings} onEdit={onEdit} collapsible={collapsible} />
        <Independence fi={fi} additions={additions} yearlySpend={yearlySpend} monthsUsed={months.length} settings={settings} today={today} onEdit={onEdit} collapsible={collapsible} />
        <CoverCheck cover={cover} settings={settings} collapsible={collapsible} />
      </>
    ),
    right: (
      <>
        <WholeMix mix={mix} collapsible={collapsible} />
        <NextDays coming={coming} collapsible={collapsible} />
        <PrepayOrInvest key={`prepay:${who}`} loans={loans} settings={settings} collapsible={collapsible} />
      </>
    ),
  };
  return (
    <View>
      {ownSwitch && members.length > 1 ? (
        <View className="mb-3">
          <PortfolioPills
            options={[...members.map((m) => [m, m]), [EVERYONE, 'Combined']]}
            value={picked}
            onChange={(next) => {
              setChoice(next);
              setJSON(CHOICE_KEY, next);
            }}
          />
        </View>
      ) : null}
      <SaveMonth doc={p.healthDoc} who={who} scores={complete ? scores : null} today={today} />
      <Columns wide={wide} left={cards.left} right={cards.right} />
    </View>
  );
}

// Keeps this month's scores, so the scorecard can show how they move. Each set of figures is tried once.
function SaveMonth({ doc, who, scores, today }) {
  const record = scores ? healthRecord({ months: doc?.months, who, scores, today }) : null;
  const key = record ? JSON.stringify(record) : null;
  const tried = useRef(null);
  useEffect(() => {
    if (!key || tried.current === key) return;
    tried.current = key;
    const next = JSON.parse(key);
    savePortfolioHealthMonth(next.month, next.who, next.record).catch((err) => reportError(err, 'This month’s health figures did not save'));
  }, [key]);
  return null;
}
