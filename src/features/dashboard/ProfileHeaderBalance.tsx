import { Feather } from '@react-native-vector-icons/feather';
import { useEffect, useLayoutEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useLanguage } from '../i18n/LanguageProvider';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';

export function ProfileHeaderBalance({ balance, visible, onToggle, height }: {
  balance: number;
  visible: boolean;
  onToggle: () => void;
  height: number;
}) {
  const { formatAmount, t } = useLanguage();
  const { colors: { capsule, primary } } = useAppTheme();
  const styles = useStyles();
  const [reduceMotion, setReduceMotion] = useState(true);
  const [visibility, setVisibility] = useState({ visible, hiding: false });
  if (visibility.visible !== visible || (reduceMotion && visibility.hiding)) {
    setVisibility({ visible, hiding: !visible && !reduceMotion });
  }
  const [motion] = useState(() => {
    const progress = new Animated.Value(visible ? 1 : 0);
    return {
      progress,
      maskOpacity: progress.interpolate({ inputRange: [0, 0.65, 1], outputRange: [1, 0, 0] }),
      maskX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -16] }),
      amountOpacity: progress.interpolate({ inputRange: [0, 0.35, 1], outputRange: [0, 0, 1] }),
      amountX: progress.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }),
    };
  });
  const amount = formatAmount(balance);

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

  useLayoutEffect(() => {
    const target = visible ? 1 : 0;
    if (reduceMotion) {
      motion.progress.setValue(target);
      return;
    }

    const animation = Animated.timing(motion.progress, {
      toValue: target,
      duration: 300,
      easing: Easing.inOut(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
      isInteraction: false,
    });
    animation.start(({ finished }) => {
      if (finished && !visible) {
        setVisibility((current) => current.hiding ? { ...current, hiding: false } : current);
      }
    });
    return () => animation.stop();
  }, [motion, reduceMotion, visible]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={visible ? `${amount}. ${t('Hide current balance')}` : t('Show current balance')}
      accessibilityState={{ expanded: visible }}
      hitSlop={8}
      onPress={onToggle}
      style={[styles.capsule, { height, borderRadius: height / 2 }]}
    >
      <View style={styles.textWindow} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Animated.View style={[styles.layer, { opacity: motion.maskOpacity, transform: [{ translateX: motion.maskX }] }]}>
          <Text style={[styles.value, styles.mask]} allowFontScaling={false} numberOfLines={1}>••••••</Text>
        </Animated.View>
        <Animated.View style={[styles.layer, { opacity: motion.amountOpacity, transform: [{ translateX: motion.amountX }] }]}>
          {(visible || visibility.hiding) && (
            <Text style={[styles.value, styles.amount]} allowFontScaling={false} adjustsFontSizeToFit numberOfLines={1}>{amount}</Text>
          )}
        </Animated.View>
      </View>
      <Feather name={visible ? 'eye-off' : 'eye'} size={10} color={visible ? primary : capsule.text} accessible={false} />
    </Pressable>
  );
}

const useStyles = createThemedStyles(({ capsule }) => StyleSheet.create({
  capsule: {
    width: 87, maxWidth: '100%', alignSelf: 'flex-start', overflow: 'hidden',
    flexDirection: 'row', alignItems: 'center', gap: 2, paddingHorizontal: 5,
    backgroundColor: capsule.background, borderWidth: 1, borderColor: capsule.border,
  },
  textWindow: { flex: 1, minWidth: 0, height: '100%', overflow: 'hidden' },
  layer: { ...StyleSheet.absoluteFill, justifyContent: 'center' },
  value: { color: capsule.text, fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'], includeFontPadding: false },
  amount: { color: capsule.amount },
  mask: { letterSpacing: 1 },
}));
