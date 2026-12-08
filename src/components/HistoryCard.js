import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { ArrowUpRight, CircleCheck, Clock, Flag, Pencil, Pill, ScanSearch } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { formatTime, isLowConfidence } from '../utils/confidenceUtils';
import { getStatusConfig } from '../utils/statusUtils';
import { recordField } from '../utils/patients';
import Avatar from './Avatar';
import { averageConfidence, fieldsFromRecord } from '../utils/recordFields';

const STATUS_LOOK = {
  Reviewed: { tone: 'green', icon: CircleCheck },
  Flagged: { tone: 'rose', icon: Flag },
  Processing: { tone: 'blue', icon: ScanSearch },
  Example: { tone: 'blue', icon: ScanSearch },
};
// Same order as the medicine cards on the Results screen.
const TINTS = ['green', 'blue', 'violet', 'amber', 'teal', 'rose'];
const MAX_LINES = 3;

/** The medicines on a saved prescription: its list, or the one medicine of an older record. */
function medicineLines(item) {
  if (Array.isArray(item.medications) && item.medications.length) {
    return item.medications.map((med) => ({
      name: [med.drugName || 'Name not read', med.strength].filter(Boolean).join(' '),
      how: med.frequency || '',
    }));
  }
  const name = recordField(item, 'drugName');
  return name ? [{ name: [name, recordField(item, 'strength')].filter(Boolean).join(' '), how: recordField(item, 'frequency') }] : [];
}

/**
 * A saved prescription, laid out like the slip itself: who it is for and from,
 * then one line per medicine, then where it stands.
 *
 * On a patient's page the patient is already known, so `title`, `subtitle` and
 * `leading` let the card lead with the medicine instead (and skip the lines).
 *
 * @param {{
 *   item: Record<string, any>;
 *   onPress: () => void;
 *   timeLabel?: string;
 *   title?: string;
 *   subtitle?: string;
 *   leading?: React.ReactNode;
 * }} props
 */
