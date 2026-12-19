import { settingsRow } from '../theme/spacing';
import { Feather } from '@react-native-vector-icons/feather';
import { createContext, useContext, useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AppState, BackHandler, Keyboard, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { normalizeDigits } from '../dashboard/ledger';
import { useLanguage } from '../i18n/LanguageProvider';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { typography } from '../theme/typography';
import { BottomSheet } from '../ui/BottomSheet';
import { Locked } from './Locked';
import { lockState, runLock, type LockState, type Operation } from './lock';

const LockContext = createContext<{ state: LockState; refresh: () => void } | null>(null);
const titles = {
  enable: 'Enable app lock', disable: 'Disable app lock', unlock: 'Unlock GrowFi',
  allowBio: 'Enable biometric unlock', removeBio: 'Disable biometric unlock',
} as const;
const errors = {
  invalid: 'Enter a 6-digit PIN.', incorrect: 'Incorrect PIN.', mismatch: 'PINs do not match.',
  wait: 'Too many attempts. Wait before trying again.',
  unavailable: 'Set up a supported fingerprint or face unlock on this phone first.',
  cancelled: 'Biometric verification failed or was cancelled.',
  failed: 'Could not access app lock. Please try again.',
} as const;

export function AppLock({ children }: PropsWithChildren) {
  const { t } = useLanguage();
  const s = useStyles();
  const { colors } = useAppTheme();
  const [state, setState] = useState<LockState | null>(null);
  const [locked, setLocked] = useState(true);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const generation = useRef(0);
  const [session, setSession] = useState(0);
  const refresh = () => { setFailed(false); setAttempt(n => n + 1); };

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    void lockState().then(value => {
      if (active) { setState(value); if (!value.enabled) setStarted(true); }
    }, () => {
      if (active) { setState(null); setFailed(true); }
    });
    const listener = AppState.addEventListener('change', next => {
      if (next === 'background') {
        generation.current++;
        setSession(generation.current);
        setLocked(true);
      }
    });
    return () => { active = false; listener.remove(); };
  }, [attempt]);

  const blocked = !state || (state.enabled && locked);
  useEffect(() => {
    if (Platform.OS === 'web' || !blocked) return;
    Keyboard.dismiss();
    const listener = BackHandler.addEventListener('hardwareBackPress', () => true);
    return () => listener.remove();
  }, [blocked]);

  if (Platform.OS === 'web') return children;
  return <>
    {state && started && <LockContext.Provider value={{ state, refresh: () => {
      setLocked(AppState.currentState === 'background' || session !== generation.current);
      refresh();
    } }}>
      <Locked.Provider value={blocked}>
        <View style={blocked ? { display: 'none' } : { flex: 1 }} pointerEvents={blocked ? 'none' : 'auto'}
          accessibilityElementsHidden={blocked} importantForAccessibility={blocked ? 'no-hide-descendants' : 'auto'}>
          {children}
        </View>
      </Locked.Provider>
    </LockContext.Provider>}
    {blocked && <ScrollView style={s.screen} contentContainerStyle={s.center} keyboardShouldPersistTaps="handled"
    automaticallyAdjustKeyboardInsets>
        <Feather name="lock" size={32} color={colors.primary} />
        <Text accessibilityRole="header" style={s.heading}>{t('Unlock GrowFi')}</Text>
        {failed && <Pressable accessibilityRole="button" style={s.action} onPress={refresh}>
          <Text style={s.actionText}>{t('Could not access app lock. Please try again.')}</Text>
        </Pressable>}
        {state && <PinForm key={session} mode="unlock" biometric={state.biometric} done={() => {
          if (session === generation.current && AppState.currentState !== 'background') {
            setStarted(true);
            setLocked(false);
          }
        }} />}
    </ScrollView>}
  </>;
}

