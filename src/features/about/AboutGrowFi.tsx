import { Image, StyleSheet, Text, View } from 'react-native';

import { useLanguage } from '../i18n/LanguageProvider';
import { createThemedStyles } from '../theme/AppThemeProvider';
import { typography } from '../theme/typography';

const growFiIcon = require('../../../assets/growfi-icon-pink.png');

export function AboutGrowFi() {
  const { t } = useLanguage();
  const styles = useStyles();

  return (
    <View style={styles.card}>
      <Image source={growFiIcon} resizeMode="contain" style={styles.icon} accessible={false} />
      <Text accessibilityRole="header" style={styles.title}>{t('About GrowFi')}</Text>
      <Text style={styles.status}>{t('Coming Soon')}</Text>
      <Text style={styles.description}>
        {t('Something exciting is on the way. Discover more about GrowFi, its features, and our journey in an upcoming update.')}
      </Text>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  card: {
    backgroundColor: colors.surface, borderRadius: 22, borderWidth: 1, borderColor: colors.cardDivider,
    boxShadow: `0px 4px 16px ${colors.navigationShadow}`,
    paddingHorizontal: 22, paddingVertical: 26, alignItems: 'center', gap: 12,
  },
  icon: { width: 60, height: 60, borderRadius: 15, backgroundColor: colors.primary },
  title: { ...typography.sectionTitle, color: colors.ink, textAlign: 'center' },
  status: {
    alignSelf: 'center', maxWidth: '100%', borderRadius: 16, paddingVertical: 5, paddingHorizontal: 13,
    backgroundColor: colors.primary, color: colors.onPrimary, fontSize: 13, fontWeight: '700', textAlign: 'center',
  },
  description: { maxWidth: 360, fontSize: 15, lineHeight: 22, color: colors.muted, textAlign: 'center' },
}));
