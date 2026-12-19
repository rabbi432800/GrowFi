import { Feather } from '@react-native-vector-icons/feather';
import Constants from 'expo-constants';
import { Image, StyleSheet, Text, View } from 'react-native';

import { useLanguage } from '../i18n/LanguageProvider';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { typography } from '../theme/typography';

const growFiIcon = require('../../../assets/growfi-icon-pink.png');
const version = Constants.expoConfig?.version;
const highlights = [
  { icon: 'pie-chart', title: 'Daily spending', detail: 'Record income and expenses, then see how much of your monthly budget is left.' },
  { icon: 'target', title: 'Dream Goals', detail: 'Link a fixed deposit or a DPS to a goal and track your progress as a percentage.' },
  { icon: 'database', title: 'Data backup', detail: 'Your records stay on this device. Before changing phones, export a backup from your profile and keep it somewhere private.' },
] as const;

export function AboutGrowFi() {
  const { t } = useLanguage();
  const { colors } = useAppTheme();
  const styles = useStyles();

  return (
    <View style={styles.card}>
      <View style={styles.identity}>
        <Image source={growFiIcon} resizeMode="contain" style={styles.icon} accessible={false} />
        <View style={styles.copy}>
          <Text accessibilityRole="header" style={styles.title}>{t('About GrowFi')}</Text>
          {version && <Text selectable style={styles.version}>{t('Version {version}', { version })}</Text>}
        </View>
      </View>
      <Text style={styles.intro}>{t('GrowFi brings your accounts, spending and savings together so you can plan for your next goal.')}</Text>
      {highlights.map(({ icon, title, detail }) => (
        <View key={title} style={styles.row}>
          <Feather name={icon} size={19} color={colors.primary} accessible={false} />
          <View style={styles.copy}>
            <Text accessibilityRole="header" style={styles.label}>{t(title)}</Text>
            <Text style={styles.body}>{t(detail)}</Text>
          </View>
        </View>
      ))}
    </View>
  );
}

const useStyles = createThemedStyles(c => StyleSheet.create({
  card: { backgroundColor: c.surface, borderRadius: 20, padding: 18, gap: 15 },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  icon: { width: 54, height: 54, borderRadius: 14 },
  copy: { flex: 1, gap: 4 },
  title: { ...typography.toolbarTitle, color: c.ink },
  version: { ...typography.caption, color: c.muted },
  intro: { ...typography.reading, color: c.ink },
  row: { flexDirection: 'row', gap: 12, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.cardDivider, paddingTop: 15 },
  label: { ...typography.cardTitle, color: c.ink },
  body: { ...typography.supporting, color: c.muted },
}));
