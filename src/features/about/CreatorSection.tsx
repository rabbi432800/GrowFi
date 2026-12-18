import { Feather } from '@react-native-vector-icons/feather';
import { openURL } from 'expo-linking';
import { useState } from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { creator } from '../brand';
import { useLanguage } from '../i18n/LanguageProvider';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { typography } from '../theme/typography';

const email = creator.links.email.trim();
const mailTo = email ? `mailto:${email}` : '';
const socialLinks = [
  { label: 'GitHub', icon: 'github', href: creator.links.github },
  { label: 'LinkedIn', icon: 'linkedin', href: creator.links.linkedIn },
  { label: 'Personal Portfolio', icon: 'globe', href: creator.links.portfolio },
  { label: 'Email', icon: 'mail', href: mailTo },
] as const;
const supportLinks = [
  { label: 'Contact Developer', icon: 'message-circle', href: creator.support.contact.trim() || mailTo },
  { label: 'Report a Bug', icon: 'flag', href: creator.support.bugReport.trim() || (mailTo && `${mailTo}?subject=GrowFi%20bug%20report`) },
  { label: 'Suggest a Feature', icon: 'zap', href: creator.support.featureRequest.trim() || (mailTo && `${mailTo}?subject=GrowFi%20feature%20suggestion`) },
] as const;
const publishedSocialLinks = socialLinks.filter(({ href }) => href.trim());
const publishedSupportLinks = supportLinks.filter(({ href }) => href);

const details = [
  { label: 'Nickname', value: creator.nickname },
  { label: 'Profession', value: creator.profession },
  { label: 'Education', value: creator.education, fullWidth: true },
  { label: 'University', value: creator.university },
  { label: 'Location', value: creator.location },
] as const;

export function CreatorSection() {
  const { t, translateLabel } = useLanguage();
  const { colors } = useAppTheme();
  const styles = useStyles();
  const [photoFailed, setPhotoFailed] = useState(false);
  const [linkFailed, setLinkFailed] = useState(false);

  async function followLink(href: string) {
    setLinkFailed(false);
    try {
      await openURL(href.trim());
    } catch {
      setLinkFailed(true);
    }
  }

  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>{t('Meet the Creator')}</Text>
      <View style={styles.hero}>
        <View style={styles.identity}>
          <View style={styles.avatar}>
            {creator.photo && !photoFailed
              ? <Image source={creator.photo} resizeMode="cover" style={styles.photo} onError={() => setPhotoFailed(true)} accessible={false} />
              : <Text style={styles.initials} accessible={false}>{creator.initials}</Text>}
          </View>
          <Text accessibilityRole="header" style={styles.name}>{creator.name}</Text>
          <Text style={styles.role}>{translateLabel(creator.role)}</Text>
        </View>
        <View style={styles.details}>
          {details.map((detail) => (
            <View key={detail.label} style={[styles.fact, 'fullWidth' in detail && styles.fullWidth]}>
              <Text style={styles.factLabel}>{t(detail.label)}</Text>
              <Text style={styles.factValue}>{translateLabel(detail.value)}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.panel}>
        <Text accessibilityRole="header" style={styles.heading}>{t('About the Creator')}</Text>
        <Text style={styles.body}>{translateLabel(creator.bio)}</Text>
        <View style={styles.group}>
          <Text accessibilityRole="header" style={styles.heading}>{t('Creator’s Vision')}</Text>
          <Text style={styles.body}>{translateLabel(creator.vision)}</Text>
        </View>
        {publishedSocialLinks.length > 0 && (
          <View style={styles.group}>
            <Text accessibilityRole="header" style={styles.heading}>{t('Social & Professional Links')}</Text>
            <View style={styles.links}>
              {publishedSocialLinks.map(({ label, icon, href }) => (
                <TouchableOpacity key={label} accessibilityRole="link" onPress={() => followLink(href)} style={styles.chip}>
                  <Feather name={icon} size={17} color={colors.primary} accessible={false} />
                  <Text style={styles.linkLabel}>{t(label)}</Text>
                  <Feather name="arrow-up-right" size={14} color={colors.ink} accessible={false} />
                </TouchableOpacity>
              ))}
            </View>
          </View>
        )}
        <View style={styles.group}>
          <Text accessibilityRole="header" style={styles.heading}>{t('Feedback & Support')}</Text>
          {publishedSupportLinks.length > 0 ? publishedSupportLinks.map(({ label, icon, href }) => (
            <TouchableOpacity key={label} accessibilityRole="link" onPress={() => followLink(href)} style={styles.supportLink}>
              <Feather name={icon} size={18} color={colors.primary} accessible={false} />
              <Text style={[styles.linkLabel, styles.supportLabel]}>{t(label)}</Text>
              <Feather name="arrow-up-right" size={16} color={colors.ink} accessible={false} />
            </TouchableOpacity>
          )) : <Text style={styles.body}>{t('Developer contact, bug reports, and feature suggestions will be available when support channels open.')}</Text>}
        </View>
        {linkFailed && <Text accessibilityRole="alert" style={styles.error}>{t('Could not open this link.')}</Text>}
      </View>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  section: { gap: 12 },
  heading: { ...typography.sectionTitle, color: colors.ink },
  hero: {
    backgroundColor: colors.primary, borderRadius: 22, padding: 20, gap: 18,
    boxShadow: `0px 5px 18px ${colors.navigationShadow}`,
  },
  identity: { alignItems: 'center', gap: 5 },
  avatar: {
    width: 82, height: 82, borderRadius: 41, borderWidth: 3, borderColor: colors.onPrimary,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden', marginBottom: 5,
  },
  photo: { width: '100%', height: '100%' },
  initials: { color: colors.onPrimary, fontSize: 24, fontWeight: '700' },
  name: { ...typography.screenTitle, color: colors.onPrimary, textAlign: 'center' },
  role: { ...typography.cardTitle, color: colors.onPrimary, textAlign: 'center' },
  details: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 12, paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.onPrimary,
  },
  fact: { flexBasis: 120, flexGrow: 1, gap: 2 },
  fullWidth: { flexBasis: '100%' },
  factLabel: { color: colors.onPrimary, fontSize: 13 },
  factValue: { color: colors.onPrimary, fontSize: 15, fontWeight: '700' },
  panel: {
    backgroundColor: colors.surface, borderRadius: 22, borderWidth: 1, borderColor: colors.cardDivider,
    boxShadow: `0px 4px 16px ${colors.navigationShadow}`, padding: 20, gap: 8,
  },
  group: { marginTop: 8, paddingTop: 14, borderTopWidth: 1, borderTopColor: colors.cardDivider, gap: 8 },
  body: { fontSize: 15, lineHeight: 22, color: colors.muted },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row', alignItems: 'center', maxWidth: '100%', gap: 8, minHeight: 44,
    paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1, borderRadius: 16, borderColor: colors.cardDivider,
  },
  linkLabel: { ...typography.cardTitle, color: colors.ink, flexShrink: 1 },
  supportLink: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  supportLabel: { flex: 1 },
  error: { fontSize: 14, color: colors.error },
}));
