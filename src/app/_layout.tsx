import { FirstVisitGuide } from '../features/guide/UserGuide';
import { AppLock } from '../features/security/AppLock';
import { RestoreContext } from '../features/backup/RestoreContext';
import { DreamAchievements } from '../features/dreams/Achievements';
import { BlurTargetView } from 'expo-blur';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { FinanceScreen } from '../features/dashboard/FinanceScreen';
import { OpenProtectedChart } from '../features/dashboard/ProtectedChart';
import { ProtectedChartPopup } from '../features/dashboard/ProtectedChartPopup';
import type { Period } from '../features/dashboard/reportData';
import { LedgerProvider } from '../features/dashboard/LedgerProvider';
import { LanguageProvider, useLanguage } from '../features/i18n/LanguageProvider';
import { PageBreadcrumb } from '../features/navigation/Breadcrumb';
import { BottomNavigation } from '../features/navigation/BottomNavigation';
import { BottomNavigationInset } from '../features/navigation/BottomNavigationInset';
import { ProfileProvider } from '../features/profile/ProfileProvider';
import { useReducedMotion } from '../features/signature/SignatureMotion';
import { AppThemeProvider, useAppTheme } from '../features/theme/AppThemeProvider';
import { palettes, splashColors } from '../features/theme/palettes';
import type { Palette } from '../features/theme/palettes';
import { WealthOrbitLoader } from '../features/ui/WealthOrbitLoader';

function navigationTheme(base: typeof DefaultTheme, colors: Palette) {
  return { ...base, colors: {
    ...base.colors, background: colors.background, card: colors.surface, text: colors.ink,
    border: colors.border, primary: colors.primary, notification: colors.primary,
  } };
}

const navigationThemes = {
  light: navigationTheme(DefaultTheme, palettes.light),
  dark: navigationTheme(DarkTheme, palettes.dark),
};

const logoZoomStops = [0, 0.25, 0.5, 0.75, 1];

export default function RootLayout() {
  const [revision, setRevision] = useState(0);
  return (
    <RestoreContext.Provider value={() => setRevision(value => value + 1)}>
      <LanguageProvider key={revision}>
        <AppThemeProvider>
          <AppLock>
            <ProfileProvider>
              <AppLayout />
            </ProfileProvider>
          </AppLock>
        </AppThemeProvider>
      </LanguageProvider>
    </RestoreContext.Provider>
  );
}

