import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { useLanguage } from '../i18n/LanguageProvider';
import { useAppTheme } from '../theme/AppThemeProvider';
import { palettes } from '../theme/palettes';
import type { Palette, ThemeMode } from '../theme/palettes';

type WealthOrbitLoaderProps = {
  size?: number;
  speed?: number;
  text?: string;
  loading?: boolean;
  animate?: boolean;
  theme?: ThemeMode;
  accessible?: boolean;
};

const rings = {
  outer: { radius: 40, arc: 'M50 10 A40 40 0 1 1 21.716 78.284', width: 3.2 },
  inner: { radius: 29, arc: 'M50 79 A29 29 0 1 1 75.115 35.5', width: 2.4 },
};

export function WealthOrbitLoader({ loading = true, ...props }: WealthOrbitLoaderProps) {
  return loading ? <OrbitIndicator {...props} /> : null;
}

function OrbitIndicator({ size = 84, speed = 1, text, theme, accessible = true, animate = true }: WealthOrbitLoaderProps) {
  const { t } = useLanguage();
  const { mode } = useAppTheme();
  const appearance = theme ?? mode;
  const colors = palettes[appearance].orbit;
  const diameter = Number.isFinite(size) && size > 0 ? size : 84;
  const duration = Number.isFinite(speed) && speed > 0 ? Math.min(30_000, Math.max(250, 3_200 / speed)) : 3_200;
  const [reduceMotion, setReduceMotion] = useState(true);
  const [motion] = useState(() => {
    const phase = new Animated.Value(0);
    return {
      phase,
      clockwise: phase.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }),
      counterclockwise: phase.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-360deg'] }),
      breath: phase.interpolate({
        inputRange: [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1],
        outputRange: [1, 1.01, 1.035, 1.06, 1.07, 1.06, 1.035, 1.01, 1],
      }),
    };
  });

  useEffect(() => {
    let waiting = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      waiting = false;
      setReduceMotion(enabled);
    });
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (waiting) setReduceMotion(enabled);
    }).catch(() => {});
    return () => {
      waiting = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (!animate) return;
    motion.phase.setValue(0);
    if (reduceMotion) return;

    // Every transform has an equivalent first and last frame, so one native loop drives all three.
    const orbit = Animated.loop(Animated.timing(motion.phase, {
      toValue: 1,
      duration,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== 'web',
      isInteraction: false,
    }));
    orbit.start();
    return () => orbit.stop();
  }, [animate, duration, motion, reduceMotion]);

  return (
    <View
      accessible={accessible}
      accessibilityRole={accessible ? 'progressbar' : undefined}
      accessibilityLabel={accessible ? text || t('Loading GrowFi…') : undefined}
      accessibilityState={accessible ? { busy: true } : undefined}
      accessibilityLiveRegion={accessible ? 'polite' : undefined}
      importantForAccessibility={accessible ? 'auto' : 'no-hide-descendants'}
      accessibilityElementsHidden={!accessible}
      style={styles.container}
    >
      <View
        style={[styles.orbit, { width: diameter, height: diameter }]}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: motion.clockwise }] }]}>
          <OrbitRing ring="outer" colors={colors} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: motion.counterclockwise }] }]}>
          <OrbitRing ring="inner" colors={colors} />
        </Animated.View>
        <Animated.Text
          allowFontScaling={false}
          style={[styles.symbol, {
            color: colors.symbol,
            fontSize: diameter * 0.39,
            transform: [{ scale: motion.breath }],
          }]}
        >
          ৳
        </Animated.Text>
      </View>
      {text ? <Text style={[styles.caption, { color: palettes[appearance].muted }]}>{text}</Text> : null}
    </View>
  );
}

function OrbitRing({ ring, colors }: { ring: keyof typeof rings; colors: Palette['orbit'] }) {
  const { radius, arc, width } = rings[ring];

  return (
    <Svg width="100%" height="100%" viewBox="0 0 100 100">
      <Circle cx={50} cy={50} r={radius} fill="none" stroke={colors.track} strokeWidth={1} strokeOpacity={0.23} />
      <Path d={arc} fill="none" stroke={colors[ring]} strokeWidth={width} strokeLinecap="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: 10, flexShrink: 1 },
  orbit: { alignItems: 'center', justifyContent: 'center' },
  symbol: { fontWeight: '700', includeFontPadding: false },
  caption: { fontSize: 14, fontWeight: '600', textAlign: 'center' },
});
