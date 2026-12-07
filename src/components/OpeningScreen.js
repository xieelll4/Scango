import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { Clock3, ScanLine, ShieldCheck } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { FILL } from '../theme/fill';
import LogoMark from './LogoMark';

export const OPENING_LOGO_SIZE = 96; // same size as the native splash logo
const TRACK_WIDTH = 120;
// Where the logo settles once the title comes in (the logo + title group is centred).
const LOGO_RISE = -58;
const LOGO_SETTLED_SCALE = 0.84;

/**
 * The opening sequence, drawn over the app while it loads underneath:
 * 1. Logo alone, exactly where the native splash left it, with one soft breath.
 * 2. Capsules, tablets and an Rx slip float in around it; the logo glides up and the
 *    two-tone name and the Scan · Verify · Track pills rise in.
 * 3. The logo and text fade out over the plain background first, then the
 *    background dissolves. The two never overlap, so what's underneath (the
 *    unlock screen or Home) never mixes with the splash.
 *
 * @param {{
 *   reducedMotion: boolean;
 *   onComplete: () => void;
 * }} props
 */
export default function OpeningScreen({ reducedMotion, onComplete }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // The logo starts fully visible so the hand-off from the native splash is seamless.
  const [logoScale] = useState(() => new Animated.Value(1));
  const [logoRise] = useState(() => new Animated.Value(0));
  const [shapesIn] = useState(() => new Animated.Value(0));
  const [titleIn] = useState(() => new Animated.Value(0));
  const [pillsIn] = useState(() => [0, 1, 2].map(() => new Animated.Value(0)));
  const [footerIn] = useState(() => new Animated.Value(0));
  const [progress] = useState(() => new Animated.Value(-TRACK_WIDTH));
  const [contentOut] = useState(() => new Animated.Value(0));
  const [exit] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const native = Platform.OS !== 'web';
    const to = (value, toValue, duration, easing = Easing.out(Easing.cubic), delay = 0) =>
      Animated.timing(value, { toValue, duration, delay, easing, useNativeDriver: native });
    const glide = Easing.bezier(0.2, 0.9, 0.25, 1);

    const animation = reducedMotion
      ? Animated.sequence([
          Animated.parallel([
            to(logoRise, LOGO_RISE, 1),
            to(logoScale, LOGO_SETTLED_SCALE, 1),
            to(shapesIn, 1, 220),
            to(titleIn, 1, 220),
            ...pillsIn.map((pill) => to(pill, 1, 220)),
            to(footerIn, 1, 220),
            to(progress, 0, 1500, Easing.linear),
          ]),
          Animated.delay(400),
          to(contentOut, 1, 160),
          to(exit, 1, 200),
        ])
      : Animated.sequence([
          // About 4.7 s in all, so the name and pills can be read.
          // 1. Logo alone: one soft breath.
          Animated.sequence([
            to(logoScale, 1.06, 380, Easing.out(Easing.quad)),
            to(logoScale, 1, 360, Easing.inOut(Easing.quad)),
          ]),
          // 2. Pharmacy shapes float in, the logo glides up, then the name and pills follow.
          Animated.parallel([
            to(shapesIn, 1, 1200, glide),
            to(logoRise, LOGO_RISE, 800, glide),
            to(logoScale, LOGO_SETTLED_SCALE, 800, glide),
            to(titleIn, 1, 600, Easing.out(Easing.cubic), 250),
            ...pillsIn.map((pill, index) => to(pill, 1, 520, Easing.out(Easing.back(1.6)), 500 + index * 160)),
            to(footerIn, 1, 500, Easing.out(Easing.cubic), 750),
            to(progress, 0, 2000, Easing.inOut(Easing.cubic), 800),
          ]),
          // Hold the finished screen for a moment.
          Animated.delay(500),
          // 3. Content out (shrinks and fades), then the background dissolves.
          to(contentOut, 1, 320, Easing.in(Easing.cubic)),
          to(exit, 1, 360, Easing.out(Easing.quad)),
        ]);

    animation.start(({ finished }) => {
      if (finished) onComplete();
    });
    return () => animation.stop();
  }, [contentOut, exit, footerIn, logoRise, logoScale, onComplete, pillsIn, progress, reducedMotion, shapesIn, titleIn]);

  const rise = (value, from = 14) => ({
    opacity: value,
    transform: [{ translateY: value.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }],
  });
  // Each decoration floats in on its own slice of `shapesIn`: it rises, turns
  // to its resting angle and grows to full size.
  const float = (order, angle) => {
    const start = order * 0.1;
    const p = shapesIn.interpolate({ inputRange: [start, start + 0.55], outputRange: [0, 1], extrapolate: 'clamp' });
    if (reducedMotion) return { opacity: p, transform: [{ rotate: `${angle}deg` }] };
    return {
      opacity: p,
      transform: [
        { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
        { rotate: p.interpolate({ inputRange: [0, 1], outputRange: [`${angle - 18}deg`, `${angle}deg`] }) },
        { scale: p.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) },
      ],
    };
  };

  const { tiles } = theme.colors;
  const pills = [
    { label: 'Scan', Icon: ScanLine, colors: tiles.green },
    { label: 'Verify', Icon: ShieldCheck, colors: tiles.amber },
    { label: 'Track', Icon: Clock3, colors: tiles.ink },
  ];

  return (
    <Animated.View
      style={[styles.container, { opacity: exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Opening Prescription Reader. Scan, verify and track prescriptions."
      pointerEvents="none"
    >
      <Animated.View
        style={[
          styles.layer,
          {
            opacity: contentOut.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
            transform: [{ scale: contentOut.interpolate({ inputRange: [0, 1], outputRange: [1, reducedMotion ? 1 : 0.94] }) }],
          },
        ]}
      >
        {/* Pharmacy shapes around the edges: capsules, tablets, a plus and an Rx slip. */}
        <Animated.View style={[styles.capsuleBig, float(0, -32)]}>
          <View style={[styles.half, styles.capsuleGreenHalf]}>
            <View style={styles.shine} />
          </View>
          <View style={[styles.half, styles.capsuleSoftHalf]} />
        </Animated.View>
        <Animated.View style={[styles.plus, float(1, 0)]}>
          <View style={styles.plusBarH} />
          <View style={styles.plusBarV} />
        </Animated.View>
        <Animated.View style={[styles.capsuleSmall, float(2, 28)]}>
          <View style={[styles.half, styles.capsuleYellowHalf]} />
          <View style={[styles.half, styles.capsuleInkHalf]} />
        </Animated.View>
        <Animated.View style={[styles.tabletSmall, float(3, 0)]} />
        <Animated.View style={[styles.tablet, float(4, -20)]}>
          <View style={styles.tabletScore} />
        </Animated.View>
        <Animated.View style={[styles.rxSlip, float(2, -10)]}>
          <Text style={styles.rxMark}>Rx</Text>
          <View style={[styles.rxLine, { width: '100%' }]} />
          <View style={[styles.rxLine, { width: '78%' }]} />
          <View style={[styles.rxLine, { width: '90%' }]} />
          <View style={[styles.rxLine, styles.rxLineGreen, { width: '52%' }]} />
        </Animated.View>

        <Animated.View style={[styles.logo, { transform: [{ translateY: logoRise }, { scale: logoScale }] }]}>
          <LogoMark size={OPENING_LOGO_SIZE} />
        </Animated.View>

        <View style={styles.copy}>
          <Animated.Text style={[styles.title, rise(titleIn)]} accessibilityRole="header">
            Prescription <Text style={styles.titleAccent}>Reader</Text>
          </Animated.Text>
          <View style={styles.pills}>
            {pills.map(({ label, Icon, colors }, index) => (
              <Animated.View
                key={label}
                style={[
                  styles.pill,
                  { backgroundColor: colors.bg },
                  {
                    opacity: pillsIn[index],
                    transform: [
                      { translateY: pillsIn[index].interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) },
                      { scale: pillsIn[index].interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) },
                    ],
                  },
                ]}
              >
                <Icon size={16} color={colors.fg} strokeWidth={2.2} />
                <Text style={[styles.pillText, { color: colors.fg }]}>{label}</Text>
              </Animated.View>
            ))}
          </View>
        </View>

        <Animated.View style={[styles.footer, rise(footerIn, 8)]}>
          <View style={styles.track}>
            <Animated.View style={[styles.fill, { transform: [{ translateX: progress }] }]} />
          </View>
          <Text style={styles.status}>Preparing your workspace</Text>
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

/** Shared with LoadingScreen, which shows the same logo-only start and error state. */
export const createOpeningStyles = ({ colors, spacing, typography, radius }) =>
  StyleSheet.create({
    container: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.xl,
      backgroundColor: colors.background,
    },
    brand: {
      alignItems: 'center',
      gap: spacing.lg,
    },
    copy: {
      alignItems: 'center',
      gap: spacing.xs,
    },
    title: {
      color: colors.text,
      fontSize: 28,
      lineHeight: 34,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.tight,
      textAlign: 'center',
    },
    footer: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 56,
      alignItems: 'center',
      gap: spacing.sm,
    },
    track: {
      width: TRACK_WIDTH,
      height: 3,
      borderRadius: radius.full,
      overflow: 'hidden',
      backgroundColor: colors.border,
    },
    fill: {
      width: TRACK_WIDTH,
      height: 3,
      borderRadius: radius.full,
      backgroundColor: colors.primary,
    },
    status: {
      color: colors.muted,
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
    },
  });

