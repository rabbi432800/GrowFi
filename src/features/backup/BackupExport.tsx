import { settingsRow } from '../theme/spacing';
import { Feather } from '@react-native-vector-icons/feather';
import { useContext, useRef, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useLedger } from '../dashboard/LedgerProvider';
import { readDailyBackup } from './automatic';
import { useLanguage } from '../i18n/LanguageProvider';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { surfaceRadius } from '../theme/palettes';
import { typography } from '../theme/typography';
import { BottomSheet } from '../ui/BottomSheet';
import { exportBackup, MissingDocument } from './exportBackup';
import { RestoreContext } from './RestoreContext';
import { pickBackup, restoreBackup, RollbackFailed } from './restoreBackup';

export function BackupExport({ ready, canExport }: { ready: boolean; canExport: boolean }) {
  const { t, locale } = useLanguage();
  const { backups } = useLedger();
  const reload = useContext(RestoreContext);
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof pickBackup>>>(null);
  const [importing, setImporting] = useState(false);
  const [failure, setFailure] = useState<'invalid' | 'failed' | 'rollback' | null>(null);
  const { colors } = useAppTheme();
  const s = useStyles();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<'idle' | 'busy' | 'saved' | 'download' | 'missing' | 'error'>('idle');
  const writing = useRef(false);
  const busy = status === 'busy' || importing;

  async function restore(day?: string) {
    if (writing.current || !ready) return;
    writing.current = true;
    setImporting(true);
    setFailure(null);
    setStatus('idle');
    try {
      if (!preview) {
        setPreview(day ? await readDailyBackup(day) : await pickBackup());
        return;
      }
      await restoreBackup(preview);
    } catch (error) {
      setFailure(error instanceof RollbackFailed ? 'rollback' : preview ? 'failed' : 'invalid');
      return;
    } finally {
      writing.current = false;
      setImporting(false);
    }
    reload();
    Alert.alert(t('Backup restored.'));
  }

  async function save() {
    if (writing.current || !ready || !canExport) return;
    writing.current = true;
    setStatus('busy');
    try {
      const result = await exportBackup();
      setStatus(result ?? 'idle');
      if (result) setOpen(false);
    } catch (error) {
      setStatus(error instanceof MissingDocument ? 'missing' : 'error');
    } finally {
      writing.current = false;
    }
  }

  return <>
    <Text accessibilityRole="header" style={s.title}>{t('Data backup')}</Text>
    <View style={s.panel}>
      <Pressable accessibilityRole="button" disabled={!ready || !canExport || busy}
        onPress={() => { setFailure(null); setStatus('idle'); setOpen(true); }}
        style={({ pressed }) => [s.row, (pressed || !ready || !canExport || busy) && s.dim]}>
        <Feather name="download" size={19} color={colors.primary} />
        <Text style={s.label}>{t('Export backup')}</Text>
        <Feather name="chevron-right" size={17} color={colors.muted} />
      </Pressable>
      <Pressable accessibilityRole="button" disabled={!ready || busy} onPress={() => restore()}
        style={({ pressed }) => [s.row, (pressed || !ready || busy) && s.dim]}>
        <Feather name="upload" size={19} color={colors.primary} />
        <Text style={s.label}>{t(importing ? 'Reading backup…' : 'Restore backup')}</Text>
        <Feather name="chevron-right" size={17} color={colors.muted} />
      </Pressable>
    </View>
    <Text accessibilityRole="header" style={s.title}>{t('Automatic backups')}</Text>
    <Text style={s.info}>{t('The first backup of each active day is kept on this device for up to three active days. Resetting financial data deletes these copies.')}</Text>
    {backups.failed && <Pressable accessibilityRole="button" onPress={backups.retry} style={s.row}>
      <Text style={s.error}>{t('Automatic backup failed. Tap to retry.')}</Text>
    </Pressable>}
    {!!backups.days.length && <View style={s.panel}>
      {backups.days.map(day => (
        <Pressable key={day} accessibilityRole="button" disabled={!ready || busy}
          onPress={() => restore(day)} style={({ pressed }) => [s.row, (pressed || !ready || busy) && s.dim]}>
          <Feather name="clock" size={19} color={colors.primary} />
          <Text style={s.label}>{new Date(day + 'T12:00:00').toLocaleDateString(locale, { dateStyle: 'medium' })}</Text>
          <Feather name="chevron-right" size={17} color={colors.muted} />
        </Pressable>
      ))}
    </View>}
    {failure === 'invalid' && <Text accessibilityRole="alert" style={s.error}>{t('Cannot read this file. Choose a valid GrowFi backup.')}</Text>}
    <BottomSheet visible={!!preview} centered compact title={t('Restore backup')} busy={busy}
      onClose={() => setPreview(null)}>
      {preview && <Text style={s.label}>{new Date(preview.createdAt).toLocaleString(locale)} · {t('Entries')} {preview.ledger.entries.length}</Text>}
      <Text style={s.body}>{t('This will replace all current financial records, profile and settings. Export your current data first if you want to keep it.')}</Text>
      {failure && <Text accessibilityRole="alert" style={s.error}>
        {t(failure === 'rollback' ? 'Recovery failed. Check your records before making changes.' : 'Restore failed. Check available storage and try again.')}
      </Text>}
      <Pressable accessibilityRole="button" disabled={busy || !ready} onPress={() => restore()}
        style={[s.action, (busy || !ready) && s.dim]}>
        <Text style={s.actionText}>{t(busy ? 'Restoring…' : 'Replace and restore')}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => setPreview(null)} style={s.cancel}>
        <Text style={s.body}>{t('Cancel')}</Text>
      </Pressable>
    </BottomSheet>
    {(status === 'saved' || status === 'download') &&
      <Text accessibilityLiveRegion="polite" style={s.info}>
        {t(status === 'saved' ? 'Backup saved in the selected folder.' : 'Download started. Check your downloads.')}
      </Text>}
    <BottomSheet visible={open} centered compact title={t('Export backup')} busy={busy} onClose={() => setOpen(false)}>
      <Text style={s.body}>{t('One JSON file includes your financial records, preferences, profile, photos and investment documents.')}</Text>
      <Text style={s.info}>{t('This file is not encrypted. Anyone with the file can read it. Save it in a private location.')}</Text>
      {(status === 'missing' || status === 'error') && <Text accessibilityRole="alert" style={s.error}>
        {t(status === 'missing' ? 'An investment document is missing. A full backup could not be created.'
          : 'Backup failed. Check your storage and try again.')}
      </Text>}
      <Pressable accessibilityRole="button" disabled={busy || !ready} onPress={save}
        style={[s.action, (busy || !ready) && s.dim]}>
        <Text style={s.actionText}>{t(busy ? 'Exporting…' : Platform.OS === 'web' ? 'Download backup' : 'Choose folder')}</Text>
      </Pressable>
    </BottomSheet>
  </>;
}

const useStyles = createThemedStyles(c => StyleSheet.create({
  title: { ...typography.sectionTitle, color: c.ink, marginTop: 6 },
  panel: { borderRadius: surfaceRadius, backgroundColor: c.surface },
  row: { ...settingsRow },
  label: { ...typography.label, flex: 1, color: c.ink },
  body: { color: c.ink, ...typography.body },
  info: { color: c.muted, ...typography.supporting },
  error: { color: c.error },
  dim: { opacity: 0.55 },
  cancel: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  action: { minHeight: 48, justifyContent: 'center', alignItems: 'center', backgroundColor: c.primary, borderRadius: surfaceRadius },
  actionText: { ...typography.button, color: c.onPrimary },
}));
