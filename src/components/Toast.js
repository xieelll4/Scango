import React, { useEffect, useMemo } from 'react';
import { Animated, Pressable, StyleSheet, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Motion, Shadow, useAppTheme } from '../theme/colors';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { navBottomOffset } from '../utils/navLayout';

/**
 * @param {{
 *   visible: boolean;
 *   message: string;
 *   actionLabel?: string;
 *   onAction?: () => void;
 *   onDismiss: () => void;
 *   duration?: number;
 * }} props
 */
export default function Toast({ visible, message, actionLabel, onAction, onDismiss, duration = 4000 }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const opacity = useMemo(() => new Animated.Value(0), []);
  const translateY = useMemo(() => new Animated.Value(8), []);

  useEffect(() => {
    if (!visible) {
      opacity.setValue(0);
      translateY.setValue(8);
      return undefined;
    }
    Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration: reducedMotion ? 0 : Motion.duration,
        easing: Motion.easing,
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration: reducedMotion ? 0 : Motion.duration,
        easing: Motion.easing,
        useNativeDriver: true,
      }),
    ]).start();
    const timer = setTimeout(onDismiss, duration);
    return () => clearTimeout(timer);
  }, [visible, reducedMotion, opacity, translateY, onDismiss, duration]);

  if (!visible) return null;

  return (
    <Animated.View
      style={[
        styles.container,
        { bottom: theme.layout.bottomNavHeight + navBottomOffset(insets.bottom, theme.layout) + 16 },
        { opacity, transform: [{ translateY }] },
      ]}
      accessible
      accessibilityRole="status"
      accessibilityLiveRegion="polite"
    >
      <Text style={styles.message}>{message}</Text>
      {actionLabel && onAction ? (
        <Pressable
          onPress={onAction}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
        >
          <Text style={styles.action}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    container: {
      position: 'absolute',
      left: spacing.md,
      right: spacing.md,
      minHeight: layout.controlHeight,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingVertical: spacing.xs,
      backgroundColor: colors.elevated,
      borderRadius: radius.card,
      ...Shadow.card,
    },
    message: {
      flex: 1,
      fontSize: typography.size.small,
      color: colors.text,
    },
    action: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.semibold,
      color: colors.primaryDark,
    },
  });