const createStyles = (theme) => {
  const { colors, spacing, typography, radius } = theme;
  const base = createOpeningStyles(theme);
  const circle = (size) => ({ position: 'absolute', width: size, height: size, borderRadius: size / 2 });
  return StyleSheet.create({
    ...base,
    // Drawn over the app, which loads underneath.
    container: { ...FILL, ...base.container, zIndex: 2000 },
    // Holds everything so it can leave together.
    layer: { ...FILL, overflow: 'hidden' },
    // Two-tone capsules, drawn as a rounded bar with two halves.
    capsuleBig: { position: 'absolute', top: 64, right: -46, width: 190, height: 66, borderRadius: 33, flexDirection: 'row', overflow: 'hidden' },
    capsuleSmall: { position: 'absolute', top: '25%', left: 22, width: 92, height: 34, borderRadius: 17, flexDirection: 'row', overflow: 'hidden' },
    half: { flex: 1 },
    capsuleGreenHalf: { backgroundColor: colors.tiles.green.bg },
    capsuleSoftHalf: { backgroundColor: colors.accents.green.bg },
    capsuleYellowHalf: { backgroundColor: colors.tiles.amber.bg },
    capsuleInkHalf: { backgroundColor: colors.tiles.ink.bg },
    shine: { position: 'absolute', top: 14, left: 22, width: 46, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.45)' },
    // Round scored tablet and a small plain one.
    tablet: {
      ...circle(56),
      bottom: '22%',
      right: 30,
      backgroundColor: colors.accents.yellow.bg,
      borderWidth: 2,
      borderColor: colors.tiles.amber.bg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    tabletScore: { width: 34, height: 3, borderRadius: 2, backgroundColor: colors.tiles.amber.bg },
    tabletSmall: { ...circle(26), top: 118, left: 58, backgroundColor: colors.accents.green.bg, borderWidth: 2, borderColor: colors.tiles.green.bg },
    // Medical plus.
    plus: { position: 'absolute', top: '21%', right: '34%', width: 22, height: 22, alignItems: 'center', justifyContent: 'center' },
    plusBarH: { position: 'absolute', width: 22, height: 7, borderRadius: 3.5, backgroundColor: colors.tiles.green.bg },
    plusBarV: { position: 'absolute', width: 7, height: 22, borderRadius: 3.5, backgroundColor: colors.tiles.green.bg },
    // A prescription slip tucked in at the lower left, clear of the loading bar.
    rxSlip: {
      position: 'absolute',
      bottom: 110,
      left: 8,
      width: 146,
      height: 170,
      padding: 18,
      gap: 10,
      borderRadius: radius.card,
      backgroundColor: colors.elevated,
      borderWidth: 1.5,
      borderColor: colors.border,
    },
    rxMark: { fontSize: 30, lineHeight: 34, fontWeight: typography.weight.bold, color: colors.accents.green.fg, marginBottom: 2 },
    rxLine: { height: 7, borderRadius: 3.5, backgroundColor: colors.border },
    rxLineGreen: { backgroundColor: colors.tiles.green.bg },
    // The logo sits dead centre, like the native splash.
    logo: {
      position: 'absolute',
      top: '50%',
      left: '50%',
      marginTop: -OPENING_LOGO_SIZE / 2,
      marginLeft: -OPENING_LOGO_SIZE / 2,
    },
    // Just under where the logo settles.
    copy: {
      ...base.copy,
      gap: spacing.md,
      position: 'absolute',
      left: spacing.xl,
      right: spacing.xl,
      top: '50%',
      marginTop: LOGO_RISE + (OPENING_LOGO_SIZE * LOGO_SETTLED_SCALE) / 2 + spacing.lg,
    },
    title: { ...base.title, fontSize: 32, lineHeight: 38 },
    titleAccent: { color: colors.accents.green.fg, fontWeight: typography.weight.bold },
    pills: { flexDirection: 'row', gap: spacing.xs },
    pill: {
      height: 36,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 14,
      borderRadius: radius.full,
    },
    pillText: { fontSize: 14, fontWeight: typography.weight.bold },
  });
};
