import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { Check, Cloud, Image as ImageIcon, ScanText } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { useReducedMotion } from '../hooks/useReducedMotion';
import StoredImage from './StoredImage';

const PHOTO_HEIGHT = 220;
const nativeDriver = Platform.OS !== 'web';

// The three things the app really waits for when the AI reads a photo.
const AI_STEPS = [
  { key: 'preparing', title: 'Preparing the photo', icon: ImageIcon, tint: 'blue' },
  { key: 'waking', title: 'Connecting to the reader', icon: Cloud, tint: 'violet' },
  { key: 'reading', title: 'Reading the prescription', icon: ScanText, tint: 'green' },
];

// Shown in turn while the AI reads, so a 10-30 s wait never looks frozen.
const READING_DETAILS = [
  'Finding the patient and the doctor',
  'Reading each medicine name',
  'Reading doses and directions',
  'Checking how long to take each one',
];

/** Seconds since `key` last changed, counted in half-second ticks while mounted. */
function useSecondsSince(key) {
  const [since, setSince] = useState({ key, ticks: 0 });
  if (since.key !== key) setSince({ key, ticks: 0 }); // restart when the step changes
  useEffect(() => {
    const timer = setInterval(() => setSince((current) => ({ ...current, ticks: current.ticks + 1 })), 500);
    return () => clearInterval(timer);
  }, []);
  return since.key === key ? since.ticks / 2 : 0;
}

/** A believable progress estimate: real steps, then a slow approach to 95 %. */
function estimateProgress(stage, secondsInStage) {
  if (stage === 'preparing') return 6 + Math.min(8, secondsInStage * 4);
  if (stage === 'waking') return 15 + 15 * (1 - Math.exp(-secondsInStage / 20));
  if (stage === 'reading') return 32 + 63 * (1 - Math.exp(-secondsInStage / 12));
  return 4;
}

function ScanLine({ reducedMotion, color }) {
  const [sweep] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reducedMotion) return undefined;
    const move = (toValue) =>
      Animated.timing(sweep, { toValue, duration: 1800, easing: Easing.inOut(Easing.quad), useNativeDriver: nativeDriver });
    const loop = Animated.loop(Animated.sequence([move(1), move(0)]));
    loop.start();
    return () => loop.stop();
  }, [reducedMotion, sweep]);

  const translateY = sweep.interpolate({ inputRange: [0, 1], outputRange: [8, PHOTO_HEIGHT - 40] });
  return (
    <Animated.View pointerEvents="none" style={[styles.scanBand, { transform: [{ translateY }] }]}>
      <View style={[styles.scanGlow, { backgroundColor: color, opacity: 0.16 }]} />
      <View style={[styles.scanLine, { backgroundColor: color }]} />
    </Animated.View>
  );
}

function Corner({ position, color }) {
  return <View pointerEvents="none" style={[styles.corner, styles[position], { borderColor: color }]} />;
}

/**
 * The "reading your prescription" screen shown while a scan is extracted.
 *
 * mode: 'ai' (photo sent to the AI server), 'device' (read on this phone),
 *       'text' (pasted text) or 'demo'.
 * stage: for 'ai', the step reported by aiReviewService ('preparing' | 'waking' | 'reading').
 * progress: for 'device', the real 0-100 progress of the text reader.
 */
