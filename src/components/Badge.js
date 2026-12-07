import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../theme/colors';

/**
 * @param {{
 *   label: string;
 *   tone?: 'primary' | 'reviewed' | 'warning' | 'error' | 'neutral';
 *   variant?: 'soft' | 'text';
 *   icon?: (() => React.ReactNode) | React.ReactNode;
 *   style?: import('react-native').StyleProp<import('react-native').ViewStyle>;
 * }} props
 */
export default function Badge({ label, tone = 'neutral', variant = 'soft', icon, style }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme, variant), [theme, variant]);
  const textOnly = variant === 'text';
  const renderedIcon = typeof icon === 'function' ? icon() : icon;

  return (
    <View
      style={[styles.badge, textOnly && styles.textBadge, !textOnly && styles[tone], style]}
      accessible
      accessibilityLabel={label}
    >
      {renderedIcon || null}
      <Text style={[styles.text, styles[`${tone}Text`]]}>{label}</Text>
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography }, variant) =>
  StyleSheet.create({
    badge: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xxs,
      paddingHorizontal: variant === 'text' ? 0 : spacing.xs,
      paddingVertical: variant === 'text' ? 0 : spacing.xxs,
      borderRadius: radius.full,
    },
    textBadge: { backgroundColor: 'transparent' },
    primary: { backgroundColor: colors.primarySoft },
    reviewed: { backgroundColor: colors.successBg },
    warning: { backgroundColor: colors.amberBg },
    error: { backgroundColor: colors.redBg },
    neutral: { backgroundColor: colors.surfaceMuted },
    text: {
      fontSize: typography.size.caption,
      fontWeight: typography.weight.medium,
    },
    primaryText: { color: colors.primaryDark },
    reviewedText: { color: colors.success },
    warningText: { color: colors.amber },
    errorText: { color: colors.red },
    neutralText: { color: colors.muted },
  });
