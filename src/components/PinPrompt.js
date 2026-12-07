import React, { useMemo, useState } from 'react';
import { Animated, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { LockKeyhole } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { useT } from '../i18n';
import { useModalTransition } from '../hooks/useModalTransition';
import { FILL } from '../theme/fill';
import Button from './Button';

/**
 * Asks for a PIN. `onSubmit(pin)` returns an error message to show, or
 * nothing when the PIN was accepted.
 * @param {{ visible: boolean, title: string, message?: string, confirmLabel?: string,
 *   onSubmit: (pin: string) => Promise<string|void> | string | void, onCancel: () => void }} props
 */
export default function PinPrompt({ visible, title, message, confirmLabel, onSubmit, onCancel }) {
  const theme = useAppTheme();
  const t = useT();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const close = () => {
    setPin('');
    setError('');
    onCancel();
  };

  const submit = async () => {
    if (!pin) return;
    setBusy(true);
    try {
      const problem = await onSubmit(pin);
      if (problem) {
        setError(problem);
        setPin('');
      } else {
        setPin('');
        setError('');
      }
    } finally {
      setBusy(false);
    }
  };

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
    <Modal visible={rendered} transparent animationType="none" onRequestClose={close} accessibilityViewIsModal>
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]}>
          <Pressable style={FILL} onPress={close} accessibilityLabel={t('common.cancel')} />
        </Animated.View>
        <Animated.View style={[styles.dialog, pop]}>
          <View style={styles.icon}>
            <LockKeyhole size={22} color={theme.colors.primary} strokeWidth={2} />
          </View>
          <Text style={styles.title} accessibilityRole="header">
            {title}
          </Text>
          {message ? <Text style={styles.message}>{message}</Text> : null}
          <TextInput
            style={styles.input}
            value={pin}
            onChangeText={(value) => setPin(value.replace(/\D/g, '').slice(0, 8))}
            keyboardType="number-pad"
            secureTextEntry
            autoFocus
            maxLength={8}
            placeholder="••••"
            placeholderTextColor={theme.colors.muted}
            onSubmitEditing={submit}
            accessibilityLabel={t('pin.label')}
            textContentType="oneTimeCode"
          />
          {error ? (
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <View style={styles.actions}>
            <Button label={t('common.cancel')} variant="secondary" onPress={close} style={styles.flex} />
            <Button
              label={confirmLabel || t('common.confirm')}
              onPress={submit}
              loading={busy}
              disabled={pin.length < 4 || busy}
              style={styles.flex}
            />
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const createStyles = ({ colors, spacing, radius, typography }) =>
  StyleSheet.create({
    overlay: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
    backdrop: { ...FILL, backgroundColor: colors.overlay },
    dialog: {
      width: '100%',
      maxWidth: 360,
      backgroundColor: colors.elevated,
      borderRadius: radius.xl || 24,
      padding: spacing.lg,
      gap: spacing.sm,
      alignItems: 'center',
    },
    icon: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.primarySoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    title: {
      fontSize: typography.size.subtitle,
      lineHeight: typography.lineHeight.subtitle,
      fontWeight: typography.weight.bold,
      color: colors.text,
      textAlign: 'center',
    },
    message: { fontSize: typography.size.small, lineHeight: typography.lineHeight.small, color: colors.muted, textAlign: 'center' },
    input: {
      alignSelf: 'stretch',
      height: 56,
      borderRadius: radius.md,
      borderWidth: 1.5,
      borderColor: colors.border,
      backgroundColor: colors.background,
      textAlign: 'center',
      fontSize: 26,
      letterSpacing: 10,
      color: colors.text,
      marginTop: spacing.xs,
    },
    error: { color: colors.red, fontSize: typography.size.small, fontWeight: typography.weight.semibold },
    actions: { flexDirection: 'row', gap: spacing.xs, alignSelf: 'stretch', marginTop: spacing.xs },
    flex: { flex: 1 },
  });
