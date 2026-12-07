import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AlertTriangle, CheckCircle2, Pencil } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import Button from './Button';

/**
 * @param {{
 *   needsAttention: boolean;
 *   presentFieldCount: number;
 *   totalFieldCount: number;
 *   lowConfidenceCount: number;
 *   drugMatched: boolean;
 *   onCorrect: () => void;
 *   onEscalate: () => void;
 * }} props
 */
export default function AIReviewPreview({
  needsAttention,
  presentFieldCount,
  totalFieldCount,
  lowConfidenceCount,
  drugMatched,
  onCorrect,
  onEscalate,
}) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const statusText = needsAttention
    ? 'Needs attention (simulated)'
    : 'AI checked (simulated)';

  return (
    <View
      style={[styles.card, needsAttention ? styles.attentionCard : styles.checkedCard]}
    >
      <View style={styles.header}>
        {needsAttention ? (
          <AlertTriangle size={20} color={theme.colors.warning} strokeWidth={theme.icon.strokeWidth} />
        ) : (
          <CheckCircle2 size={20} color={theme.colors.success} strokeWidth={theme.icon.strokeWidth} />
        )}
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>Simulated review preview</Text>
          <Text style={styles.title} accessibilityRole="header">
            {statusText}
          </Text>
        </View>
      </View>

      <View style={styles.evidence}>
        <Text style={styles.evidenceTitle}>Demo evidence</Text>
        <Text style={styles.evidenceLine}>
          Required fields present: {presentFieldCount} of {totalFieldCount}
        </Text>
        <Text style={styles.evidenceLine}>
          Low-confidence fields: {lowConfidenceCount}
        </Text>
        <Text style={styles.evidenceLine}>
          Sample drug reference: {drugMatched ? 'Match found' : 'No match found'}
        </Text>
      </View>

      <Text style={styles.disclaimer}>
        No AI model reviewed this image. These demo results are not clinical decisions and are not saved.
      </Text>

      <View style={styles.actions}>
        <Button
          label="Correct details"
          icon={Pencil}
          variant="secondary"
          onPress={onCorrect}
          style={styles.actionButton}
        />
        {needsAttention ? (
          <Button
            label="Escalate"
            variant="dangerSubtle"
            onPress={onEscalate}
            style={styles.actionButton}
          />
        ) : null}
      </View>
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography }) =>
  StyleSheet.create({
    card: {
      padding: spacing.md,
      borderRadius: radius.card,
      borderWidth: 1,
      gap: spacing.md,
    },
    attentionCard: {
      backgroundColor: colors.warningBg,
      borderColor: colors.warningBg,
    },
    checkedCard: {
      backgroundColor: colors.successBg,
      borderColor: colors.successBg,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    headerCopy: { flex: 1, gap: spacing.xxs },
    eyebrow: {
      fontSize: typography.size.caption,
      fontWeight: typography.weight.medium,
      color: colors.muted,
    },
    title: {
      fontSize: 17,
      lineHeight: 22,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.snug,
      color: colors.text,
    },
    evidence: {
      gap: spacing.xxs,
    },
    evidenceTitle: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.semibold,
      color: colors.text,
    },
    evidenceLine: {
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      color: colors.textSecondary,
    },
    disclaimer: {
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      color: colors.textSecondary,
    },
    actions: { flexDirection: 'row', gap: spacing.xs },
    actionButton: { flex: 1 },
  });
