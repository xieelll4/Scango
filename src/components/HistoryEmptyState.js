import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { ScanLine } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import EmptyState from './EmptyState';

/**
 * @param {{
 *   title: string;
 *   subtitle: string;
 *   icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
 *   actionLabel: string;
 *   actionVariant: 'primary' | 'secondary';
 *   onAction: () => void;
 *   showScanIcon?: boolean;
 * }} props
 */
export default function HistoryEmptyState({
  title,
  subtitle,
  icon,
  actionLabel,
  actionVariant,
  onAction,
  showScanIcon = false,
}) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <View style={styles.wrapper}>
      <EmptyState
        icon={icon}
        title={title}
        subtitle={subtitle}
        actionLabel={actionLabel}
        actionVariant={actionVariant}
        actionIcon={showScanIcon ? ScanLine : undefined}
        onAction={onAction}
      />
    </View>
  );
}

const createStyles = ({ spacing }) =>
  StyleSheet.create({
    wrapper: {
      flexGrow: 1,
      justifyContent: 'center',
      paddingHorizontal: spacing.xs,
      paddingVertical: spacing.lg,
    },
  });
