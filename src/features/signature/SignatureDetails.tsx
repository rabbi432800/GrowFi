import { Feather } from '@react-native-vector-icons/feather';
import { router, useIsFocused } from 'expo-router';
import { useContext, useEffect, useState } from 'react';
import type { PropsWithChildren, ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLedger } from '../dashboard/LedgerProvider';
import type { Ledger } from '../dashboard/ledger';
import { BottomNavigationInset } from '../navigation/BottomNavigationInset';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { typography } from '../theme/typography';
import { WealthOrbitLoader } from '../ui/WealthOrbitLoader';
import { useAppActive, useReducedMotion } from './SignatureMotion';
import { useSignatureText } from './copy';
import type { SignatureMessage } from './copy';

export function SignatureScreen({ title, children, onInfo, onScroll }: {
  title: SignatureMessage;
  children: (ledger: Ledger) => ReactNode;
  onInfo?: () => void;
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
}) {
  const styles = useSignatureStyles();
  const bottom = useContext(BottomNavigationInset);
  const { colors } = useAppTheme();
  const { say, t } = useSignatureText();
  const { ledger, balanceVisible, toggleBalance, retry, loadError } = useLedger();

  return (
    <SafeAreaView style={styles.screen} edges={['left', 'right']}>
      <View style={styles.toolbar}>
        <Pressable accessibilityRole="button" accessibilityLabel={say('Back')} style={styles.iconButton}
          onPress={() => { if (router.canGoBack()) router.back(); else router.replace('/'); }}>
          <Feather name="arrow-left" size={22} color={colors.ink} accessible={false} />
        </Pressable>
        <Text style={styles.screenTitle} accessibilityRole="header">{say(title)}</Text>
        {onInfo && balanceVisible && <Pressable accessibilityLabel={say('How Bloom grows')} accessibilityRole="button" style={styles.iconButton} onPress={onInfo}>
          <Feather name="info" size={20} color={colors.ink} accessible={false} />
        </Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel={say(balanceVisible ? 'Hide financial details' : 'Reveal financial details')}
          style={styles.iconButton} onPress={toggleBalance}>
          <Feather name={balanceVisible ? 'eye-off' : 'eye'} size={21} color={balanceVisible ? colors.primary : colors.ink} accessible={false} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 24 + bottom }]} onScroll={onScroll}
        scrollEventThrottle={48} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {ledger ? (balanceVisible ? children(ledger) : (
          <Panel>
            <Text style={styles.muted}>{say('Hidden')}</Text>
            <Action label={say('Reveal financial details')} onPress={toggleBalance} />
          </Panel>
        )) : loadError ? (
          <Panel>
            <Text accessibilityRole="alert" style={styles.warning}>{t('Could not load your records.')}</Text>
            <Action label={t('Try again')} onPress={retry} />
          </Panel>
        ) : <WealthOrbitLoader text={t('Loading GrowFi…')} />}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Panel({ title, children }: PropsWithChildren<{ title?: string }>) {
  const styles = useSignatureStyles();
  return (
    <View style={styles.panel}>
      {title && <Text accessibilityRole="header" style={styles.title}>{title}</Text>}
      {children}
    </View>
  );
}

export function ValueRow({ label, value }: { label: string; value: string }) {
  const styles = useSignatureStyles();
  return (
    <View style={styles.line}>
      <Text style={styles.lineLabel}>{label}</Text>
      <Text style={styles.lineValue}>{value}</Text>
    </View>
  );
}

export function Action({ label, onPress, secondary, disabled }: {
  label: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
}) {
  const styles = useSignatureStyles();
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.action, secondary && styles.secondary, (pressed || disabled) && styles.pressed]}>
      <Text style={[styles.actionLabel, secondary && styles.secondaryLabel]}>{label}</Text>
    </Pressable>
  );
}

export function Field({ label, value, onChange, numeric, date, editable }: {
  label: string; value: string; onChange: (value: string) => void; numeric?: boolean; date?: boolean; editable?: boolean;
}) {
  const styles = useSignatureStyles();
  const { colors } = useAppTheme();
  return (
    <View style={styles.field}>
      <Text style={styles.muted}>{label}</Text>
      <TextInput accessibilityLabel={label} style={styles.input} value={value} onChangeText={onChange}
        editable={editable}
        inputMode={numeric ? 'decimal' : 'text'} placeholder={date ? 'YYYY-MM-DD' : undefined}
        placeholderTextColor={colors.muted} autoCapitalize={numeric || date ? 'none' : 'sentences'} autoCorrect={!numeric && !date}
        maxLength={numeric ? 12 : date ? 10 : 70} />
    </View>
  );
}

export function useSignatureTime() {
  const active = useAppActive();
  const focus = useIsFocused();
  const reduce = useReducedMotion();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    if (!active || !focus) return;
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, [active, focus]);
  return { now, motion: !active || !focus ? false : reduce === null ? null : !reduce };
}

export const useSignatureStyles = createThemedStyles((colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  toolbar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingVertical: 6, gap: 4,
    borderBottomColor: colors.border, borderBottomWidth: StyleSheet.hairlineWidth },
  screenTitle: { ...typography.toolbarTitle, color: colors.ink, flex: 1, minWidth: 0 },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  content: { width: '100%', maxWidth: 560, alignSelf: 'center', padding: 16, gap: 12 },
  panel: { backgroundColor: colors.surface, borderBottomColor: colors.cardDivider, borderBottomWidth: 1, borderRadius: 19, padding: 14, gap: 10 },
  title: { ...typography.sectionTitle, color: colors.ink },
  amount: { ...typography.amount, color: colors.ink },
  heroCenter: { alignItems: 'center', gap: 8 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 19 },
  warning: { color: colors.error, fontSize: 13, fontWeight: '700' },
  line: { flexDirection: 'row', gap: 8, alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap' },
  lineLabel: { color: colors.muted, fontSize: 14, flexShrink: 1 },
  lineValue: { ...typography.rowAmount, color: colors.ink, flexShrink: 1 },
  action: { minHeight: 44, borderRadius: 10, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center', padding: 8 },
  secondary: { backgroundColor: colors.control },
  actionLabel: { color: colors.onPrimary, fontSize: 14, fontWeight: '700', textAlign: 'center' },
  secondaryLabel: { color: colors.ink },
  pressed: { opacity: 0.65 },
  field: { gap: 3 },
  input: { minHeight: 44, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.background,
    borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontSize: 15, color: colors.ink },
  inset: { backgroundColor: colors.background, borderRadius: 12, padding: 10, gap: 7 },
  body: { color: colors.ink, fontSize: 14, lineHeight: 20 },
}));
