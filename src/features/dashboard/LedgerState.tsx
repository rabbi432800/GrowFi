import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useLanguage } from '../i18n/LanguageProvider';
import { createThemedStyles } from '../theme/AppThemeProvider';
import { pageFrame, spacing } from '../theme/spacing';
import { typography } from '../theme/typography';
import { WealthOrbitLoader } from '../ui/WealthOrbitLoader';

export function LedgerState({ failed, retry }: { failed: boolean; retry: () => void }) {
  const { t } = useLanguage();
  const styles = useStyles();
  if (!failed) return <WealthOrbitLoader text={t('Loading GrowFi…')} />;

  return (
    <View style={styles.container}>
      <Text accessibilityRole="alert" style={styles.message}>{t('Could not load your records.')}</Text>
      <Pressable accessibilityRole="button" onPress={retry} style={styles.button}>
        <Text style={styles.label}>{t('Try again')}</Text>
      </Pressable>
    </View>
  );
}

const useStyles = createThemedStyles(colors => StyleSheet.create({
  container: { ...pageFrame, gap: spacing.group, paddingVertical: spacing.group },
  message: { ...typography.body, color: colors.error, textAlign: 'center' },
  button: { backgroundColor: colors.primary, minHeight: 48, justifyContent: 'center',
    padding: spacing.row, borderRadius: 12 },
  label: { ...typography.button, color: colors.onPrimary },
}));
