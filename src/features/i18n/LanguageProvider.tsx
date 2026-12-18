import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useState } from 'react';
import type { PropsWithChildren } from 'react';

import { storageKeys, writeAppStorage } from '../appStorage';
import { formatAmount } from '../dashboard/ledger';
import { isMessage, locales, translate } from './messages';
import type { Language, Message } from './messages';

function createFormats(locale: string) {
  return {
    amount: new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }),
    date: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }),
    fullDate: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' }),
    month: new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }),
    loanDate: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }),
    year: new Intl.NumberFormat(locale, { useGrouping: false }),
  };
}

const formats = {
  en: createFormats(locales.en),
  bn: createFormats(locales.bn),
  de: createFormats(locales.de),
};

const LanguageContext = createContext<{
  language: Language;
  ready: boolean;
  changeLanguage: (language: Language) => Promise<void>;
  resetLanguage: () => void;
} | null>(null);

export function LanguageProvider({ children }: PropsWithChildren) {
  const [language, setLanguage] = useState<Language>('en');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(storageKeys.language).then((stored) => {
      if (active && (stored === 'bn' || stored === 'en' || stored === 'de')) setLanguage(stored);
    }).catch(() => {
      // Use the default language when preferences cannot be read.
    }).finally(() => {
      if (active) setReady(true);
    });
    return () => { active = false; };
  }, []);

  async function changeLanguage(next: Language) {
    if (next === language) return;
    await writeAppStorage(async () => {
      await AsyncStorage.setItem(storageKeys.language, next);
      setLanguage(next);
    });
  }

  return <LanguageContext.Provider value={{ language, ready, changeLanguage, resetLanguage: () => setLanguage('en') }}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('LanguageProvider is required.');
  const { language } = context;
  const format = formats[language];
  const t = (message: Message, values?: Record<string, string>) => translate(language, message, values);

  return {
    ...context,
    locale: locales[language],
    t,
    translateLabel: (label: string) => isMessage(label) ? t(label) : label,
    errorMessage: (error: unknown, fallback: Message) => t(error instanceof Error && isMessage(error.message) ? error.message : fallback),
    formatAmount: (paisa: number) => formatAmount(paisa, format.amount),
    dateLabel: format.date,
    fullDateLabel: format.fullDate,
    monthLabel: format.month,
    yearLabel: format.year,
    formatLoanDate: (date: string) => format.loanDate.format(new Date(`${date}T00:00:00Z`)),
    amountPlaceholder: language === 'de' ? '0,00' : language === 'bn' ? '০.০০' : '0.00',
  };
}
