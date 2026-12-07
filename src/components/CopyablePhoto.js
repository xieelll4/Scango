import React from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { usePhoto } from '../hooks/usePhoto';

/**
 * A prescription photo whose words can be selected and copied with iPhone
 * On iPhone (iOS 16+) the text in the photo can be selected by touching and holding it
 * in the corner. Apple's reader handles handwriting far better than the
 * app's own reader. Elsewhere it is a plain image.
 */
export default function CopyablePhoto({ uri, style, contentFit = 'contain', ...props }) {
  const resolved = usePhoto(uri);
  if (!resolved) return <View style={style} />;
  return (
    <Image
      source={{ uri: resolved }}
      style={style}
      contentFit={contentFit}
      enableLiveTextInteraction
      transition={0}
      {...props}
    />
  );
}
