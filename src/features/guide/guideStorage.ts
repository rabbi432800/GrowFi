import AsyncStorage from '@react-native-async-storage/async-storage';
import { storageKeys, writeAppStorage } from '../appStorage';

export function shouldShowGuide() {
  return writeAppStorage(async () => {
    // Check keys only. Avoid loading photos or financial records a second time.
    const keys = new Set(await AsyncStorage.getAllKeys());
    return !Object.values(storageKeys).some(key => keys.has(key));
  });
}

export function dismissGuide() {
  return writeAppStorage(() => AsyncStorage.setItem(storageKeys.guide, 'done'));
}
