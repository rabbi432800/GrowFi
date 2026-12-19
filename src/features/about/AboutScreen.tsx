import { pageContent, pageToolbar, spacing } from '../theme/spacing';
import { useContext } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { creator } from '../brand';
import { useLanguage } from '../i18n/LanguageProvider';
import { BackButton } from '../navigation/PageHeader';
import { BottomNavigationInset } from '../navigation/BottomNavigationInset';
import { createThemedStyles } from '../theme/AppThemeProvider';
import { typography } from '../theme/typography';
import { AboutGrowFi } from './AboutGrowFi';
import { CreatorSection } from './CreatorSection';

export function AboutScreen() {
  const { t } = useLanguage();
  const styles = useStyles();
  const bottomInset = useContext(BottomNavigationInset);

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <View style={styles.toolbar}>
        <BackButton fallback="/profile" />
        <Text accessibilityRole="header" style={styles.title}>{t('About')}</Text>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 28 + bottomInset }]}>
        <AboutGrowFi />
        <CreatorSection />
        <View style={styles.footer}>
          <Text style={styles.madeIn}>{t('Made with ❤️ in Bangladesh')}</Text>
          <Text style={styles.credit}>{t('Designed & Developed by {name}', { name: creator.name })}</Text>
          <Text style={styles.credit}>{t('© 2026 GrowFi. All rights reserved.')}</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  toolbar: pageToolbar,
  title: { ...typography.toolbarTitle, color: colors.ink, flex: 1 },
  content: { ...pageContent, gap: spacing.section },
  footer: { alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.cardDivider, paddingTop: 22, gap: 5 },
  madeIn: { ...typography.cardTitle, color: colors.ink, textAlign: 'center' },
  credit: { ...typography.caption, color: colors.muted, textAlign: 'center' },
}));
