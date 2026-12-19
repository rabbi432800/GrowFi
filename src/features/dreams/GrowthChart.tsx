import { Feather } from '@react-native-vector-icons/feather';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { useLanguage } from '../i18n/LanguageProvider';
import { useAppTheme } from '../theme/AppThemeProvider';
import { growth, intervals } from './analytics';
import { useDreamStyles } from './Cards';
import { Choices } from './Forms';
import type { Dream } from './model';

export function GrowthChart({ goal, now }: { goal: Dream; now: Date }) {
  const s = useDreamStyles();
  const { colors } = useAppTheme();
  const { translateLabel: text, formatAmount, formatLoanDate, locale } = useLanguage();
  const [interval, setIntervalType] = useState<typeof intervals[number]>('Monthly');
  const [offset, setOffset] = useState(0);
  const [point, setPoint] = useState(5);
  const data = growth(goal, interval, now, offset);
  const max = Math.max(goal.target, ...data.map(row => row.actual));
  const x = (i: number) => i * 50 + 25;
  const y = (v: number) => 128 - 112 * v / max;
  const format = new Intl.DateTimeFormat(locale, interval === 'Yearly' ? { year: 'numeric' }
    : interval === 'Monthly' ? { month: 'short' } : { month: 'numeric', day: 'numeric' });
  const selected = data[point];
  const back = data[0].start > goal.start;
  return <View style={s.card}>
    <Text style={s.title}>{text('Savings growth')}</Text>
    <Choices values={intervals} value={interval} select={v => { setOffset(0); setPoint(5); setIntervalType(v); }} />
    <View style={s.between}>
      <Pressable accessibilityRole="button" accessibilityLabel={text('Previous period')} disabled={!back}
        style={[s.chip, !back && s.dim]} onPress={() => setOffset(offset - 1)}>
        <Feather name="chevron-left" color={colors.ink} size={18} />
      </Pressable>
      <Text style={s.caption}>{formatLoanDate(data[0].start)} – {formatLoanDate(data[5].end)}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={text('Next period')} disabled={!offset}
        style={[s.chip, !offset && s.dim]} onPress={() => setOffset(offset + 1)}>
        <Feather name="chevron-right" color={colors.ink} size={18} />
      </Pressable>
    </View>
    <View>
      <Svg width="100%" height={140} viewBox="0 0 300 140" preserveAspectRatio="none">
        {[0, .25, .5, .75, 1].map(f => <Line key={f} x1={0} x2={300} y1={y(max*f)} y2={y(max*f)} stroke={colors.cardDivider} />)}
        <Line x1={0} x2={300} y1={y(goal.target)} y2={y(goal.target)} stroke={colors.chart.remaining} strokeWidth={2} strokeDasharray="4 4" />
        <Line x1={x(point)} x2={x(point)} y1={8} y2={130} stroke={colors.ink} opacity={0.18} />
        {(['planned', 'actual'] as const).map(k => <Polyline key={k} fill="none" stroke={k === 'actual' ? colors.primary : colors.chart.savings}
          strokeWidth={3} strokeLinejoin="round" points={data.map((v, i) => x(i) + ',' + y(v[k])).join(' ')} />)}
        {data.map((item, i) => <Circle key={i} cx={x(i)} cy={y(item.actual)} r={point === i ? 5 : 3} fill={colors.primary} />)}
      </Svg>
      <View style={{ flexDirection: 'row' }}>
        {data.map((item, i) => <Pressable key={item.start} accessibilityRole="button" accessibilityState={{ selected: i === point }}
          accessibilityLabel={formatLoanDate(item.end)} style={{ flex: 1, alignItems: 'center', minHeight: 44, justifyContent: 'center' }}
          onPress={() => setPoint(i)}>
          <Text adjustsFontSizeToFit numberOfLines={1} style={i === point ? s.emphasis : s.caption}>
            {format.format(new Date(item.start + 'T12:00:00'))}
          </Text>
        </Pressable>)}
      </View>
    </View>
    <Text style={s.caption}>{formatLoanDate(selected.end)}</Text>
    {([['Actual', selected.actual, colors.primary], ['Planned', selected.planned, colors.chart.savings], ['Target amount', goal.target, colors.chart.remaining]] as const)
      .map(([label, value, color]) => <View key={label} style={s.row}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: color }} />
        <Text style={[s.caption, s.flex]}>{text(label)}</Text>
        <Text style={s.bold}>{formatAmount(value)}</Text>
      </View>)}
  </View>;
}
