import { launchImageLibraryAsync } from 'expo-image-picker';
import { useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { useLanguage } from '../i18n/LanguageProvider';
import { Action, Field, useSignatureStyles } from '../signature/SignatureDetails';
import { BottomSheet } from '../ui/BottomSheet';
import { useLedger } from './LedgerProvider';
import { useAccounts } from './useAccounts';
import { bankTypes, defaultBankType, parseAmount, saveBank } from './ledger';
import type { BankId, Ledger } from './ledger';

async function pickLogo() {
  const result = await launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  if (result.canceled) return;
  const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
  const { uri, width, height } = result.assets[0];
  const context = ImageManipulator.manipulate(uri);
  context.resize(width >= height ? { width: 96 } : { height: 96 });
  const image = await context.renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.PNG, base64: true });
  if (!base64) throw new Error('Missing logo');
  return `data:image/png;base64,${base64}`;
}

export function BankEditor({ ledger, id, onClose }: { ledger: Ledger; id?: BankId; onClose: () => void }) {
  const { accounts } = useAccounts();
  const bank = id ? accounts[id] : undefined;
  const [type, setType] = useState<typeof bankTypes[number]>(bank?.type ?? defaultBankType(id));
  const { saveLedger } = useLedger();
  const { t } = useLanguage();
  const styles = useSignatureStyles();
  const [name, setName] = useState(bank?.name ?? '');
  const [opening, setOpening] = useState('');
  const [logo, setLogo] = useState(bank?.logo);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);

  async function run(action: 'logo' | 'save') {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      if (action === 'logo') {
        const selected = await pickLogo();
        if (selected) setLogo(selected);
        return;
      }
      const amount = parseAmount(opening.trim() || '0');
      if (amount === null) return setError(t('Enter a valid balance.'));
      if (!name.trim()) return setError(t('Enter a bank name.'));
      let next: Ledger;
      try {
        next = saveBank(ledger, { name, type, logo }, amount, id);
      } catch {
        setError(t('Choose a different bank name.'));
        return;
      }
      await saveLedger(next, ledger);
      onClose();
    } catch {
      setError(t(action === 'logo' ? 'Could not load this logo.' : 'Could not save changes. Please try again.'));
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return (
    <BottomSheet visible breadcrumb={['Settings', 'Setup', 'Banks']} title={t(id ? 'Edit bank' : 'Add bank')} onClose={onClose} busy={busy}>
      <Field label={t('Bank name')} value={name} onChange={setName} editable={!busy} />
      <Text style={styles.muted}>{t('Account type')}</Text>
      <View style={typeStyles.options}>
        {bankTypes.map((option) => (
          <Pressable key={option} accessibilityRole="radio" accessibilityState={{ checked: option === type }}
            disabled={busy} onPress={() => setType(option)}
            style={[styles.inset, typeStyles.option, option === type && styles.action]}>
            <Text style={option === type ? styles.actionLabel : styles.body}>{t(option)}</Text>
          </Pressable>
        ))}
      </View>
      {!id && <Field label={t('Opening balance (৳, optional)')} numeric value={opening} onChange={setOpening} editable={!busy} />}
      {logo && <Image source={{ uri: logo }} resizeMode="contain" style={{ width: 64, height: 64, alignSelf: 'center' }} />}
      <Action label={t(logo ? 'Change logo' : 'Choose logo')} secondary disabled={busy} onPress={() => void run('logo')} />
      {logo && <Action label={t('Remove logo')} secondary disabled={busy} onPress={() => setLogo(undefined)} />}
      {!!error && <Text accessibilityRole="alert" style={styles.warning}>{error}</Text>}
      <Action label={t('Save')} disabled={busy} onPress={() => void run('save')} />
    </BottomSheet>
  );
}

const typeStyles = StyleSheet.create({
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { flexBasis: '46%', flexGrow: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
