import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { normalizeDigits, parseAmount } from '../dashboard/ledger';
import type { Account, Ledger } from '../dashboard/ledger';
import { useAccounts } from '../dashboard/useAccounts';
import { useLedger } from '../dashboard/LedgerProvider';
import { useLanguage } from '../i18n/LanguageProvider';
import { Action, useSignatureStyles, ValueRow } from '../signature/SignatureDetails';
import { useAppTheme } from '../theme/AppThemeProvider';
import { BottomSheet } from '../ui/BottomSheet';
import { check } from './model';
import { permit } from './notifications';

export function amount(value: string) {
  const parsed = parseAmount(value.trim() || '0');
  check(parsed !== null, 'Use a valid amount with up to two decimal places.');
  return parsed;
}
export function numeric(value: string) {
  const text = normalizeDigits(value.trim()).replace(',', '.');
  check(/^\d+(\.\d+)?$/.test(text), 'Enter a valid number.');
  return Number(text);
}
export function Choice<T extends string>({ label, options, value, onChange, display, compact = false }: {
  compact?: boolean; label?: string; options: readonly T[]; value: T; onChange: (next: T) => void; display?: (v: T) => string;
}) {
  const { translateLabel: tr } = useLanguage();
  const s = useSignatureStyles();
  const { colors } = useAppTheme();
  return <View style={s.field}>
    {label && <Text style={s.muted}>{label}</Text>}
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {options.map(option => <Pressable key={option} accessibilityRole="radio"
        accessibilityState={{ checked: value === option }} onPress={() => onChange(option)}
        style={{ flexGrow: 1, maxWidth: '100%', minHeight: 44, justifyContent: 'center' }}>
        <View style={[s.action, compact && { minHeight: 34, paddingVertical: 5, borderRadius: 8 },
          { backgroundColor: value === option ? colors.primary : colors.control }]}>
          <Text style={[s.actionLabel, value !== option && s.secondaryLabel]}>{display ? display(option) : tr(option)}</Text>
        </View>
      </Pressable>)}
    </View>
  </View>;
}
export function AccountChoice({ value, onChange, label }: { value: Account; onChange: (value: Account) => void; label: string }) {
  const { translateLabel } = useLanguage();
  const { accounts, accountIds } = useAccounts();
  return <Choice label={label} options={accountIds} value={value} onChange={onChange} display={id => translateLabel(accounts[id].short)} />;
}
export function Money({ label, value }: { label: string; value: number }) {
  const { formatAmount } = useLanguage();
  return <ValueRow label={label} value={formatAmount(value)} />;
}
export function Progress({ label, fraction }: { label: string; fraction: number }) {
  const { colors } = useAppTheme();
  const { locale } = useLanguage();
  const pct = Math.round(Math.min(1, Math.max(0, fraction)) * 100);
  return <>
    <ValueRow label={label} value={pct.toLocaleString(locale) + '%'} />
    <View style={{ height: 7, borderRadius: 5, backgroundColor: colors.control }}>
      <View style={{ height: 7, borderRadius: 5, width: `${pct}%`, backgroundColor: colors.primary }} />
    </View>
  </>;
}
export function Commit({ label, ledger, build, notify }: {
  label: string; ledger: Ledger; build: () => Ledger; notify?: boolean;
}) {
  const { formatLoanDate, t, translateLabel: tr } = useLanguage();
  const { saveLedger } = useLedger();
  const { accounts } = useAccounts();
  const s = useSignatureStyles();
  const [pending, setPending] = useState<{ before: Ledger; after: Ledger }>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  function prepare() {
    setError('');
    try { setPending({ before: ledger, after: build() }); }
    catch (err) { setError(err instanceof Error ? err.message : 'Check your entries.'); }
  }
  async function confirm() {
    if (!pending || locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      if (notify) await permit();
      await saveLedger(pending.after, pending.before);
      setPending(undefined);
      if (router.canGoBack()) router.back();
      else router.replace('/investments');
    } catch (err) {
      setPending(undefined);
      setError(err instanceof Error ? err.message : 'Could not save. Try again.');
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  const item = pending?.after.investments?.[0];
  const previous = pending?.before.investments?.find(old => old.id === item?.id);
  const posted = item && item.events.length > (previous?.events.length ?? 0) ? item.events.at(-1) : undefined;
  return <>
    {!!error && <Text accessibilityRole="alert" style={s.warning}>{tr(error)}</Text>}
    <Action label={label} onPress={prepare} disabled={busy} />
    {pending && <BottomSheet visible title={label} busy={busy} onClose={() => setPending(undefined)}>
      <Text style={s.body}>{item?.name} · {item?.bank}</Text>
      {item && <ValueRow label={item.kind + ' · ' + t('Maturity')} value={formatLoanDate(item.maturity)} />}
      {posted && <>
        <ValueRow label={tr(posted.action)} value={formatLoanDate(posted.date)} />
        {!!posted.principal && <Money label={t('Principal change')} value={posted.principal} />}
        {!!posted.interest && <Money label={t('Gross interest')} value={posted.interest} />}
        {!!(posted.tax + posted.fees) && <Money label={t('Tax and fees')} value={posted.tax + posted.fees} />}
      </>}
      {Object.entries(accounts).map(([key, a]) => {
        const id = key as Account;
        const change = pending.after.balances[id] - pending.before.balances[id];
        return change ? <Money key={id} label={Object.hasOwn(ledger.banks ?? {}, id) ? a.name : tr(a.name)} value={change} /> : null;
      })}
      <Text style={s.muted}>{t('Review before confirming. Settlements and renewals are final.')}</Text>
      <Action label={tr(busy ? 'Saving…' : 'Confirm')} disabled={busy} onPress={() => void confirm()} />
      <Action label={t('Cancel')} secondary disabled={busy} onPress={() => setPending(undefined)} />
    </BottomSheet>}
  </>;
}
