import React, { useMemo, useState } from 'react';
import { Linking, Platform, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppTheme } from '../theme/colors';
import Header from '../components/Header';
import Button from '../components/Button';
import Toast from '../components/Toast';
import appConfig from '../../app.json';

const MAX = 500;
// Set EXPO_PUBLIC_FEEDBACK_EMAIL to send feedback straight to your inbox.
const FEEDBACK_EMAIL = process.env.EXPO_PUBLIC_FEEDBACK_EMAIL?.trim() || '';

/**
 * Feedback: a message box with a 500-character limit. Submit opens an email to
 * the team (if an address is set) or the phone's share sheet.
 */
export default function FeedbackScreen({ navigation }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const [toast, setToast] = useState(null);
  const trimmed = text.trim();

  const submit = async () => {
    if (!trimmed) return;
    setSending(true);
    const subject = `Prescription Reader feedback (v${appConfig.expo.version})`;
    const body = `${trimmed}\n\n— Sent from Prescription Reader ${appConfig.expo.version} (${Platform.OS})`;
    try {
      let sent = true;
      if (FEEDBACK_EMAIL || Platform.OS === 'web') {
        const url = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        await Linking.openURL(url);
      } else {
        const result = await Share.share({ title: subject, message: body });
        sent = result.action !== Share.dismissedAction;
      }
      if (sent) {
        setText('');
        setToast({ id: Date.now(), message: 'Thank you for your feedback.' });
      }
    } catch {
      setToast({ id: Date.now(), message: 'Feedback could not be opened for sending. Please try again.' });
    } finally {
      setSending(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Header title="Feedback" onBack={() => navigation.goBack()} embedded />
        <View>
          <TextInput
            style={[styles.input, focused && styles.inputFocused]}
            value={text}
            onChangeText={(value) => setText(value.slice(0, MAX))}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="We'd love to hear your suggestions and feedback"
            placeholderTextColor={theme.colors.muted}
            multiline
            maxLength={MAX}
            textAlignVertical="top"
            accessibilityLabel="Your feedback"
          />
          <Text style={styles.counter} accessibilityLabel={`${text.length} of ${MAX} characters`}>
            {text.length}/{MAX}
          </Text>
        </View>
        <Button
          label="Submit"
          onPress={() => void submit()}
          disabled={!trimmed || sending}
          loading={sending}
          style={styles.submit}
        />
        <Text style={styles.note}>
          Your message opens in {FEEDBACK_EMAIL || Platform.OS === 'web' ? 'your email app' : 'the share sheet'} so you can
          check it before it is sent. Don&apos;t include patient details.
        </Text>
      </ScrollView>
      <Toast visible={Boolean(toast)} message={toast?.message || ''} onDismiss={() => setToast(null)} />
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
    input: {
      minHeight: 180,
      borderRadius: radius.card,
      backgroundColor: colors.surface,
      padding: spacing.md,
      fontSize: typography.size.body,
      lineHeight: 22,
      color: colors.text,
      borderWidth: 1.5,
      borderColor: 'transparent',
    },
    inputFocused: { borderColor: colors.primary },
    counter: {
      alignSelf: 'flex-end',
      marginTop: spacing.xs,
      fontSize: typography.size.small,
      color: colors.muted,
      ...typography.numeric,
    },
    submit: { marginTop: spacing.lg },
    note: {
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      color: colors.muted,
      textAlign: 'center',
    },
  });
