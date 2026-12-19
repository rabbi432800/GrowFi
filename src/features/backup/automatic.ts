import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { storageKeys, writeAppStorage } from '../appStorage';
import { dateKey } from '../signature/plan';
import { nativeSnapshot, webSnapshot } from './exportBackup';
import { parseBackup } from './restoreBackup';

const validDay = /^\d{4}-\d{2}-\d{2}$/;
const keep = 3;

// Keep browser backups out of the localStorage quota used by live records.
function browserRequest<T>(operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('growfi-daily', 1);
    open.onupgradeneeded = () => open.result.createObjectStore('backups');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      try {
        const tx = db.transaction('backups', 'readwrite');
        tx.onabort = () => reject(tx.error);
        const request = operation(tx.objectStore('backups'));
        tx.oncomplete = () => resolve(request.result);
      } catch (error) {
        reject(error);
      } finally {
        db.close();
      }
    };
  });
}

async function repository() {
  if (Platform.OS === 'web') {
    return {
      list: async () => (await browserRequest(store => store.getAllKeys())).map(String),
      read: (day: string) => browserRequest<string>(store => store.get(day)),
      save: async (day: string) => {
        const raw = (await webSnapshot()).join('');
        await browserRequest(store => store.add(raw, day));
      },
      remove: (day: string) => browserRequest(store => store.delete(day)),
      clear: () => browserRequest(store => store.clear()),
    };
  }
  const { Directory, File, Paths } = await import('expo-file-system');
  const folder = new Directory(Paths.document, 'growfi-daily');
  const file = (day: string) => new File(folder, day + '.json');
  return {
    list: async () => folder.exists ? folder.list().filter(item => item.name.endsWith('.json'))
      .map(item => item.name.slice(0, -5)) : [],
    read: (day: string) => file(day).text(),
    save: async (day: string) => {
      folder.create({ idempotent: true });
      const temp = new File(folder, 'pending.tmp');
      temp.create({ overwrite: true });
      try {
        await nativeSnapshot(temp);
        await temp.move(file(day));
      } catch (error) {
        if (temp.exists) temp.delete();
        throw error;
      }
    },
    remove: async (day: string) => file(day).delete(),
    clear: async () => { if (folder.exists) folder.delete(); },
  };
}

// The first successful snapshot of each active local day stays unchanged.
export function dailyBackups(enabled: boolean, now = new Date()) {
  return writeAppStorage(async () => {
    const store = await repository();
    const days = (await store.list()).filter(day => validDay.test(day)).sort().reverse();
    const today = dateKey(now);
    let failed = false;
    try {
      if (enabled && !days.includes(today) && await AsyncStorage.getItem(storageKeys.ledger) !== null) {
        await store.save(today);
        days.unshift(today);
      }
      while (days.length > keep) {
        await store.remove(days[days.length - 1]);
        days.pop();
      }
    } catch {
      failed = true;
    }
    return { days, failed };
  });
}

export function readDailyBackup(day: string) {
  return writeAppStorage(async () => {
    if (!validDay.test(day)) throw new Error('Invalid backup date');
    return parseBackup(await (await repository()).read(day));
  });
}

// Reset already runs within the storage queue.
export async function clearDailyBackups() {
  await (await repository()).clear();
}
