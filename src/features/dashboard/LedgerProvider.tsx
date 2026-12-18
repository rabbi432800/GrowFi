import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { PropsWithChildren } from 'react';

import { removeStoredData, storageKeys, writeAppStorage } from '../appStorage';
import type { ResetScope } from '../appStorage';
import { awardMilestones } from '../signature/calculations';
import { emptyLedger, restoreLedger } from './ledger';
import type { Ledger } from './ledger';

type LedgerContextValue = {
  ledger: Ledger | null;
  loadError: boolean;
  balanceVisible: boolean;
  showAccountBalances: boolean | null;
  savingAccountVisibility: boolean;
  accountVisibilitySaveFailed: boolean;
  saveAccountVisibility: (visible: boolean) => Promise<void>;
  retry: () => void;
  refreshLedger: () => Promise<void>;
  toggleBalance: () => void;
  saveLedger: (ledger: Ledger, previousLedger: Ledger) => Promise<void>;
  resetLedger: (scope: ResetScope) => Promise<void>;
};

const LedgerContext = createContext<LedgerContextValue | null>(null);

export function LedgerProvider({ children }: PropsWithChildren) {
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [balanceVisible, setBalanceVisible] = useState(false);
  const [showAccountBalances, setShowAccountBalances] = useState<boolean | null>(null);
  const [savingAccountVisibility, setSavingAccountVisibility] = useState(false);
  const [accountVisibilitySaveFailed, setAccountVisibilitySaveFailed] = useState(false);
  const writingAccountVisibility = useRef(false);
  const savedLedger = useRef<Ledger | null>(null);
  const writing = useRef(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(storageKeys.ledger).then((stored) => {
      if (active) {
        const restored = restoreLedger(stored);
        savedLedger.current = restored;
        setLedger(restored);
      }
    }).catch(() => {
      if (active) setLoadError(true);
    });

    return () => { active = false; };
  }, [loadAttempt]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(storageKeys.showAccountBalances)
      .catch(() => null)
      .then((stored) => {
        if (active) setShowAccountBalances((current) => current ?? (stored === 'true'));
      });
    return () => { active = false; };
  }, []);

  async function saveAccountVisibility(visible: boolean) {
    if (writingAccountVisibility.current) return;
    writingAccountVisibility.current = true;
    setSavingAccountVisibility(true);
    setAccountVisibilitySaveFailed(false);
    try {
      await writeAppStorage(async () => {
        await AsyncStorage.setItem(storageKeys.showAccountBalances, String(visible));
        setShowAccountBalances(visible);
      });
    } catch {
      setAccountVisibilitySaveFailed(true);
    } finally {
      writingAccountVisibility.current = false;
      setSavingAccountVisibility(false);
    }
  }

  function retry() {
    setLoadError(false);
    setLoadAttempt((attempt) => attempt + 1);
  }

  function refreshLedger() {
    return writeAppStorage(async () => {
      const restored = restoreLedger(await AsyncStorage.getItem(storageKeys.ledger));
      const current = savedLedger.current;
      if (current === null || JSON.stringify(current) !== JSON.stringify(restored)) {
        savedLedger.current = restored;
        setLedger(restored);
      }
      setLoadError(false);
    });
  }

  async function writeLedger(nextLedger: Ledger, persist: () => Promise<void>, previousLedger = savedLedger.current) {
    if (writing.current || savedLedger.current !== previousLedger) {
      throw new Error('Records are being updated. Please try again.');
    }
    writing.current = true;
    try {
      await writeAppStorage(async () => {
        if (savedLedger.current !== previousLedger) {
          throw new Error('Records are being updated. Please try again.');
        }
        await persist();
        savedLedger.current = nextLedger;
        setLedger(nextLedger);
      });
    } finally {
      writing.current = false;
    }
  }

  function saveLedger(nextLedger: Ledger, previousLedger: Ledger) {
    const updated = awardMilestones(nextLedger);
    return writeLedger(updated, () => AsyncStorage.setItem(storageKeys.ledger, JSON.stringify(updated)), previousLedger);
  }

  async function resetLedger(scope: ResetScope) {
    await writeLedger(emptyLedger, async () => {
      await removeStoredData(scope);
      if (scope === 'all') {
        setShowAccountBalances(false);
        setAccountVisibilitySaveFailed(false);
      }
    });
    setLoadError(false);
    if (scope === 'all') setBalanceVisible(false);
  }

  return (
    <LedgerContext.Provider value={{
      ledger,
      loadError,
      balanceVisible,
      showAccountBalances,
      savingAccountVisibility,
      accountVisibilitySaveFailed,
      saveAccountVisibility,
      retry,
      refreshLedger,
      saveLedger,
      resetLedger,
      toggleBalance: () => setBalanceVisible((value) => !value),
    }}>
      {children}
    </LedgerContext.Provider>
  );
}

export function useLedger() {
  const context = useContext(LedgerContext);
  if (!context) throw new Error('LedgerProvider is required.');
  return context;
}
