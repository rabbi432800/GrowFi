import { useMemo } from 'react';

import { useLedger } from './LedgerProvider';
import { accountList } from './ledger';

export function useAccounts() {
  const banks = useLedger().ledger?.banks;
  return useMemo(() => accountList(banks), [banks]);
}
