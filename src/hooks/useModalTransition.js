import { useEffect, useState } from 'react';
import { Animated, Easing, Platform } from 'react-native';
import { useReducedMotion } from './useReducedMotion';

/**
 * Drives a modal's enter and exit animation. `rendered` stays true until the
 * exit animation has finished, so pass it to <Modal visible>, and use
 * `progress` (0 → 1) for the backdrop and the sheet or dialog.
 */
export function useModalTransition(visible) {
  const reducedMotion = useReducedMotion();
  const [rendered, setRendered] = useState(visible);
  const [progress] = useState(() => new Animated.Value(0));

  // Show straight away when opened; hiding waits for the exit animation.
  if (visible && !rendered) setRendered(true);

  useEffect(() => {
    if (!rendered) return undefined;
    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: reducedMotion ? 120 : visible ? 280 : 200,
      easing: visible ? Easing.out(Easing.cubic) : Easing.in(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start(({ finished }) => {
      if (finished && !visible) setRendered(false);
    });
    return () => animation.stop();
  }, [progress, reducedMotion, rendered, visible]);

  return { rendered, progress, reducedMotion };
}
