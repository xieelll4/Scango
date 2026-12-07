import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text } from 'react-native';
import { useAppTheme } from '../theme/colors';

/**
 * @param {{
 *   label: string;
 *   onPress?: () => void;
 *   variant?: 'primary' | 'secondary' | 'text' | 'ghost' | 'danger' | 'dangerSubtle';
 *   icon?: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
 *   disabled?: boolean;
 *   loading?: boolean;
 *   style?: import('react-native').StyleProp<import('react-native').ViewStyle>;
 *   accessibilityLabel?: string;
 * }} props
 */
export default function Button({
  label,
  onPress,
  variant = 'primary',
  icon: Icon,
  disabled = false,
  loading = false,
  style,
  accessibilityLabel,
}) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [focused, setFocused] = useState(false);
  const blocked = disabled || loading;
  const textVariant = variant === 'ghost' ? 'text' : variant;

  return (
    <Pressable
      style={({ pressed }) => [
        styles.button,
        styles[textVariant],
        pressed && !blocked && styles[`${textVariant}Pressed`],
        pressed && !blocked && styles.pressScale,
        focused && styles.focused,
        blocked && styles.disabled,
        style,
      ]}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      disabled={blocked}
      accessibilityRole="button"
      accessibilityState={{ disabled: blocked }}
      accessibilityLabel={accessibilityLabel || label}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={
            textVariant === 'danger'
              ? theme.colors.white
              : textVariant === 'primary'
              ? theme.colors.onPrimary
              : textVariant === 'dangerSubtle'
                ? theme.colors.red
                : theme.colors.primaryDark
          }
        />
      ) : Icon ? (
        <Icon
          size={theme.icon.size}
          color={
            textVariant === 'danger'
              ? theme.colors.white
              : textVariant === 'primary'
              ? theme.colors.onPrimary
              : textVariant === 'dangerSubtle'
                ? theme.colors.red
                : textVariant === 'secondary'
                  ? theme.colors.text
                  : theme.colors.primaryDark
          }
          strokeWidth={theme.icon.strokeWidth}
        />
      ) : null}
      <Text style={[styles.labelText, styles[`${textVariant}Text`]]}>{label}</Text>
    </Pressable>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout, motion }) =>
  StyleSheet.create({
    button: {
      minHeight: layout.controlHeight,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.lg,
      borderRadius: radius.full,
      ...(Platform.OS === 'web' ? motion.webTransition : null),
    },
    pressScale: { transform: [{ scale: 0.98 }] },
    primary: {
      backgroundColor: colors.primaryAction,
    },
    primaryPressed: { backgroundColor: colors.primaryActionPressed },
    secondary: {
      backgroundColor: colors.elevated,
      borderWidth: 1,
      borderColor: colors.borderStrong,
    },
    secondaryPressed: { backgroundColor: colors.primarySoft },
    danger: { backgroundColor: colors.dangerAction },
    dangerPressed: { backgroundColor: colors.dangerActionPressed },
    dangerSubtle: { backgroundColor: colors.redBg },
    dangerSubtlePressed: { opacity: 0.8 },
    text: { backgroundColor: 'transparent', paddingHorizontal: spacing.sm },
    textPressed: { backgroundColor: colors.primarySoft },
    focused: {
      outlineColor: colors.primary,
      outlineWidth: 2,
      outlineOffset: 2,
      outlineStyle: 'solid',
    },
    disabled: { opacity: 0.55 },
    labelText: {
      fontSize: typography.size.body,
      fontWeight: typography.weight.semibold,
    },
    primaryText: { color: colors.onPrimary },
    secondaryText: { color: colors.text },
    dangerText: { color: colors.white },
    dangerSubtleText: { color: colors.red },
    textText: { color: colors.primaryDark },
  });
