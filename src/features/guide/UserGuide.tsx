import { Feather } from '@react-native-vector-icons/feather';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useLedger } from '../dashboard/LedgerProvider';
import { emptyLedger } from '../dashboard/ledger';
import { useLanguage } from '../i18n/LanguageProvider';
import { languages, type Language } from '../i18n/messages';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { typography } from '../theme/typography';
import { BottomSheet } from '../ui/BottomSheet';
import { dismissGuide, shouldShowGuide } from './guideStorage';

const steps = [
  { icon: 'sunrise', title: 'Welcome to GrowFi', body: 'Choose your language. You can reopen this guide from Profile & Settings anytime.' },
  { icon: 'credit-card', title: 'Set your starting balance', body: 'Open Profile & Settings and choose Set account balance. Enter what you have in cash and in each account. If you already have a GrowFi backup, use Restore backup instead.' },
  { icon: 'plus-circle', title: 'Record your first transaction', body: 'Tap Entry at the bottom. Choose income or expense, select the account, enter the amount and save. Open Activity to review your entries.' },
  { icon: 'target', title: 'Plan your savings', body: 'Open Dream Goals from the dashboard and set a target. You can link a DPS or FDR to track progress without moving money.' },
  { icon: 'shield', title: 'Keep a copy of your records', body: 'Automatic backups stay on this device. Before changing phones, use Export backup in your profile. Keep the file private because anyone with it can read it.' },
] as const;

export function FirstVisitGuide({ afterIntro }: { afterIntro: boolean }) {
  const { ledger, loadError } = useLedger();
  const { ready } = useLanguage();
  const [show, setShow] = useState(false);
  useEffect(() => {
    let active = true;
    void shouldShowGuide().then(first => {
      if (active) setShow(first);
    }).catch(() => { /* Settings still provides manual access. */ });
    return () => { active = false; };
  }, []);

  if (!show || !afterIntro || !ready || loadError || ledger !== emptyLedger) return null;
  return <UserGuide onClose={() => setShow(false)} />;
}

export function UserGuide({ onClose }: { onClose: () => void }) {
  const { t, language, locale, changeLanguage } = useLanguage();
  const { colors } = useAppTheme();
  const s = useStyles();
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const pending = useRef(false);
  const step = steps[index];
  const last = index === steps.length - 1;

  async function selectLanguage(next: Language) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setFailed(false);
    try { await changeLanguage(next); }
    catch { setFailed(true); }
    finally { pending.current = false; setBusy(false); }
  }

  function close() {
    if (pending.current) return;
    pending.current = true;
    // A preference write failure must never trap the user in onboarding.
    void dismissGuide().catch(() => undefined);
    onClose();
  }

  return (
    <BottomSheet visible centered compact title={t('Getting started')} onClose={close} busy={busy} contentKey={String(index)}>
      <View style={s.row}>
        <View style={s.track}>
          {steps.map((item, i) => <View key={item.title} style={[s.segment, i <= index && s.active]} />)}
        </View>
        <Text style={s.counter}>{(index + 1).toLocaleString(locale)} / {steps.length.toLocaleString(locale)}</Text>
      </View>
      <Feather name={step.icon} size={30} color={colors.primary} accessible={false} />
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={s.title}>{t(step.title)}</Text>
      <Text style={s.body}>{t(step.body)}</Text>
      {index === 0 && <>
        <View style={s.languages}>
          {languages.map(({ code, name }) => (
            <Pressable key={code} accessibilityRole="radio" accessibilityState={{ checked: code === language }}
              disabled={busy} onPress={() => selectLanguage(code)} style={[s.choice, code === language && s.selected]}>
              <Text style={s.label}>{name}</Text>
            </Pressable>
          ))}
        </View>
        {failed && <Text accessibilityRole="alert" style={s.error}>{t('Could not save your language. Please try again.')}</Text>}
      </>}
      <View style={s.row}>
        <Pressable accessibilityRole="button" disabled={busy} style={s.button}
          onPress={index ? () => setIndex(index - 1) : close}>
          <Text style={s.label}>{t(index ? 'Back' : 'Skip')}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" disabled={busy} style={[s.button, s.active]}
          onPress={last ? close : () => setIndex(index + 1)}>
          <Text style={s.primary}>{t(last ? 'Get started' : 'Next')}</Text>
        </Pressable>
      </View>
    </BottomSheet>
  );
}

const useStyles = createThemedStyles(c => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  track: { flex: 1, flexDirection: 'row', gap: 4 },
  segment: { flex: 1, height: 4, borderRadius: 2, backgroundColor: c.border },
  active: { backgroundColor: c.primary },
  counter: { color: c.muted, ...typography.caption },
  title: { ...typography.toolbarTitle, color: c.ink },
  body: { ...typography.reading, color: c.ink },
  languages: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: { flexGrow: 1, borderRadius: 12, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center', minHeight: 46, padding: 8 },
  selected: { borderColor: c.primary, backgroundColor: c.control },
  label: { ...typography.cardTitle, textAlign: 'center', color: c.ink },
  button: { flex: 1, minHeight: 48, justifyContent: 'center', borderRadius: 12, padding: 8 },
  primary: { ...typography.button, color: c.onPrimary },
  error: { color: c.error },
}));
