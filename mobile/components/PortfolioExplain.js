import { useState } from 'react';
import { View, Text, Pressable } from 'react-native';

// One line each for the words these cards cannot avoid. Tap a word to read it.
const TERMS = {
  xirr: ['XIRR', 'The steady yearly rate that turns each rupee, from the day it went in, into what came out and what is held now.'],
  longTerm: ['Long Term', 'Equity units held more than 12 months (most others, 24). Their gain is taxed at a lower rate, with a yearly tax-free part for equity.'],
  shortTerm: ['Short Term', 'Units sold before they count as long term. Their gain is taxed at a higher rate.'],
  exitLoad: ['Exit Load', 'A fee the fund takes if units are redeemed soon after buying.'],
  lockIn: ['Lock-In', 'Time during which units cannot be redeemed at all, such as three years for a tax-saver (ELSS) fund.'],
  drawdown: ['Worst Fall', 'The biggest drop from a high point to a later low.'],
  volatility: ['Yearly Swing', 'How widely the value usually moves in a year, up or down. Higher means a rougher ride.'],
};

export default function Explain({ terms }) {
  const [open, setOpen] = useState(null);
  return (
    <View className="mt-2">
      <View className="flex-row flex-wrap gap-1.5">
        {terms.map((k) => (
          <Pressable
            key={k}
            onPress={() => setOpen((v) => (v === k ? null : k))}
            accessibilityRole="button"
            accessibilityLabel={`What is ${TERMS[k][0]}?`}
            className={`min-h-8 px-2.5 rounded-lg border items-center justify-center ${open === k ? 'border-ink/30 bg-ink/5' : 'border-ink/10 bg-paper'}`}
          >
            <Text className="font-body text-2xs text-muted-text">ⓘ {TERMS[k][0]}</Text>
          </Pressable>
        ))}
      </View>
      {open ? <Text className="font-body text-xs text-ink mt-1.5">{TERMS[open][1]}</Text> : null}
    </View>
  );
}
