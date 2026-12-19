import AsyncStorage from '@react-native-async-storage/async-storage';

export const storageKeys = {
  guide: 'growfi:guide:v1',
  ledger: 'growfi:ledger:v1',
  recovery: 'growfi:ledger:recovery:v1',
  damaged: 'growfi:ledger:damaged:v1',
  showAccountBalances: 'growfi:show-account-balances',
  language: 'growfi:language',
  theme: 'growfi:theme',
  profileName: 'growfi:profile-name',
  profilePhoto: 'growfi:profile-photo',
  dashboardCover: 'growfi:dashboard-cover',
  pendingProfileImage: 'growfi:pending-profile-image',
} as const;

export type ResetScope = 'finance' | 'all';

let pendingWrite: Promise<void> = Promise.resolve();

export function writeAppStorage<T>(write: () => Promise<T>): Promise<T> {
  const result = pendingWrite.then(write);
  pendingWrite = result.then(() => undefined, () => undefined);
  return result;
}

export function removeStoredData(scope: ResetScope) {
  return scope === 'all'
    ? AsyncStorage.multiRemove(Object.values(storageKeys))
    : AsyncStorage.multiRemove([storageKeys.ledger, storageKeys.recovery, storageKeys.damaged]);
}
