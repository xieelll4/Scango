import React, { useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Shadow, useAppTheme } from '../theme/colors';

/**
 * @param {{
 *   children: React.ReactNode;
 *   style?: import('react-native').StyleProp<import('react-native').ViewStyle>;
 *   onPress?: () => void;
 *   accessibilityLabel?: string;
 * }} props
 */
export default function Card({ children, style, onPress, accessibilityLabel }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  if (onPress) {
    return (
      <Pressable
        style={({ pressed }) => [styles.card, pressed && styles.pressed, style]}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
      >
        {children}
      </Pressable>
    );
  }

  return <View style={[styles.card, style]}>{children}</View>;
}

const createStyles = ({ colors, radius, layout }) =>
  StyleSheet.create({
    card: {
      width: '100%',
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: layout.cardPadding,
      ...Shadow.card,
    },
    pressed: { opacity: 0.9 },
  });
