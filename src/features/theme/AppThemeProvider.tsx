import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import type { PropsWithChildren } from 'react';
import { Appearance, Platform } from 'react-native';

import { storageKeys, writeAppStorage } from '../appStorage';
import { palettes } from './palettes';
import type { Palette, ThemeMode } from './palettes';

const AppThemeContext = createContext<{
  mode: ThemeMode;
  updating: boolean;
  failed: boolean;
  toggleTheme: () => Promise<void>;
  resetTheme: () => void;
} | null>(null);

export function AppThemeProvider({ children }: PropsWithChildren) {
  const [mode, setMode] = useState<ThemeMode>('light');
  const [updating, setUpdating] = useState(true);
  const [failed, setFailed] = useState(false);
  const writing = useRef(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(storageKeys.theme).then((stored) => {
      if (active && (stored === 'light' || stored === 'dark')) setMode(stored);
    }).catch(() => {
      // Use light mode when the saved preference cannot be read.
    }).finally(() => {
      if (active) setUpdating(false);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (Platform.OS === 'ios' || Platform.OS === 'android') Appearance.setColorScheme(mode);
  }, [mode]);

  async function toggleTheme() {
    if (updating || writing.current) return;

    const next = mode === 'light' ? 'dark' : 'light';
    writing.current = true;
    setUpdating(true);
    setFailed(false);
    try {
      await writeAppStorage(async () => {
        await AsyncStorage.setItem(storageKeys.theme, next);
        setMode(next);
      });
    } catch {
      setFailed(true);
    } finally {
      writing.current = false;
      setUpdating(false);
    }
  }

  function resetTheme() {
    setMode('light');
    setFailed(false);
  }

  return <AppThemeContext.Provider value={{ mode, updating, failed, toggleTheme, resetTheme }}>{children}</AppThemeContext.Provider>;
}

export function useAppTheme() {
  const context = useContext(AppThemeContext);
  if (!context) throw new Error('AppThemeProvider is required.');
  return { ...context, colors: palettes[context.mode] };
}

export function createThemedStyles<Styles>(create: (colors: Palette) => Styles) {
  const styles = { light: create(palettes.light), dark: create(palettes.dark) };
  return function useThemedStyles() {
    return styles[useAppTheme().mode];
  };
}
