import { pageContent, settingsRow, spacing } from '../theme/spacing';
import { Feather } from '@react-native-vector-icons/feather';
import { router } from 'expo-router';
import { useContext, useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { UserGuide } from '../guide/UserGuide';
import { LockSettings } from '../security/AppLock';
import { BackupExport } from '../backup/BackupExport';
import { FinanceScreen } from '../dashboard/FinanceScreen';
import { LedgerState } from '../dashboard/LedgerState';
import { useLedger } from '../dashboard/LedgerProvider';
import { useLanguage } from '../i18n/LanguageProvider';
import { languages, locales } from '../i18n/messages';
import type { Language } from '../i18n/messages';
import { PageHeader } from '../navigation/PageHeader';
import { BottomNavigationInset } from '../navigation/BottomNavigationInset';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { typography } from '../theme/typography';
import { surfaceRadius } from '../theme/palettes';
import { BottomSheet } from '../ui/BottomSheet';
import { WealthOrbitLoader } from '../ui/WealthOrbitLoader';
import { DataReset } from './DataReset';
import { useProfile } from './ProfileProvider';

const sheetTitles = { name: 'Edit display name', language: 'Change language' } as const;
type ProfileSheet = keyof typeof sheetTitles;

export function ProfileScreen() {
  const styles = useStyles();
  const navigationInset = useContext(BottomNavigationInset);
  const { language, ready, changeLanguage, t } = useLanguage();
  const { mode, colors, updating, failed: themeFailed, toggleTheme } = useAppTheme();
  const { ledger, loadError, retry: retryLedger, showAccountBalances, savingAccountVisibility, accountVisibilitySaveFailed, saveAccountVisibility } = useLedger();
  const { name, images: { photo, cover }, busyImage, imageError, loadFailed, retry, saveName, chooseImage, removeImage, clearProfile } = useProfile();
  const [draft, setDraft] = useState('');
  const [sheet, setSheet] = useState<ProfileSheet | null>(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [showBalanceEditor, setShowBalanceEditor] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const writing = useRef(false);
  const profileLoading = name === null && !loadFailed;
  const languageName = languages.find(({ code }) => code === language)?.name;

  function openSheet(next: ProfileSheet) {
    setSaveFailed(false);
    if (next === 'name') setDraft(name ?? '');
    setSheet(next);
  }

  async function save(update: () => Promise<void>) {
    if (writing.current) return;
    writing.current = true;
    setSaving(true);
    setSaveFailed(false);
    try {
      await update();
      setSheet(null);
    } catch {
      setSaveFailed(true);
    } finally {
      writing.current = false;
      setSaving(false);
    }
  }

  function selectLanguage(next: Language) {
    return save(() => changeLanguage(next));
  }

  return (
    <SafeAreaView edges={['left', 'right']} style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.content, { paddingBottom: 36 + navigationInset }]}>
        <PageHeader title={t('Profile')} />
        <View style={styles.panel}>
          <View style={styles.profileRow}>
            <View style={styles.avatar}>
              {photo ? <Image source={{ uri: photo }} style={styles.avatarImage} accessible={false} />
                : <Feather name="user" size={25} color={colors.ink} accessible={false} />}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={profileLoading ? t('Loading GrowFi…') : name ? `${t('Edit display name')}, ${name}` : t('Edit display name')}
              accessibilityState={{ busy: profileLoading }}
              disabled={name === null}
              onPress={() => openSheet('name')}
              style={({ pressed }) => [styles.nameButton, pressed && styles.pressed]}
            >
              {profileLoading ? (
                <>
                  <WealthOrbitLoader size={22} accessible={false} />
                  <Text style={styles.profileName} numberOfLines={2}>{t('Loading GrowFi…')}</Text>
                </>
              ) : (
                <>
                  <Text style={styles.profileName} numberOfLines={2}>{name || t('Add a name')}</Text>
                  <Feather name="edit-2" size={14} color={colors.muted} accessible={false} />
                </>
              )}
            </Pressable>
            <View style={styles.photoActions}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t(busyImage === 'photo' ? 'Saving…' : photo ? 'Change profile photo' : 'Add profile photo')}
                accessibilityState={{ busy: busyImage === 'photo' }}
                disabled={name === null || busyImage !== null}
                onPress={() => chooseImage('photo')}
                style={({ pressed }) => [styles.photoButton, pressed && styles.pressed]}
              >
                {busyImage === 'photo'
                  ? <WealthOrbitLoader size={24} accessible={false} />
                  : <Feather name="image" size={19} color={colors.muted} accessible={false} />}
              </Pressable>
              {photo && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={t('Remove profile photo')}
                  disabled={busyImage !== null}
                  onPress={() => removeImage('photo')}
                  style={({ pressed }) => [styles.photoButton, styles.removePhotoButton, pressed && styles.pressed]}
                >
                  <Feather name="trash-2" size={16} color={colors.error} accessible={false} />
                </Pressable>
              )}
            </View>
          </View>
          <View style={[styles.profileRow, styles.divider]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t(busyImage === 'cover' ? 'Saving…' : cover ? 'Change cover photo' : 'Add cover photo')}
              accessibilityState={{ busy: busyImage === 'cover' }}
              disabled={name === null || busyImage !== null}
              onPress={() => chooseImage('cover')}
              style={({ pressed }) => [styles.coverButton, pressed && styles.pressed]}
            >
              <View style={styles.coverThumbnail}>
                {busyImage === 'cover' ? <WealthOrbitLoader size={24} accessible={false} />
                  : cover ? <Image source={{ uri: cover }} style={styles.avatarImage} accessible={false} />
                    : <Feather name="image" size={19} color={colors.muted} accessible={false} />}
              </View>
              <View style={styles.rowText}>
                <Text style={styles.label}>{t('Dashboard cover')}</Text>
                <Text style={styles.value}>{t(busyImage === 'cover' ? 'Saving…' : cover ? 'Change cover photo' : 'Add cover photo')}</Text>
              </View>
            </Pressable>
            {cover && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('Remove cover photo')}
                disabled={busyImage !== null}
                onPress={() => removeImage('cover')}
                style={({ pressed }) => [styles.photoButton, styles.removePhotoButton, pressed && styles.pressed]}
              >
                <Feather name="trash-2" size={16} color={colors.error} accessible={false} />
              </Pressable>
            )}
          </View>
        </View>
        {imageError === 'photo' && <Text accessibilityRole="alert" style={styles.error}>{t('Could not update your profile photo. Please try again.')}</Text>}
        {imageError === 'cover' && <Text accessibilityRole="alert" style={styles.error}>{t('Could not update your cover photo. Please try again.')}</Text>}
        {loadFailed && (
          <View style={styles.errorRow}>
            <Text accessibilityRole="alert" style={styles.error}>{t('Could not load your profile.')}</Text>
            <Pressable accessibilityRole="button" onPress={retry}>
              <Text style={styles.link}>{t('Try again')}</Text>
            </Pressable>
          </View>
        )}

        {!ledger && <LedgerState failed={loadError} retry={retryLedger} />}
        <Text accessibilityRole="header" style={styles.sectionTitle}>{t('Settings')}</Text>
        <View style={styles.panel}>
          <View style={styles.settingRow}>
            <Feather name="moon" size={19} color={colors.icons.report} accessible={false} />
            <Text style={[styles.label, styles.rowText]}>{t('Dark theme')}</Text>
            <Switch
              accessibilityLabel={t('Dark theme')}
              value={mode === 'dark'}
              disabled={updating}
              onValueChange={toggleTheme}
              trackColor={{ false: colors.border, true: colors.accent }}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${t('Change language')}, ${languageName}`}
            disabled={!ready}
            onPress={() => openSheet('language')}
            style={({ pressed }) => [styles.settingRow, styles.divider, pressed && styles.pressed]}
          >
            <Feather name="globe" size={19} color={colors.icons.information} accessible={false} />
            <Text style={[styles.label, styles.rowText]}>{t('Language')}</Text>
            <Text style={styles.value}>{languageName}</Text>
            <Feather name="chevron-right" size={17} color={colors.muted} accessible={false} />
          </Pressable>
          <View style={[styles.settingRow, styles.divider]}>
            <Feather name="eye" size={19} color={colors.ink} accessible={false} />
            <Text style={[styles.label, styles.rowText]}>{t('Show account balances')}</Text>
            <Switch
              accessibilityLabel={t('Show account balances')}
              value={showAccountBalances === true}
              disabled={showAccountBalances === null || savingAccountVisibility}
              onValueChange={saveAccountVisibility}
              trackColor={{ false: colors.border, true: colors.accent }}
            />
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Set account balance')}
            disabled={!ledger}
            onPress={() => setShowBalanceEditor(true)}
            style={({ pressed }) => [styles.settingRow, styles.divider, pressed && styles.pressed]}
          >
            <Feather name="credit-card" size={19} color={colors.stable} accessible={false} />
            <Text style={[styles.label, styles.rowText]}>{t('Set account balance')}</Text>
            <Feather name="chevron-right" size={17} color={colors.muted} accessible={false} />
          </Pressable>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t('Setup')}
            onPress={() => router.navigate('/setup')}
            style={({ pressed }) => [styles.settingRow, styles.divider, pressed && styles.pressed]}
          >
            <Feather name="sliders" size={19} color={colors.icons.information} accessible={false} />
            <Text style={[styles.label, styles.rowText]}>{t('Setup')}</Text>
            <Feather name="chevron-right" size={17} color={colors.muted} accessible={false} />
          </Pressable>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('Getting started')}
            onPress={() => setGuideOpen(true)}
            style={({ pressed }) => [styles.settingRow, styles.divider, pressed && styles.pressed]}
          >
            <Feather name="book-open" size={19} color={colors.icons.information} accessible={false} />
            <Text style={[styles.label, styles.rowText]}>{t('Getting started')}</Text>
            <Feather name="chevron-right" size={17} color={colors.muted} accessible={false} />
          </Pressable>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t('Privacy Policy')}
            onPress={() => router.navigate('/privacy')}
            style={({ pressed }) => [styles.settingRow, styles.divider, pressed && styles.pressed]}
          >
            <Feather name="shield" size={19} color={colors.icons.information} accessible={false} />
            <Text style={[styles.label, styles.rowText]}>{t('Privacy Policy')}</Text>
            <Feather name="chevron-right" size={17} color={colors.muted} accessible={false} />
          </Pressable>
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={t('About')}
            onPress={() => router.navigate('/about')}
            style={({ pressed }) => [styles.settingRow, styles.divider, pressed && styles.pressed]}
          >
            <Feather name="info" size={19} color={colors.icons.information} accessible={false} />
            <Text style={[styles.label, styles.rowText]}>{t('About')}</Text>
            <Feather name="chevron-right" size={17} color={colors.muted} accessible={false} />
          </Pressable>
        </View>
        {themeFailed && <Text accessibilityRole="alert" style={styles.error}>{t('Could not save your theme. Please try again.')}</Text>}
        {accountVisibilitySaveFailed && <Text accessibilityRole="alert" style={styles.error}>{t('Could not save balance visibility. Please try again.')}</Text>}
        <LockSettings />
        <BackupExport canExport={!!ledger && name !== null}
          ready={(!!ledger || loadError) && ready && !updating && !saving && !savingAccountVisibility && !profileLoading && busyImage === null} />
        <DataReset canResetAll={(name !== null || loadFailed) && busyImage === null} onResetAll={clearProfile} />
      </ScrollView>

      <BottomSheet
        visible={sheet !== null}
        title={sheet ? t(sheetTitles[sheet]) : ''}
        busy={saving}
        onClose={() => { if (!writing.current) setSheet(null); }}
      >
        {sheet === 'name' && (
          <>
            <TextInput
              accessibilityLabel={t('Display name')}
              placeholder={t('Add a name')}
              placeholderTextColor={colors.muted}
              keyboardAppearance={mode}
              autoCapitalize="words"
              value={draft}
              maxLength={80}
              editable={!saving}
              onChangeText={setDraft}
              style={styles.input}
            />
            <Pressable accessibilityRole="button" disabled={saving} onPress={() => save(() => saveName(draft.trim()))} style={styles.saveButton}>
              <Text style={styles.saveLabel}>{t(saving ? 'Saving…' : 'Save')}</Text>
            </Pressable>
          </>
        )}
        {sheet === 'language' && (
          <View style={styles.languageChoices}>
            {languages.map(({ code, name: option }) => (
              <Pressable
                key={code}
                accessibilityRole="button"
                accessibilityLabel={option}
                accessibilityLanguage={locales[code]}
                accessibilityState={{ selected: code === language }}
                disabled={saving}
                onPress={() => selectLanguage(code)}
                style={({ pressed }) => [styles.panel, styles.settingRow, pressed && styles.pressed]}
              >
                <Text style={[styles.label, styles.rowText]}>{option}</Text>
                {code === language && <Feather name="check" size={18} color={colors.primary} accessible={false} />}
              </Pressable>
            ))}
          </View>
        )}
        {saveFailed && <Text accessibilityRole="alert" style={styles.error}>{t(sheet === 'name' ? 'Could not save your profile. Please try again.' : 'Could not save your language. Please try again.')}</Text>}
      </BottomSheet>
      {guideOpen && <UserGuide onClose={() => setGuideOpen(false)} />}
      {showBalanceEditor && <FinanceScreen page="set-balance" onCloseAction={() => setShowBalanceEditor(false)} />}
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { ...pageContent, gap: spacing.group },
  sectionTitle: { ...typography.sectionTitle, color: colors.ink, marginTop: 6 },
  panel: { backgroundColor: colors.surface, borderBottomColor: colors.cardDivider, borderBottomWidth: 1, borderRadius: surfaceRadius },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 },
  avatar: { width: 58, height: 58, borderRadius: 29, overflow: 'hidden', backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  avatarImage: { width: '100%', height: '100%' },
  nameButton: { flex: 1, minWidth: 0, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 7 },
  profileName: { ...typography.cardTitle, color: colors.ink, flexShrink: 1 },
  photoActions: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  coverButton: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12 },
  coverThumbnail: { width: 58, height: 36, borderRadius: surfaceRadius, backgroundColor: colors.control, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  photoButton: { width: 44, height: 44, borderRadius: surfaceRadius, backgroundColor: colors.control, alignItems: 'center', justifyContent: 'center' },
  removePhotoButton: { backgroundColor: 'transparent' },
  rowText: { flex: 1, minWidth: 0 },
  label: { color: colors.ink, ...typography.label },
  value: { color: colors.muted, ...typography.supporting, flexShrink: 1 },
  settingRow: { ...settingsRow },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.cardDivider },
  pressed: { opacity: 0.65 },
  input: { minHeight: 50, paddingHorizontal: 14, borderRadius: surfaceRadius, borderColor: colors.border, borderWidth: 1, backgroundColor: colors.surface, color: colors.ink, fontSize: 16 },
  saveButton: { minHeight: 48, borderRadius: surfaceRadius, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  saveLabel: { color: colors.onPrimary, ...typography.button },
  languageChoices: { gap: 8 },
  errorRow: { gap: 8, alignItems: 'flex-start' },
  error: { marginTop: 6, color: colors.error },
  link: { color: colors.accent, ...typography.cardTitle },
}));
