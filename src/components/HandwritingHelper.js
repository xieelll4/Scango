import React, { useMemo, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';
import { ChevronRight, ClipboardPaste, ExternalLink, PenLine, ScanText } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { resolvePhoto } from '../services/photoStore';
import PressableScale from './PressableScale';
import { animateNextLayout } from '../utils/motion';

const IOS = Platform.OS === 'ios';
const ANDROID = Platform.OS === 'android';

const STEPS = IOS
  ? [
      'Tap "Open photo" and touch and hold the handwriting (or tap the Live Text button in the corner).',
      'Tap Select All, then Copy.',
      'Tap "Paste copied text". The fields fill in for you to check.',
    ]
  : ANDROID
    ? [
        'Tap "Open in Google Lens" and choose Google Lens (it may be called "Search image").',
        'Tap Text, then Select all, then Copy text.',
        'Come back here and tap "Paste copied text". The fields fill in for you to check.',
      ]
    : [
        'Copy the text from the photo with your phone (Live Text on iPhone, Google Lens on Android).',
        'Tap "Paste copied text". The fields fill in for you to check.',
      ];

/**
 * Handwriting help on the Results screen. The app's own reader is made for
 * print; the phone's built-in reader (Live Text on iPhone, Google Lens on
 * Android) reads handwriting much better, so this card walks the pharmacist
 * through copying the text with it and pastes the result back in.
 *
 * Opens by itself when the photo was hard to read (`prominent`).
 */
export default function HandwritingHelper({ photoUri, prominent, onOpenPhoto, onText }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [open, setOpen] = useState(Boolean(prominent));
  const [notice, setNotice] = useState('');
  const expanded = open || prominent;

  const openInLens = async () => {
    setNotice('');
    try {
      const uri = await resolvePhoto(photoUri);
      if (!uri || !(await Sharing.isAvailableAsync())) throw new Error('unavailable');
      await Sharing.shareAsync(uri, { mimeType: 'image/jpeg', dialogTitle: 'Open with Google Lens' });
    } catch {
      setNotice('The photo could not be opened. Open it in Google Photos and tap Lens instead.');
    }
  };

  const paste = async () => {
    setNotice('');
    try {
      const text = (await Clipboard.getStringAsync())?.trim();
      if (!text || text.replace(/\s/g, '').length < 8) {
        setNotice('Nothing to paste yet. Copy the text from the photo first.');
        return;
      }
      onText(text);
    } catch {
      setNotice('The copied text could not be read. Try copying it again.');
    }
  };

  if (!expanded) {
    return (
      <Pressable
        style={({ pressed }) => [styles.compact, pressed && styles.pressed]}
        onPress={() => {
          animateNextLayout();
          setOpen(true);
        }}
        accessibilityRole="button"
        accessibilityLabel="Handwritten prescription? Show how to let your phone read it"
      >
        <View style={styles.compactIcon}>
          <PenLine size={16} color={theme.colors.accents.violet.fg} strokeWidth={2.2} />
        </View>
        <Text style={styles.compactText}>Handwritten? Let your phone read it</Text>
        <ChevronRight size={18} color={theme.colors.muted} strokeWidth={2.2} />
      </Pressable>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.icon}>
          <PenLine size={20} color={theme.colors.accents.violet.fg} strokeWidth={2.2} />
        </View>
        <View style={styles.headCopy}>
          <Text style={styles.title} accessibilityRole="header">
            {prominent ? 'Hard to read? Try your phone’s reader' : 'Handwritten prescription?'}
          </Text>
          <Text style={styles.body}>
            {IOS
              ? 'Your iPhone’s Live Text reads handwriting much better. Nothing is uploaded.'
              : ANDROID
                ? 'Google Lens reads handwriting much better. Note: Lens sends the photo to Google to read it.'
                : 'Your phone’s own text reader handles handwriting much better.'}
          </Text>
        </View>
      </View>

      {STEPS.map((step, index) => (
        <View key={step} style={styles.step}>
          <View style={styles.stepNumber}>
            <Text style={styles.stepNumberText}>{index + 1}</Text>
          </View>
          <Text style={styles.stepText}>{step}</Text>
        </View>
      ))}

      <View style={styles.actions}>
        {IOS ? (
          <PressableScale style={styles.openButton} onPress={onOpenPhoto} accessibilityRole="button" accessibilityLabel="Open the photo to copy its text">
            <ScanText size={17} color={theme.colors.onPrimary} strokeWidth={2.3} />
            <Text style={styles.openText}>Open photo</Text>
          </PressableScale>
        ) : ANDROID ? (
          <PressableScale
            style={styles.openButton}
            onPress={() => void openInLens()}
            accessibilityRole="button"
            accessibilityLabel="Open the photo in Google Lens"
          >
            <ExternalLink size={17} color={theme.colors.onPrimary} strokeWidth={2.3} />
            <Text style={styles.openText}>Open in Google Lens</Text>
          </PressableScale>
        ) : null}
        <PressableScale
          style={styles.pasteButton}
          onPress={() => void paste()}
          accessibilityRole="button"
          accessibilityLabel="Paste the copied text"
        >
          <ClipboardPaste size={17} color={theme.colors.tiles.green.fg} strokeWidth={2.3} />
          <Text style={styles.pasteText}>Paste copied text</Text>
        </PressableScale>
      </View>

      {notice ? (
        <Text style={styles.notice} accessibilityRole="alert">
          {notice}
        </Text>
      ) : null}
      <Text style={styles.footnote}>Very messy writing may still be misread. Check every field against the slip.</Text>
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography }) =>
  StyleSheet.create({
    compact: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      minHeight: 52,
      paddingHorizontal: spacing.md,
      marginBottom: spacing.md,
      borderRadius: radius.card,
      backgroundColor: colors.surface,
    },
    pressed: { opacity: 0.7 },
    compactIcon: {
      width: 30,
      height: 30,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accents.violet.bg,
    },
    compactText: { flex: 1, fontSize: typography.size.small, fontWeight: typography.weight.semibold, color: colors.text },
    card: {
      gap: spacing.sm,
      padding: spacing.md,
      marginBottom: spacing.md,
      borderRadius: radius.card,
      borderWidth: 1.5,
      borderColor: colors.accents.violet.bg,
      backgroundColor: colors.background,
    },
    head: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, marginBottom: spacing.xxs },
    icon: {
      width: 40,
      height: 40,
      borderRadius: 14,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accents.violet.bg,
    },
    headCopy: { flex: 1, gap: 2 },
    title: { fontSize: typography.size.body, fontWeight: typography.weight.bold, color: colors.text },
    body: { fontSize: typography.size.small, lineHeight: typography.lineHeight.small, color: colors.textSecondary },
    step: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
    stepNumber: {
      width: 22,
      height: 22,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accents.violet.bg,
    },
    stepNumberText: { fontSize: typography.size.caption, fontWeight: '800', color: colors.accents.violet.fg },
    stepText: { flex: 1, fontSize: typography.size.small, lineHeight: typography.lineHeight.small, color: colors.textSecondary },
    actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
    openButton: {
      flexGrow: 1,
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      backgroundColor: colors.primaryAction,
    },
    openText: { fontSize: typography.size.small, fontWeight: typography.weight.bold, color: colors.onPrimary },
    pasteButton: {
      flexGrow: 1,
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: spacing.md,
      borderRadius: radius.full,
      backgroundColor: colors.tiles.green.bg,
    },
    pasteText: { fontSize: typography.size.small, fontWeight: typography.weight.bold, color: colors.tiles.green.fg },
    notice: { fontSize: typography.size.small, color: colors.amber },
    footnote: { fontSize: typography.size.caption, lineHeight: typography.lineHeight.caption, color: colors.muted },
  });
