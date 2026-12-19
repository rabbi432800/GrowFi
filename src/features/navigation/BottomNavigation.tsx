import { pageFrame } from '../theme/spacing';
import { Link, usePathname } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { LayoutChangeEvent } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useLedger } from '../dashboard/LedgerProvider';
import { useLanguage } from '../i18n/LanguageProvider';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { surfaceRadius } from '../theme/palettes';
import { GrowFiIcon } from '../ui/GrowFiIcon';

const items = [
  { href: '/', label: 'Home', icon: 'home' },
  { href: '/cash-bank', label: 'Accounts', icon: 'accounts' },
  { action: 'entry', label: 'Entry' },
  { href: '/activity', label: 'Activity', icon: 'activity' },
  { href: '/reports', label: 'Reports', icon: 'reports' },
] as const;

const surfaceTop = 20;
const waveHeight = 9;

export function BottomNavigation({ entryOpen, onLayout, onAddEntry }: {
  entryOpen: boolean;
  onLayout: (event: LayoutChangeEvent) => void;
  onAddEntry: () => void;
}) {
  const pathname = usePathname();
  const { ledger } = useLedger();
  const { t } = useLanguage();
  const { colors } = useAppTheme();
  const styles = useStyles();

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} onLayout={onLayout} pointerEvents="box-none" style={styles.bar}>
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.surface} />
      <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.waveLayer}>
        <View style={styles.wave} />
      </View>
      <View pointerEvents="box-none" style={styles.items}>
        {items.map((item) => {
          if ('action' in item) {
            return (
              <Pressable
                key={item.action}
                accessibilityRole="button"
                accessibilityLabel={t('Add entry')}
                accessibilityState={{ expanded: entryOpen }}
                disabled={!ledger}
                onPress={onAddEntry}
                style={({ pressed }) => [styles.item, styles.entryItem, (pressed || !ledger) && styles.pressed]}
              >
                {({ pressed }) => (
                  <>
                    <View style={styles.entryIcon}>
                      <GrowFiIcon name="entry" size={29} color={entryOpen || pressed ? colors.primary : colors.ink} />
                    </View>
                    <Text style={[styles.label, styles.selectedLabel]}>{t(item.label)}</Text>
                  </>
                )}
              </Pressable>
            );
          }

          const { href, label, icon } = item;
          const selected = pathname === href;
          return (
            <Link key={href} href={href} push={href !== '/' && !selected} dismissTo={href === '/'} asChild>
              <Pressable accessibilityLabel={t(label)} accessibilityState={{ selected }} style={styles.item}>
                <View style={styles.icon}>
                  <GrowFiIcon name={icon} size={23} color={selected ? colors.primary : colors.ink} />
                </View>
                <Text style={[styles.label, selected && styles.selectedLabel]}>{t(label)}</Text>
              </Pressable>
            </Link>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  bar: {
    position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 1,
  },
  surface: {
    position: 'absolute', top: surfaceTop, left: 0, right: 0, bottom: 0,
    backgroundColor: colors.surface,
    boxShadow: `0px -3px 14px ${colors.navigationShadow}`,
  },
  waveLayer: { position: 'absolute', top: surfaceTop - waveHeight, left: 0, right: 0, height: waveHeight, alignItems: 'center', overflow: 'hidden' },
  wave: {
    width: 166,
    height: 55,
    borderTopLeftRadius: '50%',
    borderTopRightRadius: '50%',
    backgroundColor: colors.surface,
    overflow: 'hidden',
    boxShadow: `0px -6px 14px ${colors.navigationShadow}`,
  },
  items: { ...pageFrame, flexDirection: 'row', alignItems: 'flex-end', paddingTop: 4, paddingBottom: 6, paddingHorizontal: 8 },
  item: { flex: 1, minWidth: 0, minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: 2, paddingHorizontal: 2 },
  icon: { minWidth: 45, height: 27, alignItems: 'center', justifyContent: 'center', borderRadius: surfaceRadius },
  label: { color: colors.muted, fontSize: 11, fontWeight: '400', textAlign: 'center' },
  selectedLabel: { fontWeight: '600' },
  entryItem: { gap: 3, paddingBottom: 3 },
  entryIcon: { width: 50, height: 50, alignItems: 'center', justifyContent: 'center' },
  pressed: { opacity: 0.7 },
}));
