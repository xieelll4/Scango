import React, { useEffect, useMemo } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import { Shadow, useAppTheme } from '../theme/colors';
import { useReducedMotion } from '../hooks/useReducedMotion';

// One shared pulse for every skeleton on screen, so they breathe together.
// It runs only while at least one skeleton is mounted.
const pulse = new Animated.Value(1);
let pulseLoop = null;
let mounted = 0;

function startPulse() {
  mounted += 1;
  if (pulseLoop) return;
  const step = (toValue) =>
    Animated.timing(pulse, {
      toValue,
      duration: 750,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    });
  pulseLoop = Animated.loop(Animated.sequence([step(0.45), step(1)]));
  pulseLoop.start();
}

function stopPulse() {
  mounted = Math.max(0, mounted - 1);
  if (mounted || !pulseLoop) return;
  pulseLoop.stop();
  pulseLoop = null;
  pulse.setValue(1);
}

/**
 * @param {{
 *   width?: number | string;
 *   height?: number;
 *   radius?: number;
 *   color?: string;
 *   style?: import('react-native').StyleProp<import('react-native').ViewStyle>;
 * }} props
 */
export function Skeleton({ width = '100%', height = 13, radius: customRadius, color, style }) {
  const theme = useAppTheme();
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    if (reducedMotion) return undefined;
    startPulse();
    return stopPulse;
  }, [reducedMotion]);

  return (
    <Animated.View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
      style={[
        styles.block,
        {
          width,
          height,
          borderRadius: customRadius ?? theme.radius.control,
          // See-through, so it shows on both the white page and the grey cards.
          backgroundColor: color || (theme.isDark ? 'rgba(255,255,255,0.10)' : 'rgba(13,15,18,0.08)'),
          opacity: reducedMotion ? 1 : pulse,
        },
        style,
      ]}
    />
  );
}

/**
 * @param {{ count?: number }} props
 */
export function SkeletonCard({ count = 1 }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.group}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={styles.card}>
          <Skeleton width="48%" />
          <Skeleton width="72%" height={13} />
        </View>
      ))}
    </View>
  );
}

/**
 * @param {{ count?: number; flat?: boolean }} props
 */
export function SkeletonRow({ count = 1, flat = false }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  if (flat) {
    return (
      <View style={styles.flatGroup}>
        {Array.from({ length: count }, (_, index) => (
          <View key={index}>
            {index > 0 ? <View style={styles.divider} /> : null}
            <View style={styles.flatRow}>
              <Skeleton width={36} height={36} radius={theme.radius.control} />
              <View style={styles.flatRowText}>
                <Skeleton width="52%" height={14} />
                <Skeleton width="76%" height={12} style={styles.secondary} />
              </View>
              <Skeleton width={68} height={12} />
            </View>
          </View>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.group}>
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={styles.row}>
          <View style={styles.rowText}>
            <Skeleton width="58%" />
            <Skeleton width="82%" height={13} style={styles.secondary} />
          </View>
          <Skeleton width={64} height={13} />
        </View>
      ))}
    </View>
  );
}

/**
 * A grey card of list rows (round avatar, two lines, a small label on the
 * right), matching the app's patient, history and medicine lists.
 * @param {{ count?: number; avatar?: number }} props
 */
