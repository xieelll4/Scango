import React, { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { animateNextLayout } from '../utils/motion';
import { ChevronDown } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import IconTile from './IconTile';

/**
 * A row that expands to show more detail when tapped.
 * @param {{
 *   icon?: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
 *   iconTone?: 'green' | 'yellow' | 'blue' | 'violet' | 'teal' | 'amber' | 'rose' | 'neutral';
 *   title: string;
 *   subtitle?: string;
 *   tone?: 'default' | 'danger';
 *   defaultOpen?: boolean;
 *   children: React.ReactNode;
 * }} props
 */
export default function CollapsibleRow({
  icon: Icon,
  iconTone,
  title,
  subtitle,
  tone = 'default',
  defaultOpen = false,
  children,
}) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [open, setOpen] = useState(defaultOpen);

  const toggle = () => {
    animateNextLayout(200);
    setOpen((value) => !value);
  };

  return (
    <View>
      <Pressable
        style={({ pressed, hovered }) => [styles.header, (pressed || hovered) && styles.headerActive]}
        onPress={toggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        aria-expanded={open}
        accessibilityLabel={title}
        accessibilityHint={open ? 'Hides the details' : 'Shows the details'}
      >
        {Icon ? <IconTile icon={Icon} tone={iconTone || (tone === 'danger' ? 'rose' : 'neutral')} /> : null}
        <View style={styles.copy}>
          <Text style={[styles.title, tone === 'danger' && styles.titleDanger]}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
        </View>
        <View style={open ? styles.chevronOpen : null}>
          <ChevronDown size={18} color={theme.colors.gray} strokeWidth={2} />
        </View>
      </Pressable>
      {open ? <View style={styles.body}>{children}</View> : null}
    </View>
  );
}

const createStyles = ({ colors, spacing, typography, motion }) =>
  StyleSheet.create({
    header: {
      minHeight: 60,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
      ...(Platform.OS === 'web' ? motion.webTransition : null),
    },
    headerActive: { backgroundColor: colors.surfaceMuted },
    copy: { flex: 1, minWidth: 0, gap: 2 },
    title: {
      fontSize: typography.size.body,
      lineHeight: typography.lineHeight.body,
      fontWeight: typography.weight.semibold,
      color: colors.text,
    },
    titleDanger: { color: colors.red },
    subtitle: {
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      color: colors.muted,
    },
    chevronOpen: { transform: [{ rotate: '180deg' }] },
    body: {
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
      paddingBottom: spacing.md,
    },
  });
