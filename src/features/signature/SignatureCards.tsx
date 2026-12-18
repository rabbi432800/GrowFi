import { router, useIsFocused } from 'expo-router';
import { useMemo, useState } from 'react';
import type { PropsWithChildren } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';

import type { Ledger } from '../dashboard/ledger';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { typography } from '../theme/typography';
import { GrowFiIcon } from '../ui/GrowFiIcon';
import { dateKey, readPlan } from './plan';
import { calculatePulse, calculateSafeSpend, gardenProgress, scoreBand } from './calculations';
import { useSignatureText } from './copy';
import { SavingsGarden, stages } from './SavingsGarden';
import { nativeDriver, ProgressBar, PulseGauge, PulseIconMotion, useAnimatedNumber, useAppActive, useReducedMotion } from './SignatureMotion';

export function usePulseColors() {
  const { colors } = useAppTheme();
  return {
    attention: colors.error,
    improving: colors.warning,
    stable: colors.stable,
    healthy: colors.success,
  };
}

const bands = { attention: 'Needs Attention', improving: 'Improving', stable: 'Stable', healthy: 'Healthy' } as const;

export function PulseStatus({ score }: { score: number }) {
  const palette = usePulseColors();
  const { say } = useSignatureText();
  const band = scoreBand(score);
  return <Text style={[stylesForStatus.status, { color: palette[band] }]}>{say(bands[band])}</Text>;
}

const stylesForStatus = StyleSheet.create({ status: { fontWeight: '700', fontSize: 12, textAlign: 'center' } });

type FeatureHref = '/safe-spend' | '/pulse' | '/bloom';

function FeatureCard({ href, label, half, accent, animate, children }: PropsWithChildren<{
  href: FeatureHref; label: string; half?: boolean;
  accent?: boolean; animate: boolean;
}>) {
  const styles = useStyles();
  const [scale] = useState(() => new Animated.Value(1));

  function press(toValue: number) {
    if (!animate) return;
    Animated.timing(scale, { toValue, duration: 120, useNativeDriver: nativeDriver, isInteraction: false }).start();
  }

  return (
    <Animated.View style={[half && styles.half, { transform: [{ scale }] }]}>
      <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={() => router.push(href)}
        onPressIn={() => press(0.98)} onPressOut={() => press(1)}
        style={[styles.card, half ? styles.small : styles.wide, accent && styles.accent]}>
        {children}
      </Pressable>
    </Animated.View>
  );
}

function SafeValue({ value, animate, color }: { value: number; animate: boolean | null; color: string }) {
  const { formatAmount } = useSignatureText();
  const styles = useStyles();
  const shown = useAnimatedNumber(value, 520, animate);
  const formatted = formatAmount(shown);
  return (
    <Text style={[styles.amount, { color }]} numberOfLines={1} adjustsFontSizeToFit>
      <Text style={styles.symbol}>{formatted.slice(0, 1)}</Text>{formatted.slice(1)}
    </Text>
  );
}

