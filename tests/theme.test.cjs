const assert = require('node:assert/strict');
const test = require('node:test');
const { typescriptLoader } = require('./loadTypeScript.cjs');
const brand = require('../src/features/theme/brandColors.json');
const { palettes, splashColors } = typescriptLoader()('src/features/theme/palettes.ts');
const permitted = ['#000000', '#FFFFFF', '#E2136E'];

function checkPalette(tokens) {
  for (const [name, value] of Object.entries(tokens)) {
    if (name === 'icons' || name === 'chart' || name === 'placeholder') {
      continue;
    } else if (name === 'cardDivider') {
      assert.ok(['#EDEAE7', '#292725'].includes(value), 'Card edges use a subtle theme-specific neutral');
    } else if (value && typeof value === 'object') {
      checkPalette(value);
    } else if (/scrim|shadow/i.test(name)) {
      assert.ok(permitted.includes(value.slice(0, 7)), `${name} uses a three-color overlay`);
    } else {
      assert.ok(permitted.includes(value), `${name} uses a solid theme color`);
    }
  }
}

function luminance(hex) {
  const rgb = hex.slice(1).match(/../g).map((pair) => parseInt(pair, 16) / 255)
    .map((channel) => channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}

function readable(foreground, background, label, minimum = 4.5) {
  const [high, low] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  assert.ok((high + 0.05) / (low + 0.05) >= minimum, label);
}

for (const [mode, colors] of Object.entries(palettes)) {
  test(`${mode} theme uses the shared brand and sufficient contrast for text and statuses`, () => {
    const { dashboard, ...semanticIcons } = colors.icons;
    checkPalette(colors);
    assert.equal(colors.primary, '#E2136E');
    assert.equal(colors.onPrimary, '#FFFFFF');
    readable(colors.onPrimary, colors.primary, 'Primary button');

    for (const surface of ['background', 'surface', 'highlighted']) {
      for (const text of ['ink', 'muted', 'accent', 'success', 'warning', 'error', 'stable']) {
        readable(colors[text], colors[surface], `${text} on ${surface}`);
      }
      for (const [name, color] of Object.entries(semanticIcons)) {
        readable(color, colors[surface], `${name} icon on ${surface}`);
      }
    }
    for (const [name, color] of Object.entries(dashboard)) {
      readable(color, colors.surface, `${name} dashboard icon on card`, 3);
    }
    readable(colors.placeholder, colors.control, 'Input placeholder');
    readable(colors.placeholder, colors.cardDivider, 'Placeholder on tinted surface');
    assert.equal(new Set(Object.values(colors.chart)).size, 5);
    for (const [series, fill] of Object.entries(colors.chart)) {
      readable(fill, colors.surface, series + ' chart mark', 3);
      readable(series === 'expense' ? colors.onPrimary : colors.surface, fill, series + ' badge text');
    }
    readable(colors.ink, colors.selected, 'Selected labels');
    readable(colors.primary, colors.surface, 'Selected navigation icon');
    readable(colors.primary, colors.capsule.background, 'Selected balance icon');

    assert.equal(colors.capsule.background, '#FFFFFF');
    readable(colors.capsule.text, colors.capsule.background, 'Capsule text');
    readable(colors.capsule.amount, colors.capsule.background, 'Capsule amount');
    readable(colors.heroText, colors.hero, 'Hero text');
    readable(colors.orbit.symbol, colors.background, 'Wealth Orbit currency symbol');
  });
}

test('the native splash and Android launcher use the same brand configuration as the app', () => {
  checkPalette(splashColors);
  const configure = require('../app.config.js');
  const { expo } = require('../app.json');
  const configured = configure({ config: expo });
  const [, splash] = configured.plugins.find((entry) => entry[0] === 'expo-splash-screen');
  assert.equal(splash.backgroundColor, splashColors.background);
  assert.equal(configured.android.adaptiveIcon.backgroundColor, brand.primary);
  assert.equal(configured.backgroundColor, brand.secondary);
  readable(splashColors.text, splashColors.background, 'Splash title');
  readable(splashColors.accent, splashColors.background, 'Splash accent');
});
