import { StyleSheet } from 'react-native';
import {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';

/** Font files for useFonts(). */
export const FONT_ASSETS = {
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
};

// Each weight is its own font file, so a weight has to be picked by family name.
const FAMILY_BY_WEIGHT = {
  normal: 'PlusJakartaSans_400Regular',
  100: 'PlusJakartaSans_400Regular',
  200: 'PlusJakartaSans_400Regular',
  300: 'PlusJakartaSans_400Regular',
  400: 'PlusJakartaSans_400Regular',
  500: 'PlusJakartaSans_500Medium',
  600: 'PlusJakartaSans_600SemiBold',
  bold: 'PlusJakartaSans_700Bold',
  700: 'PlusJakartaSans_700Bold',
  800: 'PlusJakartaSans_800ExtraBold',
  900: 'PlusJakartaSans_800ExtraBold',
};

export const familyForWeight = (weight) => FAMILY_BY_WEIGHT[String(weight ?? '400')] || FAMILY_BY_WEIGHT[400];

function withFont(style) {
  if (!style || typeof style !== 'object' || Array.isArray(style)) return style;
  const isText = 'fontSize' in style || 'fontWeight' in style;
  if (!isText || style.fontFamily) return style;
  const { fontWeight, ...rest } = style;
  // A text style that only changes colour keeps the family it inherits; one that
  // sets a size or weight gets the matching Plus Jakarta Sans face.
  return { ...rest, fontFamily: familyForWeight(fontWeight) };
}

let installed = false;

/**
 * Makes every StyleSheet text style use Plus Jakarta Sans at its weight.
 * Call once, before any screen module creates its styles.
 */
export function installAppFont() {
  if (installed) return;
  installed = true;
  const create = StyleSheet.create.bind(StyleSheet);
  StyleSheet.create = (styles) => {
    const next = {};
    for (const key of Object.keys(styles)) next[key] = withFont(styles[key]);
    return create(next);
  };
}
