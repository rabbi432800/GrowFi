import { usePanGesture } from 'react-native-gesture-handler';

export function useTabSwipe(selectSecond: (second: boolean) => void) {
  return usePanGesture({
    runOnJS: true,
    maxPointers: 1,
    activeOffsetX: [-18, 18],
    failOffsetY: [-12, 12],
    onDeactivate: ({ translationX, canceled }) => {
      if (!canceled && Math.abs(translationX) >= 36) {
        selectSecond(translationX < 0);
      }
    },
  });
}