export function SignatureCards({ ledger, now, visible, inViewport, onLayout }: {
  ledger: Ledger; now: Date; visible: boolean; inViewport: boolean; onLayout: (event: LayoutChangeEvent) => void;
}) {
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { say, formatAmount, number } = useSignatureText();
  const palette = usePulseColors();
  const focused = useIsFocused();
  const active = useAppActive();
  const reduce = useReducedMotion();
  const onScreen = focused && active && inViewport;
  const animate = onScreen && reduce === false;
  const countMotion = reduce === true ? false : onScreen && reduce === false ? true : null;
  const { safe, pulse, garden } = useMemo(() => {
    const plan = readPlan(ledger.signature);
    return { safe: calculateSafeSpend(ledger, now, plan), pulse: calculatePulse(ledger, now, plan), garden: gardenProgress(ledger, plan) };
  }, [ledger, now]);

  const safeNote = safe.days === null ? say('Set a budgeting period') : safe.available === null ? say('Insufficient data') : safe.income
    ? safe.days === 1 && safe.income === dateKey(now) ? say('Next income today') : say('Next income in {n} days', number(safe.days))
    : say('{n} budget days remaining', number(safe.days));
  const safeTone = safe.status === 'negative' ? palette.attention : safe.status === 'low' ? palette.improving : palette.healthy;
  const safeStatus = safe.days === null ? '' : safe.status === 'negative' ? say('Over budget') : safe.status === 'low' ? say('Low allowance') : '';
  const score = visible ? pulse.score : null;
  const show = visible ? '' : say('Hidden');
  const gardenStatus = !garden.target ? say('Set a savings goal') : garden.next === null ? say('All milestones reached') : say('{n}% to next level', number(garden.percent));

  return (
    <View style={styles.section} onLayout={onLayout}>
      <FeatureCard href="/safe-spend" label={`${say('GrowFi SafeSpend')}. ${visible && safe.daily !== null ? formatAmount(safe.daily) : show || safeNote}`}
        accent animate={animate}>
        <View style={[styles.headingIcon, styles.safeIcon]}>
          <GrowFiIcon name="shield" size={32} color={colors.icons.dashboard.shield} detailColor={colors.surface} />
        </View>
        <Text style={styles.title}>{say('GrowFi SafeSpend')}</Text>
        <View style={styles.allowance}>
          <Text style={styles.supportCenter}>{say('Safe to Spend Today')}</Text>
          {visible && safe.daily !== null ? <SafeValue value={safe.daily} animate={countMotion} color={safeTone} />
            : <Text style={styles.amount}>{visible ? '—' : '••••'}</Text>}
        </View>
        <Text style={styles.supportCenter}>{visible ? [safeStatus, safeNote].filter(Boolean).join(' · ') : show}</Text>
      </FeatureCard>
      <View style={styles.row}>
        <FeatureCard href="/pulse" label={`GrowFi Pulse. ${score !== null ? `${number(score)} / 100. ${say(bands[scoreBand(score)])}` : show || say('Insufficient data')}`}
          half animate={animate}>
          <View style={[styles.headingIcon, styles.pulseIcon]}>
            <PulseIconMotion score={score} animate={animate}>
              <GrowFiIcon name="pulse" size={32} color={colors.icons.dashboard.pulse} detailColor={colors.surface} />
            </PulseIconMotion>
          </View>
          <Text style={styles.title}>Pulse</Text>
          {score !== null ? (
            <>
              <PulseGauge score={score} track={colors.ink} color={colors.primary} animate={countMotion} formatter={number} ink={colors.ink} muted={colors.muted} />
              <PulseStatus score={score} />
            </>
          ) : <View style={styles.placeholder}>
            <Text style={styles.supportCenter}>{show || say('Insufficient data')}</Text></View>}
        </FeatureCard>
        <FeatureCard href="/bloom" label={`GrowFi Bloom. ${visible ? `${say('Level {n}', number(garden.earnedLevel))}. ${gardenStatus}` : show}`}
          half animate={animate}>
          <View style={[styles.headingIcon, styles.bloomIcon]}>
            <GrowFiIcon name="bloom" size={32} color={colors.icons.dashboard.bloom} />
          </View>
          <Text style={styles.title}>Bloom</Text>
          {visible ? (
            <>
              <SavingsGarden size={66} level={garden.earnedLevel} animate={animate} idle />
              <Text style={styles.supportCenter}>{garden.target || garden.earnedLevel > 1 ? say('Level {n}', number(garden.earnedLevel)) : say(stages[0])}</Text>
              <ProgressBar value={garden.percent} animate={countMotion} color={colors.primary} track={colors.ink} label={gardenStatus} />
              <Text style={styles.supportCenter}>{gardenStatus}</Text>
            </>
          ) : <View style={styles.placeholder}>
            <Text style={styles.supportCenter}>{show}</Text></View>}
        </FeatureCard>
      </View>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  section: { paddingHorizontal: 16, marginTop: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'stretch', gap: 12 },
  half: { flex: 1, minWidth: 0 },
  card: { padding: 14, borderRadius: 19, borderBottomWidth: 1, backgroundColor: colors.surface,
    borderBottomColor: colors.cardDivider, gap: 5 },
  wide: { minHeight: 118, justifyContent: 'center', gap: 4 },
  small: { minHeight: 164, flex: 1, justifyContent: 'space-between', gap: 2 },
  accent: { backgroundColor: colors.highlighted },
  headingIcon: { alignSelf: 'center', width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  safeIcon: { backgroundColor: `${colors.icons.dashboard.shield}18` },
  pulseIcon: { backgroundColor: `${colors.icons.dashboard.pulse}18` },
  bloomIcon: { backgroundColor: `${colors.icons.dashboard.bloom}18` },
  title: { color: colors.ink, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  allowance: { alignItems: 'center' },
  amount: { ...typography.amount, color: colors.ink, lineHeight: 27, maxWidth: '100%', textAlign: 'center' },
  symbol: { fontSize: 17 },
  supportCenter: { color: colors.muted, fontSize: 12, lineHeight: 15, fontWeight: '600', textAlign: 'center' },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 8 },
}));
