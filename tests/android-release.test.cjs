const assert = require('node:assert/strict');
const test = require('node:test');
const { readFileSync } = require('node:fs');
const path = require('node:path');

const { expo } = require('../app.json');
const config = require('../app.config.js')({ config: expo });

test('Android releases keep the GrowFi identity and a valid build number', () => {
  assert.equal(config.name, 'GrowFi');
  assert.equal(config.android.package, 'rabbi.p1.GrowFi');
  assert.ok(Number.isSafeInteger(config.android.versionCode) && config.android.versionCode > 0);
  assert.equal(config.version, require('../package.json').version);
});

test('Android uses app-managed backups and picker-only image access', () => {
  assert.equal(config.android.allowBackup, false);
  for (const permission of ['SYSTEM_ALERT_WINDOW', 'READ_EXTERNAL_STORAGE', 'WRITE_EXTERNAL_STORAGE']) {
    assert.ok(config.android.blockedPermissions.includes('android.permission.' + permission));
  }
  const [, picker] = config.plugins.find(plugin => plugin[0] === 'expo-image-picker');
  assert.equal(picker.cameraPermission, false);
  assert.equal(picker.microphonePermission, false);
});

test('launcher, adaptive icons and splash point to square PNG assets', () => {
  const { foregroundImage, monochromeImage } = config.android.adaptiveIcon;
  const [, splash] = config.plugins.find(plugin => plugin[0] === 'expo-splash-screen');
  for (const asset of [config.icon, foregroundImage, monochromeImage, splash.image]) {
    const png = readFileSync(path.resolve(__dirname, '..', asset));
    assert.equal(png.toString('ascii', 1, 4), 'PNG', asset);
    assert.equal(png.readUInt32BE(16), png.readUInt32BE(20), asset);
  }
});

test('EAS builds use managed signing and produce the requested Android formats', () => {
  const { build, cli } = require('../eas.json');
  assert.equal(cli.appVersionSource, 'local');
  for (const profile of [build.apk, build.production]) {
    assert.equal(profile.environment, 'production');
    assert.equal(profile.credentialsSource, 'remote');
    assert.ok(!profile.developmentClient);
  }
  assert.equal(build.apk.distribution, 'internal');
  assert.equal(build.apk.android.buildType, 'apk');
  assert.equal(build.production.distribution, 'store');
  assert.equal(build.production.android.buildType, 'app-bundle');
});
