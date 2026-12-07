import React, { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { FileText } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import Button from './Button';

/**
 * The one empty-state style used across the app: a tinted icon circle, a short
 * title and line of help, then an optional pill button and/or text link.
 *
 * @param {{
 *   title: string;
 *   subtitle?: string;
 *   icon?: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }> | null;
 *   tone?: 'green' | 'yellow' | 'blue' | 'violet' | 'teal' | 'amber' | 'rose';
 *   textLink?: string;
 *   onTextLink?: () => void;
 *   textLinkAccessibilityHint?: string;
 *   actionLabel?: string;
 *   onAction?: () => void;
 *   actionVariant?: 'primary' | 'secondary';
 *   actionIcon?: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
 *   secondaryActionLabel?: string;
 *   onSecondaryAction?: () => void;
 *   align?: 'center' | 'left';
 * }} props
 */
export default function EmptyState({
  title,
  subtitle,
  icon: Icon = FileText,
  tone = 'green',
  textLink,
  onTextLink,
  textLinkAccessibilityHint,
  actionLabel,
  onAction,
  actionVariant = 'primary',
  actionIcon,
  secondaryActionLabel,
  onSecondaryAction,
  align = 'center',
}) {
  const theme = useAppTheme();
  const isLeft = align === 'left';
  const styles = useMemo(() => createStyles(theme, isLeft), [theme, isLeft]);
  const [focused, setFocused] = useState(false);
  const accent = theme.colors.accents[tone] || theme.colors.accents.green;

  return (
    <View style={styles.container}>
      {Icon ? (
        <View style={[styles.iconCircle, { backgroundColor: accent.bg }]}>
          <Icon size={26} color={accent.fg} strokeWidth={1.9} />
        </View>
      ) : null}
      <View style={styles.copy}>
        <Text style={styles.title} accessibilityRole="header">
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {actionLabel && onAction ? (
        <Button
          label={actionLabel}
          onPress={onAction}
          variant={actionVariant}
          icon={actionIcon}
          style={styles.action}
        />
      ) : null}
      {secondaryActionLabel && onSecondaryAction ? (
        <Button
          label={secondaryActionLabel}
          onPress={onSecondaryAction}
          variant="secondary"
          style={styles.action}
        />
      ) : null}
      {textLink && onTextLink ? (
        <Pressable
          style={({ pressed, hovered }) => [
            styles.linkButton,
            hovered && styles.linkHovered,
            pressed && styles.linkPressed,
            focused && styles.focused,
          ]}
          onPress={onTextLink}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          accessibilityRole="button"
          accessibilityLabel={textLink}
          accessibilityHint={textLinkAccessibilityHint}
        >
          <Text style={styles.linkText}>{textLink}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const createStyles = ({ colors, spacing, typography, radius, motion }, isLeft) =>
  StyleSheet.create({
    container: {
      alignItems: isLeft ? 'flex-start' : 'center',
      justifyContent: 'center',
      paddingVertical: spacing.xl,
      paddingHorizontal: spacing.md,
      gap: spacing.sm,
    },
    iconCircle: {
      width: 60,
      height: 60,
      borderRadius: 30,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: spacing.xxs,
    },
    copy: {
      alignItems: isLeft ? 'flex-start' : 'center',
      gap: spacing.xxs,
    },
    title: {
      fontSize: 18,
      lineHeight: 24,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.snug,
      color: colors.text,
      textAlign: isLeft ? 'left' : 'center',
    },
    subtitle: {
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      color: colors.muted,
      textAlign: isLeft ? 'left' : 'center',
      maxWidth: 300,
    },
    action: {
      marginTop: spacing.xs,
      minWidth: 200,
    },
    linkButton: {
      minHeight: 44,
      justifyContent: 'center',
      paddingHorizontal: spacing.sm,
      borderRadius: radius.full,
      ...(Platform.OS === 'web' ? motion.webTransition : null),
    },
    linkHovered: { opacity: 0.8 },
    linkPressed: { opacity: 0.65 },
    linkText: {
      fontSize: typography.size.body,
      fontWeight: typography.weight.semibold,
      color: colors.primary,
    },
    focused: {
      outlineColor: colors.primary,
      outlineWidth: 2,
      outlineOffset: 2,
      outlineStyle: 'solid',
    },
  });
