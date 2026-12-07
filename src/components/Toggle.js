import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Shadow, useAppTheme } from '../theme/colors';

/**
 * @param {{
 *   label: string;
 *   checked: boolean;
 *   onChange: (value: boolean) => void;
 *   description?: string;
 * }} props
 */
export default function Toggle({ label, checked, onChange, description }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      onPress={() => onChange(!checked)}
      accessibilityRole="switch"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
    >
      <View style={styles.copy}>
        <Text style={styles.label}>{label}</Text>
        {description ? <Text style={styles.description}>{description}</Text> : null}
      </View>
      <View style={[styles.track, checked && styles.trackOn]}>
        <View style={[styles.thumb, checked && styles.thumbOn]} />
      </View>
    </Pressable>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    row: {
      width: '100%',
      minHeight: layout.touchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      paddingVertical: spacing.sm,
    },
    pressed: { opacity: 0.85 },
    copy: { flex: 1, minWidth: 0 },
    label: {
      fontSize: typography.size.body,
      fontWeight: typography.weight.medium,
      color: colors.text,
    },
    description: {
      fontSize: typography.size.small,
      color: colors.muted,
      marginTop: spacing.xxs,
    },
    track: {
      width: 48,
      height: 28,
      borderRadius: radius.full,
      backgroundColor: colors.divider,
      justifyContent: 'center',
      paddingHorizontal: 3,
    },
    trackOn: { backgroundColor: colors.primary },
    thumb: {
      width: 22,
      height: 22,
      borderRadius: radius.full,
      backgroundColor: colors.elevated,
      ...Shadow.card,
    },
    thumbOn: { transform: [{ translateX: 20 }] },
  });
