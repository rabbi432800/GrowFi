import { headerFrame, pageContent, spacing } from '../theme/spacing';
import { Feather } from '@react-native-vector-icons/feather';
import { router } from 'expo-router';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useLanguage } from '../i18n/LanguageProvider';
import { ProgressBar, useReducedMotion } from '../signature/SignatureMotion';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { dashboardType, typography } from '../theme/typography';
import { balance, priorities, status, type Dream } from './model';

export function openDream(id: string) {
  router.push({ pathname: '/dream-goal', params: { id } });
}

export function goalPercent(ratio: number) {
  return ratio >= 1 ? 100 : Math.min(99.99, Math.round(ratio * 10000) / 100);
}

const solidIcons: Record<Dream['icon'], string> = {
  star: 'M12 1 15.4 8 23 9 17.5 14.4 19 22 12 18.4 5 22 6.5 14.4 1 9 8.6 8Z',
  home: 'M1 11 12 2 23 11H20V22H14V15H10V22H4V11Z',
  'book-open': 'M2 4Q7 2 11 5V21Q7 18 2 20ZM13 5Q17 2 22 4V20Q17 18 13 21Z',
  briefcase: 'M8 6V3H16V6H22V12H14V11H10V12H2V6ZM10 6H14V5H10ZM2 14H10V15H14V14H22V21H2Z',
  map: 'M2 6 8 3V19L2 22ZM10 3 15 5V21L10 19ZM17 5 22 2V18L17 21Z',
  truck: 'M1 5H14V16H16V9H20L23 13V18H21A3 3 0 0 1 15 18H9A3 3 0 0 1 3 18H1Z',
  monitor: 'M2 3H22V17H14V19H18V21H6V19H10V17H2Z',
  heart: 'M12 22C8 18 1 14 1 8A6 6 0 0 1 12 5A6 6 0 0 1 23 8C23 14 16 18 12 22Z',
  shield: 'M12 1 21 5V11Q21 18 12 23Q3 18 3 11V5Z',
  globe: [
    'M2.52 7.5A10.5 10.5 0 0 1 8.93 1.96Q7.36 4 6.8 7.5Z',
    'M8.45 7.5C9.8 -.5 14.2 -.5 15.55 7.5Z',
    'M17.2 7.5Q16.64 4 15.07 1.96A10.5 10.5 0 0 1 21.48 7.5Z',
    'M1.91 9.1H6.57Q6.27 12 6.57 14.9H1.91A10.5 10.5 0 0 1 1.91 9.1Z',
    'M8.18 9.1H15.82Q16.18 12 15.82 14.9H8.18Q7.82 12 8.18 9.1Z',
    'M17.43 9.1H22.09A10.5 10.5 0 0 1 22.09 14.9H17.43Q17.73 12 17.43 9.1Z',
    'M2.52 16.5H6.8Q7.36 20 8.93 22.04A10.5 10.5 0 0 1 2.52 16.5Z',
    'M8.45 16.5H15.55C14.2 24.5 9.8 24.5 8.45 16.5Z',
    'M17.2 16.5H21.48A10.5 10.5 0 0 1 15.07 22.04Q16.64 20 17.2 16.5Z',
  ].join(' '),
};

function DashboardIcon({ name, color }: { name: Dream['icon']; color: string }) {
  return <Svg width={28} height={28} viewBox="0 0 24 24" accessible={false}>
    <Path d={solidIcons[name]} fill={color} fillRule="evenodd" />
  </Svg>;
}

export function DreamCard({ goal, visible = true, compact = false }: { goal: Dream; visible?: boolean; compact?: boolean }) {
  const s = useDreamStyles();
  const { colors } = useAppTheme();
  const { translateLabel: text, formatAmount, formatLoanDate, locale } = useLanguage();
  const reduced = useReducedMotion();
  const saved = balance(goal);
  const pct = goalPercent(saved / goal.target);
  const thumbnail = goal.cover ? <Image source={{ uri: goal.cover }} style={s.tile} /> :
    compact ? <DashboardIcon name={goal.icon} color={colors.primary} /> :
    <View style={s.tile}><Feather name={goal.icon} color={colors.primary} size={22} /></View>;
  const progress = <ProgressBar value={pct} color={colors.primary} track="#F5A3C755" animate={reduced === false} label={goal.name} />;
  if (compact) {
    return (
      <Pressable accessibilityRole="link" onPress={() => openDream(goal.id)}
        style={({ pressed }) => [s.row, s.goalRow, pressed && s.dim]}>
        {thumbnail}
        <View style={s.flex}>
          <View style={s.row}>
            <Text style={[s.dashboardLabel, s.flex]} numberOfLines={2}>{goal.name}</Text>
            <Text style={s.dashboardPercentage}>{pct.toLocaleString(locale)}%</Text>
          </View>
          {progress}
          {visible && <Text style={s.caption}>{formatAmount(saved)} / {formatAmount(goal.target)}</Text>}
        </View>
      </Pressable>
    );
  }
  return (
    <Pressable accessibilityRole="link" onPress={() => openDream(goal.id)} style={({ pressed }) => [s.card, pressed && s.dim]}>
      <View style={s.row}>
        {thumbnail}
        <View style={s.flex}>
          <Text style={s.title} numberOfLines={2}>{goal.name}</Text>
          <Text style={s.caption}>{text(status(goal))} · {goal.due ? formatLoanDate(goal.due) : text('No deadline')}</Text>
        </View>
        <Feather name="chevron-right" size={17} color={colors.ink} />
      </View>
      <View style={s.between}>
        <Text style={s.bold}>{visible ? formatAmount(saved) + ' / ' + formatAmount(goal.target) : '••••••'}</Text>
        <Text style={s.emphasis}>{pct.toLocaleString(locale)}%</Text>
      </View>
      {progress}
      <View style={s.between}>
        <Text style={s.caption}>{text(goal.category)}</Text>
        <Text style={s.caption}>{saved > goal.target ? text('Above target') : text('Remaining')} · {formatAmount(Math.abs(goal.target - saved))}</Text>
      </View>
    </Pressable>
  );
}

