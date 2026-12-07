import React, { useMemo, useState } from 'react';
import { Animated, Modal, View, Text, TextInput, StyleSheet, Pressable } from 'react-native';
import { Save, X } from 'lucide-react-native';
import { Shadow, useAppTheme } from '../theme/colors';
import { useModalTransition } from '../hooks/useModalTransition';
import Button from './Button';
import { FILL } from '../theme/fill';

/**
 * @param {{
 *   visible: boolean;
 *   fieldName: string;
 *   currentValue?: string;
 *   onSave: (value: string) => void;
 *   onCancel: () => void;
 * }} props
 */
export default function EditFieldModal({ visible, fieldName, currentValue, onSave, onCancel }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [text, setText] = useState(currentValue || '');
  const [focused, setFocused] = useState(false);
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
    <Modal
      visible={rendered}
      transparent
      animationType="none"
      onRequestClose={onCancel}
      accessibilityViewIsModal
    >
      <View style={styles.overlay} accessibilityLabel={`Edit ${fieldName}`}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]}>
          <Pressable style={styles.backdropTap} onPress={onCancel} accessibilityLabel="Close editor" />
        </Animated.View>
        <Animated.View style={[styles.modal, pop]}>
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              Edit {fieldName}
            </Text>
            <Pressable
              style={styles.close}
              onPress={onCancel}
              accessibilityRole="button"
              accessibilityLabel="Close editor"
            >
              <X size={theme.icon.size} color={theme.colors.muted} strokeWidth={theme.icon.strokeWidth} />
            </Pressable>
          </View>
          <Text style={styles.fieldLabel}>{fieldName}</Text>
          <TextInput
            style={[styles.input, focused && styles.inputFocused]}
            value={text}
            onChangeText={setText}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            autoCorrect={false}
            accessible
            accessibilityLabel={fieldName}
          />
          <View style={styles.actions}>
            <Button label="Cancel" variant="secondary" onPress={onCancel} style={styles.action} />
            <Button label="Save" icon={Save} onPress={() => onSave(text)} style={styles.action} />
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
      justifyContent: 'center',
      alignItems: 'center',
      padding: spacing.md,
    },
    backdrop: { ...FILL, backgroundColor: colors.overlay },
    backdropTap: { ...FILL },
    modal: {
      width: '100%',
      maxWidth: 400,
      backgroundColor: colors.elevated,
      borderRadius: radius.card,
      padding: spacing.lg,
      ...Shadow.card,
    },
    header: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginBottom: spacing.md,
    },
    title: {
      fontSize: typography.size.section,
      fontWeight: typography.weight.semibold,
      color: colors.text,
    },
    close: {
      width: layout.touchTarget,
      height: layout.touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    fieldLabel: {
      fontSize: typography.size.small,
      color: colors.muted,
      marginBottom: spacing.xs,
    },
    input: {
      minHeight: layout.controlHeight,
      paddingHorizontal: spacing.md,
      fontSize: typography.size.body,
      color: colors.text,
      marginBottom: spacing.lg,
      backgroundColor: colors.surface,
      borderRadius: radius.control,
      ...Shadow.card,
    },
    inputFocused: {
      outlineColor: colors.primary,
      outlineWidth: 2,
      outlineOffset: 2,
      outlineStyle: 'solid',
    },
    actions: { flexDirection: 'row', gap: spacing.md },
    action: { flex: 1 },
  });
