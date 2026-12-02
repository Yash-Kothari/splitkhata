import { Text, Pressable } from 'react-native';
import Card from './Card';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { ownerOf } from '../lib/portfolio';
import { upcomingDates, harvestPlan } from '../lib/portfolioLedger';
import { upcomingPremiums } from '../lib/insurance';
import { goalProgress, TRADING_DAYS } from '../lib/goals';
import { attentionItems, DATES_DAYS } from '../lib/attention';

const STYLE = {
  old: 'border-stamp-red/30 bg-stamp-red/10',
  stale: 'border-mustard/40 bg-mustard/10',
  info: 'border-ink/10 bg-paper',
};

// Overview's list of what deserves a look: reminders, the next premium, goals behind, mix off target, tax dates. Each line
// opens the section that explains it, or the setting that fixes it.
export default function PortfolioAttention({ p, today, taxClassFor, detailsFor, lockInFor, onSection, onSettings }) {
  const { money } = usePortfolioPrivacy();
  const owners = p.view ? [p.view] : p.owners;
  const { rows, total } = p.portfolio;
  const sipMonthly = Object.values(p.viewSipPlan || {}).reduce((a, v) => a + (Number(v) || 0), 0) * TRADING_DAYS;
  const tax = { rows, ledgers: p.ledgers, taxClassOf: taxClassFor, detailsOf: detailsFor, lockInOf: lockInFor, today };
  const items = attentionItems({
    nudges: p.nudges,
    premiums: upcomingPremiums({ items: p.insuranceDoc?.items || [], owner: p.view, today }),
    goals: (p.goalsDoc?.items || []).map((g) => ({ ...g, ...goalProgress(g, { investments: total.value, sipMonthly, today }) })),
    mix: p.assetMix,
    harvest: owners
      .filter((owner) => p.viewFunds.some((f) => ownerOf(f) === owner && p.ledgers[f.key]))
      .map((owner) => ({ owner, h: harvestPlan({ ...tax, funds: p.viewFunds, owner }) })),
    dates: upcomingDates({ ...tax, days: DATES_DAYS }),
    today,
    money,
    showOwner: owners.length > 1,
  });

  return (
    <Card className="p-4 mb-4">
      <Text className="font-display text-lg text-ink mb-2">Needs Attention</Text>
      {items.length === 0 ? <Text className="font-body text-sm text-muted-text">Nothing needs a look right now.</Text> : null}
      {items.map((i) => (
        <Pressable
          key={i.key}
          onPress={() => (i.settings ? onSettings(i.settings) : onSection(i.section))}
          accessibilityRole="button"
          className={`flex-row items-center gap-2 rounded-xl border px-3.5 py-2.5 mb-2 ${STYLE[i.level]}`}
        >
          <Text className="font-body text-sm text-ink flex-1">{i.text}</Text>
          <Text className="font-body-semibold text-sm text-ledger-green">→</Text>
        </Pressable>
      ))}
    </Card>
  );
}
