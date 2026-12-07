import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Pencil } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { formatTime, isLowConfidence } from '../utils/confidenceUtils';
import { getStatusConfig } from '../utils/statusUtils';
import { recordField } from '../utils/patients';
import Avatar from './Avatar';
import { averageConfidence, fieldsFromRecord } from '../utils/recordFields';

const STATUS_TONES = { Reviewed: 'green', Flagged: 'rose', Processing: 'blue', Example: 'blue' };

/**
 * A prescription on the History screen, as its own card: patient and medicine
 * on top, dose chips, then the status and how sure the reading was.
 *
 * On a patient's page the patient is already known, so `title`, `subtitle` and
 * `leading` let the card lead with the medicine instead.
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
  const extraMedicines = Array.isArray(item.medications) ? item.medications.length - 1 : 0;
  const medicine =
    [recordField(item, 'drugName') || 'Unknown medicine', recordField(item, 'strength')].filter(Boolean).join(' ') +
    (extraMedicines > 0 ? ` + ${extraMedicines} more` : '');
  const frequency = recordField(item, 'frequency');
  const quantity = recordField(item, 'quantity');
  const time = timeLabel ?? formatTime(item.date || item.createdAt);
  const status = getStatusConfig(item.status || 'Needs Review', theme.colors);
  const tone = accents[STATUS_TONES[item.status] || 'amber'];
  const fields = fieldsFromRecord(item);
  const confidence = averageConfidence(fields);
  const low = isLowConfidence(confidence);
  const edited = Object.values(fields).some((field) => field.edited);
  const chips = [frequency, quantity ? `Qty ${quantity}` : ''].filter(Boolean);
  const heading = title || patient;
  const detail = subtitle ?? medicine;

  return (
    <Pressable
      style={({ pressed, hovered }) => [styles.card, hovered && styles.hovered, pressed && styles.pressed]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[
        heading,
        detail,
        frequency,
        time,
        status.label,
        `${confidence} percent confidence`,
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
            <Text style={styles.medicine} numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
        {time ? <Text style={styles.time}>{time}</Text> : null}
      </View>

      {chips.length ? (
        <View style={styles.chips}>
          {chips.map((chip) => (
            <View key={chip} style={styles.chip}>
              <Text style={styles.chipText} numberOfLines={1}>
                {chip}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.footer}>
        <View style={[styles.status, { backgroundColor: tone.bg }]}>
          <View style={[styles.dot, { backgroundColor: tone.solid }]} />
          <Text style={[styles.statusText, { color: tone.fg }]}>{status.label}</Text>
        </View>
        <View style={styles.extras}>
          {edited ? (
            <View style={styles.edited}>
              <Pencil size={11} color={theme.colors.muted} strokeWidth={2.2} />
              <Text style={styles.extraText}>Edited</Text>
            </View>
          ) : null}
          <View style={styles.confidence}>
              <View style={styles.track}>
                <View
                  style={[
                    styles.fill,
                    { width: `${confidence}%`, backgroundColor: low ? accents.amber.solid : accents.green.solid },
                  ]}
                />
              </View>
              <Text style={[styles.extraText, low && { color: accents.amber.fg }]}>{confidence}%</Text>
            </View>
        </View>
      </View>
    </Pressable>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout, motion }) =>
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
    head: { flex: 1, minWidth: 0, gap: 2 },
    name: {
      fontSize: typography.size.subtitle,
      lineHeight: typography.lineHeight.subtitle,
      fontWeight: typography.weight.bold,
      color: colors.text,
    },
    medicine: { fontSize: typography.size.small, lineHeight: typography.lineHeight.small, color: colors.textSecondary },
    time: {
      alignSelf: 'flex-start',
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      color: colors.muted,
      ...typography.numeric,
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, paddingLeft: 44 + spacing.sm },
    chip: {
      maxWidth: '100%',
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
      borderRadius: radius.full,
      backgroundColor: colors.background,
    },
    chipText: { fontSize: typography.size.caption, fontWeight: typography.weight.semibold, color: colors.textSecondary },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingTop: spacing.sm,
      borderTopWidth: layout.hairline,
      borderTopColor: colors.divider,
    },
    status: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radius.full,
    },
    dot: { width: 7, height: 7, borderRadius: 4 },
    statusText: { fontSize: typography.size.caption, fontWeight: typography.weight.bold },
    extras: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexShrink: 1 },
    edited: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    confidence: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    track: { width: 44, height: 4, borderRadius: 2, backgroundColor: 'rgba(127,127,127,0.18)', overflow: 'hidden' },
    fill: { height: 4, borderRadius: 2 },
    extraText: {
      fontSize: typography.size.caption,
      fontWeight: typography.weight.semibold,
      color: colors.muted,
      ...typography.numeric,
    },
  });
