import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Polygon } from 'react-native-svg';

/**
 * Draws the detected sheet as a filled outline with corner handles.
 * @param {{ corners: [number, number][] | null; width: number; height: number; color?: string }} props
 */
export default function DocumentOutline({ corners, width, height, color = '#FFD84D' }) {
  if (!corners || !width || !height) return null;
  const points = corners.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width={width} height={height}>
        <Polygon
          points={points}
          fill={color}
          fillOpacity={0.16}
          stroke={color}
          strokeWidth={3}
          strokeLinejoin="round"
        />
        {corners.map(([x, y], index) => (
          <Circle
            key={index}
            cx={x}
            cy={y}
            r={7}
            fill="#FFFFFF"
            stroke={color}
            strokeWidth={3}
          />
        ))}
      </Svg>
    </View>
  );
}
