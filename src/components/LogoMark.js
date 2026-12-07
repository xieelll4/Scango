import React from 'react';
import { Image } from 'react-native';

// Same artwork as the native splash: already cropped, with transparent rounded
// corners, so it can be drawn at any size without masking tricks.
const LOGO = require('../../assets/splash-logo.png');

/**
 * @param {{ size?: number }} props
 */
export default function LogoMark({ size = 28 }) {
  return (
    <Image
      source={LOGO}
      style={{ width: size, height: size }}
      resizeMode="contain"
      accessible
      accessibilityLabel="Prescription Reader logo"
    />
  );
}
