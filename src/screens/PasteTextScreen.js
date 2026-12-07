import React, { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Clipboard from 'expo-clipboard';
import { ArrowRight, ClipboardPaste, LockKeyhole, ScanText, X } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import Header from '../components/Header';
import PressableScale from '../components/PressableScale';
import { pastedTextStore } from '../services/pastedTextStore';

const MIN_LENGTH = 8;
const MAX_LENGTH = 4000;

// Shown by "Try an example", so the flow can be seen without a real slip.
const EXAMPLE_TEXT = `Patient's Name: Juan Dela Cruz   Age: 45
Date: 03/14/2026
Rx
Amoxicillin 500mg cap
#21
Sig: 1 cap TID x 7 days
Dr. Ana Reyes, MD`;

// The phone's own text reader also handles handwriting.
const GUIDE =
  Platform.OS === 'android'
    ? {
        title: 'Copy it with Google Lens',
        steps: [
          'Open the prescription photo in Google Photos and tap Lens, or open the Google Lens app and point it at the slip.',
          'Tap Text, then Select all, then Copy text. Lens reads handwriting too, but it sends the photo to Google to do so.',
          'Come back here and tap Paste. The app fills in the fields for you to check.',
        ],
      }
    : {
        title: 'Copy it with Live Text',
        steps: [
          'Open the prescription photo in Photos, or point the iPhone Camera at the slip.',
          'Tap the Live Text button (or touch and hold the words), then Select All and Copy. It reads handwriting too.',
          'Come back here and tap Paste. The app fills in the fields for you to check.',
        ],
      };

/**
 * Free, on-device reading: the pharmacist pastes text copied with iPhone Live
 * Text or Google Lens on Android (or typed), and the Result screen fills in
 * the fields from it. Nothing is uploaded.
 */
export default function PasteTextScreen({ navigation }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [text, setText] = useState('');
  const [focused, setFocused] = useState(false);
  const [notice, setNotice] = useState('');

  const trimmed = text.trim();
  const ready = trimmed.length >= MIN_LENGTH;

  const paste = async () => {
    setNotice('');
    try {
      const copied = await Clipboard.getStringAsync();
      if (copied?.trim()) {
        setText(copied.slice(0, MAX_LENGTH));
      } else {
        setNotice('Nothing to paste yet. Copy the prescription text first.');
      }
    } catch {
      setNotice('The clipboard could not be read. Touch and hold the box below and choose Paste.');
    }
  };

  const read = () => {
    if (!ready) return;
    // Only an id goes in the params, so the text never appears in a web URL.
    navigation.navigate('Result', { textId: pastedTextStore.put(trimmed) });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Header title="Paste text" subtitle="Read a prescription from copied text" onBack={() => navigation.goBack()} embedded />

          <View style={styles.guide}>
            <View style={styles.guideHead}>
              <View style={styles.guideIcon}>
                <ScanText size={20} color={theme.colors.tiles.ink.fg} strokeWidth={2.2} />
              </View>
              <Text style={styles.guideTitle}>{GUIDE.title}</Text>
            </View>
            {GUIDE.steps.map((step, index) => (
              <View key={step} style={styles.step}>
                <View style={styles.stepNumber}>
                  <Text style={styles.stepNumberText}>{index + 1}</Text>
                </View>
                <Text style={styles.stepText}>{step}</Text>
              </View>
            ))}
          </View>

          <View style={[styles.editor, focused && styles.editorFocused]}>
            <View style={styles.editorBar}>
              <PressableScale
                style={styles.pasteButton}
                onPress={() => void paste()}
                accessibilityRole="button"
                accessibilityLabel="Paste copied text"
              >
                <ClipboardPaste size={16} color={theme.colors.tiles.green.fg} strokeWidth={2.4} />
                <Text style={styles.pasteText}>Paste</Text>
              </PressableScale>
              {text ? (
                <Pressable
                  style={({ pressed }) => [styles.clearButton, pressed && styles.pressed]}
                  onPress={() => {
                    setText('');
                    setNotice('');
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Clear the text"
                  hitSlop={6}
                >
                  <X size={14} color={theme.colors.textSecondary} strokeWidth={2.4} />
                  <Text style={styles.clearText}>Clear</Text>
                </Pressable>
              ) : (
                <Pressable
                  style={({ pressed }) => [styles.clearButton, pressed && styles.pressed]}
                  onPress={() => {
                    setText(EXAMPLE_TEXT);
                    setNotice('');
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Fill in example prescription text"
                  hitSlop={6}
                >
                  <Text style={styles.clearText}>Try an example</Text>
                </Pressable>
              )}
            </View>
            <TextInput
              style={styles.input}
              value={text}
              onChangeText={(value) => {
                setText(value.slice(0, MAX_LENGTH));
                setNotice('');
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder={'Paste or type the prescription here.\n\ne.g. Amoxicillin 500mg cap #21\nSig: 1 cap TID x 7 days'}
              placeholderTextColor={theme.colors.gray}
              multiline
              textAlignVertical="top"
              autoCorrect={false}
              autoCapitalize="none"
              accessibilityLabel="Prescription text"
            />
            <Text style={styles.count}>
              {trimmed.length ? `${trimmed.split(/\n+/).length} lines · ${trimmed.length} characters` : 'Empty'}
            </Text>
          </View>

          {notice ? (
            <Text style={styles.notice} accessibilityRole="alert">
              {notice}
            </Text>
          ) : null}

          <View style={styles.privacy}>
            <LockKeyhole size={13} color={theme.colors.muted} strokeWidth={2.2} />
            <Text style={styles.privacyText}>
              Read on this phone. The text is not uploaded. Check every field against the slip before you sign off.
            </Text>
          </View>

          <PressableScale
            style={[styles.readButton, !ready && styles.readDisabled]}
            onPress={read}
            disabled={!ready}
            accessibilityRole="button"
            accessibilityState={{ disabled: !ready }}
            accessibilityLabel="Read prescription"
          >
            <Text style={styles.readText}>Read prescription</Text>
            <ArrowRight size={18} color={theme.colors.onPrimary} strokeWidth={2.4} />
          </PressableScale>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    flex: { flex: 1 },
    content: {
      width: '100%',
      maxWidth: 560,
      alignSelf: 'center',
      paddingHorizontal: layout.pagePadding,
      paddingTop: spacing.xs,
      paddingBottom: spacing.xxl,
      gap: spacing.md,
    },
    guide: { borderRadius: radius.card + 4, padding: spacing.md, gap: spacing.sm, backgroundColor: colors.tiles.ink.bg },
    guideHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.xxs },
    guideIcon: {
      width: 40,
      height: 40,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.1)',
    },
    guideTitle: { fontSize: typography.size.subtitle, fontWeight: typography.weight.bold, color: colors.tiles.ink.fg },
    step: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    stepNumber: {
      width: 24,
      height: 24,
      borderRadius: 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.tiles.green.bg,
    },
    stepNumberText: { fontSize: typography.size.caption, fontWeight: '800', color: colors.tiles.green.fg },
    stepText: {
      flex: 1,
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      color: colors.tiles.ink.muted,
    },
    editor: {
      borderRadius: radius.card,
      padding: spacing.sm,
      gap: spacing.xs,
      borderWidth: 1.5,
      borderColor: 'transparent',
      backgroundColor: colors.surface,
    },
    editorFocused: { borderColor: colors.tiles.green.bg },
    editorBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    pasteButton: {
      minHeight: 40,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      backgroundColor: colors.tiles.green.bg,
    },
    pasteText: { fontSize: typography.size.small, fontWeight: typography.weight.bold, color: colors.tiles.green.fg },
    clearButton: {
      minHeight: 36,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.full,
      backgroundColor: colors.background,
    },
    clearText: { fontSize: typography.size.caption, fontWeight: typography.weight.bold, color: colors.textSecondary },
    pressed: { opacity: 0.6 },
    input: {
      minHeight: 220,
      paddingHorizontal: spacing.xs,
      paddingVertical: spacing.xs,
      fontSize: typography.size.body,
      lineHeight: typography.lineHeight.body,
      color: colors.text,
    },
    count: {
      alignSelf: 'flex-end',
      paddingHorizontal: spacing.xs,
      fontSize: typography.size.caption,
      color: colors.muted,
      ...typography.numeric,
    },
    notice: { fontSize: typography.size.small, color: colors.amber },
    privacy: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingHorizontal: spacing.xxs },
    privacyText: { flex: 1, fontSize: typography.size.caption, lineHeight: typography.lineHeight.caption, color: colors.muted },
    readButton: {
      minHeight: 54,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      borderRadius: radius.full,
      backgroundColor: colors.primaryAction,
    },
    readDisabled: { opacity: 0.35 },
    readText: { fontSize: typography.size.body, fontWeight: typography.weight.bold, color: colors.onPrimary },
  });
