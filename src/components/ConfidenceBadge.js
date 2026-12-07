import React, { useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useAppTheme } from '../theme/colors';
import { getConfidenceColor, getConfidenceLabel } from '../utils/confidenceUtils';

/**
 * @param {{ confidence: number; showLabel?: boolean }} props
 */
export default function ConfidenceBadge({ confidence, showLabel = true }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const color = getConfidenceColor(confidence, theme.colors);
  const label = getConfidenceLabel(confidence);

  return (
    <View style={styles.container} accessible accessibilityLabel={`Confidence ${confidence} percent, ${label}`}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.text, { color }]}>{confidence}%</Text>
      {showLabel ? <Text style={styles.label}>{label}</Text> : null}
    </View>
  );
}

const createStyles = ({ colors, radius, spacing, typography }) =>
  StyleSheet.create({
    container: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    dot: { width: 6, height: 6, borderRadius: radius.full },
    text: {
      fontSize: typography.size.body,
      fontWeight: typography.weight.medium,
      ...typography.numeric,
    },
    label: { fontSize: typography.size.small, color: colors.muted },
  });
