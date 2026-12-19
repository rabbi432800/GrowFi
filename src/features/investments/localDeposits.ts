import type { Ledger } from '../dashboard/ledger';

// Releases and machines without an opted-in import always keep the device ledger.
export async function applyLocalImport(ledger: Ledger, _persist: (next: Ledger) => Promise<void>) {
  return ledger;
}
