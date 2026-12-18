import { useMemo, useRef, useState } from 'react';

import { useLedger } from '../dashboard/LedgerProvider';
import type { Ledger } from '../dashboard/ledger';
import { readPlan } from './plan';
import type { SignaturePlan } from './plan';

export function usePlanSave(ledger: Ledger) {
  const { saveLedger } = useLedger();
  const plan = useMemo(() => readPlan(ledger.signature), [ledger.signature]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const writing = useRef(false);

  async function commit(next: Ledger) {
    if (writing.current) return false;
    writing.current = true;
    setBusy(true);
    setFailed(false);
    try {
      await saveLedger(next, ledger);
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      writing.current = false;
      setBusy(false);
    }
  }

  return { plan, save: (signature: SignaturePlan) => commit({ ...ledger, signature }), commit, busy, failed };
}
