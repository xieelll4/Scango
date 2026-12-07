import React from 'react';
import { Image, View } from 'react-native';
import { usePhoto } from '../hooks/usePhoto';

/** <Image> that also shows photos kept in the app's own storage (photo:// references). */
export default function StoredImage({ uri, style, ...props }) {
  const resolved = usePhoto(uri);
  if (!resolved) return <View style={style} />;
  return <Image source={{ uri: resolved }} style={style} {...props} />;
}
