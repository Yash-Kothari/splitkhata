import { View, Text } from 'react-native';
import { FoldCard, FundLines, Line, Note, Heading, HISTORY_NEEDED } from './PortfolioRows';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { formatShortDate, ownerOf } from '../lib/portfolio';
import { harvestPlan, lossPlan, TAX } from '../lib/portfolioLedger';

const date = (iso) => `${formatShortDate(iso)} ${iso.slice(0, 4)}`;
const num = (n) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 3 });

function Person({ name, h }) {
  const { money, units } = usePortfolioPrivacy();
  return (
    <View className="mb-2">
      {name ? <Heading>{name}</Heading> : null}
      <Text className="font-body text-sm text-ink">
        {money(h.room)} of long-term gain can still be tax-free until {date(h.fy.end)}
      </Text>
      {h.room < 1 ? (
        <Note>This year&apos;s limit is used up.</Note>
      ) : h.picks.length === 0 ? (
        <Note>No long-term equity units with a gain to redeem yet.</Note>
      ) : (
        <View>
          <Heading>Units That Would Use It</Heading>
          <FundLines
            items={h.picks}
            render={(p) => (
              <Line
                key={p.key}
                label={p.short}
                sub={`${units(num(p.units))} units, oldest first from ${date(p.since)}${p.load >= 1 ? ` · ${money(p.load)} exit load` : ''}`}
                value={money(p.value)}
                valueSub={`${money(p.gain)} gain`}
              />
            )}
          />
          <Line strong label="Total to Redeem" value={money(h.value)} valueSub={`${money(h.gain)} gain`} />
          <Line label="Limit Still Unused After This" value={money(h.left)} />
          <Line label="Tax This Could Save Later" sub={`${TAX.long}% plus cess on that gain`} value={money(h.taxAvoided)} />
        </View>
      )}
      {h.estimated ? <Note tone="text-mustard">Some figures rest on estimated entries after the statement date.</Note> : null}
      {!h.loadKnown ? <Note tone="text-mustard">Exit load is left out for funds with no fund details imported.</Note> : null}
      {h.oldLots ? <Note tone="text-mustard">Units bought before February 2018 are not grandfathered here, so their gain may be overstated.</Note> : null}
      {h.missing.length ? <Note tone="text-mustard">Not counted (no history): {h.missing.join(', ')}.</Note> : null}
    </View>
  );
}

function Losses({ name, l }) {
  const { money, units } = usePortfolioPrivacy();
  const split = (p) => [p.short < -0.5 ? `${money(-p.short)} short term` : null, p.long < -0.5 ? `${money(-p.long)} long term` : null].filter(Boolean).join(', ');
  const booked = [l.booked.short > 0.5 ? `${money(l.booked.short)} short-term` : null, l.booked.long > 0.5 ? `${money(l.booked.long)} long-term` : null].filter(Boolean);
  return (
    <View className="mb-2">
      <Heading>{name ? `${name}: Units at a Loss` : 'Units at a Loss'}</Heading>
      <FundLines
        items={l.picks.map((p) => ({ ...p, short: p.label, shortLoss: p.short, longLoss: p.long }))}
        render={(p) => (
          <Line
            key={p.key}
            label={p.short}
            sub={`${units(num(p.units))} units from ${date(p.since)} · ${split({ short: p.shortLoss, long: p.longLoss })}${p.load >= 1 ? ` · ${money(p.load)} exit load` : ''}`}
            value={money(p.value)}
            valueSub={`${money(-(p.shortLoss + p.longLoss))} loss`}
            valueTone="text-stamp-red"
          />
        )}
      />
      <Line strong label="Loss That Could Be Booked" value={money(-l.loss)} />
      <Note>{booked.length ? `Already booked this year: ${booked.join(' and ')} gain.` : 'No net gain booked this year so far.'}</Note>
    </View>
  );
}

// Tax harvesting: the unused part of the yearly tax-free long-term gain, and the units that would fill it, per person.
export default function PortfolioHarvest({ rows, funds, owners, ledgers, taxClassFor, detailsFor, lockInFor, today, collapsible = false }) {
  const { money } = usePortfolioPrivacy();
  const people = owners
    .filter((owner) => funds.some((f) => ownerOf(f) === owner && ledgers[f.key]))
    .map((owner) => {
      const args = { rows, funds, ledgers, taxClassOf: taxClassFor, detailsOf: detailsFor, lockInOf: lockInFor, owner, today };
      return { owner, h: harvestPlan(args), l: lossPlan(args) };
    });
  const gain = people.reduce((a, p) => a + p.h.gain, 0);
  const loss = people.reduce((a, p) => a + p.l.loss, 0);
  const losing = people.filter((p) => p.l.picks.length);
  return (
    <FoldCard
      title="Tax Harvest Planner"
      subtitle="Use the tax-free long-term gain before 31 March"
      summary={people.length ? `${money(gain)} gain ready to use${loss < -0.5 ? ` · ${money(-loss)} loss` : ''}` : 'Needs transaction history'}
      collapsible={collapsible}
    >
      {people.length === 0 ? (
        <Note>{HISTORY_NEEDED}</Note>
      ) : (
        <View>
          {people.map(({ owner, h }) => (
            <Person key={owner} name={people.length > 1 ? owner : null} h={h} />
          ))}
          {losing.map(({ owner, l }) => (
            <Losses key={owner} name={people.length > 1 ? owner : null} l={l} />
          ))}
          {losing.length ? (
            <Note>
              A short-term loss can be set against short-term or long-term gain; a long-term loss only against long-term gain. Set against long-term gain that is already tax-free, it saves nothing.
              Unused loss can be carried forward for 8 years if the return is filed on time.
            </Note>
          ) : null}
          <Note>
            Worked out at the latest NAV; the price you get is set on the day you redeem, so leave a margin. Units bought back start again as short term. Shares you sold at a gain use the same limit and
            are not counted here. Stamp duty, STT and surcharge are left out.
          </Note>
        </View>
      )}
    </FoldCard>
  );
}
