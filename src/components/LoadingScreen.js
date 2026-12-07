import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useAppTheme } from '../theme/colors';
import Button from './Button';
import LogoMark from './LogoMark';
import { OPENING_LOGO_SIZE, createOpeningStyles } from './OpeningScreen';

export default function LoadingScreen({ message = 'Preparing your workspace', error, onRetry }) {
  const theme = useAppTheme();
  const opening = useMemo(() => createOpeningStyles(theme), [theme]);
  const styles = useMemo(() => createStyles(theme), [theme]);

  // While loading, show only the logo, exactly like the native splash, so the
  // opening animation can pick up from it without a jump.
  if (!error) {
    return (
      <View style={opening.container} accessible accessibilityRole="progressbar" accessibilityLabel={message}>
        <LogoMark size={OPENING_LOGO_SIZE} />
      </View>
    );
  }

  return (
    <View
      style={opening.container}
      accessible
      accessibilityRole="alert"
      accessibilityLabel={error}
    >
      <View style={opening.brand}>
        <LogoMark size={OPENING_LOGO_SIZE} />
        <View style={opening.copy}>
          <Text style={opening.title} accessibilityRole="header">
            Prescription Reader
          </Text>
          <Text style={styles.error}>{error}</Text>
        </View>
        {onRetry ? (
          <Button label="Try again" onPress={onRetry} style={styles.retry} />
        ) : null}
      </View>
    </View>
  );
}

const createStyles = ({ colors }) =>
  StyleSheet.create({
    error: {
      maxWidth: 300,
      color: colors.red,
      fontSize: 15,
      lineHeight: 22,
      textAlign: 'center',
    },
    retry: {
      minWidth: 160,
      minHeight: 48,
    },
  });
