import React, { useMemo } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, X } from 'lucide-react-native';
import { Shadow, useAppTheme } from '../theme/colors';
import { useModalTransition } from '../hooks/useModalTransition';
import { FILL } from '../theme/fill';

/**
 * @param {{
 *   visible: boolean;
 *   title: string;
 *   message?: string;
 *   options?: Array<{
 *     label: string;
 *     value?: string;
 *     selected?: boolean;
 *     tone?: 'default' | 'danger';
 *     disabled?: boolean;
 *     keepOpen?: boolean;
 *     onPress: () => void;
 *   }>;
 *   children?: React.ReactNode;
 *   onClose: () => void;
 * }} props
 */
export default function BottomSheet({ visible, title, message, options = [], children, onClose }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  // The backdrop fades in while the sheet slides up from the bottom edge.
  const { rendered, progress, reducedMotion } = useModalTransition(visible);
  const slide = {
    transform: [
      { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [reducedMotion ? 0 : 420, 0] }) },
    ],
    opacity: reducedMotion ? progress : 1,
  };

  return (
    <Modal visible={rendered} transparent animationType="none" onRequestClose={onClose} accessibilityViewIsModal>
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]}>
          <Pressable style={styles.backdropTap} onPress={onClose} accessibilityLabel="Close dialog" />
        </Animated.View>
        <Animated.View style={[styles.sheet, { paddingBottom: insets.bottom + 16 }, slide]}>
          <View style={styles.header}>
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
            <Pressable
              style={styles.close}
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close dialog"
            >
              <X size={theme.icon.size} color={theme.colors.muted} strokeWidth={theme.icon.strokeWidth} />
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {message ? <Text style={styles.message}>{message}</Text> : null}
            {children}
            {options.map((option) => (
              <Pressable
                key={option.value || option.label}
                style={({ pressed }) => [
                  styles.option,
                  pressed && !option.disabled && styles.optionPressed,
                  option.disabled && styles.optionDisabled,
                ]}
                onPress={() => {
                  option.onPress();
                  if (!option.keepOpen) onClose();
                }}
                disabled={option.disabled}
                accessibilityRole="button"
                accessibilityLabel={option.label}
                accessibilityState={{ selected: Boolean(option.selected), disabled: Boolean(option.disabled) }}
              >
                <Text
                  style={[
                    styles.optionText,
                    option.selected && styles.optionTextSelected,
                    option.tone === 'danger' && styles.optionTextDanger,
                  ]}
                >
                  {option.label}
                </Text>
                {option.selected ? (
                  <Check size={theme.icon.size} color={theme.colors.primaryDark} strokeWidth={theme.icon.strokeWidth} />
                ) : null}
              </Pressable>
            ))}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    overlay: {
      flex: 1,
      justifyContent: 'flex-end',
    },
    backdrop: { ...FILL, backgroundColor: colors.overlay },
    backdropTap: { ...FILL },
    sheet: {
      backgroundColor: colors.elevated,
      borderTopLeftRadius: radius.sheet,
      borderTopRightRadius: radius.sheet,
      maxHeight: '82%',
      ...Shadow.nav,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.md,
      paddingTop: spacing.sm,
      paddingBottom: spacing.xs,
    },
    title: {
      fontSize: typography.size.section,
      fontWeight: typography.weight.semibold,
      color: colors.text,
      flex: 1,
    },
    close: {
      width: layout.touchTarget,
      height: layout.touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
    },
    content: {
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.sm,
    },
    message: {
      fontSize: typography.size.small,
      color: colors.muted,
      lineHeight: typography.lineHeight.small,
      marginBottom: spacing.sm,
    },
    option: {
      minHeight: layout.touchTarget,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.sm,
      borderBottomWidth: layout.hairline,
      borderBottomColor: colors.divider,
    },
    optionPressed: { backgroundColor: colors.primarySoft },
    optionDisabled: { opacity: 0.5 },
    optionText: {
      fontSize: typography.size.body,
      color: colors.text,
    },
    optionTextSelected: {
      color: colors.primaryDark,
      fontWeight: typography.weight.semibold,
    },
    optionTextDanger: { color: colors.red },
  });
