import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MessageSquareText } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import Header from '../components/Header';
import Button from '../components/Button';
import { findArticle } from '../data/helpArticles';

/** One Help Center answer. */
export default function HelpArticleScreen({ navigation, route }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const article = findArticle(route?.params?.id);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Header title="Help Center" onBack={() => navigation.goBack()} embedded />
        {article ? (
          <>
            <Text style={styles.question} accessibilityRole="header">
              {article.q}
            </Text>
            <Text style={styles.answer}>{article.a}</Text>
          </>
        ) : (
          <Text style={styles.answer}>This answer could not be found.</Text>
        )}
        <View style={styles.more}>
          <Text style={styles.moreTitle}>Still need help?</Text>
          <Text style={styles.moreBody}>Tell us what you were trying to do and we will look into it.</Text>
          <Button
            label="Send feedback"
            icon={MessageSquareText}
            variant="secondary"
            onPress={() => navigation.navigate('Feedback')}
            style={styles.moreButton}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: {
      width: '100%',
      maxWidth: 540,
      alignSelf: 'center',
      paddingHorizontal: layout.pagePadding,
      paddingTop: spacing.xs,
      paddingBottom: layout.scrollBottomPadding,
      gap: spacing.md,
    },
    question: { fontSize: 24, lineHeight: 30, fontWeight: typography.weight.bold, letterSpacing: -0.4, color: colors.text },
    answer: { fontSize: typography.size.body, lineHeight: 24, color: colors.textSecondary },
    more: {
      marginTop: spacing.lg,
      padding: spacing.md,
      borderRadius: radius.card,
      backgroundColor: colors.surface,
      gap: spacing.xxs,
    },
    moreTitle: { fontSize: typography.size.body, fontWeight: typography.weight.bold, color: colors.text },
    moreBody: { fontSize: typography.size.small, lineHeight: typography.lineHeight.small, color: colors.muted },
    moreButton: { marginTop: spacing.sm, alignSelf: 'flex-start' },
  });
