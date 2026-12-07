import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Bell, ChevronLeft } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import LogoMark from './LogoMark';
import Avatar, { getInitials } from './Avatar';

export { getInitials };

const todayLabel = () =>
  new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

/**
 * @param {{
 *   title?: string;
 *   actions?: React.ReactNode;
 *   onNotification?: () => void;
 *   onProfile?: () => void;
 *   userName?: string;
 *   hasUnread?: boolean;
 *   showBack?: boolean;
 *   onBack?: () => void;
 *   compactBrand?: boolean;
 *   embedded?: boolean;
 * }} props
 */
export default function AppHeader({
  title = 'Prescription Reader',
  actions,
  onNotification,
  onProfile,
  userName,
  hasUnread = false,
  showBack = false,
  onBack,
  compactBrand = false,
  embedded = false,
}) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [focusedAction, setFocusedAction] = useState(null);

  return (
    <View style={[styles.container, embedded && styles.embedded]}>
      <View style={styles.brand}>
        {showBack && onBack ? (
          <Pressable
            style={({ pressed }) => [
              styles.iconButton,
              pressed && styles.pressed,
              focusedAction === 'back' && styles.focused,
            ]}
            onPress={onBack}
            onFocus={() => setFocusedAction('back')}
            onBlur={() => setFocusedAction(null)}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <ChevronLeft size={theme.icon.size} color={theme.colors.text} strokeWidth={theme.icon.strokeWidth} />
          </Pressable>
        ) : compactBrand ? (
          <LogoMark size={38} />
        ) : null}
        {compactBrand ? (
          <View style={styles.brandCopy}>
            <Text style={styles.compactTitle} numberOfLines={1} accessibilityRole="header">
              {title}
            </Text>
            <Text style={styles.brandDate} numberOfLines={1}>
              {todayLabel()}
            </Text>
          </View>
        ) : (
          <Text style={styles.title} numberOfLines={1} accessibilityRole="header">
            {title}
          </Text>
        )}
      </View>
      <View style={styles.actions}>
        {actions ? <View style={styles.extraActions}>{actions}</View> : null}
        {onNotification ? (
          <Pressable
            style={({ pressed }) => [
              styles.ring,
              pressed && styles.pressed,
              focusedAction === 'notifications' && styles.focused,
            ]}
            onPress={onNotification}
            onFocus={() => setFocusedAction('notifications')}
            onBlur={() => setFocusedAction(null)}
            accessibilityRole="button"
            accessibilityLabel={hasUnread ? 'Notifications, unread' : 'Notifications'}
          >
            <View style={styles.ringFill}>
              <Bell size={19} color={theme.colors.text} strokeWidth={theme.icon.strokeWidth} />
              {hasUnread ? <View style={styles.notificationDot} /> : null}
            </View>
          </Pressable>
        ) : null}
        {onProfile ? (
          <Pressable
            style={({ pressed }) => [
              styles.ring,
              pressed && styles.pressed,
              focusedAction === 'profile' && styles.focusedAvatar,
            ]}
            onPress={onProfile}
            onFocus={() => setFocusedAction('profile')}
            onBlur={() => setFocusedAction(null)}
            hitSlop={4}
            accessibilityRole="button"
            accessibilityLabel={`Profile of ${userName || 'Pharmacist'}`}
          >
            <Avatar name={userName || 'Pharmacist'} size={40} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

const RING_SIZE = 47;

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
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: layout.pagePadding,
      backgroundColor: 'transparent',
      position: 'relative',
    },
    brand: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      flexShrink: 1,
      marginRight: spacing.sm,
    },
    title: {
      fontSize: 28,
      lineHeight: 34,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.tight,
      color: colors.text,
      flexShrink: 1,
    },
    brandCopy: { flexShrink: 1, minWidth: 0 },
    compactTitle: {
      fontSize: 17,
      lineHeight: 22,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.snug,
      color: colors.text,
    },
    brandDate: {
      fontSize: typography.size.caption,
      lineHeight: 16,
      fontWeight: typography.weight.medium,
      color: colors.muted,
    },
    actions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      flexShrink: 0,
    },
    extraActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xxs,
      marginRight: spacing.xxs,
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
    focused: {
      outlineColor: colors.primary,
      outlineWidth: 2,
      outlineOffset: 2,
      outlineStyle: 'solid',
    },
    focusedAvatar: {
      outlineColor: colors.primary,
      outlineWidth: 2,
      outlineOffset: 2,
      outlineStyle: 'solid',
    },
    notificationDot: {
      position: 'absolute',
      top: 8,
      right: 9,
      width: 9,
      height: 9,
      borderRadius: radius.full,
      backgroundColor: colors.red,
      borderWidth: 2,
      borderColor: colors.surface,
    },
    // A thin outer ring, with a small gap, around the bell and profile circles.
    ring: {
      width: RING_SIZE,
      height: RING_SIZE,
      padding: 2,
      borderRadius: radius.full,
      borderWidth: 1.5,
      borderColor: colors.borderStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ringFill: {
      width: 40,
      height: 40,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
  });