function AppLayout() {
  const { t, locale } = useLanguage();
  const { mode, colors } = useAppTheme();
  const { top } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const [showIntro, setShowIntro] = useState(true);
  const [entryOpen, setEntryOpen] = useState(false);
  const [chartPeriod, setChartPeriod] = useState<Period | null>(null);
  const overlayOpen = showIntro || entryOpen || chartPeriod !== null;
  const [navigationHeight, setNavigationHeight] = useState(0);
  const screenBackdrop = useRef<ComponentRef<typeof View>>(null);
  const [logoState, setLogoState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!showIntro) return;

    // Startup must unblock even when the native animation never reports completion.
    const deadline = setTimeout(() => setShowIntro(false), 3_500);
    return () => clearTimeout(deadline);
  }, [showIntro]);

  useEffect(() => {
    if (logoState !== 'loading') return;

    const timeout = setTimeout(() => setLogoState((state) => state === 'loading' ? 'failed' : state), 2_000);
    return () => clearTimeout(timeout);
  }, [logoState]);

  useEffect(() => {
    if (!showIntro || logoState === 'loading') return;

    let active = true;
    let intro: Animated.CompositeAnimation | undefined;

    async function playIntro() {
      const reduceMotion = await AccessibilityInfo.isReduceMotionEnabled().catch(() => true);
      if (!active) return;

      const pause = Animated.delay(420);
      intro = reduceMotion ? pause : Animated.sequence([
        pause,
        Animated.timing(progress, {
          toValue: 1,
          duration: logoState === 'ready' ? 1_050 : 620,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: Platform.OS !== 'web',
          isInteraction: false,
        }),
      ]);
      intro.start(() => {
        if (active) setShowIntro(false);
      });
    }

    void playIntro();
    return () => {
      active = false;
      intro?.stop();
    };
  }, [logoState, progress, showIntro]);

  const logoSize = Math.min(88, width * 0.27, height * 0.23);
  const fullScreenScale = logoSize > 0 ? Math.max(1, Math.hypot(width, height) * 1.3 / logoSize) : 1;
  const logoScale = progress.interpolate({
    inputRange: logoZoomStops,
    outputRange: logoZoomStops.map((stop) => fullScreenScale ** stop),
  });
  const opacity = progress.interpolate({ inputRange: [0, 0.55, 1], outputRange: [1, 1, 0] });
  const captionOpacity = progress.interpolate({ inputRange: [0, 0.12, 0.4, 1], outputRange: [1, 1, 0, 0] });
  const detailTransition = { animation: reduceMotion === false ? 'fade_from_bottom' : 'none', animationDuration: 275 } as const;

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar style={showIntro || mode === 'dark' ? 'light' : 'dark'} />
      <LedgerProvider>
        <BlurTargetView ref={screenBackdrop}
          style={styles.root}
          accessibilityElementsHidden={overlayOpen}
          importantForAccessibility={overlayOpen ? 'no-hide-descendants' : 'auto'}
          pointerEvents={overlayOpen ? 'none' : 'auto'}
        >
          <OpenProtectedChart.Provider value={setChartPeriod}>
            <View style={{ height: top }} />
            <PageBreadcrumb />
            <BottomNavigationInset.Provider value={navigationHeight}>
              <ThemeProvider value={navigationThemes[mode]}>
                <Stack screenOptions={{ headerShown: false, animation: 'none' }}>
                  <Stack.Screen name="safe-spend" options={detailTransition} />
                  <Stack.Screen name="pulse" options={detailTransition} />
                  <Stack.Screen name="bloom" options={detailTransition} />
                  <Stack.Screen name="expense-category" options={detailTransition} />
                  <Stack.Screen name="budget" options={detailTransition} />
                  <Stack.Screen name="dream-goals" options={detailTransition} />
                  <Stack.Screen name="dream-goal" options={detailTransition} />
                  <Stack.Screen name="investments" options={detailTransition} />
                  <Stack.Screen name="investment" options={detailTransition} />
                  <Stack.Screen name="investment-reports" options={detailTransition} />
                  <Stack.Screen name="setup" options={detailTransition} />
                  <Stack.Screen name="privacy" options={detailTransition} />
                  <Stack.Screen name="about" options={detailTransition} />
                </Stack>
              </ThemeProvider>
            </BottomNavigationInset.Provider>
          </OpenProtectedChart.Provider>
          <BottomNavigation
            entryOpen={entryOpen}
            onLayout={({ nativeEvent }) => setNavigationHeight(nativeEvent.layout.height)}
            onAddEntry={() => setEntryOpen(true)}
          />
        </BlurTargetView>
        {chartPeriod && <ProtectedChartPopup initial={chartPeriod} target={screenBackdrop} onClose={() => setChartPeriod(null)} />}
        {entryOpen && <FinanceScreen page="entry" blurTarget={screenBackdrop} onCloseAction={() => setEntryOpen(false)} />}
        <DreamAchievements />
        <FirstVisitGuide afterIntro={!showIntro} />
      </LedgerProvider>
      {showIntro && (
        <Animated.View style={[styles.intro, { opacity }]}>
          {logoState !== 'failed' && (
            <Animated.Image
              source={require('../../assets/growfi-splash-pink.png')}
              style={{ width: logoSize, height: logoSize, transform: [{ scale: logoScale }] }}
              resizeMode="contain"
              fadeDuration={0}
              onLoad={() => setLogoState((state) => state === 'loading' ? 'ready' : state)}
              onError={() => setLogoState((state) => state === 'loading' ? 'failed' : state)}
              accessible={false}
            />
          )}
          <Animated.View style={[styles.introCaption, logoState !== 'failed' && { top: '50%', marginTop: logoSize / 2 + 8 }, { opacity: captionOpacity }]}>
            <Text style={styles.wordmark} accessibilityRole="header">
              Grow<Text style={styles.accent}>Fi</Text>
            </Text>
            <Text style={styles.tagline} accessibilityLanguage={locale}>{t('My money, my dreams,\nmy story of growth')}</Text>
            <View style={styles.introLoader}>
              <WealthOrbitLoader size={64} theme="dark" />
            </View>
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  intro: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    overflow: 'hidden',
    backgroundColor: splashColors.background,
  },
  introCaption: { position: 'absolute', left: 24, right: 24, alignItems: 'center' },
  wordmark: {
    color: splashColors.text,
    fontSize: 44,
    fontWeight: '700',
    letterSpacing: -1.4,
  },
  accent: { color: splashColors.accent },
  tagline: { color: splashColors.text, fontSize: 15, textAlign: 'center', marginTop: 8 },
  introLoader: { marginTop: 20 },
});
