import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { CalendarDays, CircleCheck, Clock, Flag } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { useT } from '../i18n';

/**
 * Today's scans on Home, in the same bento style as the tiles above it: the
 * total, a segmented bar, and one small tile per status that opens History
 * filtered to it.
 *
 * @param {{
 *   counts: { Total: number; Reviewed: number; Pending: number; Flagged: number };
 *   onOpen: (status: 'Reviewed' | 'Pending' | 'Flagged') => void;
 * }} props
 */
export default function TodayCard({ counts, onOpen }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const { accents, tiles } = theme.colors;

  const parts = [
    { key: 'Reviewed', label: t('stats.reviewed'), Icon: CircleCheck, tone: accents.green, bar: accents.green.solid },
    { key: 'Pending', label: t('stats.toReview'), Icon: Clock, tone: accents.yellow, bar: tiles.amber.bg },
    { key: 'Flagged', label: t('stats.flagged'), Icon: Flag, tone: accents.rose, bar: accents.rose.solid },
  ];
  const done = counts.Total ? Math.round((counts.Reviewed / counts.Total) * 100) : 0;
  const dateLabel = new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

  return (
    <View style={styles.card}>
      <View
        style={styles.head}
        accessible
        accessibilityLabel={`${t('stats.today')}: ${counts.Total} scanned, ${done}% reviewed`}
      >
        <View style={styles.headCopy}>
          <Text style={styles.eyebrow}>{t('stats.today')}</Text>
          <View style={styles.totalRow}>
            <Text style={styles.total}>{counts.Total}</Text>
            <Text style={styles.totalUnit}>{counts.Total === 1 ? 'prescription' : 'prescriptions'}</Text>
          </View>
        </View>
        <View style={styles.datePill}>
          <CalendarDays size={14} color={tiles.ink.fg} strokeWidth={2.2} />
          <Text style={styles.dateText}>{dateLabel}</Text>
        </View>
      </View>

      <View style={styles.barRow}>
        <View style={styles.bar}>
          {counts.Total ? (
            parts
              .filter((part) => counts[part.key] > 0)
              .map((part) => (
                <View key={part.key} style={[styles.segment, { flex: counts[part.key], backgroundColor: part.bar }]} />
              ))
          ) : (
            <View style={styles.segmentEmpty} />
          )}
        </View>
        <Text style={styles.percent}>{done}%</Text>
      </View>

      <View style={styles.tiles}>
        {parts.map(({ key, label, Icon, tone }) => (
          <Pressable
            key={key}
            style={({ pressed, hovered }) => [styles.tile, (pressed || hovered) && styles.pressed]}
            onPress={() => onOpen(key)}
            accessibilityRole="button"
            accessibilityLabel={`${counts[key]} ${label}`}
            accessibilityHint="Opens History with this filter"
          >
            <View style={[styles.tileIcon, { backgroundColor: tone.bg }]}>
              <Icon size={16} color={tone.fg} strokeWidth={2.4} />
            </View>
            <Text style={styles.tileValue}>{counts[key]}</Text>
            <Text style={styles.tileLabel} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography, motion }) =>
  StyleSheet.create({
    card: {
      borderRadius: radius.tile,
      padding: spacing.md,
      gap: spacing.md,
      backgroundColor: colors.surface,
    },
    head: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
    headCopy: { flex: 1, minWidth: 0 },
    eyebrow: {
      fontSize: typography.size.caption,
      fontWeight: typography.weight.semibold,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
      color: colors.muted,
    },
    totalRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 2 },
    total: {
      fontSize: 34,
      lineHeight: 40,
      fontWeight: typography.weight.bold,
      letterSpacing: -1,
      color: colors.text,
      ...typography.numeric,
    },
    totalUnit: { fontSize: typography.size.small, fontWeight: typography.weight.semibold, color: colors.textSecondary },
    datePill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 32,
      paddingHorizontal: 12,
      borderRadius: radius.full,
      backgroundColor: colors.tiles.ink.bg,
    },
    dateText: { fontSize: typography.size.caption, fontWeight: typography.weight.bold, color: colors.tiles.ink.fg },
    barRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    bar: { flex: 1, flexDirection: 'row', gap: 4, height: 12 },
    segment: { height: 12, borderRadius: 6 },
    segmentEmpty: { flex: 1, height: 12, borderRadius: 6, backgroundColor: colors.surfaceMuted },
    percent: {
      minWidth: 40,
      textAlign: 'right',
      fontSize: typography.size.small,
      fontWeight: typography.weight.bold,
      color: colors.text,
      ...typography.numeric,
    },
    tiles: { flexDirection: 'row', gap: spacing.xs },
    tile: {
      flex: 1,
      minWidth: 0,
      padding: spacing.sm,
      gap: 2,
      borderRadius: 18,
      backgroundColor: colors.elevated,
      ...(Platform.OS === 'web' ? motion.webTransition : null),
    },
    pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
    tileIcon: {
      width: 30,
      height: 30,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.xs,
    },
    tileValue: {
      fontSize: 22,
      lineHeight: 26,
      fontWeight: typography.weight.bold,
      letterSpacing: -0.5,
      color: colors.text,
      ...typography.numeric,
    },
    tileLabel: { fontSize: typography.size.caption, fontWeight: typography.weight.semibold, color: colors.muted },
  });
