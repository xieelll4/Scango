import React from 'react';
import { Pressable } from 'react-native';

const PRESSED = { transform: [{ scale: 0.97 }], opacity: 0.9 };

/**
 * A Pressable that shrinks a little while pressed, for cards and big buttons.
 * Takes the same props as Pressable; `style` may be an object or an array.
 */
export default function PressableScale({ style, children, ...props }) {
  return (
    <Pressable style={({ pressed }) => [style, pressed && PRESSED]} {...props}>
      {children}
    </Pressable>
  );
}
