import { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import Explain from './PortfolioExplain';
import { FoldCard, Line, Note, Heading, HISTORY_NEEDED } from './PortfolioRows';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { formatShortDate, nameTwins } from '../lib/portfolio';
import { signedPct, gainClass } from './PortfolioSummary';
import { XIRR_MIN_DAYS } from '../lib/portfolioLedger';

const rate = (v) => (v == null ? '-' : signedPct(v));
const since = (iso) => `since ${formatShortDate(iso)} ${iso.slice(0, 4)}`;

const EACH_END = 3;

const row = (f) => <Line key={f.key} label={f.short} sub={since(f.since)} value={rate(f.xirr)} tone={f.xirr == null ? 'text-muted-text' : gainClass(f.xirr)} />;

// A long list shows both ends, so the weakest funds are never the hidden ones.
function Ends({ funds }) {
  const [all, setAll] = useState(false);
  const named = nameTwins(funds);
  const rated = named.filter((f) => f.xirr != null);
  const short = rated.length > EACH_END * 2;
  return (
    <View>
      {!short || all ? (
        named.map(row)
      ) : (
        <>
          <Heading>Strongest</Heading>
          {rated.slice(0, EACH_END).map(row)}
          <Heading>Weakest</Heading>
          {rated.slice(-EACH_END).reverse().map(row)}
        </>
      )}
      {short ? (
        <Pressable onPress={() => setAll((v) => !v)} accessibilityRole="button" className="self-start mt-2 min-h-8 px-3 rounded-lg border border-ink/15 bg-paper items-center justify-center">
          <Text className="font-body-semibold text-xs text-ink">{all ? 'Show Fewer' : `Show All ${named.length}`}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// The yearly return (XIRR): what a steady rate would have to be for each rupee, from the day it went in, to become what
// came out and what is held now.
export default function PortfolioReturns({ returns, collapsible = false }) {
  const { money, signed } = usePortfolioPrivacy();
  const { funds, total, missing, estimated } = returns;
  const none = funds.length === 0 && !total.since;
  const coveragePct = total.totalValue > 0 ? Math.round((total.value / total.totalValue) * 100) : null;
  const coverageNote = missing.length && coveragePct != null ? `Covers ${money(total.value)} of ${money(total.totalValue)} (${coveragePct}%)` : null;
  return (
    <FoldCard
      title="Annual Return"
      subtitle="XIRR: allows for when each rupee went in"
      summary={total.xirr != null ? `${rate(total.xirr)} a year` : none ? 'Needs transaction history' : 'Too new to say'}
      collapsible={collapsible}
      defaultOpen
    >
      {none ? (
        <Note>{HISTORY_NEEDED}</Note>
      ) : (
        <View>
          <Line
            strong
            label={missing.length ? 'Funds With History' : 'All Funds'}
            sub={[total.since ? since(total.since) : null, coverageNote].filter(Boolean).join(' · ') || null}
            value={rate(total.xirr)}
            tone={total.xirr == null ? 'text-ink' : gainClass(total.xirr)}
            valueSub={`${signed(total.gain)} gain`}
          />
          <Ends funds={funds} />
          <Explain terms={['xirr']} />
          <Note>
            A dash means under {XIRR_MIN_DAYS} days. The total includes funds you have since sold. Direct stocks are not included.
            {estimated ? ' Purchases after the statement date are estimated from later imports and your SIP plan.' : ''}
          </Note>
          {missing.length ? <Note tone="text-mustard">No history yet: {missing.join(', ')}.</Note> : null}
        </View>
      )}
    </FoldCard>
  );
}
