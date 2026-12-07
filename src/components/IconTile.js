import React from 'react';
import { View } from 'react-native';
import { useAppTheme } from '../theme/colors';

/**
 * A row icon on a small rounded, tinted tile (used in Settings and lists).
 *
 * @param {{
 *   icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;
 *   tone?: 'green' | 'yellow' | 'blue' | 'violet' | 'teal' | 'amber' | 'rose' | 'neutral';
 *   size?: number;
 * }} props
 */
export default function IconTile({ icon: Icon, tone = 'neutral', size = 36 }) {
  const { colors } = useAppTheme();
  const pair =
    tone === 'neutral'
      ? { bg: colors.surfaceMuted, fg: colors.text }
      : colors.accents[tone] || colors.accents.green;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.32),
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: pair.bg,
      }}
    >
      <Icon size={Math.round(size * 0.5)} color={pair.fg} strokeWidth={2} />
    </View>
  );
}
