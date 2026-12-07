import React, { useEffect, useState } from 'react';
import { Animated, Easing, Platform } from 'react-native';
import { useReducedMotion } from '../hooks/useReducedMotion';

/**
 * Fades its children in and lifts them a few points when it mounts, so content
 * replacing a loading skeleton arrives smoothly instead of popping in.
 *
 * @param {{ children: React.ReactNode; delay?: number; style?: object }} props
 */
export default function FadeIn({ children, delay = 0, style }) {
  const reducedMotion = useReducedMotion();
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: reducedMotion ? 120 : 320,
      delay: reducedMotion ? 0 : delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [delay, progress, reducedMotion]);

  return (
    <Animated.View
      style={[
        {
          opacity: progress,
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [reducedMotion ? 0 : 10, 0] }) }],
        },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );
}
