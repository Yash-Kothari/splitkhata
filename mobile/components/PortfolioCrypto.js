import { View, Text, Pressable } from 'react-native';
import { FoldCard, Line, Note } from './PortfolioRows';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { formatShortDate } from '../lib/portfolio';
import { gainClass, signedPct } from './PortfolioSummary';

const quantity = (n) => Number(n).toLocaleString('en-IN', { maximumFractionDigits: 8 });

// The coins held on the exchange, at the prices of the last import (see lib/crypto.js).
export default function PortfolioCrypto({ crypto, multi = false, onEdit, collapsible = false }) {
  const { money, signed, units } = usePortfolioPrivacy();
  const { value, valueUsdt, invested, pnl, pnlPct, listed, hidden, unknownCost, asOf, stale, rates } = crypto;
  return (
    <FoldCard title="Crypto" subtitle="Coins held on Binance" summary={money(value)} collapsible={collapsible}>
      <Text className="font-mono-bold text-2xl text-ink">{money(value)}</Text>
      <Text className="font-mono text-xs text-muted-text">{units(valueUsdt.toLocaleString('en-IN', { maximumFractionDigits: 2 }))} USDT</Text>
      {pnl == null ? null : (
        <Text className={`font-mono text-xs ${gainClass(pnl)}`}>
          {signed(pnl)}
          {pnlPct == null ? '' : ` (${signedPct(pnlPct)})`} on {money(invested)} invested
        </Text>
      )}
      <View className="mt-2">
        {listed.map((r) => (
          <Line
            key={`${r.owner}:${r.asset}`}
            label={r.asset}
            sub={[units(quantity(r.qty)), multi ? r.owner : null, r.wallets?.join(', ')].filter(Boolean).join(' · ')}
            value={money(r.value)}
            valueSub={r.pnl == null ? null : `${signed(r.pnl)}${r.pnlPct == null ? '' : ` (${signedPct(r.pnlPct)})`}`}
            valueTone={r.pnl == null ? undefined : gainClass(r.pnl)}
          />
        ))}
      </View>
      {hidden ? <Note>{hidden === 1 ? '1 tiny balance is' : `${hidden} tiny balances are`} counted but not listed.</Note> : null}
      <Note tone={stale ? 'text-mustard' : undefined}>
        Prices as of {formatShortDate(asOf)} {asOf.slice(0, 4)}, at {rates.map((r) => `₹${r.usdtInr}${rates.length > 1 ? ` (${r.owner})` : ''}`).join(', ')} a USDT. They change only when you import again.
      </Note>
      {unknownCost.length ? <Note>{pnl == null ? 'Add what you invested to see profit and loss.' : `Profit and loss leaves out ${unknownCost.join(', ')}: no invested amount.`}</Note> : null}
      <Pressable onPress={onEdit} accessibilityRole="button" className="self-start mt-3 min-h-10 px-3.5 rounded-lg border border-ink/15 bg-paper items-center justify-center">
        <Text className="font-body-semibold text-xs text-ink">Rate & Invested Amounts</Text>
      </Pressable>
    </FoldCard>
  );
}
