import AsyncStorage from '@react-native-async-storage/async-storage';

import { parseAmount, type Ledger } from '../dashboard/ledger';
import { reconcile } from '../dreams/model';
import { addPersonalGoals, importDeposits2026, linkDepositGoals } from './deposits2026';
import type { Terms } from './model';

// Device-local marker survives finance resets so erased records stay erased.
const importMarker = 'growfi:imported:deposits-2026';

export async function applyDeposits(restored: Ledger, deposits: Terms[], persist: (next: Ledger) => Promise<void>) {
  if (!deposits.length || process.env.EXPO_PUBLIC_GROWFI_LOCAL_IMPORT !== 'personal-deposits-2026') return restored;
  const imported = await AsyncStorage.getItem(importMarker);
  const next = imported ? restored : reconcile(importDeposits2026(restored, deposits));
  const marker = importMarker + ':dream-links';
  const done = (await AsyncStorage.getItem(marker))?.split(',') ?? [];
  const germany = parseAmount(process.env.EXPO_PUBLIC_GERMANY_TARGET ?? '');
  const emergency = parseAmount(process.env.EXPO_PUBLIC_EMERGENCY_TARGET ?? '');
  const create = germany && emergency && !done.includes('goals');
  const prepared = create ? addPersonalGoals(next, { germany, emergency }) : next;
  const result = linkDepositGoals(prepared, deposits, create ? [] : done);
  if (create) result.linked.push('goals');
  if (result.ledger !== restored) await persist(result.ledger);
  if (!imported) await AsyncStorage.setItem(importMarker, 'done');
  if (create || result.linked.length !== done.length) await AsyncStorage.setItem(marker, result.linked.join(','));
  return result.ledger;
}
