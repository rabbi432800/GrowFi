import { spacing } from '../theme/spacing';
import { Feather } from '@react-native-vector-icons/feather';
import { BlurView } from 'expo-blur';
import { useContext, useEffect } from 'react';
import type { ComponentRef, PropsWithChildren, RefObject } from 'react';
import {
  BackHandler, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Locked } from '../security/Locked';
import { useLanguage } from '../i18n/LanguageProvider';
import { Breadcrumb } from '../navigation/Breadcrumb';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { typography } from '../theme/typography';
import { surfaceRadius } from '../theme/palettes';

export function BottomSheet({ visible, title, breadcrumb, busy, onClose, contentKey, blurTarget, centered, compact, panelHeight, children }: PropsWithChildren<{
  visible: boolean;
  title: string;
  breadcrumb?: readonly string[];
  busy?: boolean;
  onClose: () => void;
  contentKey?: string;
  blurTarget?: RefObject<ComponentRef<typeof View> | null>;
  centered?: boolean;
  compact?: boolean;
  panelHeight?: number;
}>) {
  const locked = useContext(Locked);
  const styles = useStyles();
  const { t } = useLanguage();
  const { colors, mode } = useAppTheme();

  useEffect(() => {
    if (locked || !visible || !blurTarget) return;
    if (Platform.OS === 'web') {
      function dismissOnEscape(event: KeyboardEvent) {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        if (!busy) onClose();
      }

      document.addEventListener('keydown', dismissOnEscape);
      return () => document.removeEventListener('keydown', dismissOnEscape);
    }

    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!busy) onClose();
      return true;
    });
    return () => subscription.remove();
  }, [blurTarget, busy, locked, onClose, visible]);

  function dismiss() {
    if (!busy) onClose();
  }

  const content = (
    <View style={blurTarget ? styles.inlineOverlay : styles.overlay}>
      {blurTarget && (
        <BlurView
          blurTarget={blurTarget}
          blurMethod="dimezisBlurView"
          blurReductionFactor={2}
          intensity={16}
          tint={mode}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
      )}
      <KeyboardAvoidingView
        style={[styles.positioner, centered && styles.centeredPositioner]}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable
          style={[styles.backdrop, blurTarget && styles.blurBackdrop]}
          onPress={dismiss}
          disabled={busy}
          accessible={false}
          importantForAccessibility="no"
        />
        <SafeAreaView
          style={[styles.panel, centered && styles.centeredPanel, compact && styles.compactPanel, panelHeight !== undefined && { height: panelHeight }]}
          edges={centered ? [] : ['bottom', 'left', 'right']}
          accessibilityViewIsModal
        >
          {breadcrumb && <Breadcrumb labels={breadcrumb} />}
          <View style={[styles.header, compact && styles.compactHeader]}>
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('Close')}
              disabled={busy}
              onPress={dismiss}
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}
            >
              <Feather name="x" size={20} color={colors.ink} accessible={false} />
            </Pressable>
          </View>
          <ScrollView key={contentKey} style={styles.scroll} contentContainerStyle={[styles.content, compact && styles.compactContent, compact && !panelHeight && styles.compactStack]} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </View>
  );

  if (locked) return null;
  if (blurTarget) return visible ? content : null;

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={dismiss}
    >
      {content}
    </Modal>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  overlay: { flex: 1 },
  inlineOverlay: { ...StyleSheet.absoluteFill, zIndex: 10 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  blurBackdrop: { backgroundColor: colors.blurScrim },
  positioner: { flex: 1, justifyContent: 'flex-end' },
  centeredPositioner: { justifyContent: 'center' },
  panel: { width: '100%', maxWidth: 560, maxHeight: '92%', alignSelf: 'center', borderTopLeftRadius: surfaceRadius, borderTopRightRadius: surfaceRadius, backgroundColor: colors.background },
  centeredPanel: { width: '92%', maxWidth: 460, maxHeight: '88%', borderRadius: surfaceRadius, borderBottomWidth: 1, borderBottomColor: colors.cardDivider, boxShadow: `0px 12px 32px ${colors.sheetShadow}` },
  compactPanel: { borderRadius: 22, borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' },
  compactHeader: { borderBottomWidth: 0, paddingTop: 10, paddingBottom: 4, paddingRight: 12 },
  compactContent: { paddingTop: 8 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 14, paddingHorizontal: spacing.page, paddingTop: 16, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.cardDivider },
  title: { ...typography.toolbarTitle, color: colors.ink, flex: 1 },
  close: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.control },
  pressed: { opacity: 0.65 },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { padding: spacing.page, paddingBottom: 24 },
  compactStack: { gap: spacing.group },
}));
