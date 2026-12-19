import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { dailyBackups } from './automatic';

export function useDailyBackups(loaded: boolean, loadError: boolean, hasRecords: boolean) {
  const [history, setHistory] = useState<{ days: string[]; failed: boolean }>({ days: [], failed: false });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!loaded && !loadError) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    function refresh() {
      clearTimeout(timer);
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(refresh, midnight.getTime() - now.getTime() + 100);
      if (AppState.currentState === 'background') return;
      void dailyBackups(loaded && hasRecords, now).then(result => {
        if (active) setHistory(result);
      }, () => {
        if (active) setHistory(previous => ({ ...previous, failed: true }));
      });
    }
    refresh();
    const listener = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => { active = false; clearTimeout(timer); listener.remove(); };
  }, [loaded, loadError, hasRecords, attempt]);

  return { ...history, retry: () => setAttempt(value => value + 1) };
}
