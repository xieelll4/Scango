import React, { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowUpRight, CircleCheck, Clock, Flag } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { useT } from '../i18n';
import { isPending } from '../utils/statusUtils';

const DAYS = 7;
const CHART_HEIGHT = 92;
const MIN_BAR = 8;

const dayKey = (date) => date.toDateString();

/** The last seven days, oldest first, with each day's scans counted by status. */
function lastWeek(scans) {
  const days = [];
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  for (let back = DAYS - 1; back >= 0; back -= 1) {
    const date = new Date(start);
    date.setDate(start.getDate() - back);
    days.push({ date, key: dayKey(date), Total: 0, Reviewed: 0, Pending: 0, Flagged: 0 });
  }
  const byKey = new Map(days.map((day) => [day.key, day]));
  scans.forEach((item) => {
    const when = new Date(item.createdAt || item.date || 0);
    if (Number.isNaN(when.getTime())) return;
    const day = byKey.get(dayKey(when));
    if (!day) return;
    day.Total += 1;
    if (item.status === 'Reviewed') day.Reviewed += 1;
    else if (item.status === 'Flagged') day.Flagged += 1;
    else if (isPending(item)) day.Pending += 1;
  });
  return days;
}

/**
 * This week's scans on Home: one bar per day with today picked, the picked
 * day's total, and its status pills, which open History filtered.
 *
 * @param {{
 *   scans: Array<Record<string, any>>;
 *   onOpen: (status: 'All' | 'Reviewed' | 'Pending' | 'Flagged') => void;
 * }} props
 */
export default function TodayCard({ scans, onOpen }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const { pills, tiles } = theme.colors;
  const days = useMemo(() => lastWeek(scans), [scans]);
  const [picked, setPicked] = useState(DAYS - 1);
  const day = days[picked] || days[DAYS - 1];
  const isToday = picked === DAYS - 1;
  const max = Math.max(1, ...days.map((item) => item.Total));
  const weekTotal = days.reduce((sum, item) => sum + item.Total, 0);

  const heading = isToday
    ? t('stats.today')
    : day.date.toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
  const statuses = [
    { key: 'Reviewed', label: t('stats.reviewed'), Icon: CircleCheck, tone: pills.green },
    { key: 'Pending', label: t('stats.toReview'), Icon: Clock, tone: pills.yellow },
    { key: 'Flagged', label: t('stats.flagged'), Icon: Flag, tone: pills.ink },
  ];

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.headCopy}>
          <Text style={styles.eyebrow} numberOfLines={1}>
            {heading}
          </Text>
          <View style={styles.totalRow}>
            <Text style={styles.total}>{day.Total}</Text>
            <Text style={styles.totalUnit}>scanned</Text>
          </View>
        </View>
        <Pressable
          style={({ pressed }) => [styles.open, pressed && styles.pressed]}
          onPress={() => onOpen('All')}
          accessibilityRole="button"
          accessibilityLabel="Open History"
        >
          <ArrowUpRight size={18} color={tiles.ink.fg} strokeWidth={2.4} />
        </Pressable>
      </View>

      <View style={styles.pills}>
        {statuses.map(({ key, label, Icon, tone }) => (
          <Pressable
            key={key}
            style={({ pressed }) => [styles.pill, { backgroundColor: tone.bg }, pressed && styles.pressed]}
            onPress={() => onOpen(key)}
            accessibilityRole="button"
            accessibilityLabel={`${day[key]} ${label}`}
            accessibilityHint="Opens History with this filter"
          >
            <Icon size={12} color={tone.fg} strokeWidth={2.4} />
            <Text style={[styles.pillValue, { color: tone.fg }]}>{day[key]}</Text>
            <Text style={[styles.pillLabel, { color: tone.fg }]} numberOfLines={1}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.chart} accessibilityLabel={`${weekTotal} scanned in the last 7 days`}>
        {days.map((item, index) => {
          const selected = index === picked;
          const height = item.Total ? Math.max(MIN_BAR * 2, (item.Total / max) * CHART_HEIGHT) : MIN_BAR;
          const weekday = item.date.toLocaleDateString(undefined, { weekday: 'short' });
          return (
            <Pressable
              key={item.key}
              style={styles.column}
              onPress={() => setPicked(index)}
              accessibilityRole="button"
              accessibilityLabel={`${weekday}: ${item.Total} scanned`}
              accessibilityState={{ selected }}
            >
              <View style={styles.plot}>
                {selected ? (
                  <View style={styles.bubble}>
                    <Text style={styles.bubbleText}>{item.Total}</Text>
                  </View>
                ) : null}
                <View
                  style={[
                    styles.bar,
                    { height },
                    item.Total ? styles.barFilled : styles.barEmpty,
                    selected && { backgroundColor: tiles.green.bg },
                  ]}
                />
              </View>
              <Text style={[styles.dayLabel, selected && styles.dayLabelSelected]} numberOfLines={1}>
                {index === DAYS - 1 ? 'Today' : weekday.slice(0, 3)}
              </Text>
            </Pressable>
          );
        })}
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
      fontSize: 40,
      lineHeight: 46,
      fontWeight: typography.weight.bold,
      letterSpacing: -1.2,
      color: colors.text,
      ...typography.numeric,
    },
    totalUnit: { fontSize: typography.size.body, fontWeight: typography.weight.semibold, color: colors.textSecondary },
    open: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.tiles.ink.bg,
      ...(Platform.OS === 'web' ? motion.webTransition : null),
    },
    pressed: { opacity: 0.8, transform: [{ scale: 0.97 }] },
    // One row: each pill takes a third and its label shrinks before wrapping.
    pills: { flexDirection: 'row', gap: 6, marginTop: -spacing.xs },
    pill: {
      flex: 1,
      minWidth: 0,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 4,
      height: 30,
      paddingHorizontal: 6,
      borderRadius: radius.full,
    },
    pillValue: { fontSize: 12, fontWeight: typography.weight.bold, ...typography.numeric },
    pillLabel: { flexShrink: 1, fontSize: 12, fontWeight: typography.weight.semibold },
    chart: { flexDirection: 'row', gap: 8, alignItems: 'flex-end' },
    column: { flex: 1, minWidth: 0, alignItems: 'center', gap: 6 },
    plot: { width: '100%', height: CHART_HEIGHT + 30, justifyContent: 'flex-end', alignItems: 'center', gap: 6 },
    bar: { width: '100%', maxWidth: 34, borderRadius: 10 },
    barFilled: { backgroundColor: colors.borderStrong },
    barEmpty: { backgroundColor: colors.surfaceMuted },
    bubble: {
      minWidth: 26,
      height: 24,
      paddingHorizontal: 8,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.tiles.ink.bg,
    },
    bubbleText: { fontSize: 12, fontWeight: typography.weight.bold, color: colors.tiles.ink.fg, ...typography.numeric },
    dayLabel: { fontSize: 12, fontWeight: typography.weight.medium, color: colors.muted },
    dayLabelSelected: { fontWeight: typography.weight.bold, color: colors.text },
  });
