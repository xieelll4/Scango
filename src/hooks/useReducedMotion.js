import { useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';

export function useReducedMotion() {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduced(enabled);
      })
      .catch(() => setReduced(false));

    let subscription;
    try {
      subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduced);
    } catch {
      subscription = null;
    }

    return () => {
      mounted = false;
      if (subscription && subscription.remove) subscription.remove();
    };
  }, []);

  return reduced;
}
