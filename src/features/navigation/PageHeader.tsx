import { Feather } from '@react-native-vector-icons/feather';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useLanguage } from '../i18n/LanguageProvider';
import { useAppTheme } from '../theme/AppThemeProvider';
import { backInset } from '../theme/spacing';
import { typography } from '../theme/typography';

export function BackButton({ fallback = '/' }: { fallback?: '/' | '/profile' }) {
  const { t } = useLanguage();
  const { colors } = useAppTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} style={styles.button}
      onPress={() => {
        if (router.canGoBack()) router.back();
        else router.replace(fallback);
      }}>
      <Feather name="arrow-left" size={22} color={colors.ink} accessible={false} />
    </Pressable>
  );
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.row}>
      <BackButton />
      <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>{title}</Text>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap', marginLeft: -backInset },
  title: { ...typography.toolbarTitle, flexShrink: 1 },
});
