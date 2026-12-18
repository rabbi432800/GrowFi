const assert = require('node:assert/strict');
const test = require('node:test');
const React = require('react');
const { typescriptLoader } = require('./loadTypeScript.cjs');

function setup() {
  const slots = [];
  let cursor;
  let gesture;
  const useState = (initial) => {
    const slot = cursor++;
    if (!(slot in slots)) slots[slot] = typeof initial === 'function' ? initial() : initial;
    return [slots[slot], (next) => { slots[slot] = next; }];
  };
  function interpolation(readValue) {
    return {
      read: readValue,
      interpolate(config) {
        return { ...config, ...interpolation(() => {
          const value = readValue();
          const { inputRange, outputRange } = config;
          const index = inputRange.findIndex((edge) => value <= edge);
          if (index < 0) return outputRange.at(-1);
          if (index === 0) return outputRange[0];
          const progress = (value - inputRange[index - 1]) / (inputRange[index] - inputRange[index - 1]);
          return outputRange[index - 1] + progress * (outputRange[index] - outputRange[index - 1]);
        }) };
      },
    };
  }
  class Value {
    constructor(value) {
      this.value = value;
      Object.assign(this, interpolation(() => this.value));
    }
    setValue(value) { this.value = value; }
    stopAnimation() {}
  }
  const load = typescriptLoader({
    react: { ...React, useState, useRef: (current) => useState(() => ({ current }))[0],
      useEffect() {}, useMemo: (make) => make(), useCallback: (callback) => callback },
    'react-native': { Platform: { OS: 'web' }, Animated: {
      Value, multiply: (first, second) => interpolation(() => first.read() * second.read()),
    } },
    'react-native-gesture-handler': {
      GestureDetector: () => null, GestureHandlerRootView: () => null,
      useNativeGesture: () => ({}), useSimultaneousGestures: () => ({}),
      usePanGesture: (config) => { gesture = config; return {}; },
    },
    '../signature/SignatureMotion': { useReducedMotion: () => true },
  });
  const { useDashboardPull, DashboardPullGesture, coverRevealDistance } = load('src/features/dashboard/DashboardPull.tsx');
  return {
    readPull(refresh) {
      cursor = 0;
      return useDashboardPull(refresh, 390);
    },
    readGesture(props) {
      cursor = 0;
      DashboardPullGesture({ ...props, children: React.createElement('div') });
      return gesture;
    },
    coverRevealDistance,
  };
}

test('the cover reveals first and a longer released pull refreshes once and collapses', async () => {
  const { readPull, coverRevealDistance } = setup();
  let refreshes = 0;
  const refresh = async () => { refreshes++; };
  const pull = readPull(refresh);

  pull.begin();
  pull.move(5);
  assert.equal(pull.contentOffset.read(), 0);
  pull.move(16);
  assert.ok(pull.contentOffset.read() > 0);
  pull.move(coverRevealDistance - 5);
  assert.equal(readPull(refresh).phase, 'idle');
  assert.ok(pull.contentOffset.outputRange[1] > pull.extraCoverHeight);
  pull.move(coverRevealDistance + 10);
  const partialScale = pull.iconScale.read();
  assert.ok(partialScale > 0 && partialScale < 1);
  pull.release(coverRevealDistance + 10, false);
  assert.equal(refreshes, 0);
  assert.equal(pull.distance.read(), 0);

  pull.begin();
  pull.move(170);
  assert.equal(pull.iconScale.read(), 1);
  assert.equal(readPull(refresh).phase, 'idle');
  pull.release(170, true);
  assert.equal(refreshes, 0);

  pull.begin();
  pull.move(170);
  pull.move(70);
  assert.ok(pull.iconScale.read() < partialScale);
  pull.release(170, false);
  assert.equal(refreshes, 0);
  assert.equal(pull.distance.read(), 0);

  pull.begin();
  pull.move(170);
  assert.equal(refreshes, 0);
  const refreshing = pull.release(170, false);
  await pull.refresh();
  assert.equal(refreshes, 1);
  assert.equal(readPull(refresh).phase, 'refreshing');
  await refreshing;
  assert.equal(readPull(refresh).phase, 'idle');
  assert.equal(pull.distance.read(), 0);
});

test('a downward drag only controls the Dashboard cover when it starts at the top', () => {
  const { readGesture } = setup();
  const calls = [];
  const viewport = { current: { y: 60 } };
  const gesture = readGesture({
    viewport, disabled: false, onPull: (distance) => calls.push(distance),
    onBeginPull: () => calls.push('begin'),
    onRelease: (distance, canceled) => calls.push([distance, canceled]),
    onDraggingChange: (dragging) => calls.push(dragging),
  });
  gesture.onBegin();
  gesture.onActivate();
  viewport.current.y = 0;
  gesture.onUpdate({ translationY: 120 });
  gesture.onDeactivate({ translationY: 120, canceled: false });
  gesture.onFinalize();
  assert.deepEqual(calls, []);
  gesture.onBegin();
  gesture.onActivate();
  gesture.onUpdate({ translationY: 170 });
  gesture.onDeactivate({ translationY: 170, canceled: false });
  gesture.onFinalize();
  assert.deepEqual(calls, ['begin', true, 170, [170, false], false]);
});
