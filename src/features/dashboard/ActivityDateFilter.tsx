import { Feather } from '@react-native-vector-icons/feather';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useLanguage } from '../i18n/LanguageProvider';
import { dateKey } from '../signature/plan';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';

export type ActivityDates = { from: Date; to: Date };

export function activityDateLabel({ from, to }: ActivityDates, format: Intl.DateTimeFormat) {
  return from.getTime() === to.getTime() ? format.format(from) : format.format(from) + ' – ' + format.format(to);
}

export function ActivityDateFilter({ value, now, onSelect, children }: {
  value: ActivityDates | null;
  now: Date;
  onSelect: (date: ActivityDates | null) => void;
  children: React.ReactNode;
}) {
  const { t, locale, fullDateLabel, monthLabel } = useLanguage();
  const { colors } = useAppTheme();
  const s = useStyles();
  const [month, setMonth] = useState<Date | null>(null);
  const [range, setRange] = useState(false);
  const [from, setFrom] = useState<Date | null>(null);
  const [to, setTo] = useState<Date | null>(null);

  function openCalendar() {
    const multiple = !!value && value.from.getTime() !== value.to.getTime();
    setRange(multiple);
    setFrom(multiple ? value.from : null);
    setTo(multiple ? value.to : null);
    setMonth(value?.from ?? now);
  }

  function pick(date: Date) {
    if (!range) return onSelect({ from: date, to: date });
    if (!from || to) {
      setFrom(date);
      setTo(null);
    } else if (date < from) {
      setFrom(date);
      setTo(from);
    } else {
      setTo(date);
    }
  }

  const weekdays = useMemo(() => {
    const format = new Intl.DateTimeFormat(locale, { weekday: 'short' });
    return Array.from({ length: 7 }, (_, i) => format.format(new Date(2024, 0, 1 + i)));
  }, [locale]);
  const label = value ? activityDateLabel(value, fullDateLabel) : t('All dates');
  if (!month) return (
    <>
      <Pressable accessibilityRole="button" accessibilityLabel={t('Date') + ', ' + label}
        onPress={openCalendar} style={s.trigger}>
        <Feather name="calendar" color={colors.primary} size={16} accessible={false} />
        <Text style={s.label}>{t('Date')}</Text>
        <Text style={s.secondary}>{label}</Text>
        <Feather name="chevron-right" size={15} color={colors.ink} accessible={false} />
      </Pressable>
      {children}
    </>
  );

  const year = month.getFullYear();
  const index = month.getMonth();
  const offset = (new Date(year, index, 1).getDay() + 6) % 7;
  const days = new Date(year, index + 1, 0).getDate();
  const start = range ? from : value?.from;
  const end = range ? to : null;
  const today = dateKey(now);
  return (
    <View>
      <View style={s.tabs}>
        {(['Single date', 'Date range'] as const).map(option => {
          const multiple = option === 'Date range';
          const active = multiple === range;
          return (
            <Pressable key={option} accessibilityRole="tab" accessibilityState={{ selected: active }}
              onPress={() => setRange(multiple)} style={[s.tab, active && s.tabSelected]}>
              <Text style={[s.tabLabel, active && s.tabActive]}>{t(option)}</Text>
            </Pressable>
          );
        })}
      </View>
      {range && (
        <View style={s.dates} accessibilityLiveRegion="polite">
          <Text style={s.date}>{t('From date')}{'\n'}{from ? fullDateLabel.format(from) : '—'}</Text>
          <Feather name="arrow-right" size={15} color={colors.primary} accessible={false} />
          <Text style={s.date}>{t('To date')}{'\n'}{to ? fullDateLabel.format(to) : '—'}</Text>
        </View>
      )}
      <View style={s.row}>
        <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} onPress={() => setMonth(null)} style={s.arrow}>
          <Feather name="arrow-left" size={18} color={colors.ink} />
        </Pressable>
        <Text accessibilityLiveRegion="polite" style={s.label}>{monthLabel.format(month)}</Text>
        {([-1, 1] as const).map(step => (
          <Pressable key={step} accessibilityRole="button" style={s.arrow}
            accessibilityLabel={t(step < 0 ? 'Previous month' : 'Next month')}
            onPress={() => setMonth(new Date(year, index + step, 1))}>
            <Feather name={step < 0 ? 'chevron-left' : 'chevron-right'} size={18} color={colors.ink} />
          </Pressable>
        ))}
      </View>
      <View style={s.grid}>
        {weekdays.map(day => <Text key={day} numberOfLines={1} adjustsFontSizeToFit style={s.weekday}>{day}</Text>)}
        {Array.from({ length: offset }, (_, i) => <View key={'blank' + i} style={s.cell} />)}
        {Array.from({ length: days }, (_, i) => {
          const date = new Date(year, index, i + 1);
          const key = dateKey(date);
          const endpoint = date.getTime() === start?.getTime() || date.getTime() === end?.getTime();
          const inside = !!start && !!end && date > start && date < end;
          return (
            <Pressable key={key} accessibilityRole="button" accessibilityLabel={fullDateLabel.format(date)}
              accessibilityState={{ selected: endpoint || inside }} style={s.cell} onPress={() => pick(date)}>
              <Text style={[s.day, key === today && s.today, inside && s.inside, endpoint && s.active]}>
                {(i + 1).toLocaleString(locale)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View style={s.actions}>
        <Pressable accessibilityRole="button" style={s.action} onPress={() => onSelect(null)}>
          <Text style={s.secondary}>{t('All dates')}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" style={s.action} onPress={() => pick(new Date(now.getFullYear(), now.getMonth(), now.getDate()))}>
          <Text style={s.secondary}>{t('Today')}</Text>
        </Pressable>
        {range && (
          <Pressable accessibilityRole="button" disabled={!from || !to}
            style={[s.action, s.apply, (!from || !to) && s.disabled]}
            onPress={() => from && to && onSelect({ from, to })}>
            <Text style={s.tabActive}>{t('Apply')}</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  tabs: { flexDirection: 'row', padding: 3, backgroundColor: colors.ink + '0D', borderRadius: 13 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 42, borderRadius: 10 },
  tabLabel: { color: colors.ink, fontSize: 13, fontWeight: '600' },
  tabSelected: { backgroundColor: colors.primary },
  tabActive: { color: colors.onPrimary, fontSize: 13, fontWeight: '600' },
  dates: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, marginTop: 6 },
  date: { flex: 1, textAlign: 'center', fontSize: 13, lineHeight: 20, color: colors.ink },
  inside: { backgroundColor: colors.primary + '20' },
  apply: { backgroundColor: colors.primary, borderRadius: 12, paddingHorizontal: 16 },
  disabled: { opacity: 0.45 },
  trigger: { flexDirection: 'row', alignItems: 'center', minHeight: 46, paddingHorizontal: 12, gap: 9,
    backgroundColor: colors.ink + '09', borderRadius: 12, marginBottom: 6 },
  label: { color: colors.ink, fontSize: 14, fontWeight: '600', flex: 1 },
  secondary: { color: colors.ink, opacity: 0.72, fontSize: 13, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  weekday: { width: '14.28%', textAlign: 'center', fontSize: 11, color: colors.ink, opacity: 0.65, paddingVertical: 9 },
  cell: { width: '14.28%', minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  day: { minWidth: 32, fontSize: 14, textAlign: 'center', paddingVertical: 7, borderRadius: 12, overflow: 'hidden', color: colors.ink },
  today: { backgroundColor: colors.primary + '1A', fontWeight: '700' },
  active: { backgroundColor: colors.primary, color: colors.onPrimary, fontWeight: '700' },
  actions: { paddingTop: 8, flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderColor: colors.cardDivider, marginTop: 8 },
  action: { minHeight: 44, paddingHorizontal: 9, justifyContent: 'center', flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
}));
