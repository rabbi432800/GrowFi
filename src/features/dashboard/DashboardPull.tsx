import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactElement, RefObject } from 'react';
import { Animated, Easing, Platform } from 'react-native';
import {
  GestureDetector, GestureHandlerRootView, useNativeGesture, usePanGesture, useSimultaneousGestures,
} from 'react-native-gesture-handler';
import { useReducedMotion } from '../signature/SignatureMotion';

export const coverRevealDistance = 92;
export const dashboardCoverHeight = 164;
export const dashboardTopGap = 14;
export const coverAspectRatio = 2.2;
const refreshDistance = 158;
const maxDistance = 210;
const activationDistance = 5;
const nativeDriver = Platform.OS !== 'web';

type PullPhase = 'idle' | 'refreshing' | 'failed';

export function useDashboardPull(onRefresh: () => Promise<void>, coverWidth: number) {
  const [translation] = useState(() => new Animated.Value(0));
  const [showPull] = useState(() => new Animated.Value(0));
  const [phase, setPhase] = useState<PullPhase>('idle');
  const phaseRef = useRef<PullPhase>('idle');
  const active = useRef(true);
  const tracking = useRef(false);
  const latestPull = useRef<number | null>(null);
  const reduceMotion = useReducedMotion();
  const extraCoverHeight = Math.max(44, coverWidth / coverAspectRatio - dashboardCoverHeight);
  // The distance used to recognize a drag should not make the cover jump when it activates.
  const distance = useMemo(() => Animated.multiply(translation, showPull).interpolate({
    inputRange: [0, activationDistance, maxDistance + activationDistance],
    outputRange: [0, 0, maxDistance],
    extrapolate: 'clamp',
  }), [translation, showPull]);
  const { contentOffset, indicatorOffset, iconScale, iconOpacity } = useMemo(() => {
    const inputRange = [0, coverRevealDistance, refreshDistance, maxDistance];
    const gaps = [0, 12, 38, 58];
    return {
      contentOffset: distance.interpolate({
        inputRange, outputRange: [0, extraCoverHeight + gaps[1], extraCoverHeight + gaps[2], extraCoverHeight + gaps[3]],
        extrapolate: 'clamp',
      }),
      indicatorOffset: distance.interpolate({
        inputRange, outputRange: gaps.map((gap) => (dashboardTopGap - gap) / 2), extrapolate: 'clamp',
      }),
      iconScale: distance.interpolate({ inputRange: [0, refreshDistance], outputRange: [0, 1], extrapolate: 'clamp' }),
      iconOpacity: distance.interpolate({ inputRange: [0, 24], outputRange: [0, 1], extrapolate: 'clamp' }),
    };
  }, [distance, extraCoverHeight]);

  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      translation.stopAnimation();
    };
  }, [translation]);

  function showPhase(next: PullPhase) {
    if (phaseRef.current === next) return;
    phaseRef.current = next;
    if (active.current) setPhase(next);
  }

  function begin() {
    translation.stopAnimation();
    tracking.current = true;
    latestPull.current = null;
    showPull.setValue(1);
    showPhase('idle');
  }

  const move = useCallback((pull: number, drivenNatively = false) => {
    if (!tracking.current || phaseRef.current === 'refreshing') return;
    latestPull.current = pull;
    if (!drivenNatively) translation.setValue(pull);
  }, [translation]);

  function settle(toValue: number, duration: number, finished?: () => void) {
    if (reduceMotion === true) {
      translation.setValue(toValue);
      finished?.();
      return;
    }
    Animated.timing(translation, { toValue, duration, easing: Easing.out(Easing.cubic), useNativeDriver: nativeDriver,
      isInteraction: false }).start(({ finished: completed }) => { if (completed) finished?.(); });
  }

  function reset() {
    latestPull.current = null;
    if (!active.current) return;
    settle(0, 220, () => showPull.setValue(0));
  }

  async function refresh() {
    if (phaseRef.current === 'refreshing') return;
    tracking.current = false;
    showPhase('refreshing');
    showPull.setValue(1);
    settle(refreshDistance + activationDistance, 150);
    try {
      await Promise.all([
        onRefresh(),
        new Promise<void>((resolve) => setTimeout(resolve, 350)),
      ]);
      showPhase('idle');
    } catch {
      showPhase('failed');
    } finally {
      reset();
    }
  }

  function release(pull: number, canceled: boolean) {
    tracking.current = false;
    const releasedAt = Math.min(pull, latestPull.current ?? pull) - activationDistance;
    if (!canceled && releasedAt >= refreshDistance) {
      return refresh();
    } else if (phaseRef.current !== 'refreshing') {
      showPhase('idle');
      reset();
    }
  }

  return {
    translation, distance, contentOffset, indicatorOffset, iconScale, iconOpacity, extraCoverHeight, phase, begin, move, release, refresh,
  };
}

export function DashboardPullGesture({ viewport, disabled, translation, onBeginPull, onPull, onRelease, onDraggingChange, children }: {
  viewport: RefObject<{ y: number }>;
  disabled: boolean;
  translation: Animated.Value;
  onBeginPull: () => void;
  onPull: (distance: number, drivenNatively?: boolean) => void;
  onRelease: (distance: number, canceled: boolean) => void;
  onDraggingChange: (dragging: boolean) => void;
  children: ReactElement;
}) {
  const startedAtTop = useRef(false);
  const dragging = useRef(false);
  const scroll = useNativeGesture();
  const nativeUpdate = useMemo(() => nativeDriver ? Animated.event(
    [{ nativeEvent: { handlerData: { translationY: translation } } }],
    {
      useNativeDriver: true,
      listener: ({ nativeEvent }: { nativeEvent: { handlerData: { translationY: number } } }) => {
        onPull(nativeEvent.handlerData.translationY, true);
      },
    },
  ) : undefined, [onPull, translation]);
  const pull = usePanGesture({
    enabled: !disabled,
    runOnJS: true,
    useAnimated: nativeDriver,
    activeOffsetY: activationDistance,
    failOffsetY: -activationDistance,
    failOffsetX: [-20, 20],
    maxPointers: 1,
    onBegin: () => { startedAtTop.current = viewport.current.y <= 1; },
    onActivate: () => {
      if (!startedAtTop.current) return;
      dragging.current = true;
      onBeginPull();
      onDraggingChange(true);
    },
    onUpdate: nativeUpdate ?? (({ translationY }) => { if (dragging.current) onPull(translationY); }),
    onDeactivate: ({ translationY, canceled }) => {
      if (dragging.current) onRelease(translationY, canceled);
    },
    onFinalize: () => {
      if (dragging.current) onDraggingChange(false);
      dragging.current = false;
    },
  });
  const gesture = useSimultaneousGestures(scroll, pull);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <GestureDetector gesture={gesture} touchAction="pan-y">{children}</GestureDetector>
    </GestureHandlerRootView>
  );
}
