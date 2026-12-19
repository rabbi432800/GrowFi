import { reconcile } from '../dreams/model';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { PropsWithChildren } from 'react';
import { AppState, Text } from 'react-native';

import { removeStoredData, storageKeys, writeAppStorage } from '../appStorage';
import type { ResetScope } from '../appStorage';
import { clearDailyBackups } from '../backup/automatic';
import { useDailyBackups } from '../backup/useDailyBackups';
import { applyLocalImport } from '../investments/localDeposits';
import { clearDocuments } from '../investments/files';
import { syncReminders } from '../investments/notifications';
import { awardMilestones } from '../signature/calculations';
import { useLanguage } from '../i18n/LanguageProvider';
import { useAppTheme } from '../theme/AppThemeProvider';
import { BottomSheet } from '../ui/BottomSheet';
import { emptyLedger } from './ledger';
import { persistLedger, readLedger, type StorageNotice } from './ledgerStorage';
import type { Ledger } from './ledger';

type LedgerContextValue = {
  backups: ReturnType<typeof useDailyBackups>;
  ledger: Ledger | null;
  loadError: boolean;
  reminderError: boolean;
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

async function loadLedger(notify: (message: StorageNotice) => void) {
  const restored = await readLedger(notify);
  return __DEV__ ? applyLocalImport(restored, next => persistLedger(next, notify)) : restored;
}

const LedgerContext = createContext<LedgerContextValue | null>(null);

export function LedgerProvider({ children }: PropsWithChildren) {
  const { t, language, ready } = useLanguage();
  const { colors } = useAppTheme();
  const [notice, setNotice] = useState<StorageNotice | null>(null);
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [reminderError, setReminderError] = useState(false);
  const plans = ledger?.investments;
  const dreams = ledger?.dreams;
  const loaded = !!ledger;
  useEffect(() => {
    if (!loaded || !ready) return;
    let active = true;
    const sync = () => syncReminders(plans ?? [], dreams, language).then(
      () => { if (active) setReminderError(false); },
      () => { if (active) setReminderError(true); },
    );
    void sync();
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void sync(); });
    return () => { active = false; listener.remove(); };
  }, [loaded, plans, dreams, language, ready]);
  const [loadError, setLoadError] = useState(false);
  const backups = useDailyBackups(loaded, loadError, loaded && ledger !== emptyLedger);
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
    writeAppStorage(() => loadLedger(setNotice)).then((restored) => {
      if (active) {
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
      const restored = await loadLedger(setNotice);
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
    const updated = reconcile(awardMilestones(nextLedger));
    return writeLedger(updated, () => persistLedger(updated, setNotice), previousLedger);
  }

  async function resetLedger(scope: ResetScope) {
    await writeLedger(emptyLedger, async () => {
      await clearDailyBackups();
      await removeStoredData(scope);
      setNotice(null);
      await clearDocuments().catch(() => console.warn("Could not clear investment attachments."));
      if (scope === 'all') {
        setShowAccountBalances(false);
        setAccountVisibilitySaveFailed(false);
      }
    });
    setLoadError(false);
    backups.retry();
    if (scope === 'all') setBalanceVisible(false);
  }

  return (
    <LedgerContext.Provider value={{
      ledger,
      loadError, reminderError, backups,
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
      {notice && (
        <BottomSheet visible centered compact title={t('Data recovery')} onClose={() => setNotice(null)}>
          <Text accessibilityRole="alert" style={{ color: colors.ink }}>
            {t(notice === 'recovered'
              ? 'GrowFi restored a local copy. Check your latest entries.'
              : 'Your records are saved, but the recovery copy could not be updated. Check device storage.')}
          </Text>
        </BottomSheet>
      )}
    </LedgerContext.Provider>
  );
}

export function useLedger() {
  const context = useContext(LedgerContext);
  if (!context) throw new Error('LedgerProvider is required.');
  return context;
}
