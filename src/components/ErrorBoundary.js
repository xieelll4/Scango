import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  AppThemeContext,
  Colors,
  Layout,
  Radius,
  Spacing,
  Typography,
} from '../theme/colors';

export default class ErrorBoundary extends React.Component {
  static contextType = AppThemeContext;

  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (!this.state.hasError) return this.props.children;
    const styles = createStyles(this.context?.colors || Colors);

    return (
      <View style={styles.container} accessible accessibilityRole="alert">
        <Text style={styles.title}>Something went wrong.</Text>
        <Text style={styles.message}>Reload the app to continue.</Text>
        <TouchableOpacity
          style={styles.button}
          onPress={() => this.setState({ hasError: false })}
          accessibilityRole="button"
          accessibilityLabel="Reload app view"
        >
          <Text style={styles.buttonText}>Reload</Text>
        </TouchableOpacity>
      </View>
    );
  }
}

const createStyles = (colors) =>
  StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.sm,
    padding: Spacing.page,
    backgroundColor: colors.background,
  },
  title: {
    fontSize: Typography.size.title,
    fontWeight: Typography.weight.semibold,
    color: colors.text,
  },
  message: {
    fontSize: Typography.size.small,
    color: colors.muted,
    textAlign: 'center',
  },
  button: {
    minHeight: Layout.controlHeight,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.control,
    backgroundColor: colors.primaryAction,
  },
  buttonText: {
    fontSize: Typography.size.body,
    fontWeight: Typography.weight.medium,
    color: colors.onPrimary,
  },
});
