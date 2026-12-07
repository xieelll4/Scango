import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';

/**
 * @param {{
 *   title: string;
 *   subtitle?: string;
 *   right?: React.ReactNode;
 *   icon?: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
 *   showChevron?: boolean;
 *   danger?: boolean;
 *   divider?: boolean;
 *   onPress?: () => void;
 *   accessibilityLabel?: string;
 * }} props
 */
export default function ListRow({
  title,
  subtitle,
  right,
  icon: Icon,
  showChevron = false,
  danger = false,
  divider = false,
  onPress,
  accessibilityLabel,
}) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [focused, setFocused] = useState(false);
  const content = (
    <>
      <View style={styles.copy}>
        <Text style={[styles.title, danger && styles.danger]} numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
      {showChevron ? (
        <ChevronRight size={theme.icon.size} color={theme.colors.muted} strokeWidth={theme.icon.strokeWidth} />
      ) : null}
    </>
  );

  if (!onPress) {
    return (
      <View style={[styles.row, divider && styles.divider]} accessible accessibilityLabel={accessibilityLabel || title}>
        {Icon ? (
          <Icon size={theme.icon.size} color={theme.colors.muted} strokeWidth={theme.icon.strokeWidth} />
        ) : null}
        {content}
      </View>
    );
  }

  return (
    <Pressable
      style={({ pressed }) => [
        styles.row,
        divider && styles.divider,
        pressed && styles.pressed,
        focused && styles.focused,
      ]}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
    >
      {Icon ? (
        <Icon size={theme.icon.size} color={theme.colors.muted} strokeWidth={theme.icon.strokeWidth} />
      ) : null}
      {content}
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
      gap: spacing.sm,
      paddingVertical: spacing.sm,
      borderRadius: radius.control,
    },
    divider: {
      borderBottomWidth: layout.hairline,
      borderBottomColor: colors.divider,
      borderRadius: 0,
    },
    pressed: { backgroundColor: colors.primarySoft },
    focused: {
      outlineColor: colors.primary,
      outlineWidth: 2,
      outlineOffset: 2,
      outlineStyle: 'solid',
    },
    copy: { flex: 1, minWidth: 0 },
    title: {
      fontSize: typography.size.body,
      fontWeight: typography.weight.medium,
      color: colors.text,
    },
    danger: { color: colors.red },
    subtitle: {
      fontSize: typography.size.small,
      color: colors.muted,
      marginTop: spacing.xxs,
      lineHeight: typography.lineHeight.small,
    },
    right: { flexShrink: 0, alignItems: 'flex-end' },
  });
