import { AccessibilityInfo, LayoutAnimation, Platform } from 'react-native';

// Kept in step with the system "Reduce Motion" setting.
let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled?.()
  .then((enabled) => {
    reduceMotion = Boolean(enabled);
  })
  .catch(() => {});
try {
  AccessibilityInfo.addEventListener?.('reduceMotionChanged', (enabled) => {
    reduceMotion = Boolean(enabled);
  });
} catch {
  // Not available on this platform.
}

/**
 * Animates the next layout change (items appearing, disappearing or moving),
 * e.g. when a filter pill changes the list below it. Call right before the
 * state update. Does nothing on the web or with Reduce Motion on.
 */
export function animateNextLayout(duration = 220) {
  if (Platform.OS === 'web' || reduceMotion) return;
  LayoutAnimation.configureNext(LayoutAnimation.create(duration, 'easeInEaseOut', 'opacity'));
}
