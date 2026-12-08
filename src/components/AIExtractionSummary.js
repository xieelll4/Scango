import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CircleAlert, CircleCheck } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';

/**
 * @param {{
 *   presentFieldCount: number;
 *   totalFieldCount: number;
 *   fieldsToVerifyCount: number;
 *   warnings: string[];
 * }} props
 */
export default function AIExtractionSummary({
  presentFieldCount,
  totalFieldCount,
  fieldsToVerifyCount,
  warnings,
}) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const needsChecking = fieldsToVerifyCount > 0;
  const tone = needsChecking ? theme.colors.accents.yellow : theme.colors.accents.green;
  const Icon = needsChecking ? CircleAlert : CircleCheck;

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <View style={[styles.icon, { backgroundColor: tone.bg }]}>
          <Icon size={20} color={tone.fg} strokeWidth={2.2} />
        </View>
        <View style={styles.copy}>
          <Text style={styles.title} accessibilityRole="header">
            {needsChecking
              ? `${fieldsToVerifyCount} ${fieldsToVerifyCount === 1 ? 'detail' : 'details'} to check`
              : 'Everything was read'}
          </Text>
          <Text style={styles.summary}>
            {presentFieldCount} of {totalFieldCount} details found on the prescription
          </Text>
        </View>
      </View>

      {warnings.length > 0 ? (
        <View style={styles.notes}>
          {warnings.map((warning, index) => (
            <View key={`${index}-${warning}`} style={styles.note}>
              <View style={styles.noteDot} />
              <Text style={styles.noteText}>{warning}</Text>
            </View>
          ))}
        </View>
      ) : null}

      <Text style={styles.disclaimer}>
        Compare every value with the paper prescription. The read confidence is not a safety check.
      </Text>
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography }) =>
  StyleSheet.create({
    card: { padding: spacing.md, gap: spacing.sm, backgroundColor: colors.surface, borderRadius: radius.card, marginBottom: spacing.lg },
    top: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    icon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
    copy: { flex: 1, gap: 1 },
    title: {
      fontSize: typography.size.subtitle,
      lineHeight: typography.lineHeight.subtitle,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.snug,
      color: colors.text,
    },
    summary: { fontSize: typography.size.small, lineHeight: typography.lineHeight.small, color: colors.muted, ...typography.numeric },
    notes: { gap: 6, padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.elevated },
    note: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xs },
    noteDot: { width: 6, height: 6, borderRadius: 3, marginTop: 7, backgroundColor: colors.accents.yellow.solid },
    noteText: { flex: 1, fontSize: typography.size.small, lineHeight: typography.lineHeight.small, color: colors.text },
    disclaimer: { fontSize: typography.size.caption, lineHeight: typography.lineHeight.caption, color: colors.muted },
  });
