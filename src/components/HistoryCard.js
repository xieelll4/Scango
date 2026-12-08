import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight, CircleCheck, Clock, Flag, Pencil, ScanSearch } from 'lucide-react-native';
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
  const { accents } = theme.colors;

  const patient = recordField(item, 'patientName') || 'Unknown patient';
  const prescriber = recordField(item, 'prescriber');
  const time = timeLabel ?? formatTime(item.date || item.createdAt);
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
        {leading || <Avatar name={patient} size={42} />}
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
        {time ? <Text style={styles.time}>{time}</Text> : null}
      </View>

      {showLines ? (
        <View style={styles.lines}>
          {lines.slice(0, MAX_LINES).map((line, index) => (
            <View key={`${index}-${line.name}`} style={styles.line}>
              <View style={[styles.lineDot, { backgroundColor: accents[TINTS[index % TINTS.length]].solid }]} />
              <Text style={styles.lineName} numberOfLines={1}>
                {line.name}
              </Text>
              {line.how ? (
                <Text style={styles.lineHow} numberOfLines={1}>
                  {line.how}
                </Text>
              ) : null}
            </View>
          ))}
          {lines.length > MAX_LINES ? (
            <Text style={styles.more}>+ {lines.length - MAX_LINES} more</Text>
          ) : null}
        </View>
      ) : null}

      <View style={styles.footer}>
        <View style={styles.status}>
          <StatusIcon size={15} color={tone.fg} strokeWidth={2.4} />
          <Text style={[styles.statusText, { color: tone.fg }]}>{status.label}</Text>
          {low && item.status !== 'Reviewed' ? <Text style={styles.note}>· reading unclear</Text> : null}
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
          <ChevronRight size={18} color={theme.colors.gray} strokeWidth={2} />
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
    time: {
      alignSelf: 'flex-start',
      paddingTop: 2,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.semibold,
      color: colors.muted,
      ...typography.numeric,
    },
    // The medicines, on a white strip like the slip itself.
    lines: {
      gap: 8,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.md,
      backgroundColor: colors.elevated,
    },
    line: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    lineDot: { width: 8, height: 8, borderRadius: 4 },
    lineName: { flexShrink: 1, fontSize: typography.size.small, fontWeight: typography.weight.semibold, color: colors.text },
    lineHow: {
      flex: 1,
      textAlign: 'right',
      fontSize: typography.size.caption,
      color: colors.muted,
    },
    more: { paddingLeft: 16, fontSize: typography.size.caption, fontWeight: typography.weight.semibold, color: colors.muted },
    footer: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
    status: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1, flexWrap: 'wrap' },
    statusText: { fontSize: typography.size.small, fontWeight: typography.weight.bold },
    note: { fontSize: typography.size.caption, fontWeight: typography.weight.medium, color: colors.muted },
    edited: { flexDirection: 'row', alignItems: 'center', gap: 3, marginLeft: 4 },
    open: { flexDirection: 'row', alignItems: 'center', gap: 2 },
    count: { fontSize: typography.size.caption, fontWeight: typography.weight.semibold, color: colors.muted, ...typography.numeric },
  });
