import React from 'react';
import { Text, View } from 'react-native';
import { useAppTheme } from '../theme/colors';

export function getInitials(name) {
  return (
    String(name || '')
      .replace(/^Dr\.?\s+/i, '')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] || '')
      .join('')
      .toUpperCase() || 'RX'
  );
}

function hashName(name) {
  const key = String(name || '').replace(/^Dr\.?\s+/i, '').trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < key.length; i += 1) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return hash;
}

/**
 * Initials in a soft tinted circle. The tint is derived from the name, so the
 * same patient gets the same colour on every screen.
 * @param {{ name?: string; size?: number }} props
 */
export default function Avatar({ name, size = 40 }) {
  const { colors, typography } = useAppTheme();
  // Each name keeps one of the app's own colours: green, yellow or black.
  const tints = [colors.pills.green, colors.pills.yellow, colors.pills.ink];
  const tint = tints[hashName(name) % tints.length];

  return (
    <View
      accessible={false}
      style={{
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: size / 2,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: tint.bg,
      }}
    >
      <Text
        style={{
          fontSize: Math.round(size * 0.34),
          fontWeight: typography.weight.semibold,
          color: tint.fg,
          letterSpacing: 0.2,
        }}
      >
        {getInitials(name)}
      </Text>
    </View>
  );
}
