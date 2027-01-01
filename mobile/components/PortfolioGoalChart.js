import { useState } from 'react';
import { View, Text } from 'react-native';
import LineChart, { useChartColors } from './PortfolioLineChart';
import { usePortfolioPrivacy } from '../lib/PortfolioPrivacyContext';
import { goalPath } from '../lib/goals';

function Key({ colour, label }) {
  return (
    <View className="flex-row items-center gap-1.5">
      <View style={{ width: 14, height: 3, borderRadius: 2, backgroundColor: colour }} />
      <Text className="font-body text-2xs text-muted-text">{label}</Text>
    </View>
  );
}

// The goal's money year by year at the assumed return, against the amount wanted by then.
export default function PortfolioGoalChart({ goal, today }) {
  const { money, compact } = usePortfolioPrivacy();
  const c = useChartColors();
  const [selected, setSelected] = useState(null);
  const points = goalPath(goal, today);
  if (points.length < 3) return null;
  const n = points.length;
  const sel = selected != null && selected < n ? selected : n - 1;
  const at = points[sel];
  const label = (p, i) => (i === 0 ? 'Today' : String(p.year));
  return (
    <View className="mt-2">
      <View className="flex-row flex-wrap mb-1" style={{ gap: 12 }}>
        <Key colour={c.gain} label="Projected" />
        <Key colour={c.mustard} label="Goal" />
      </View>
      <LineChart
        zeroLine
        series={[
          { key: 'goal', color: c.mustard, width: 1.5, dash: '4 3', values: points.map((p) => p.wanted) },
          { key: 'projected', color: c.gain, width: 2, values: points.map((p) => p.value) },
        ]}
        xLabels={[String(points[0].year), String(points[n - 1].year)]}
        formatY={compact}
        selected={sel}
        onSelect={setSelected}
        labelOf={(i) => `${label(points[i], i)}: ${money(points[i].value)}`}
      />
      <Text className="font-body text-xs text-ink mt-1">
        {sel === 0 ? 'Today' : `End of ${at.year}`}: <Text className="font-mono-bold">{money(at.value)}</Text>
        <Text className="text-muted-text"> · {Math.floor((at.value / at.wanted) * 100)}% of the goal</Text>
      </Text>
    </View>
  );
}
