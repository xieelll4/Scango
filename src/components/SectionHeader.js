import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../theme/colors';

/**
 * The one section title style: bold title on the left, optional link on the right.
 *
 * @param {{
 *   title: string;
 *   actionLabel?: string;
 *   onAction?: () => void;
 *   actionAccessibilityLabel?: string;
 * }} props
 */
export default function SectionHeader({ title, actionLabel, onAction, actionAccessibilityLabel }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.row}>
      <Text style={styles.title} accessibilityRole="header" numberOfLines={1}>
        {title}
      </Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          hitSlop={8}
          style={({ pressed, hovered }) => [styles.action, (pressed || hovered) && styles.actionActive]}
          accessibilityRole="button"
          accessibilityLabel={actionAccessibilityLabel || actionLabel}
        >
          <Text style={styles.actionText}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const createStyles = ({ colors, spacing, typography }) =>
  StyleSheet.create({
    row: {
      minHeight: 32,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
    },
    title: {
      flexShrink: 1,
      fontSize: 18,
      lineHeight: 24,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.snug,
      color: colors.text,
    },
    action: { minHeight: 32, justifyContent: 'center' },
    actionActive: { opacity: 0.7 },
    actionText: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.semibold,
      color: colors.primary,
    },
  });
