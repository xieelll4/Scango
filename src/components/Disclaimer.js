import React, { useMemo, useState } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { Info, X } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';

let dismissedThisSession = false;

/**
 * @param {{
 *   compact?: boolean;
 *   dismissible?: boolean;
 *   message?: string;
 * }} props
 */
export default function Disclaimer({ compact = false, dismissible = true, message }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [dismissed, setDismissed] = useState(dismissedThisSession);
  const text = message || 'Always verify against the original prescription.';

  if (dismissed) return null;

  const dismiss = () => {
    dismissedThisSession = true;
    setDismissed(true);
  };

  return (
    <View
      style={[styles.container, compact && styles.compactContainer]}
      accessible
      accessibilityLabel={`Verification notice: ${text}`}
    >
      <Info size={16} color={theme.colors.amber} strokeWidth={theme.icon.strokeWidth} />
      <Text style={[styles.text, compact && styles.compact]} numberOfLines={2}>
        {text}
      </Text>
      {dismissible ? (
        <Pressable
          style={styles.close}
          onPress={dismiss}
          accessibilityRole="button"
          accessibilityLabel="Dismiss verification notice"
        >
          <X size={16} color={theme.colors.muted} strokeWidth={theme.icon.strokeWidth} />
        </Pressable>
      ) : null}
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    container: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      minHeight: 40,
      paddingLeft: spacing.sm,
      paddingVertical: spacing.xxs,
      backgroundColor: colors.amberBg,
      borderRadius: radius.control,
    },
    compactContainer: {
      minHeight: 40,
      paddingVertical: 0,
    },
    text: {
      flex: 1,
      fontSize: typography.size.small,
      fontWeight: typography.weight.medium,
      color: colors.text,
    },
    compact: { paddingVertical: 0 },
    close: {
      width: layout.touchTarget,
      height: 40,
      alignItems: 'center',
      justifyContent: 'center',
    },
  });
