import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { X } from 'lucide-react-native';
import { Shadow, useAppTheme } from '../theme/colors';

/**
 * @param {{
 *   label: string;
 *   selected?: boolean;
 *   onPress?: () => void;
 *   removable?: boolean;
 *   onRemove?: () => void;
 *   accessibilityLabel?: string;
 * }} props
 */
export default function Chip({
  label,
  selected = false,
  onPress,
  removable = false,
  onRemove,
  accessibilityLabel,
}) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [focused, setFocused] = useState(false);

  return (
    <Pressable
      style={({ pressed }) => [
        styles.chip,
        selected && styles.selected,
        pressed && styles.pressed,
        focused && styles.focused,
      ]}
      onPress={removable ? onRemove || onPress : onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={accessibilityLabel || (removable ? `Remove ${label} filter` : label)}
    >
      <Text style={[styles.text, selected && styles.textSelected]} numberOfLines={1}>
        {label}
      </Text>
      {removable ? (
        <X
          size={theme.icon.size}
          color={selected ? theme.colors.primaryDark : theme.colors.muted}
          strokeWidth={theme.icon.strokeWidth}
        />
      ) : null}
    </Pressable>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    chip: {
      minHeight: 40,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      backgroundColor: colors.surface,
      borderRadius: radius.full,
      ...Shadow.card,
    },
    selected: {
      minHeight: layout.controlHeight - 8,
      backgroundColor: colors.primarySoft,
    },
    pressed: { opacity: 0.85 },
    focused: {
      outlineColor: colors.primary,
      outlineWidth: 2,
      outlineOffset: 2,
      outlineStyle: 'solid',
    },
    text: {
      fontSize: typography.size.small,
      color: colors.muted,
      maxWidth: 180,
    },
    textSelected: {
      color: colors.primaryDark,
      fontWeight: typography.weight.medium,
    },
  });
