import AsyncStorage from '@react-native-async-storage/async-storage';

import { storageKeys } from '../appStorage';
import { reconcile } from '../dreams/model';
import { emptyLedger, restoreLedger, type Ledger } from './ledger';
import { validateLedger } from './ledgerValidation';

export type StorageNotice = 'recovered' | 'unprotected';
type Notify = (notice: StorageNotice) => void;

async function mirror(raw: string, notify: Notify) {
  try {
    await AsyncStorage.setItem(storageKeys.recovery, raw);
  } catch {
    // The primary write already committed. Retrying the transaction could duplicate it.
    notify('unprotected');
  }
}

// Call only within the serialized app storage queue.
export async function persistLedger(ledger: Ledger, notify: Notify) {
  validateLedger(ledger);
  const raw = JSON.stringify(ledger);
  await AsyncStorage.setItem(storageKeys.ledger, raw);
  await mirror(raw, notify);
}

export async function readLedger(notify: Notify): Promise<Ledger> {
  // A storage I/O error must not be interpreted as a damaged or missing record.
  const raw = await AsyncStorage.getItem(storageKeys.ledger);
  let ledger: Ledger | undefined;
  if (raw !== null) {
    try {
      ledger = restoreLedger(raw);
    } catch {
      // Try the independent copy below before touching either stored value.
    }
  }
  if (!ledger) {
    const backup = await AsyncStorage.getItem(storageKeys.recovery);
    if (backup === null) {
      if (raw !== null || await AsyncStorage.getItem(storageKeys.damaged) !== null) {
        throw new Error('No valid recovery copy.');
      }
      return emptyLedger;
    }
    const restored = reconcile(restoreLedger(backup));
    validateLedger(restored);
    if (raw !== null) await AsyncStorage.setItem(storageKeys.damaged, raw);
    await AsyncStorage.setItem(storageKeys.ledger, JSON.stringify(restored));
    notify('recovered');
    return restored;
  }
  const updated = reconcile(ledger);
  if (updated !== ledger) {
    await persistLedger(updated, notify);
  } else if (raw !== null) {
    // Seed existing installations and repair a stale or failed secondary write.
    try {
      const backup = await AsyncStorage.getItem(storageKeys.recovery);
      if (backup !== raw) await mirror(raw, notify);
    } catch {
      notify('unprotected');
    }
  }
  return updated;
}
