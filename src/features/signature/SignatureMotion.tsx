import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, AppState, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { typography } from '../theme/typography';

export const nativeDriver = Platform.OS !== 'web';

export function useReducedMotion() {
  const [reduce, setReduce] = useState<boolean | null>(null);
  useEffect(() => {
    let pending = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      pending = false;
      setReduce(value);
    });
    AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (pending) setReduce(value);
    }).catch(() => {});
    return () => { pending = false; subscription.remove(); };
  }, []);
  return reduce;
}

export function useAppActive() {
  const [active, setActive] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => setActive(state === 'active'));
    return () => subscription.remove();
  }, []);
  return active;
}

export function useAnimatedNumber(target: number, duration: number, animate: boolean | null, delay = 0) {
  const [current, setCurrent] = useState(0);
  const [value] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (animate === null) return;
    const listener = value.addListener(({ value: step }) => setCurrent(Math.round(step)));
    if (!animate) {
      value.setValue(target);
      return () => value.removeListener(listener);
    }
    const animation = Animated.timing(value, {
      toValue: target, duration, delay, useNativeDriver: false, isInteraction: false, easing: Easing.out(Easing.cubic),
    });
    animation.start();
    return () => { value.removeListener(listener); animation.stop(); };
  }, [animate, delay, duration, target, value]);
  return animate === false ? target : current;
}

export function PulseGauge({ score, color, track, size = 80, animate, formatter, ink, muted }: {
  score: number; color: string; track: string; size?: number; animate: boolean | null;
  formatter: (value: number) => string; ink: string; muted: string;
}) {
  const shown = useAnimatedNumber(score, 700, animate);
  const circumference = 2 * Math.PI * 43;
  return (
    <View style={[styles.gauge, { width: size, height: size }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Circle cx={50} cy={50} r={43} stroke={track} strokeWidth={8} fill="none" />
        {shown > 0 && <Circle cx={50} cy={50} r={43} stroke={color} strokeWidth={8} fill="none"
          strokeDasharray={[circumference, circumference]} strokeDashoffset={circumference * (1 - shown / 100)}
          strokeLinecap="round" rotation={-90} originX={50} originY={50} />}
      </Svg>
      <View style={styles.gaugeText}>
        <Text allowFontScaling={false} style={[size > 100 ? typography.prominentAmount : typography.metric, { color: ink }]}>{formatter(shown)}</Text>
        <Text allowFontScaling={false} style={{ color: muted, fontSize: size > 100 ? 13 : 10 }}>/ {formatter(100)}</Text>
      </View>
    </View>
  );
}

export function ProgressBar({ value, color, track, animate, delay, label }: {
  value: number; color: string; track: string; animate: boolean | null; delay?: number; label: string;
}) {
  const shown = useAnimatedNumber(value, 520, animate, delay);
  return (
    <View accessibilityRole="progressbar" accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: value }} style={[styles.progress, { backgroundColor: track }]}>
      <View style={{ width: `${shown}%`, backgroundColor: color, height: '100%', borderRadius: 4 }} />
    </View>
  );
}

export function PulseIconMotion({ children, score, animate }: {
  children: React.ReactNode; score: number | null; animate: boolean;
}) {
  const [scale] = useState(() => new Animated.Value(1));
  const lastScore = useRef<number | null>(null);
  useEffect(() => {
    if (!animate || score === null) { scale.setValue(1); return; }
    if (score === lastScore.current) return;
    lastScore.current = score;
    const beat = Animated.sequence([1.12, 1].map((toValue) =>
      Animated.timing(scale, { toValue, duration: 150, useNativeDriver: nativeDriver, isInteraction: false })));
    beat.start();
    return () => beat.stop();
  }, [animate, scale, score]);
  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}

const styles = StyleSheet.create({
  gauge: { alignSelf: 'center', alignItems: 'center', justifyContent: 'center' },
  gaugeText: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  progress: { height: 5, borderRadius: 4, overflow: 'hidden' },
});
