import { Feather } from '@react-native-vector-icons/feather';
import { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ResetScope } from '../appStorage';
import { useLedger } from '../dashboard/LedgerProvider';
import { useLanguage } from '../i18n/LanguageProvider';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { typography } from '../theme/typography';
import { surfaceRadius } from '../theme/palettes';
import { BottomSheet } from '../ui/BottomSheet';

const resetOptions = {
  finance: {
    label: 'Reset finance data',
    warning: 'This permanently deletes account balances, transactions, savings, Protected Money, and loans from this device. Your profile, theme, and language are kept.',
    done: 'Finance data has been reset.',
  },
  all: {
    label: 'Reset all app data',
    warning: 'This permanently deletes all GrowFi data from this device, including finances, your profile name, profile photo, dashboard cover, and language and theme preferences.',
    done: 'GrowFi data has been reset.',
  },
} as const;

export function DataReset({ canResetAll, onResetAll }: { canResetAll: boolean; onResetAll: () => void }) {
  const styles = useStyles();
  const { ledger, loadError, resetLedger } = useLedger();
  const { t, ready, resetLanguage } = useLanguage();
  const { colors, updating, resetTheme } = useAppTheme();
  const [scope, setScope] = useState<ResetScope | null>(null);
  const [completed, setCompleted] = useState<ResetScope | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const resetting = useRef(false);
  const canResetFinance = ledger !== null || loadError;

  function open(next: ResetScope) {
    setFailed(false);
    setCompleted(null);
    setScope(next);
  }

  async function confirm() {
    if (!scope || resetting.current) return;
    if (scope === 'all' && (!canResetAll || updating || !ready)) return;

    resetting.current = true;
    setBusy(true);
    setFailed(false);
    try {
      await resetLedger(scope);
      if (scope === 'all') {
        onResetAll();
        resetLanguage();
        resetTheme();
      }
      setCompleted(scope);
      setScope(null);
    } catch {
      setFailed(true);
    } finally {
      resetting.current = false;
      setBusy(false);
    }
  }

  return (
    <>
      <Text accessibilityRole="header" style={styles.title}>{t('Data reset')}</Text>
      <View style={styles.panel}>
        {(['finance', 'all'] as const).map((option) => (
          <Pressable
            key={option}
            accessibilityRole="button"
            accessibilityLabel={t(resetOptions[option].label)}
            disabled={!canResetFinance || (option === 'all' && (!canResetAll || updating || !ready))}
            onPress={() => open(option)}
            style={({ pressed }) => [styles.row, option === 'all' && styles.divider, pressed && styles.pressed]}
          >
            <Feather name={option === 'all' ? 'trash-2' : 'rotate-ccw'} size={19} color={colors.error} accessible={false} />
            <Text style={styles.label}>{t(resetOptions[option].label)}</Text>
            <Feather name="chevron-right" size={17} color={colors.muted} accessible={false} />
          </Pressable>
        ))}
      </View>
      {completed && <Text accessibilityRole="alert" style={styles.notice}>{t(resetOptions[completed].done)}</Text>}
      <BottomSheet
        visible={scope !== null}
        centered
        title={scope ? t(resetOptions[scope].label) : ''}
        busy={busy}
        onClose={() => { if (!resetting.current) setScope(null); }}
      >
        {scope && (
          <>
            <Text style={styles.warning}>{t(resetOptions[scope].warning)}</Text>
            {failed && <Text accessibilityRole="alert" style={styles.error}>{t('Could not reset data. Please try again.')}</Text>}
            <View style={styles.actions}>
              <Pressable accessibilityRole="button" disabled={busy} onPress={() => setScope(null)} style={styles.cancel}>
                <Text style={styles.cancelLabel}>{t('Cancel')}</Text>
              </Pressable>
              <Pressable accessibilityRole="button" disabled={busy} onPress={confirm} style={[styles.confirm, busy && styles.pressed]}>
                <Text style={styles.confirmLabel}>{t(busy ? 'Resetting…' : 'Confirm reset')}</Text>
              </Pressable>
            </View>
          </>
        )}
      </BottomSheet>
    </>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  title: { ...typography.sectionTitle, color: colors.ink, marginTop: 6 },
  panel: { backgroundColor: colors.surface, borderBottomColor: colors.cardDivider, borderBottomWidth: 1, borderRadius: surfaceRadius },
  row: { flexDirection: 'row', minHeight: 56, alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 8 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.cardDivider },
  label: { color: colors.error, fontSize: 15, fontWeight: '700', flex: 1 },
  warning: { color: colors.ink, fontSize: 15, lineHeight: 22 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  cancel: { flexGrow: 1, minHeight: 48, paddingHorizontal: 12, borderRadius: surfaceRadius, backgroundColor: colors.control, alignItems: 'center', justifyContent: 'center' },
  cancelLabel: { color: colors.ink, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  confirm: { flexGrow: 1, minHeight: 48, paddingHorizontal: 12, borderRadius: surfaceRadius, backgroundColor: colors.error, alignItems: 'center', justifyContent: 'center' },
  confirmLabel: { color: colors.background, fontSize: 15, fontWeight: '700', textAlign: 'center' },
  pressed: { opacity: 0.65 },
  notice: { color: colors.success, fontSize: 14, fontWeight: '600' },
  error: { color: colors.error, marginTop: 8 },
}));
