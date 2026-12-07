import React, { useMemo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { ChevronLeft } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';

/**
 * Header for screens opened on top of the tabs. It looks the same as
 * AppHeader with a back button, so every screen shares one header style.
 *
 * @param {{
 *   title: string;
 *   subtitle?: string;
 *   onBack?: () => void;
 *   actions?: React.ReactNode;
 * }} props
 */
export default function Header({ title, subtitle, onBack, actions, embedded = false }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={[styles.container, embedded && styles.embedded]}>
      {onBack ? (
        <Pressable
          style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <ChevronLeft size={theme.icon.size} color={theme.colors.text} strokeWidth={theme.icon.strokeWidth} />
        </Pressable>
      ) : null}
      <View style={styles.copy}>
        <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? (
          <Text style={styles.subtitle} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {actions ? <View style={styles.actions}>{actions}</View> : null}
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    // Inside a screen's scroll content, which already has the page padding.
    embedded: { paddingHorizontal: 0, maxWidth: undefined },
    container: {
      width: '100%',
      maxWidth: 540,
      alignSelf: 'center',
      minHeight: layout.appHeaderHeight + spacing.xxs,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: layout.pagePadding,
      backgroundColor: 'transparent',
    },
    iconButton: {
      width: 40,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.full,
      backgroundColor: colors.surface,
    },
    pressed: { opacity: 0.8 },
    copy: { flex: 1, minWidth: 0 },
    title: {
      fontSize: 28,
      lineHeight: 34,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.tight,
      color: colors.text,
    },
    subtitle: {
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      color: colors.muted,
    },
    actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  });
