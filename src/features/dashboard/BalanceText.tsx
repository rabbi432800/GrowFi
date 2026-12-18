import { useEffect, useLayoutEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Text } from 'react-native';
import type { StyleProp, TextStyle } from 'react-native';

export function BalanceText({ visible, amount, placeholder, style }: {
  visible: boolean;
  amount: string;
  placeholder: string;
  style: StyleProp<TextStyle>;
}) {
  const [progress] = useState(() => new Animated.Value(visible ? 1 : 0));
  const [reduceMotion, setReduceMotion] = useState(true);

  useEffect(() => {
    let current = true;
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (enabled) => {
      current = false;
      setReduceMotion(enabled);
    });
    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (current) setReduceMotion(enabled);
    }).catch(() => {});

    return () => {
      current = false;
      subscription.remove();
    };
  }, []);

  useLayoutEffect(() => {
    if (!visible || reduceMotion) {
      progress.setValue(visible ? 1 : 0);
      return;
    }

    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: 240,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [progress, reduceMotion, visible]);

  if (!visible) {
    return <Text style={style} adjustsFontSizeToFit numberOfLines={1}>{placeholder}</Text>;
  }

  const translateX = progress.interpolate({ inputRange: [0, 1], outputRange: [16, 0] });

  return (
    <Animated.Text style={[style, { opacity: progress, transform: [{ translateX }] }]} adjustsFontSizeToFit numberOfLines={1}>
      {amount}
    </Animated.Text>
  );
}
