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
export default function MedicationList({ medications, onEdit, onToggleConfirmed, readOnly = false }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { colors } = theme;

  const confidenceTone = {
    high: colors.accents.green,
    medium: colors.accents.yellow,
    low: colors.accents.rose,
  };

  return (
    <View style={styles.list}>
      {medications.map((med, index) => {
        const tone = confidenceTone[med.confidence] || confidenceTone.low;
        const source = knownMedicineSource(med.drugName);
        const nameAttention = needsAttention(med, 'drugName') || !source;
        const showRaw = med.rawText && med.rawText.toLowerCase() !== med.drugName.toLowerCase();
        return (
          <View key={med.id || index} style={[styles.card, med.confirmed && styles.cardConfirmed]}>
            <View style={styles.header}>
              <View style={styles.number}>
                <Text style={styles.numberText}>{index + 1}</Text>
              </View>
              <View style={[styles.confidence, { backgroundColor: tone.bg }]}>
                <Text style={[styles.confidenceText, { color: tone.fg }]}>
                  {CONFIDENCE_LABEL[med.confidence] || 'Unsure'}
                </Text>
              </View>
            </View>

            <Pressable
              style={({ pressed }) => [styles.nameRow, nameAttention && styles.attention, pressed && styles.pressed]}
              onPress={() => !readOnly && onEdit(index, 'drugName')}
              disabled={readOnly}
              accessibilityRole="button"
              accessibilityLabel={`Medicine ${index + 1}: ${med.drugName || 'name not read'}. Tap to edit.`}
            >
              <Pill size={18} color={colors.text} strokeWidth={2.2} />
              <Text style={[styles.name, !med.drugName && styles.missing]} numberOfLines={2}>
                {med.drugName || 'Name not read'}
              </Text>
              {!readOnly ? <Pencil size={13} color={colors.textSecondary} strokeWidth={2.2} /> : null}
            </Pressable>
            {showRaw ? <Text style={styles.raw}>As written: “{med.rawText}”</Text> : null}
            {med.drugName ? (
              source ? (
                <View style={styles.sourceRow}>
                  <BadgeCheck size={13} color={colors.accents.green.fg} strokeWidth={2.4} />
                  <Text style={[styles.sourceText, { color: colors.accents.green.fg }]}>
                    {source === 'reference' ? 'In the reference list' : 'On the DOH/FDA medicine list'}
                  </Text>
                </View>
              ) : (
                <View style={styles.sourceRow}>
                  <AlertTriangle size={13} color={colors.accents.amber.fg} strokeWidth={2.4} />
                  <Text style={[styles.sourceText, { color: colors.accents.amber.fg }]}>
                    Not found in the DOH/FDA list — check the spelling against the slip
                  </Text>
                </View>
              )
            ) : null}

            <View style={styles.grid}>
              {MED_FIELDS.map(({ key, label }) => {
                const value = med[key];
                const attention = needsAttention(med, key);
                return (
                  <Pressable
                    key={key}
                    style={({ pressed }) => [styles.tile, attention && styles.attention, pressed && styles.pressed]}
                    onPress={() => !readOnly && onEdit(index, key)}
                    disabled={readOnly}
                    accessibilityRole="button"
                    accessibilityLabel={`${label}: ${value || 'not written'}${attention ? ', check this' : ''}${med.edited?.[key] ? ', edited' : ''}. Tap to edit.`}
                  >
                    <Text style={styles.label}>{label}</Text>
                    <Text style={[styles.value, !value && styles.missing]} numberOfLines={2}>
                      {value || 'Not written'}
                    </Text>
                    {med.edited?.[key] ? (
                      <Text style={styles.edited}>Edited by you</Text>
                    ) : attention ? (
                      <Text style={styles.check}>Check this</Text>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>

            {!readOnly ? (
              <Pressable
                style={({ pressed }) => [styles.confirmRow, med.confirmed && styles.confirmRowOn, pressed && styles.pressed]}
                onPress={() => onToggleConfirmed(index)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: med.confirmed }}
                accessibilityLabel={`I checked medicine ${index + 1} against the prescription`}
              >
                <View style={[styles.checkbox, med.confirmed && styles.checkboxOn]}>
                  {med.confirmed ? <Check size={14} color="#FFFFFF" strokeWidth={3} /> : null}
                </View>
                <Text style={styles.confirmText}>I checked this medicine against the prescription</Text>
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
    card: {
      borderRadius: radius.card,
      backgroundColor: colors.surface,
      padding: spacing.md,
      gap: spacing.xs,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    cardConfirmed: { borderColor: colors.success },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    number: {
      width: 26,
      height: 26,
      borderRadius: 13,
      backgroundColor: colors.surfaceMuted,
      alignItems: 'center',
      justifyContent: 'center',
    },
    numberText: { fontSize: typography.size.caption, fontWeight: typography.weight.bold, color: colors.text },
    confidence: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.full },
    confidenceText: { fontSize: typography.size.caption, fontWeight: typography.weight.bold },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      borderRadius: radius.md ?? 10,
      paddingVertical: 6,
      paddingHorizontal: 8,
      marginHorizontal: -8,
    },
    name: {
      flex: 1,
      fontSize: typography.size.title ?? 20,
      fontWeight: typography.weight.bold,
      color: colors.text,
    },
    raw: { fontSize: typography.size.small, color: colors.textSecondary, fontStyle: 'italic' },
    sourceRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    sourceText: { flex: 1, fontSize: typography.size.caption, fontWeight: typography.weight.semibold },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
    tile: {
      flexGrow: 1,
      flexBasis: '45%',
      minHeight: 64,
      borderRadius: radius.md ?? 10,
      padding: spacing.sm,
      gap: 2,
      backgroundColor: colors.surfaceMuted,
    },
    attention: { backgroundColor: colors.accents.yellow.bg },
    pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },
    label: { fontSize: typography.size.caption, fontWeight: typography.weight.semibold, color: colors.muted },
    value: { fontSize: typography.size.body, fontWeight: typography.weight.bold, color: colors.text },
    missing: { color: colors.gray, fontWeight: typography.weight.medium, fontStyle: 'italic' },
    edited: { fontSize: typography.size.caption, fontWeight: typography.weight.bold, color: colors.accents.green.fg },
    check: { fontSize: typography.size.caption, fontWeight: typography.weight.bold, color: colors.amber },
    confirmRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.xs,
      padding: spacing.sm,
      borderRadius: radius.md ?? 10,
      backgroundColor: colors.surfaceMuted,
    },
    confirmRowOn: { backgroundColor: colors.accents.green.bg },
    checkbox: {
      width: 22,
      height: 22,
      borderRadius: 6,
      borderWidth: 1.5,
      borderColor: colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    checkboxOn: { backgroundColor: colors.success, borderColor: colors.success },
    confirmText: { flex: 1, fontSize: typography.size.small, fontWeight: typography.weight.semibold, color: colors.text },
  });