export function SkeletonList({ count = 4, avatar = 44 }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.listCard} accessibilityLabel="Loading">
      {Array.from({ length: count }, (_, index) => (
        <View key={index}>
          {index > 0 ? <View style={[styles.divider, { marginLeft: theme.spacing.md + (avatar ? avatar + theme.spacing.sm : 0) }]} /> : null}
          <View style={styles.listRow}>
            {avatar ? <Skeleton width={avatar} height={avatar} radius={avatar / 2} /> : null}
            <View style={styles.flatRowText}>
              <Skeleton width={`${46 + ((index * 17) % 30)}%`} height={14} />
              <Skeleton width={`${30 + ((index * 23) % 28)}%`} height={12} />
            </View>
            <Skeleton width={48} height={12} />
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Grey cards in the shape of the patient and history cards: avatar and two
 * lines, a row of chips, then a footer with a status tag.
 * @param {{ count?: number }} props
 */
export function SkeletonCardList({ count = 4 }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.cardList} accessibilityLabel="Loading">
      {Array.from({ length: count }, (_, index) => (
        <View key={index} style={styles.entityCard}>
          <View style={styles.entityTop}>
            <Skeleton width={44} height={44} radius={22} />
            <View style={styles.flatRowText}>
              <Skeleton width={`${46 + ((index * 17) % 26)}%`} height={16} />
              <Skeleton width={`${34 + ((index * 23) % 24)}%`} height={12} />
            </View>
          </View>
          <View style={styles.entityChips}>
            <Skeleton width={96} height={26} radius={13} />
            <Skeleton width={64} height={26} radius={13} />
          </View>
          <View style={styles.entityFooter}>
            <Skeleton width={104} height={24} radius={12} />
            <Skeleton width={72} height={12} />
          </View>
        </View>
      ))}
    </View>
  );
}

/**
 * Grey bento tiles (icon, big number, label) for stat rows and grids.
 * @param {{ count?: number; columns?: number; height?: number; icon?: boolean }} props
 */
export function SkeletonTiles({ count = 4, columns = 2, height = 96, icon = true }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.tiles} accessibilityLabel="Loading">
      {Array.from({ length: count }, (_, index) => (
        <View
          key={index}
          style={[styles.tile, { minHeight: height, flexBasis: columns === 1 ? '100%' : `${Math.floor(100 / columns) - 5}%` }]}
        >
          {icon ? <Skeleton width={20} height={20} radius={6} /> : null}
          <Skeleton width="44%" height={22} radius={8} />
          <Skeleton width="68%" height={11} />
        </View>
      ))}
    </View>
  );
}

/**
 * A grey chart card: a title line and a row of bars.
 * @param {{ bars?: number; height?: number }} props
 */
export function SkeletonChart({ bars = 7, height = 120 }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.chartCard} accessibilityLabel="Loading">
      <View style={styles.chartHead}>
        <Skeleton width="36%" height={14} />
        <Skeleton width={72} height={12} />
      </View>
      <View style={[styles.bars, { height }]}>
        {Array.from({ length: bars }, (_, index) => (
          <Skeleton key={index} width="100%" height={Math.round(height * (0.3 + ((index * 37) % 60) / 100))} radius={8} style={styles.bar} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({ block: {} });

const createStyles = ({ colors, spacing, radius, layout }) =>
  StyleSheet.create({
    group: { gap: spacing.sm },
    flatGroup: { gap: 0 },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: spacing.md,
      gap: spacing.sm,
      ...Shadow.card,
    },
    row: {
      minHeight: 68,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      backgroundColor: colors.surface,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
      borderRadius: radius.card,
      ...Shadow.card,
    },
    flatRow: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.xs,
      paddingHorizontal: spacing.md,
    },
    flatRowText: { flex: 1, gap: 6 },
    divider: {
      height: layout.hairline,
      backgroundColor: colors.divider,
      marginHorizontal: spacing.md,
    },
    rowText: { flex: 1, gap: spacing.sm },
    listCard: { backgroundColor: colors.surface, borderRadius: radius.card, overflow: 'hidden' },
    listRow: {
      minHeight: 72,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
    },
    secondary: { opacity: 0.7 },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    tile: {
      flexGrow: 1,
      borderRadius: radius.card,
      padding: spacing.md,
      gap: spacing.sm,
      justifyContent: 'space-between',
      backgroundColor: colors.surface,
    },
    cardList: { gap: spacing.sm },
    entityCard: { backgroundColor: colors.surface, borderRadius: radius.card, padding: spacing.md, gap: spacing.md },
    entityTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    entityChips: { flexDirection: 'row', gap: spacing.xs },
    entityFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingTop: spacing.sm,
      borderTopWidth: layout.hairline,
      borderTopColor: colors.divider,
    },
    chartCard: { backgroundColor: colors.surface, borderRadius: radius.card, padding: spacing.md, gap: spacing.md },
    chartHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    bars: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
    bar: { flex: 1 },
  });
