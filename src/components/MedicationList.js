import React, { useMemo } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { AlertTriangle, BadgeCheck, Check, Pencil, Pill } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { MED_FIELDS, knownMedicineSource, needsAttention } from '../utils/medications';

const CONFIDENCE_LABEL = { high: 'Clear', medium: 'Check', low: 'Unsure' };

/**
 * One card per medicine on the prescription. Every value can be tapped to
 * edit; each medicine has its own "checked" box, and nothing is confirmed
 * automatically, even when the AI was confident.
 *
 * @param {{
 *   medications: object[];
 *   onEdit: (index: number, key: string) => void;
 *   onToggleConfirmed: (index: number) => void;
 *   readOnly?: boolean;
 * }} props
 */
// Each medicine gets its own colour, in this order, so they are easy to tell apart.
// The app's own colours, in turn: green, yellow, black.
const TINTS = ['green', 'yellow', 'ink'];
// The rows under the name; strength and form are shown in the subtitle instead.
const ROW_FIELDS = MED_FIELDS.filter(({ key }) => key !== 'strength' && key !== 'dosageForm');

export default function MedicationList({ medications, onEdit, onToggleConfirmed, readOnly = false }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { colors } = theme;

  const confidenceTone = {
    high: colors.pills.green,
    medium: colors.pills.yellow,
    low: colors.pills.ink,
  };

  return (
    <View style={styles.list}>
      {medications.map((med, index) => {
        const tone = confidenceTone[med.confidence] || confidenceTone.low;
        const tint = colors.pills[TINTS[index % TINTS.length]];
        const source = knownMedicineSource(med.drugName);
        const nameAttention = needsAttention(med, 'drugName') || !source;
        const showRaw = med.rawText && med.rawText.toLowerCase() !== med.drugName.toLowerCase();
        const dose = [med.strength, med.dosageForm].filter(Boolean).join(' · ');
        return (
          <View key={med.id || index} style={styles.card}>
            <View style={styles.header}>
              <View style={[styles.icon, { backgroundColor: tint.bg }]}>
                <Pill size={22} color={tint.fg} strokeWidth={2.2} />
                {med.confirmed ? (
                  <View style={styles.iconCheck}>
                    <Check size={10} color="#FFFFFF" strokeWidth={3.5} />
                  </View>
                ) : null}
              </View>
              <View style={styles.titleBlock}>
                <Pressable
                  style={({ pressed }) => [styles.nameRow, nameAttention && styles.nameAttention, pressed && styles.pressed]}
                  onPress={() => !readOnly && onEdit(index, 'drugName')}
                  disabled={readOnly}
                  accessibilityRole="button"
                  accessibilityLabel={`Medicine ${index + 1}: ${med.drugName || 'name not read'}. Tap to edit.`}
                >
                  <Text style={[styles.name, !med.drugName && styles.missing]} numberOfLines={2}>
                    {med.drugName || 'Name not read'}
                  </Text>
                  {!readOnly ? <Pencil size={14} color={colors.gray} strokeWidth={2.2} /> : null}
                </Pressable>
                {dose ? (
                  <View style={styles.doseRow}>
                    {[
                      ['strength', 'Strength'],
                      ['dosageForm', 'Form'],
                    ]
                      .filter(([key]) => med[key])
                      .map(([key, label], partIndex) => (
                        <Pressable
                          key={key}
                          onPress={() => !readOnly && onEdit(index, key)}
                          disabled={readOnly}
                          hitSlop={6}
                          accessibilityRole="button"
                          accessibilityLabel={`${label}: ${med[key]}. Tap to edit.`}
                        >
                          <Text style={[styles.dose, needsAttention(med, key) && styles.doseAttention]} numberOfLines={1}>
                            {partIndex > 0 ? ` · ${med[key]}` : med[key]}
                          </Text>
                        </Pressable>
                      ))}
                  </View>
                ) : (
                  <Text style={[styles.dose, styles.missing]}>Strength not written</Text>
                )}
              </View>
              <View style={[styles.confidence, { backgroundColor: tone.bg }]}>
                <Text style={[styles.confidenceText, { color: tone.fg }]}>
                  {CONFIDENCE_LABEL[med.confidence] || 'Unsure'}
                </Text>
              </View>
            </View>

            {showRaw || med.drugName ? (
              <View style={styles.sourceRow}>
                {med.drugName ? (
                  source ? (
                    <BadgeCheck size={14} color={colors.accents.green.fg} strokeWidth={2.4} />
                  ) : (
                    <AlertTriangle size={14} color={colors.accents.amber.fg} strokeWidth={2.4} />
                  )
                ) : null}
                <Text style={styles.sourceText}>
                  {med.drugName ? (
                    <Text style={{ color: source ? colors.accents.green.fg : colors.accents.amber.fg }}>
                      {source === 'reference'
                        ? 'In the reference list'
                        : source
                          ? 'On the DOH/FDA list'
                          : 'Not on the DOH/FDA list, check the spelling'}
                    </Text>
                  ) : null}
                  {showRaw ? <Text>{`${med.drugName ? ' · ' : ''}written “${med.rawText}”`}</Text> : null}
                </Text>
              </View>
            ) : null}

            <View style={styles.rows}>
              {[...ROW_FIELDS, ...(med.strength ? [] : [{ key: 'strength', label: 'Strength' }]), ...(med.dosageForm ? [] : [{ key: 'dosageForm', label: 'Form' }])].map(
                ({ key, label }, rowIndex) => {
                  const value = med[key];
                  const attention = needsAttention(med, key);
                  return (
                    <Pressable
                      key={key}
                      style={({ pressed }) => [styles.row, rowIndex > 0 && styles.rowDivider, pressed && styles.pressed]}
                      onPress={() => !readOnly && onEdit(index, key)}
                      disabled={readOnly}
                      accessibilityRole="button"
                      accessibilityLabel={`${label}: ${value || 'not written'}${attention ? ', check this' : ''}${med.edited?.[key] ? ', edited' : ''}. Tap to edit.`}
                    >
                      <Text style={styles.label}>{label}</Text>
                      <Text
                        style={[styles.value, attention && styles.valueAttention, !value && styles.missing]}
                        numberOfLines={2}
                      >
                        {value || 'Not written'}
                      </Text>
                      {med.edited?.[key] ? (
                        <Check size={14} color={colors.accents.green.fg} strokeWidth={3} />
                      ) : attention ? (
                        <View style={styles.checkDot} />
                      ) : null}
                    </Pressable>
                  );
                }
              )}
            </View>

            {!readOnly ? (
              <Pressable
                style={({ pressed }) => [styles.confirm, med.confirmed && styles.confirmOn, pressed && styles.pressed]}
                onPress={() => onToggleConfirmed(index)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: med.confirmed }}
                accessibilityLabel={`I checked medicine ${index + 1} against the prescription`}
              >
                <View style={[styles.confirmBox, med.confirmed && styles.confirmBoxOn]}>
                  {med.confirmed ? <Check size={13} color={colors.tiles.green.fg} strokeWidth={3.5} /> : null}
                </View>
                <Text style={[styles.confirmText, med.confirmed && styles.confirmTextOn]}>
                  {med.confirmed ? 'Checked against the prescription' : 'Mark as checked'}
                </Text>
              </Pressable>
            ) : med.confirmed ? (
              <View style={styles.sourceRow}>
                <Check size={13} color={colors.accents.green.fg} strokeWidth={3} />
                <Text style={[styles.sourceText, { color: colors.accents.green.fg }]}>Checked</Text>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography }) =>
  StyleSheet.create({
    list: { gap: spacing.sm },
    card: { borderRadius: radius.tile, backgroundColor: colors.surface, padding: spacing.md, gap: spacing.sm },
    header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    icon: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
    iconCheck: {
      position: 'absolute',
      right: -3,
      bottom: -3,
      width: 18,
      height: 18,
      borderRadius: 9,
      borderWidth: 2,
      borderColor: colors.surface,
      backgroundColor: colors.success,
      alignItems: 'center',
      justifyContent: 'center',
    },
    titleBlock: { flex: 1, gap: 2 },
    nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', borderRadius: 8 },
    nameAttention: { backgroundColor: colors.accents.yellow.bg, paddingHorizontal: 6, marginHorizontal: -6 },
    name: {
      flexShrink: 1,
      fontSize: typography.size.subtitle + 2,
      lineHeight: typography.lineHeight.subtitle + 2,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.snug,
      color: colors.text,
    },
    doseRow: { flexDirection: 'row', flexWrap: 'wrap' },
    dose: { fontSize: typography.size.small, fontWeight: typography.weight.semibold, color: colors.textSecondary },
    doseAttention: { color: colors.amber },
    confidence: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full },
    confidenceText: { fontSize: typography.size.caption, fontWeight: typography.weight.bold },
    sourceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    sourceText: { flex: 1, fontSize: typography.size.caption, fontWeight: typography.weight.semibold, color: colors.muted },
    rows: { borderRadius: radius.lg, backgroundColor: colors.elevated, paddingHorizontal: spacing.sm },
    row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 46, paddingVertical: spacing.xs },
    rowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
    pressed: { opacity: 0.7 },
    label: { width: 88, fontSize: typography.size.small, fontWeight: typography.weight.medium, color: colors.muted },
    value: { flex: 1, fontSize: typography.size.body, fontWeight: typography.weight.bold, color: colors.text },
    valueAttention: { color: colors.amber },
    missing: { color: colors.gray, fontWeight: typography.weight.medium },
    checkDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accents.yellow.solid },
    confirm: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      minHeight: 48,
      borderRadius: radius.full,
      backgroundColor: colors.primaryAction,
    },
    confirmOn: { backgroundColor: colors.tiles.green.bg },
    confirmBox: {
      width: 20,
      height: 20,
      borderRadius: 10,
      borderWidth: 2,
      borderColor: 'rgba(255,255,255,0.6)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    confirmBoxOn: { borderColor: colors.tiles.green.fg, backgroundColor: 'rgba(255,255,255,0.55)' },
    confirmText: { fontSize: typography.size.body, fontWeight: typography.weight.bold, color: colors.onPrimary },
    confirmTextOn: { color: colors.tiles.green.fg },
  });