type Mode = keyof typeof titles;
function PinForm({ mode, done, biometric, onBusy }: {
  mode: Mode; done: () => void; biometric?: boolean; onBusy?: (busy: boolean) => void;
}) {
  const { t } = useLanguage();
  const { colors } = useAppTheme();
  const s = useStyles();
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<keyof typeof errors | null>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);

  async function submit(op: Operation) {
    if (running.current) return;
    if (op === 'enable' && pin !== confirm) {
      setError('mismatch');
      return;
    }
    running.current = true;
    setBusy(true);
    onBusy?.(true);
    setError(null);
    try {
      const result = await runLock(op, pin, t('Unlock GrowFi'));
      if (result === 'ok') done();
      else setError(result);
    } catch {
      setError('failed');
    } finally {
      setPin('');
      setConfirm('');
      setBusy(false);
      onBusy?.(false);
      running.current = false;
    }
  }

  function field(label: string, value: string, change: (next: string) => void) {
    return <TextInput style={s.input} secureTextEntry keyboardType="number-pad" maxLength={6}
      autoComplete="off" importantForAutofill="no" editable={!busy} accessibilityLabel={label}
      placeholder={label} placeholderTextColor={colors.muted} value={value}
      onChangeText={text => change(normalizeDigits(text).replace(/\D/g, ''))} />;
  }

  return <View style={s.form}>
    {mode === 'enable' && <Text style={s.info}>{t('Remember your PIN. GrowFi cannot recover it.')}</Text>}
    {field(t(mode === 'enable' ? 'New 6-digit PIN' : 'Enter PIN'), pin, setPin)}
    {mode === 'enable' && field(t('Confirm PIN'), confirm, setConfirm)}
    {error && <Text accessibilityRole="alert" style={s.error}>{t(errors[error])}</Text>}
    <Pressable accessibilityRole="button" disabled={busy} style={s.action} onPress={() => submit(mode)}>
      <Text style={s.actionText}>{t(titles[mode])}</Text>
    </Pressable>
    {biometric && <Pressable accessibilityRole="button" disabled={busy} style={s.secondary} onPress={() => submit('scan')}>
      <Text style={s.label}>{t('Use biometrics')}</Text>
    </Pressable>}
  </View>;
}

export function LockSettings() {
  const context = useContext(LockContext);
  const { t } = useLanguage();
  const s = useStyles();
  const [mode, setMode] = useState<Mode | null>(null);
  const [busy, setBusy] = useState(false);
  if (!context) return null;
  const { state, refresh } = context;
  return <>
    <Text accessibilityRole="header" style={s.title}>{t('App security')}</Text>
    <View style={s.panel}>
      <View style={s.row}>
        <Text style={s.label}>{t('App lock')}</Text>
        <Switch accessibilityLabel={t('App lock')} value={state.enabled}
          onValueChange={value => setMode(value ? 'enable' : 'disable')} />
      </View>
      {state.enabled && <View style={s.row}>
        <Text style={s.label}>{t('Biometric unlock')}</Text>
        <Switch accessibilityLabel={t('Biometric unlock')} value={state.biometric}
          onValueChange={value => setMode(value ? 'allowBio' : 'removeBio')} />
      </View>}
    </View>
    <BottomSheet centered compact visible={!!mode} busy={busy} title={t(mode ? titles[mode] : 'App lock')} onClose={() => setMode(null)}>
      {mode && <PinForm mode={mode} onBusy={setBusy} done={() => { setMode(null); refresh(); }} />}
    </BottomSheet>
  </>;
}

const useStyles = createThemedStyles(c => StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 28, gap: 20 },
  heading: { ...typography.screenTitle, color: c.ink },
  title: { ...typography.sectionTitle, color: c.ink },
  panel: { backgroundColor: c.surface, borderRadius: 16 },
  row: { ...settingsRow, justifyContent: 'space-between' },
  label: { ...typography.label, color: c.ink, flexShrink: 1 },
  info: { ...typography.supporting, color: c.muted },
  form: { width: '100%', maxWidth: 420, alignSelf: 'center', gap: 12 },
  input: { minHeight: 52, borderWidth: 1, borderColor: c.border, borderRadius: 12, fontSize: 17, color: c.ink, textAlign: 'center' },
  action: { minHeight: 50, padding: 10, borderRadius: 12, backgroundColor: c.primary, justifyContent: 'center', alignItems: 'center' },
  actionText: { ...typography.button, color: c.onPrimary, textAlign: 'center' },
  secondary: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
  error: { color: c.error },
}));
