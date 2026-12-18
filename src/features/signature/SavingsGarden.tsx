import { Feather } from '@react-native-vector-icons/feather';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path } from 'react-native-svg';

import { useAppTheme } from '../theme/AppThemeProvider';
import type { Palette } from '../theme/palettes';
import { nativeDriver } from './SignatureMotion';
import { useSignatureText } from './copy';
import type { SignatureMessage } from './copy';

export const stages: SignatureMessage[] = [
  'Seed', 'Sprout', 'Young Plant', 'Growing Tree', 'Wealth Tree', 'Golden Tree', 'Flourishing Garden',
];

const leaves = [
  { x: 91, y: 82, angle: 38 },
  { x: 110, y: 72, angle: -45 },
  { x: 72, y: 67, angle: 22 },
  { x: 129, y: 62, angle: -27 },
  { x: 99, y: 51, angle: -70 },
  { x: 57, y: 82, angle: 22 },
  { x: 146, y: 82, angle: -30 },
  { x: 77, y: 43, angle: 45 },
  { x: 121, y: 41, angle: -38 },
  { x: 101, y: 30, angle: -70 },
  { x: 153, y: 56, angle: -23 },
  { x: 49, y: 59, angle: 28 },
];

const coinPoints = [{ x: 124, y: 69 }, { x: 78, y: 62 }, { x: 103, y: 39 }];

export function SavingsGarden({ level, size, animate, idle, interactive, award = 0, deposit = 0, onCoin }: {
  level: number; size: number; animate: boolean; idle?: boolean; interactive?: boolean;
  award?: number; deposit?: number; onCoin?: (index: number) => void;
}) {
  const { colors } = useAppTheme();
  const { say, number } = useSignatureText();
  const [sway] = useState(() => new Animated.Value(0));
  const [growth] = useState(() => new Animated.Value(1));
  const [coin] = useState(() => new Animated.Value(0));
  const [sparkle] = useState(() => new Animated.Value(0));
  const [stageFade] = useState(() => new Animated.Value(1));
  const tapAnimation = useRef<Animated.CompositeAnimation | null>(null);
  const [transition, setTransition] = useState<{ level: number; previous: number | null }>({ level, previous: null });
  if (transition.level !== level) {
    setTransition({ level, previous: animate ? transition.level : null });
  }

  useEffect(() => () => tapAnimation.current?.stop(), []);

  useEffect(() => {
    if (!animate || transition.previous === null) return;
    stageFade.setValue(0);
    const motion = Animated.timing(stageFade, { toValue: 1, duration: 1_250, easing: Easing.out(Easing.cubic),
      useNativeDriver: nativeDriver, isInteraction: false });
    motion.start(({ finished }) => {
      if (finished) setTransition((current) => ({ ...current, previous: null }));
    });
    return () => motion.stop();
  }, [animate, stageFade, transition.level, transition.previous]);

  useEffect(() => {
    if (!animate || !idle) { sway.setValue(0); return; }
    const loop = Animated.loop(Animated.timing(sway, { toValue: 1, duration: 5_000, easing: Easing.linear,
      useNativeDriver: nativeDriver, isInteraction: false }));
    loop.start();
    return () => loop.stop();
  }, [animate, idle, sway]);

  useEffect(() => {
    if (!animate || deposit === 0) { coin.setValue(0); return; }
    coin.setValue(0);
    const motion = Animated.timing(coin, { toValue: 1, duration: 1_050, easing: Easing.out(Easing.cubic),
      useNativeDriver: nativeDriver, isInteraction: false });
    motion.start(() => coin.setValue(0));
    return () => motion.stop();
  }, [animate, coin, deposit]);

  useEffect(() => {
    if (!animate || award === 0) { sparkle.setValue(0); return; }
    sparkle.setValue(0);
    const motion = Animated.timing(sparkle, { toValue: 1, duration: 1_450, easing: Easing.out(Easing.cubic),
      useNativeDriver: nativeDriver, isInteraction: false });
    motion.start(() => sparkle.setValue(0));
    return () => motion.stop();
  }, [animate, award, sparkle]);

  function respond() {
    if (!animate) return;
    tapAnimation.current?.stop();
    growth.setValue(1);
    tapAnimation.current = Animated.sequence([
      Animated.timing(growth, { toValue: 1.055, duration: 180, useNativeDriver: nativeDriver, isInteraction: false }),
      Animated.timing(growth, { toValue: 1, duration: 310, useNativeDriver: nativeDriver, isInteraction: false }),
    ]);
    tapAnimation.current.start();
  }

  const coins = coinPoints.slice(0, Math.max(0, level - 4));
  const rotate = sway.interpolate({ inputRange: [0, 0.25, 0.75, 1], outputRange: ['0deg', '1.5deg', '-1.5deg', '0deg'] });
  const breathe = sway.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 1.012, 1] });
  const depositGrow = coin.interpolate({ inputRange: [0, 0.65, 0.82, 1], outputRange: [1, 1, 1.05, 1] });

  return (
    <View style={[styles.canvas, { width: size, height: size }]}>
      <Pressable disabled={!interactive} accessible={interactive} accessibilityRole="button" accessibilityLabel={say('Tap to grow the tree')} onPress={respond}
        style={StyleSheet.absoluteFill}>
        <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate }, { scale: Animated.multiply(Animated.multiply(breathe, growth), depositGrow) }] }]}>
          {transition.previous !== null && animate && (
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: stageFade.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}>
              <GardenArt level={transition.previous} size={size} ground={colors.selected} colors={colors.garden} />
            </Animated.View>
          )}
          <Animated.View style={[StyleSheet.absoluteFill, { opacity: animate && transition.previous !== null ? stageFade : 1 }]}>
            <GardenArt level={level} size={size} ground={colors.selected} colors={colors.garden} />
          </Animated.View>
        </Animated.View>
      </Pressable>
      {interactive && coins.map(({ x, y }, index) => (
        <Pressable key={x} style={[styles.coinTarget, { top: y * size / 200 - 22, left: x * size / 200 - 22 }]}
          accessibilityRole="button" accessibilityLabel={`${say('Current milestone')} ${number(index + 5)}`} onPress={() => onCoin?.(index + 5)} />
      ))}
      {interactive && animate && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Animated.View style={[styles.ripple, {
            borderColor: colors.garden.ripple,
            opacity: coin.interpolate({ inputRange: [0, 0.65, 0.8, 1], outputRange: [0, 0, 0.6, 0] }),
            transform: [{ scale: coin.interpolate({ inputRange: [0, 1], outputRange: [0.5, 2] }) }],
          }]} />
          <Animated.View style={[styles.fallingCoin, {
            opacity: coin.interpolate({ inputRange: [0, 0.12, 0.65, 0.76, 1], outputRange: [0, 1, 1, 0, 0] }),
            transform: [{ translateY: coin.interpolate({ inputRange: [0, 0.76, 1], outputRange: [-size * 0.45, 0, 0] }) }],
          }]}><Feather name="circle" size={20} color={colors.garden.coin} /></Animated.View>
          <Animated.View style={[styles.sparkles, { opacity: sparkle.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
            transform: [{ scale: sparkle.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1.3] }) }] }]}>
            <Feather name="star" size={18} color={colors.garden.coin} /><Feather name="star" size={24} color={colors.garden.coin} />
          </Animated.View>
        </View>
      )}
    </View>
  );
}

