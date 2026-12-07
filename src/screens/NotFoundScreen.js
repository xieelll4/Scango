import React, { useMemo } from 'react';
import { StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppTheme } from '../theme/colors';
import Header from '../components/Header';
import Card from '../components/Card';
import Button from '../components/Button';

export default function NotFoundScreen({ navigation }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <Header title="Page not found" onBack={() => navigation.goBack()} />
      <Card style={styles.card}>
        <Text style={styles.title}>This page does not exist.</Text>
        <Text style={styles.message}>Return to the home screen to continue scanning.</Text>
        <Button label="Go home" onPress={() => navigation.reset({ index: 0, routes: [{ name: 'Tabs' }] })} />
      </Card>
    </SafeAreaView>
  );
}

const createStyles = ({ colors, spacing, layout, typography }) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    card: {
      marginHorizontal: layout.pagePadding,
      marginTop: spacing.md,
      gap: spacing.sm,
    },
    title: {
      fontSize: typography.size.section,
      fontWeight: typography.weight.semibold,
      color: colors.text,
    },
    message: {
      fontSize: typography.size.small,
      color: colors.muted,
    },
  });
