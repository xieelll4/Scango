import React, { useMemo } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { Shadow, useAppTheme } from '../theme/colors';
import { useModalTransition } from '../hooks/useModalTransition';
import Button from './Button';
import { FILL } from '../theme/fill';

/**
 * @param {{
 *   visible: boolean;
 *   title: string;
 *   message?: string;
 *   confirmLabel?: string;
 *   cancelLabel?: string;
 *   tone?: 'primary' | 'danger';
 *   onConfirm: () => void;
 *   onCancel: () => void;
 * }} props
 */
export default function ConfirmDialog({
  visible,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  tone = 'primary',
  onConfirm,
  onCancel,
}) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // The backdrop fades in while the dialog grows in gently.
  const { rendered, progress, reducedMotion } = useModalTransition(visible);
  const pop = {
    opacity: progress,
    transform: [
      { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [reducedMotion ? 1 : 0.92, 1] }) },
      { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [reducedMotion ? 0 : 12, 0] }) },
    ],
  };

  return (
    <Modal visible={rendered} transparent animationType="none" onRequestClose={onCancel} accessibilityViewIsModal>
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]}>
          <Pressable style={styles.backdropTap} onPress={onCancel} accessibilityLabel="Close dialog" />
        </Animated.View>
        <Animated.View style={[styles.dialog, pop]}>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          <View style={styles.actions}>
            <Button label={cancelLabel} variant="secondary" onPress={onCancel} style={styles.action} />
            <Button
              label={confirmLabel}
              variant={tone === 'danger' ? 'danger' : 'primary'}
              onPress={onConfirm}
              style={styles.action}
            />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.md,
    },
    backdrop: { ...FILL, backgroundColor: colors.overlay },
    backdropTap: { ...FILL },
    dialog: {
      width: '100%',
      maxWidth: 380,
      backgroundColor: colors.elevated,
      borderRadius: radius.card,
      padding: spacing.lg,
      ...Shadow.card,
    },
    title: {
      fontSize: typography.size.section,
      fontWeight: typography.weight.semibold,
      color: colors.text,
    },
    message: {
      fontSize: typography.size.small,
      color: colors.muted,
      lineHeight: typography.lineHeight.small,
      marginTop: spacing.sm,
    },
    actions: {
      flexDirection: 'row',
      gap: spacing.sm,
      marginTop: spacing.lg,
    },
    action: { flex: 1, minWidth: layout.touchTarget * 2 },
  });
