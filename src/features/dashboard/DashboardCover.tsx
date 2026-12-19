import { spacing } from '../theme/spacing';
import { Feather } from '@react-native-vector-icons/feather';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { Animated, Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { useLanguage } from '../i18n/LanguageProvider';
import { useProfile } from '../profile/ProfileProvider';
import { createThemedStyles, useAppTheme } from '../theme/AppThemeProvider';
import { coverAspectRatio, coverRevealDistance, dashboardCoverHeight } from './DashboardPull';
import { ProfileHeaderBalance } from './ProfileHeaderBalance';

const avatarSize = 54;
const balanceHeight = 28;
const identityGap = 2;
const nameHeight = avatarSize - balanceHeight - identityGap;
const cornerSize = 14;

export function DashboardCover({ date, balance, balanceVisible, onToggleBalance, pullDistance, width, extraHeight }: {
  date: Date;
  balance: number | null;
  balanceVisible: boolean;
  onToggleBalance: () => void;
  pullDistance: Animated.AnimatedInterpolation<number>;
  width: number;
  extraHeight: number;
}) {
  const router = useRouter();
  const styles = useStyles();
  const { colors } = useAppTheme();
  const { t, locale, dateLabel } = useLanguage();
  const { name, images: { photo, cover } } = useProfile();
  const fullHeight = dashboardCoverHeight + extraHeight;
  const imageWidth = Math.max(width, dashboardCoverHeight * coverAspectRatio);
  const imageHeight = imageWidth / coverAspectRatio;
  const { edge, windowOffset, backgroundOffset, imageOffset, imageScale } = useMemo(() => {
    const interpolate = (start: number, end: number) => pullDistance.interpolate({
      inputRange: [0, coverRevealDistance], outputRange: [start, end], extrapolate: 'clamp',
    });
    return {
      edge: interpolate(0, extraHeight),
      windowOffset: interpolate(-extraHeight, 0),
      backgroundOffset: interpolate(extraHeight, 0),
      imageOffset: interpolate((dashboardCoverHeight - imageHeight) / 2, (fullHeight - width / coverAspectRatio) / 2),
      imageScale: interpolate(1, width / imageWidth),
    };
  }, [pullDistance, extraHeight, fullHeight, imageHeight, imageWidth, width]);

  return (
    <View style={styles.cover}>
      <View style={[styles.backdrop, { height: fullHeight }]} pointerEvents="none">
        <Animated.View style={[styles.window, { transform: [{ translateY: windowOffset }] }]}>
          <Animated.View style={[styles.background, { transform: [{ translateY: backgroundOffset }] }]}>
            {cover ? (
              <>
                <Animated.Image source={{ uri: cover }} resizeMode="contain" accessible={false}
                  style={[styles.coverImage, { width: imageWidth, height: imageHeight,
                    transform: [{ translateY: imageOffset }, { scale: imageScale }] }]} />
                <View style={styles.shade} />
              </>
            ) : <View style={styles.arc} accessibilityElementsHidden />}
          </Animated.View>
        </Animated.View>
      </View>
      <Animated.View style={[styles.edge, { transform: [{ translateY: edge }] }]} pointerEvents="none" accessible={false}>
        <Svg width={cornerSize} height={cornerSize} viewBox="0 0 14 14" style={styles.leftCorner}>
          <Path d="M0 0H14A14 14 0 0 0 0 14Z" fill={colors.hero} />
        </Svg>
        <Svg width={cornerSize} height={cornerSize} viewBox="0 0 14 14" style={styles.rightCorner}>
          <Path d="M0 0H14V14A14 14 0 0 0 0 0Z" fill={colors.hero} />
        </Svg>
      </Animated.View>

      <View style={styles.header}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={t('Profile & Settings')}
          onPress={() => router.navigate('/profile')}
          style={({ pressed }) => [styles.avatar, pressed && styles.pressed]}
        >
          {photo ? <Image source={{ uri: photo }} style={styles.avatarImage} resizeMode="cover" accessible={false} />
            : <Feather name="user" size={24} color={colors.heroText} accessible={false} />}
        </Pressable>
        <View style={styles.identity}>
          <Text accessibilityRole="header" style={styles.name} numberOfLines={1} maxFontSizeMultiplier={1.1}>
            {name || 'GrowFi'}
          </Text>
          {balance === null ? <View style={styles.balanceSpace} /> : (
            <ProfileHeaderBalance balance={balance} visible={balanceVisible} onToggle={onToggleBalance} height={balanceHeight} />
          )}
        </View>
        <Text style={styles.date}>{dateLabel.format(date)}</Text>
      </View>

      <Text style={styles.tagline} accessibilityLanguage={locale} maxFontSizeMultiplier={1.2} numberOfLines={2}>
        {t('My money, my dreams,\nmy story of growth')}
      </Text>
    </View>
  );
}

const useStyles = createThemedStyles((colors) => StyleSheet.create({
  cover: {
    height: dashboardCoverHeight,
    paddingHorizontal: spacing.page, paddingVertical: 19,
  },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  window: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
  background: { ...StyleSheet.absoluteFill, backgroundColor: colors.hero },
  coverImage: { alignSelf: 'center', transformOrigin: 'center top' },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: colors.coverScrim },
  arc: { position: 'absolute', right: -45, top: 28, width: 290, height: 290, borderRadius: 145, borderWidth: 28, borderColor: colors.heroLine, opacity: 0.34 },
  edge: { position: 'absolute', top: dashboardCoverHeight, left: 0, right: 0, height: cornerSize },
  leftCorner: { position: 'absolute', top: 0, left: 0 },
  rightCorner: { position: 'absolute', top: 0, right: 0 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: avatarSize, height: avatarSize, flexShrink: 0, borderRadius: avatarSize / 2, overflow: 'hidden', backgroundColor: colors.avatarSurface, alignItems: 'center', justifyContent: 'center' },
  avatarImage: { width: avatarSize, height: avatarSize },
  pressed: { opacity: 0.75 },
  identity: { flex: 1, minWidth: 0, gap: identityGap },
  name: { height: nameHeight, color: colors.heroText, fontSize: 17, lineHeight: 21, fontWeight: '600', includeFontPadding: false },
  balanceSpace: { height: balanceHeight },
  date: { maxWidth: '25%', alignSelf: 'flex-start', color: colors.heroText, fontSize: 12, fontWeight: '400', marginTop: 3 },
  tagline: { position: 'absolute', left: spacing.page, right: spacing.page, bottom: 19, color: colors.heroText, fontSize: 14, lineHeight: 19 },
}));
