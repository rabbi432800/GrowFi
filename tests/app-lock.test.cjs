const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { typescriptLoader } = require('./loadTypeScript.cjs');

function setup() {
  const device = { raw: null, enrolled: 3, success: false, scans: 0 };
  device.load = () => typescriptLoader({
    'expo-secure-store': {
      getItemAsync: async () => device.raw,
      setItemAsync: async (_, value) => { device.raw = value; },
      deleteItemAsync: async () => { device.raw = null; },
    },
    'expo-crypto': {
      CryptoDigestAlgorithm: { SHA256: 'sha256' },
      randomUUID: crypto.randomUUID,
      digestStringAsync: async (alg, data) => crypto.createHash(alg).update(data).digest('hex'),
    },
    'expo-local-authentication': {
      SecurityLevel: { BIOMETRIC_STRONG: 3 },
      getEnrolledLevelAsync: async () => device.enrolled,
      authenticateAsync: async options => {
        assert.equal(options.disableDeviceFallback, true);
        assert.equal(options.biometricsSecurityLevel, 'strong');
        device.scans++;
        return { success: device.success };
      },
    },
  })('src/features/security/lock.ts');
  return device;
}

test('lock is opt-in and disabling requires the saved PIN', async () => {
  const device = setup();
  const { lockState, runLock } = device.load();
  assert.equal((await lockState()).enabled, false);
  assert.equal(await runLock('enable', '123'), 'invalid');
  assert.equal(await runLock('enable', '012345'), 'ok');
  assert.equal(Object.hasOwn(JSON.parse(device.raw), 'pin'), false);
  await assert.rejects(runLock('enable', '444444'));
  assert.equal(await runLock('disable', '999999'), 'incorrect');
  assert.equal((await device.load().lockState()).enabled, true);
  assert.equal(await runLock('unlock', '012345'), 'ok');
  assert.equal(await runLock('disable', '012345'), 'ok');
  assert.equal(device.raw, null);
  device.raw = '{}';
  await assert.rejects(lockState());
});

test('throttle survives a restart and expires', async () => {
  const device = setup();
  const { runLock } = device.load();
  await runLock('enable', '111111');
  for (let i = 0; i < 4; i++) assert.equal(await runLock('unlock', '222222'), 'incorrect');
  assert.equal(await runLock('unlock', '222222'), 'wait');
  assert.equal(await device.load().runLock('disable', '111111'), 'wait');
  device.raw = JSON.stringify({ ...JSON.parse(device.raw), retryAt: Date.now() - 1 });
  assert.equal(await runLock('unlock', '111111'), 'ok');
  assert.equal(JSON.parse(device.raw).failures, 0);
});

test('biometrics require PIN setup and a successful strong scan', async () => {
  const device = setup();
  const { runLock, lockState } = device.load();
  await runLock('enable', '111111');
  assert.equal(await runLock('scan', ''), 'unavailable');
  assert.equal(await runLock('allowBio', '333333'), 'incorrect');
  assert.equal(device.scans, 0);
  device.enrolled = 2;
  assert.equal(await runLock('allowBio', '111111'), 'unavailable');
  device.enrolled = 3;
  assert.equal(await runLock('allowBio', '111111'), 'cancelled');
  assert.equal((await lockState()).biometric, false);
  device.success = true;
  assert.equal(await runLock('allowBio', '111111'), 'ok');
  assert.equal(await runLock('scan', ''), 'ok');
  device.success = false;
  assert.equal(await runLock('scan', ''), 'cancelled');
  assert.equal(await runLock('removeBio', '111111'), 'ok');
  assert.equal(await runLock('scan', ''), 'unavailable');
});