export default function ExtractingState({ imageUri, mode = 'ai', stage, progress, label, hint }) {
  const theme = useAppTheme();
  const { colors } = theme;
  const themed = useMemo(() => createThemedStyles(theme), [theme]);
  const reducedMotion = useReducedMotion();
  const totalSeconds = useSecondsSince(mode);
  const secondsInStage = useSecondsSince(stage);

  const percent =
    mode === 'ai'
      ? estimateProgress(stage, secondsInStage)
      : mode === 'device'
        ? Math.max(4, progress ?? 4)
        : Math.min(90, 20 + totalSeconds * 40);

  const [bar] = useState(() => new Animated.Value(percent));
  useEffect(() => {
    Animated.timing(bar, {
      toValue: percent,
      duration: reducedMotion ? 0 : 450,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false, // width cannot use the native driver
    }).start();
  }, [bar, percent, reducedMotion]);

  const activeIndex = Math.max(0, AI_STEPS.findIndex((step) => step.key === stage));
  const detail = (() => {
    if (mode === 'text') return 'Finding the medicines in your text';
    if (mode === 'demo') return 'Filling in an example (demo only)';
    if (mode === 'device') return label || 'Preparing the photo';
    if (stage === 'waking') {
      return secondsInStage > 6
        ? 'The reader was resting and is starting up. The first scan can take up to a minute.'
        : 'Making a secure connection';
    }
    if (stage === 'reading') {
      if (secondsInStage > 60) return 'This is taking longer than usual. If it stops, tap Try again.';
      if (secondsInStage > 25) return 'Still reading. Handwriting can take a little longer.';
      return READING_DETAILS[Math.floor(secondsInStage / 3) % READING_DETAILS.length];
    }
    return 'Making the photo small enough to send quickly';
  })();

  const title = mode === 'text' ? 'Reading your text' : 'Reading your prescription';
  const seconds = Math.floor(totalSeconds);
  const accent = colors.accents.green.solid;

  return (
    <View
      style={styles.root}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${title}. ${mode === 'ai' ? `Step ${activeIndex + 1} of ${AI_STEPS.length}: ${AI_STEPS[activeIndex].title}. ` : ''}${detail}`}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(percent) }}
      accessibilityLiveRegion="polite"
    >
      {imageUri && mode !== 'text' ? (
        <View style={[styles.photo, themed.photo]}>
          <StoredImage uri={imageUri} style={styles.photoImage} resizeMode="cover" />
          <View style={[StyleSheet.absoluteFill, themed.veil]} />
          <Corner position="topLeft" color={accent} />
          <Corner position="topRight" color={accent} />
          <Corner position="bottomLeft" color={accent} />
          <Corner position="bottomRight" color={accent} />
          <ScanLine reducedMotion={reducedMotion} color={accent} />
          <View style={[styles.chip, themed.chip]}>
            <ActivityIndicator size="small" color={colors.tiles.ink.fg} />
            <Text style={themed.chipText} numberOfLines={1}>
              {mode === 'ai' ? AI_STEPS[activeIndex].title : 'Reading on this phone'}
            </Text>
          </View>
        </View>
      ) : null}

      <View style={styles.headline}>
        <View style={styles.titleRow}>
          <Text style={themed.title}>{title}</Text>
          <Text style={themed.timer}>{seconds} s</Text>
        </View>
        <Text style={themed.detail} numberOfLines={2}>
          {detail}
        </Text>
        <View style={themed.track}>
          <Animated.View
            style={[
              themed.fill,
              { width: bar.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'], extrapolate: 'clamp' }) },
            ]}
          />
        </View>
      </View>

      {mode === 'ai' ? (
        <View style={themed.steps}>
          {AI_STEPS.map((step, index) => {
            const done = index < activeIndex;
            const active = index === activeIndex;
            const tint = colors.pills[step.tint === 'green' ? 'green' : step.tint === 'blue' ? 'yellow' : 'ink'];
            const StepIcon = step.icon;
            return (
              <View key={step.key} style={styles.stepRow}>
                <View
                  style={[
                    styles.stepIcon,
                    { backgroundColor: done ? colors.pills.green.bg : active ? tint.bg : colors.surfaceMuted },
                  ]}
                >
                  {done ? (
                    <Check size={16} color={colors.accents.green.fg} strokeWidth={2.6} />
                  ) : (
                    <StepIcon size={16} color={active ? tint.fg : colors.gray} strokeWidth={theme.icon.strokeWidth} />
                  )}
                </View>
                <Text style={[themed.stepText, !done && !active && themed.stepTextPending]} numberOfLines={1}>
                  {step.title}
                </Text>
                {active ? <ActivityIndicator size="small" color={tint.fg} /> : null}
                {done ? <Text style={themed.stepDone}>Done</Text> : null}
              </View>
            );
          })}
        </View>
      ) : null}

      {hint ? <Text style={themed.hint}>{hint}</Text> : null}
    </View>
  );
}

const CORNER = 26;

const styles = StyleSheet.create({
  root: { gap: 16, marginTop: 4 },
  photo: { height: PHOTO_HEIGHT, overflow: 'hidden' },
  photoImage: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  scanBand: { position: 'absolute', left: 14, right: 14, top: 0, height: 32, justifyContent: 'flex-end' },
  scanGlow: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 2, borderRadius: 6 },
  scanLine: { height: 3, borderRadius: 2 },
  corner: { position: 'absolute', width: CORNER, height: CORNER, borderColor: 'transparent' },
  topLeft: { top: 12, left: 12, borderTopWidth: 3, borderLeftWidth: 3, borderTopLeftRadius: 10 },
  topRight: { top: 12, right: 12, borderTopWidth: 3, borderRightWidth: 3, borderTopRightRadius: 10 },
  bottomLeft: { bottom: 12, left: 12, borderBottomWidth: 3, borderLeftWidth: 3, borderBottomLeftRadius: 10 },
  bottomRight: { bottom: 12, right: 12, borderBottomWidth: 3, borderRightWidth: 3, borderBottomRightRadius: 10 },
  chip: {
    position: 'absolute',
    left: 50,
    right: 50,
    bottom: 18,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  headline: { gap: 6, paddingHorizontal: 4 },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 36 },
  stepIcon: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});

const createThemedStyles = ({ colors, radius, spacing, typography }) =>
  StyleSheet.create({
    photo: { borderRadius: radius.card + 4, backgroundColor: colors.surface },
    veil: { backgroundColor: 'rgba(255,255,255,0.18)' },
    chip: { borderRadius: radius.full, backgroundColor: colors.tiles.ink.bg },
    chipText: {
      flexShrink: 1,
      fontSize: typography.size.small,
      fontWeight: typography.weight.semibold,
      color: colors.tiles.ink.fg,
    },
    title: {
      flex: 1,
      fontSize: typography.size.title,
      lineHeight: typography.lineHeight.title,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.tight,
      color: colors.text,
    },
    timer: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.semibold,
      color: colors.muted,
      ...typography.numeric,
    },
    detail: {
      minHeight: typography.lineHeight.body * 2,
      fontSize: typography.size.body,
      lineHeight: typography.lineHeight.body,
      color: colors.muted,
    },
    track: { height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: colors.surfaceMuted, marginTop: 4 },
    fill: { height: '100%', borderRadius: 4, backgroundColor: colors.accents.green.solid },
    steps: {
      gap: spacing.xs,
      padding: spacing.md,
      borderRadius: radius.card,
      backgroundColor: colors.surface,
    },
    stepText: {
      flex: 1,
      fontSize: typography.size.body,
      fontWeight: typography.weight.semibold,
      color: colors.text,
    },
    stepTextPending: { color: colors.muted, fontWeight: typography.weight.medium },
    stepDone: { fontSize: typography.size.caption, fontWeight: typography.weight.semibold, color: colors.accents.green.fg },
    hint: {
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      color: colors.muted,
      paddingHorizontal: 4,
    },
  });
