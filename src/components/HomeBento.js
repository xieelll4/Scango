import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowRight, ArrowUpRight, Camera, Image as ImageIcon, ScanLine } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { useT } from '../i18n';
import { Skeleton } from './Skeleton';

const TILE_HEIGHT = 224;

/**
 * Home's main actions as a bento grid: a large Scan tile, plus To review and
 * Upload tiles. Each tile is one tap target.
 *
 * @param {{
 *   pending: number;
 *   loading: boolean;
 *   onCamera: () => void;
 *   onGallery: () => void;
 *   onReview: () => void;
 * }} props
 */
export default function HomeBento({ pending, loading, onCamera, onGallery, onReview }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const { tiles } = theme.colors;

  return (
    <View style={styles.grid}>
      <Pressable
        style={({ pressed, hovered }) => [styles.tile, styles.scanTile, (pressed || hovered) && styles.pressed]}
        onPress={onCamera}
        accessibilityRole="button"
        accessibilityLabel={t('home.scanTitle')}
        accessibilityHint="Opens the camera to scan a prescription"
      >
        <View style={styles.glow} pointerEvents="none" />
        <View style={styles.scanIcon}>
          <ScanLine size={26} color={tiles.green.fg} strokeWidth={2.2} />
        </View>
        <View style={styles.scanBottom}>
          <Text style={styles.scanTitle}>{t('home.scanTitle')}</Text>
          <View style={styles.cameraPill}>
            <Camera size={16} color={tiles.ink.fg} strokeWidth={2.2} />
            <Text style={styles.cameraText} numberOfLines={1}>
              {t('home.openCamera')}
            </Text>
            <ArrowRight size={16} color={tiles.ink.fg} strokeWidth={2.2} />
          </View>
        </View>
      </Pressable>

      <View style={styles.column}>
        <Pressable
          style={({ pressed, hovered }) => [
            styles.tile,
            styles.smallTile,
            { backgroundColor: tiles.amber.bg },
            (pressed || hovered) && styles.pressed,
          ]}
          onPress={onReview}
          accessibilityRole="button"
          accessibilityLabel={`${t('stats.toReview')}: ${pending}`}
          accessibilityHint="Opens the prescriptions waiting for review"
        >
          <View style={styles.smallTop}>
            {loading ? (
              <Skeleton width={28} height={34} />
            ) : (
              <Text style={[styles.count, { color: tiles.amber.fg }]}>{pending}</Text>
            )}
            <ArrowUpRight size={20} color={tiles.amber.fg} strokeWidth={2} />
          </View>
          <Text style={[styles.smallLabel, { color: tiles.amber.fg }]} numberOfLines={1}>
            {t('stats.toReview')}
          </Text>
        </Pressable>

        <Pressable
          style={({ pressed, hovered }) => [
            styles.tile,
            styles.smallTile,
            { backgroundColor: tiles.ink.bg },
            (pressed || hovered) && styles.pressed,
          ]}
          onPress={onGallery}
          accessibilityRole="button"
          accessibilityLabel={t('home.upload')}
          accessibilityHint="Choose a prescription image from your device"
        >
          <View style={styles.smallTop}>
            <ImageIcon size={24} color={tiles.ink.fg} strokeWidth={2} />
            <ArrowUpRight size={20} color={tiles.ink.fg} strokeWidth={2} />
          </View>
          <View>
            <Text style={[styles.smallLabel, { color: tiles.ink.fg }]} numberOfLines={1}>
              {t('home.upload')}
            </Text>
            <Text style={[styles.smallHint, { color: tiles.ink.muted }]} numberOfLines={1}>
              {t('home.uploadHint')}
            </Text>
          </View>
        </Pressable>
      </View>
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography, motion }) =>
  StyleSheet.create({
    grid: { flexDirection: 'row', gap: spacing.sm, height: TILE_HEIGHT },
    column: { flex: 1, gap: spacing.sm },
    tile: {
      borderRadius: radius.tile,
      overflow: 'hidden',
      padding: spacing.md,
      ...(Platform.OS === 'web' ? motion.webTransition : null),
    },
    pressed: { opacity: 0.92, transform: [{ scale: 0.985 }] },
    scanTile: {
      flex: 1.15,
      justifyContent: 'space-between',
      backgroundColor: colors.tiles.green.bg,
    },
    glow: {
      position: 'absolute',
      width: 180,
      height: 180,
      borderRadius: 90,
      right: -70,
      top: -70,
      backgroundColor: 'rgba(255,255,255,0.22)',
    },
    scanIcon: {
      width: 48,
      height: 48,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.45)',
    },
    scanBottom: { gap: spacing.sm },
    scanTitle: {
      fontSize: 22,
      lineHeight: 27,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.tight,
      color: colors.tiles.green.fg,
    },
    cameraPill: {
      alignSelf: 'flex-start',
      minHeight: 40,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.sm + 2,
      borderRadius: radius.full,
      backgroundColor: colors.tiles.ink.bg,
    },
    cameraText: {
      flexShrink: 1,
      fontSize: typography.size.small,
      fontWeight: typography.weight.bold,
      color: colors.tiles.ink.fg,
    },
    smallTile: { flex: 1, justifyContent: 'space-between' },
    smallTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
    count: {
      fontSize: 32,
      lineHeight: 36,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.tight,
      ...typography.numeric,
    },
    smallLabel: {
      fontSize: typography.size.body,
      lineHeight: typography.lineHeight.body,
      fontWeight: typography.weight.bold,
    },
    smallHint: {
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
    },
  });
