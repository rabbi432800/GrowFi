import { Feather } from '@react-native-vector-icons/feather';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';
import { useLanguage } from '../i18n/LanguageProvider';
import { useAppTheme } from '../theme/AppThemeProvider';
import { reportCsv, type financialReport } from './reportData';

export async function exportFile(csv: string) {
  const name = 'GrowFi-' + Date.now() + '.csv';
  if (Platform.OS === 'web') {
    const link = document.createElement('a');
    link.href = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv);
    link.download = name;
    link.click();
    return;
  }
  const { isAvailableAsync, shareAsync } = await import('expo-sharing');
  if (!await isAvailableAsync()) throw new Error('Sharing unavailable');
  const { File, Paths } = await import('expo-file-system');
  const file = new File(Paths.cache, name);
  file.create();
  file.write(csv);
  await shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text' });
}

export function ReportExport({ report }: { report: ReturnType<typeof financialReport> }) {
  const { t } = useLanguage();
  const { colors } = useAppTheme();
  const [status, setStatus] = useState<'ready' | 'busy' | 'error'>('ready');
  async function download() {
    setStatus('busy');
    try {
      await exportFile(reportCsv(report));
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }
  return (
    <>
      <Pressable accessibilityRole="button" disabled={status === 'busy'} onPress={download}
        style={[styles.button, { borderColor: colors.primary }]}>
        <Feather name="download" size={16} color={colors.primary} />
        <Text style={{ color: colors.ink }}>{t(status === 'busy' ? 'Exporting…' : 'Export CSV')}</Text>
      </Pressable>
      {status === 'error' && <Text accessibilityRole="alert" style={{ color: colors.ink }}>{t('Could not export report. Please try again.')}</Text>}
    </>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 46, borderRadius: 14, flexDirection: 'row', borderWidth: 1, gap: 8,
    alignItems: 'center', justifyContent: 'center' },
});
