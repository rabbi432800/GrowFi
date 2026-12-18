import { Feather } from '@react-native-vector-icons/feather';
import { router } from 'expo-router';
import { useContext } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { creator } from '../brand';
import { useLanguage } from '../i18n/LanguageProvider';
import { BottomNavigationInset } from '../navigation/BottomNavigationInset';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { typography } from '../theme/typography';
import { AboutGrowFi } from './AboutGrowFi';
import { CreatorSection } from './CreatorSection';

export function AboutScreen() {
  const { t } = useLanguage();
  const { colors } = useAppTheme();
  const styles = useStyles();
  const bottomInset = useContext(BottomNavigationInset);

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <View style={styles.toolbar}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel={t('Back to Settings')}
          onPress={() => router.dismissTo('/profile')}
          style={styles.back}
        >
          <Feather name="arrow-left" size={22} color={colors.ink} accessible={false} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={styles.title}>{t('About')}</Text>
      </View>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 28 + bottomInset }]}>
        <CreatorSection />
        <AboutGrowFi />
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
  toolbar: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 16, minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 8 },
  back: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  title: { ...typography.screenTitle, color: colors.ink, flex: 1 },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: 24, paddingTop: 14, paddingHorizontal: 20 },
  footer: { alignItems: 'center', borderTopWidth: 1, borderTopColor: colors.cardDivider, paddingTop: 22, gap: 5 },
  madeIn: { ...typography.cardTitle, color: colors.ink, textAlign: 'center' },
  credit: { fontSize: 13, color: colors.muted, textAlign: 'center' },
}));