export default function HistoryCard({ item, onPress, timeLabel, title, subtitle, leading }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { accents, tiles } = theme.colors;

  const patient = recordField(item, 'patientName') || 'Unknown patient';
  const prescriber = recordField(item, 'prescriber');
  const time = timeLabel ?? formatTime(item.createdAt || item.date);
  const status = getStatusConfig(item.status || 'Needs Review', theme.colors);
  const look = STATUS_LOOK[item.status] || { tone: 'amber', icon: Clock };
  const tone = accents[look.tone];
  const StatusIcon = look.icon;
  const fields = fieldsFromRecord(item);
  const confidence = averageConfidence(fields);
  const low = isLowConfidence(confidence);
  const edited = Object.values(fields).some((field) => field.edited);
  const lines = medicineLines(item);
  const heading = title || patient;
  const detail = title ? subtitle : prescriber;
  const showLines = !title && lines.length > 0;

  return (
    <Pressable
      style={({ pressed, hovered }) => [styles.card, hovered && styles.hovered, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        heading,
        detail,
        ...(showLines ? lines.map((line) => [line.name, line.how].filter(Boolean).join(', ')) : []),
        time,
        status.label,
        low ? 'reading needs checking' : null,
        edited ? 'edited' : null,
      ]
        .filter(Boolean)
        .join(', ')}
      accessibilityHint="Opens prescription details"
    >
      <View style={styles.top}>
        {leading || <Avatar name={patient} size={44} />}
        <View style={styles.head}>
          <Text style={styles.name} numberOfLines={1}>
            {heading}
          </Text>
          {detail ? (
            <Text style={styles.detail} numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
        {time ? (
          <View style={styles.timePill}>
            <Text style={styles.time}>{time}</Text>
          </View>
        ) : null}
      </View>

      {showLines ? (
        <View style={styles.lines}>
          {lines.slice(0, MAX_LINES).map((line, index) => {
            const tint = accents[TINTS[index % TINTS.length]];
            return (
              <View key={`${index}-${line.name}`} style={[styles.line, index > 0 && styles.lineDivider]}>
                <View style={[styles.lineIcon, { backgroundColor: tint.bg }]}>
                  <Pill size={14} color={tint.fg} strokeWidth={2.2} />
                </View>
                <Text style={styles.lineName} numberOfLines={1}>
                  {line.name}
                </Text>
                {line.how ? (
                  <Text style={styles.lineHow} numberOfLines={1}>
                    {line.how}
                  </Text>
                ) : null}
              </View>
            );
          })}
          {lines.length > MAX_LINES ? (
            <Text style={[styles.more, styles.lineDivider]}>+ {lines.length - MAX_LINES} more</Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.footer}>
        <View style={styles.status}>
          <View style={[styles.statusPill, { backgroundColor: tone.bg }]}>
            <StatusIcon size={14} color={tone.fg} strokeWidth={2.4} />
            <Text style={[styles.statusText, { color: tone.fg }]}>{status.label}</Text>
          </View>
          {low && item.status !== 'Reviewed' ? <Text style={styles.note}>Reading unclear</Text> : null}
          {edited ? (
            <View style={styles.edited}>
              <Pencil size={11} color={theme.colors.muted} strokeWidth={2.2} />
              <Text style={styles.note}>Edited</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.open}>
          {showLines ? (
            <Text style={styles.count}>
              {lines.length} {lines.length === 1 ? 'medicine' : 'medicines'}
            </Text>
          ) : null}
          <View style={[styles.arrow, { backgroundColor: tiles.ink.bg }]}>
            <ArrowUpRight size={16} color={tiles.ink.fg} strokeWidth={2.4} />
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const createStyles = ({ colors, spacing, radius, typography, motion }) =>
  StyleSheet.create({
    card: {
      padding: spacing.md,
      gap: spacing.sm,
      backgroundColor: colors.surface,
      ...(Platform.OS === 'web' ? motion.webTransition : null),
    },
    hovered: { backgroundColor: colors.surfaceMuted },
    pressed: { opacity: 0.85 },
    top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    head: { flex: 1, minWidth: 0, gap: 1 },
    name: {
      fontSize: typography.size.subtitle,
      lineHeight: typography.lineHeight.subtitle,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.snug,
      color: colors.text,
    },
    detail: { fontSize: typography.size.small, lineHeight: typography.lineHeight.small, color: colors.muted },
    timePill: {
      alignSelf: 'flex-start',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radius.full,
      backgroundColor: colors.elevated,
    },
    time: {
      fontSize: 12,
      fontWeight: typography.weight.bold,
      color: colors.textSecondary,
      ...typography.numeric,
    },
    // The medicines, on a white strip like the slip itself.
    lines: {
      paddingHorizontal: spacing.sm,
      borderRadius: 18,
      backgroundColor: colors.elevated,
    },
    line: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: 10 },
    lineDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
    lineIcon: { width: 28, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    lineName: { flexShrink: 1, fontSize: typography.size.small, fontWeight: typography.weight.semibold, color: colors.text },
    lineHow: {
      flex: 1,
      textAlign: 'right',
      fontSize: typography.size.caption,
      fontWeight: typography.weight.medium,
      color: colors.muted,
    },
    more: {
      paddingVertical: 10,
      paddingLeft: 40,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.semibold,
      color: colors.muted,
    },
    footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    status: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, flexShrink: 1, flexWrap: 'wrap' },
    statusPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 30,
      paddingHorizontal: 12,
      borderRadius: radius.full,
    },
    statusText: { fontSize: typography.size.caption, fontWeight: typography.weight.bold },
    note: { fontSize: typography.size.caption, fontWeight: typography.weight.medium, color: colors.muted },
    edited: { flexDirection: 'row', alignItems: 'center', gap: 3 },
    open: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    count: { fontSize: typography.size.caption, fontWeight: typography.weight.semibold, color: colors.muted, ...typography.numeric },
    arrow: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  });
