import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../theme/colors';
import Button from './Button';

/**
 * @param {{
 *   disclosure: string;
 *   onConsent: () => void;
 *   onCancel: () => void;
 * }} props
 */
export default function AIUploadConsentCard({ disclosure, onConsent, onCancel }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.card}>
      <View style={styles.heading}>
        <Text style={styles.title} accessibilityRole="header">
          Send this image for extraction?
        </Text>
        <Text style={styles.description}>
          The selected prescription image will be sent for text extraction and data-quality checks only.
          This does not check doses, interactions, or treatment safety.
        </Text>
      </View>

      <View style={styles.detailRow}>
        <Text style={styles.detailTitle}>Image only</Text>
        <Text style={styles.detailDescription}>
          No profile details are attached. You can cancel without sending anything.
        </Text>
      </View>

      <View style={styles.disclosurePanel}>
        <Text style={styles.disclosureTitle}>Service & data handling</Text>
        <Text style={styles.disclosureText}>{disclosure}</Text>
      </View>

      <View style={styles.actions}>
        <Button
          label="Agree & extract fields"
          onPress={onConsent}
          style={styles.actionButton}
          accessibilityLabel="Agree and send image for text extraction"
        />
        <Button
          label="Keep image on device"
          variant="secondary"
          onPress={onCancel}
          style={styles.actionButton}
        />
      </View>
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography }) =>
  StyleSheet.create({
    card: {
      padding: spacing.lg,
      gap: spacing.md,
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.border,
    },
    heading: { gap: spacing.xs },
    title: {
      fontSize: 18,
      lineHeight: 24,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.snug,
      color: colors.text,
    },
    description: {
      fontSize: typography.size.body,
      lineHeight: typography.lineHeight.body,
      color: colors.textSecondary,
    },
    detailRow: {
      gap: 2,
      paddingTop: spacing.md,
      borderTopWidth: 1,
      borderTopColor: colors.divider,
    },
    detailTitle: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.semibold,
      color: colors.text,
    },
    detailDescription: {
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      color: colors.textSecondary,
    },
    disclosurePanel: {
      padding: spacing.sm,
      gap: spacing.xxs,
      borderRadius: radius.control,
      backgroundColor: colors.amberBg,
    },
    disclosureTitle: {
      fontSize: typography.size.caption,
      fontWeight: typography.weight.semibold,
      color: colors.amber,
    },
    disclosureText: {
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.small,
      color: colors.text,
    },
    actions: { gap: spacing.xs },
    actionButton: { width: '100%' },
  });
