import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../theme/colors';

/**
 * @param {{
 *   options: Array<{ value: string; label: string; count?: number }>;
 *   value: string;
 *   onChange: (value: string) => void;
 *   label: string;
 * }} props
 */
export default function SegmentedControl({ options, value, onChange, label }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [focused, setFocused] = useState(null);

  return (
    <View
      style={styles.track}
      accessible
      accessibilityRole="tablist"
      accessibilityLabel={label}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            style={[
              styles.tab,
              active && styles.tabActive,
              focused === option.value && styles.tabFocused,
            ]}
            onPress={() => onChange(option.value)}
            onFocus={() => setFocused(option.value)}
            onBlur={() => setFocused(null)}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${option.label}${typeof option.count === 'number' ? `, ${option.count}` : ''}`}
          >
            <Text style={[styles.label, active && styles.labelActive]} numberOfLines={1}>
              {option.label}
            </Text>
            {typeof option.count === 'number' ? (
              <Text style={[styles.count, active && styles.countActive]}>{option.count}</Text>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography }) =>
  StyleSheet.create({
    track: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      padding: 3,
      borderRadius: radius.control,
      backgroundColor: colors.surfaceMuted,
    },
    tab: {
      flex: 1,
      minHeight: 36,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.control - 3,
    },
    tabActive: {
      backgroundColor: colors.elevated,
    },
    tabFocused: {
      outlineColor: colors.primary,
      outlineWidth: 2,
      outlineOffset: 2,
      outlineStyle: 'solid',
    },
    label: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.medium,
      color: colors.muted,
    },
    labelActive: {
      color: colors.text,
      fontWeight: typography.weight.semibold,
    },
    count: {
      fontSize: typography.size.small,
      color: colors.muted,
      ...typography.numeric,
    },
    countActive: { color: colors.text },
  });
