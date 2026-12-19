import * as Crypto from 'expo-crypto';
import * as LocalAuth from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';

const key = 'growfi.app-lock.v1';
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
type RecordData = { salt: string; digest: string; biometric: boolean; failures: number; retryAt: number };
export type LockState = { enabled: boolean; biometric: boolean };
export type Operation = 'enable' | 'disable' | 'unlock' | 'allowBio' | 'removeBio' | 'scan';

async function read(): Promise<RecordData | null> {
  const raw = await SecureStore.getItemAsync(key, options);
  if (raw === null) return null;
  const value = JSON.parse(raw);
  if (!value || typeof value.salt !== 'string' || !value.salt || typeof value.digest !== 'string' ||
      !/^[a-f0-9]{64}$/i.test(value.digest) || typeof value.biometric !== 'boolean' ||
      !Number.isSafeInteger(value.failures) || value.failures < 0 || !Number.isSafeInteger(value.retryAt)) {
    throw new Error('Cannot read lock');
  }
  return value;
}

function save(record: RecordData) {
  return SecureStore.setItemAsync(key, JSON.stringify(record), options);
}

export async function lockState(): Promise<LockState> {
  const record = await read();
  return { enabled: !!record, biometric: !!record?.biometric };
}

function digest(pin: string, salt: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, salt + ':' + pin);
}

export async function runLock(operation: Operation, pin: string, promptMessage: string) {
  const record = await read();
  if (operation !== 'scan' && !/^[0-9]{6}$/.test(pin)) return 'invalid';
  if (operation === 'enable') {
    if (record) throw new Error('Already locked');
    const salt = Crypto.randomUUID();
    await save({ salt, digest: await digest(pin, salt), biometric: false, failures: 0, retryAt: 0 });
    return 'ok';
  }
  if (!record) throw new Error('Missing lock');
  if (operation === 'scan') {
    if (!record.biometric) return 'unavailable';
  } else {
    if (Date.now() < record.retryAt) return 'wait';
    if (await digest(pin, record.salt) !== record.digest) {
      const failures = record.failures + 1;
      const delay = failures < 5 ? 0 : Math.min(30 * 2 ** (failures - 5), 900);
      await save({ ...record, failures, retryAt: Date.now() + delay * 1000 });
      return delay ? 'wait' : 'incorrect';
    }
  }
  if (operation === 'allowBio' || operation === 'scan') {
    if (await LocalAuth.getEnrolledLevelAsync() !== LocalAuth.SecurityLevel.BIOMETRIC_STRONG) return 'unavailable';
    const result = await LocalAuth.authenticateAsync({
      promptMessage, disableDeviceFallback: true, biometricsSecurityLevel: 'strong', fallbackLabel: '',
    });
    if (!result.success) return 'cancelled';
  }
  if (operation === 'disable') {
    await SecureStore.deleteItemAsync(key, options);
  } else if (record.failures || operation === 'allowBio' || operation === 'removeBio') {
    await save({ ...record, failures: 0, retryAt: 0,
      biometric: operation === 'allowBio' || (record.biometric && operation !== 'removeBio') });
  }
  return 'ok';
}
