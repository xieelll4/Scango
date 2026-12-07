import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AlertCircle, AlertTriangle, Check, Clock, Info } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { getStatusConfig } from '../utils/statusUtils';
import Badge from './Badge';

function getStatusIcon(status, color, strokeWidth) {
  switch (status) {
    case 'Reviewed':
      return <Check size={14} color={color} strokeWidth={strokeWidth} />;
    case 'Flagged':
      return <AlertTriangle size={14} color={color} strokeWidth={strokeWidth} />;
    case 'Processing':
      return <Clock size={14} color={color} strokeWidth={strokeWidth} />;
    case 'Example':
      return <Info size={14} color={color} strokeWidth={strokeWidth} />;
    case 'Needs Review':
    default:
      return <AlertCircle size={14} color={color} strokeWidth={strokeWidth} />;
  }
}

/**
 * @param {{ status: string; textOnly?: boolean }} props
 */
export default function StatusBadge({ status, textOnly = false }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const config = getStatusConfig(status, theme.colors);
  const strokeWidth = theme.icon.strokeWidth;

  if (textOnly) {
    return (
      <View
        style={styles.inline}
        accessible
        accessibilityLabel={`Status: ${config.label}`}
      >
        {getStatusIcon(status, config.text, strokeWidth)}
        <Text style={[styles.text, { color: config.text }]}>
          {config.label}
        </Text>
      </View>
    );
  }

  return (
    <Badge
      label={config.label}
      tone={config.tone}
      variant="soft"
      icon={() => getStatusIcon(status, config.text, strokeWidth)}
    />
  );
}

const createStyles = ({ typography }) =>
  StyleSheet.create({
    inline: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    text: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.medium,
      lineHeight: typography.lineHeight.small,
    },
  });