export function DashboardCardHeader({ title, href }: { title: string; href: '/dream-goals' | '/investments' }) {
  const { t } = useLanguage();
  const s = useDreamStyles();
  const { colors } = useAppTheme();
  return <View style={s.row}>
    <Text accessibilityRole="header" style={[s.dashboardHeading, s.flex]}>{title}</Text>
    <Pressable accessibilityRole="link" accessibilityLabel={t('View all') + ' · ' + title}
      style={s.link} onPress={() => router.push(href)}>
      <Feather name="arrow-right" size={21} color={colors.primary} />
    </Pressable>
  </View>;
}

export function DreamDashboard({ goals, visible }: { goals: Dream[]; visible: boolean }) {
  const { t } = useLanguage();
  const s = useDreamStyles();
  const { colors } = useAppTheme();
  const active = goals.filter(g => status(g) === 'Active').sort((a, b) =>
    priorities.indexOf(a.priority) - priorities.indexOf(b.priority) ||
    (a.due || '9999').localeCompare(b.due || '9999'));
  return (
    <View style={[s.card, s.dashboard]}>
      <DashboardCardHeader title={t('Dream Goals')} href="/dream-goals" />
      {active.map(g => <DreamCard goal={g} key={g.id} compact visible={visible} />)}
      {!active.length && <Pressable accessibilityRole="link" style={[s.row, s.goalRow]}
        onPress={() => router.push({ pathname: '/dream-goals', params: { create: '1' } })}>
        <DashboardIcon name="star" color={colors.primary} />
        <View style={s.flex}>
          <Text style={s.dashboardLabel}>{t(goals.length ? 'Add new dream goal' : 'Create your first dream goal')}</Text>
          <Text style={s.caption}>{t('Dream it. Save for it. Achieve it.')}</Text>
        </View>
        <Feather name="plus" size={20} color={colors.primary} />
      </Pressable>}
    </View>
  );
}

export const useDreamStyles = createThemedStyles(c => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  header: headerFrame,
  content: { ...pageContent, gap: spacing.group },
  dashboardHeading: { ...dashboardType.heading, color: c.ink },
  dashboardLabel: { ...dashboardType.label, color: c.ink, flexShrink: 1 },
  dashboardPercentage: { ...dashboardType.percentage, color: c.ink === '#FFFFFF' ? '#F5A3C7' : '#831843' },
  goalRow: { minHeight: 48 },
  dashboard: {
    marginTop: 12, marginHorizontal: -12, paddingHorizontal: 12, paddingTop: 6,
    borderWidth: 0, borderBottomWidth: 1, borderBottomColor: c.cardDivider,
  },
  card: { backgroundColor: c.surface, borderWidth: 1, borderColor: c.cardDivider, borderRadius: 18, padding: spacing.card, gap: spacing.group },
  soft: { backgroundColor: '#F5A3C714', borderColor: '#F5A3C765' },
  hero: { backgroundColor: '#831843', borderRadius: 22, padding: 18, gap: 14 },
  white: { color: '#FFFFFF', fontSize: 14, fontWeight: '600' },
  big: { ...typography.amount, color: '#FFFFFF' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  between: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  flex: { flex: 1, minWidth: 0, gap: 4 },
  tile: { backgroundColor: '#F5A3C735', width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 14 },
  heading: { ...typography.toolbarTitle, color: c.ink },
  title: { ...typography.cardTitle, color: c.ink },
  bold: { ...typography.rowAmount, color: c.ink, flexShrink: 1 },
  emphasis: { ...typography.field, color: c.ink === '#FFFFFF' ? '#F5A3C7' : '#831843' },
  caption: { color: c.ink, opacity: 0.72, ...typography.caption, flexShrink: 1 },
  dim: { opacity: 0.55 },
  link: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -10 },
  iconCover: { height: 118, backgroundColor: '#831843', overflow: 'hidden', alignItems: 'center', justifyContent: 'center', borderRadius: 20 },
  orbit: { position: 'absolute', width: 190, height: 190, borderRadius: 95, borderWidth: 1, borderColor: '#F5A3C735', backgroundColor: '#E2136E25' },
  innerOrbit: { position: 'absolute', width: 90, height: 90, borderRadius: 45, backgroundColor: '#E2136E', borderWidth: 1, borderColor: '#F5A3C780' },
  cover: { width: '100%', height: 146, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#831843' },
  center: { alignItems: 'center', gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { borderRadius: 13, paddingHorizontal: 12, minHeight: 44, justifyContent: 'center', alignItems: 'center',
    borderWidth: 1, borderColor: c.cardDivider, maxWidth: '100%' },
  picked: { backgroundColor: c.primary, borderColor: c.primary },
  input: { color: c.ink, fontSize: 15, minHeight: 46, borderRadius: 12, paddingHorizontal: 12, backgroundColor: c.ink + '0B' },
  field: { gap: 5, marginVertical: 3 },
  separator: { borderTopWidth: 1, borderColor: c.cardDivider, paddingTop: 12, gap: 6 },
  error: { ...typography.supporting, color: c.error, paddingVertical: 8 },
}));