function GardenArt({ level, size, ground, colors }: { level: number; size: number; ground: string; colors: Palette['garden'] }) {
  const count = [0, 2, 4, 6, 8, 10, 12][level - 1] ?? 0;
  const coins = coinPoints.slice(0, Math.max(0, level - 4));
  return (
    <Svg width={size} height={size} viewBox="0 0 200 200">
      <Ellipse cx={100} cy={174} rx={57} ry={10} fill={ground} />
      <Path d="M55 171 Q100 157 145 171" stroke={colors.soil} strokeWidth={3} strokeLinecap="round" fill="none" />
      {level === 1 ? <Ellipse cx={100} cy={157} rx={11} ry={7} rotation={-25} originX={100} originY={157} fill={colors.seed} /> : (
        <>
          <Path d={level < 4 ? 'M100 166 Q96 135 102 73' : 'M100 166 Q94 132 101 52 M98 120 Q82 91 61 78 M100 108 Q122 83 148 78 M100 89 Q96 69 77 46'}
            stroke={colors.stem} strokeWidth={level < 4 ? 4 : 7} strokeLinecap="round" fill="none" />
          <G y={level < 3 ? 23 : level < 4 ? 10 : 0}>
            {leaves.slice(0, count).map((leaf, index) => (
              <Ellipse key={leaf.x} cx={leaf.x} cy={leaf.y} rx={level > 4 ? 17 : 14} ry={9}
                rotation={leaf.angle} originX={leaf.x} originY={leaf.y} fill={colors.leaves[index % colors.leaves.length]} />
            ))}
          </G>
        </>
      )}
      {coins.map(({ x, y }) => <G key={x}><Circle cx={x} cy={y} r={9} fill={colors.coinRim} />
        <Circle cx={x} cy={y} r={7} stroke={colors.coinEdge} strokeWidth={2} fill={colors.coin} />
        <Path d={`M${x} ${y - 3}v6`} stroke={colors.coinLight} strokeWidth={1.6} strokeLinecap="round" /></G>)}
      {level === 7 && <Path d="M58 160 Q52 144 41 143 Q43 156 58 160 M142 160 Q147 144 160 143 Q156 158 142 160"
        fill={colors.leaves[0]} />}
    </Svg>
  );
}

const styles = StyleSheet.create({
  canvas: { alignSelf: 'center' },
  coinTarget: { position: 'absolute', width: 44, height: 44, borderRadius: 22 },
  fallingCoin: { position: 'absolute', bottom: '15%', left: '45%' },
  ripple: { position: 'absolute', bottom: '12%', left: '38%', width: 50, height: 18, borderRadius: 25, borderWidth: 2 },
  sparkles: { position: 'absolute', top: '18%', left: '23%', right: '21%', flexDirection: 'row', justifyContent: 'space-between' },
});
