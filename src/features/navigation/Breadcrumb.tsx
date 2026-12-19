import { typography } from '../theme/typography';
import { pageFrame, spacing } from '../theme/spacing';
import { useGlobalSearchParams, usePathname } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLanguage } from '../i18n/LanguageProvider';
import { useAppTheme } from '../theme/AppThemeProvider';

const paths: Record<string, string[]> = {
  '/dream-goals': ['Dashboard', 'Dream Goals'],
  '/dream-goal': ['Dream Goals', 'Dream Goal'],
  '/investments': ['Dashboard', 'Savings & Investments'],
  '/investment': ['Savings & Investments', 'Investment'],
  '/investment-reports': ['Reports', 'Savings & Investments'],
  '/cash-bank': ['Dashboard', 'Accounts'],
  '/activity': ['Dashboard', 'Activity'],
  '/reports': ['Dashboard', 'Reports'],
  '/profile': ['Profile', 'Settings'],
  '/setup': ['Settings', 'Setup'],
  '/privacy': ['Settings', 'Privacy Policy'],
  '/about': ['Settings', 'About'],
  '/budget': ['Dashboard', 'Budget'],
  '/expense-category': ['Dashboard', 'Category'],
  '/loans': ['Dashboard', 'Borrow & Lend'],
  '/protected-money': ['Dashboard', 'Protected Money'],
  '/bloom': ['Dashboard', 'Bloom'],
  '/pulse': ['Dashboard', 'Pulse'],
  '/safe-spend': ['Dashboard', 'SafeSpend'],
};

export function Breadcrumb({ labels }: { labels: readonly string[] }) {
  const { translateLabel } = useLanguage();
  const { colors } = useAppTheme();
  return (
    <Text style={[styles.text, { color: colors.muted }]}>
      {labels.map((label, index) => (
        <Text key={label} style={index === labels.length - 1 && { color: colors.ink, fontWeight: '600' }}>
          {index > 0 ? '  ›  ' : ''}{translateLabel(label)}
        </Text>
      ))}
    </Text>
  );
}

export function PageBreadcrumb() {
  const path = paths[usePathname()];
  const { from } = useGlobalSearchParams<{ from?: string }>();
  if (!path) return null;
  const labels = from === 'all-reports' ? ['Reports', 'All reports', path[path.length - 1]] : path;
  return (
    <SafeAreaView edges={['left', 'right']} style={pageFrame}>
      <Breadcrumb labels={labels} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  text: { paddingHorizontal: spacing.page, paddingTop: 8, paddingBottom: 2, ...typography.compact },
});
