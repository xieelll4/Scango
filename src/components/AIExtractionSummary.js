import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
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

  return (
    <View style={styles.card}>
      <Text style={styles.title} accessibilityRole="header">
        {needsChecking ? 'Review before confirming' : 'Fields extracted'}
      </Text>
      <Text style={styles.summary}>
        {presentFieldCount} of {totalFieldCount} fields found
        {needsChecking ? (
          <Text style={styles.attention}>
            {' · '}
            {fieldsToVerifyCount} need checking
          </Text>
        ) : null}
      </Text>

      {warnings.length > 0 ? (
        <View style={styles.warningList}>
          <Text style={styles.warningHeading}>Image quality notes</Text>
          {warnings.map((warning, index) => (
            <Text key={`${index}-${warning}`} style={styles.warningText}>
              • {warning}
            </Text>
          ))}
        </View>
      ) : null}

      <Text style={styles.disclaimer}>
        Compare every value with the original. Extraction scores are not clinical accuracy and do not assess medication safety.
      </Text>
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography }) =>
  StyleSheet.create({
    card: {
      padding: spacing.md,
      gap: spacing.xs,
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    title: {
      fontSize: 17,
      lineHeight: 22,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.snug,
      color: colors.text,
    },
    summary: {
      fontSize: typography.size.body,
      lineHeight: typography.lineHeight.body,
      color: colors.textSecondary,
      ...typography.numeric,
    },
    attention: {
      color: colors.amber,
      fontWeight: typography.weight.semibold,
    },
    warningList: {
      marginTop: spacing.xxs,
      padding: spacing.sm,
      gap: spacing.xxs,
      borderRadius: radius.control,
      backgroundColor: colors.amberBg,
    },
    warningHeading: {
      fontSize: typography.size.caption,
      fontWeight: typography.weight.semibold,
      color: colors.amber,
    },
    warningText: {
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.small,
      color: colors.text,
    },
    disclaimer: {
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      color: colors.muted,
    },
  });
