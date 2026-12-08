import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { ArrowRight, CalendarClock, ClipboardCheck, PackageCheck, ScanLine } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { useT } from '../i18n';
import { storageService } from '../services/storageService';
import { isPending } from '../utils/statusUtils';
import { refillsDue } from '../utils/refills';
import AppHeader from '../components/AppHeader';
import Disclaimer from '../components/Disclaimer';
import PillTabs from '../components/PillTabs';
import { Skeleton } from '../components/Skeleton';

const isToday = (item) => {
  const date = new Date(item.createdAt || item.date || 0);
  return date.toDateString() === new Date().toDateString();
};

/**
 * The prescription flow, step by step: Scan → Review → Dispense → Follow-up.
 * Each step is a full-width coloured band with a live number and one button
 * that goes straight to the work. The pills at the top jump to a step.
 */
export default function FlowScreen({ navigation }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const scrollRef = useRef(null);
  const offsets = useRef({});
  const barHeight = useRef(0);
  // null until the history has loaded, so the numbers show a skeleton instead of 0.
  const [loaded, setLoaded] = useState(null);
  const scans = useMemo(() => loaded || [], [loaded]);
  const loading = loaded === null;
  const [active, setActive] = useState('scan');

  useFocusEffect(
    useCallback(() => {
      let live = true;
      storageService
        .getHistory()
        .then((history) => live && setLoaded(history))
        .catch(() => live && setLoaded([]));
      return () => {
        live = false;
      };
    }, [])
  );

  const { tiles, accents } = theme.colors;
  const pending = scans.filter(isPending).length;
  const reviewedToday = scans.filter((item) => item.status === 'Reviewed' && isToday(item)).length;
  const refills = refillsDue(scans).length;

  const steps = [
    {
      key: 'scan',
      pill: t('flow.scan'),
      title: t('flow.scanTitle'),
      body: t('flow.scanBody'),
      Icon: ScanLine,
      value: scans.filter(isToday).length,
      unit: t('flow.scanUnit'),
      cta: t('home.openCamera'),
      onPress: () => navigation.navigate('Scan', { initialMode: 'camera' }),
      colors: tiles.green,
    },
    {
      key: 'review',
      pill: t('flow.review'),
      title: t('flow.reviewTitle'),
      body: t('flow.reviewBody'),
      Icon: ClipboardCheck,
      value: pending,
      unit: t('flow.reviewUnit'),
      cta: pending ? t('flow.reviewCta') : t('flow.historyCta'),
      onPress: () => navigation.navigate('History', pending ? { status: 'Pending' } : undefined),
      colors: tiles.amber,
    },
    {
      key: 'dispense',
      pill: t('flow.dispense'),
      title: t('flow.dispenseTitle'),
      body: t('flow.dispenseBody'),
      Icon: PackageCheck,
      value: reviewedToday,
      unit: t('flow.dispenseUnit'),
      cta: t('tools.check'),
      onPress: () => navigation.navigate('DispenseCheck'),
      colors: tiles.ink,
    },
    {
      key: 'followup',
      pill: t('flow.followup'),
      title: t('flow.followupTitle'),
      body: t('flow.followupBody'),
      Icon: CalendarClock,
      value: refills,
      unit: t('flow.followupUnit'),
      cta: t('flow.followupCta'),
      onPress: () => navigation.navigate('Patients'),
      colors: { bg: accents.green.bg, fg: theme.colors.text, muted: theme.colors.textSecondary },
    },
  ];

  const jumpTo = (key) => {
    setActive(key);
    // Land the band just under the sticky step bar.
    scrollRef.current?.scrollTo({ y: Math.max(0, (offsets.current[key] ?? 0) - barHeight.current + 1), animated: true });
  };

  // Highlights the pill for the step currently at the top of the screen.
  const onScroll = (event) => {
    const { contentOffset, layoutMeasurement, contentSize } = event.nativeEvent;
    const y = contentOffset.y + barHeight.current + 48;
    let current = 'scan';
    for (const step of steps) {
      if (offsets.current[step.key] !== undefined && y >= offsets.current[step.key]) current = step.key;
    }
    // The last band can't reach the top of the screen; at the bottom, it's the current step.
    if (contentOffset.y > 0 && contentOffset.y + layoutMeasurement.height >= contentSize.height - 24) {
      current = steps[steps.length - 1].key;
    }
    if (current !== active) setActive(current);
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={32}
        stickyHeaderIndices={[1]}
      >
        <View style={styles.top}>
          <AppHeader
            embedded
            title={t('flow.title')}
          />
          <Text style={styles.lead}>{t('flow.lead')}</Text>
        </View>

        {/* Sticky: stays at the top while scrolling, showing the current step. */}
        <View
          style={styles.stickyBar}
          onLayout={(event) => {
            barHeight.current = event.nativeEvent.layout.height;
          }}
        >
          <View style={styles.stickyInner}>
            <PillTabs
              bleed={theme.layout.pagePadding}
              items={steps.map((step, index) => ({
                key: step.key,
                label: step.pill,
                count: loading ? '–' : step.value,
                accessibilityLabel: `Step ${index + 1}: ${step.pill}, ${step.value}`,
              }))}
              value={active}
              onChange={jumpTo}
              accessibilityLabel="Prescription steps"
            />
          </View>
        </View>

        {steps.map((step, index) => {
          const onDark = step.key === 'dispense';
          // Light tint behind the big icon, except on dark bands.
          const darkBand = onDark || (theme.isDark && step.key === 'followup');
          return (
            <View
              key={step.key}
              style={[styles.band, { backgroundColor: step.colors.bg }]}
              onLayout={(event) => {
                offsets.current[step.key] = event.nativeEvent.layout.y;
              }}
            >
              <View style={styles.bandInner}>
                <View style={styles.bandTop}>
                  <View style={styles.bandCopy}>
                    <Text style={[styles.stepLabel, { color: step.colors.muted }]}>
                      {t('flow.step', { n: index + 1 })}
                    </Text>
                    <Text style={[styles.bandTitle, { color: step.colors.fg }]} accessibilityRole="header">
                      {step.title}
                    </Text>
                    <Text style={[styles.bandBody, { color: step.colors.muted }]}>{step.body}</Text>
                  </View>
                  <View style={[styles.bigIcon, darkBand ? styles.bigIconOnDark : styles.bigIconOnLight]}>
                    <step.Icon size={34} color={step.colors.fg} strokeWidth={2} />
                  </View>
                </View>

                <View style={[styles.stat, loading && styles.statLoading]} accessible accessibilityLabel={loading ? 'Loading' : `${step.value} ${step.unit}`}>
                  {loading ? (
                    <Skeleton
                      width={56}
                      height={44}
                      radius={10}
                      color={darkBand ? 'rgba(255,255,255,0.16)' : 'rgba(4,35,15,0.12)'}
                      style={styles.statSkeleton}
                    />
                  ) : (
                    <Text style={[styles.statValue, { color: step.colors.fg }]}>{step.value}</Text>
                  )}
                  <Text style={[styles.statUnit, { color: step.colors.muted }]}>{step.unit}</Text>
                </View>

                <Pressable
                  style={({ pressed }) => [styles.cta, onDark && styles.ctaOnDark, pressed && styles.pressed]}
                  onPress={step.onPress}
                  accessibilityRole="button"
                  accessibilityLabel={step.cta}
                >
                  <Text style={[styles.ctaText, onDark && styles.ctaTextOnDark]}>{step.cta}</Text>
                  <View style={[styles.ctaArrow, onDark && styles.ctaArrowOnDark]}>
                    <ArrowRight size={20} color={onDark ? tiles.green.bg : tiles.amber.fg} strokeWidth={2.4} />
                  </View>
                </Pressable>
              </View>
            </View>
          );
        })}

        <View style={styles.footer}>
          <Disclaimer compact />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const INK = '#0D0F12';

const createStyles = ({ colors, spacing, radius, typography, layout, motion }) => {
  const page = { width: '100%', maxWidth: 540, alignSelf: 'center', paddingHorizontal: layout.pagePadding };
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { paddingTop: spacing.xs, paddingBottom: layout.scrollBottomPadding },
    top: { ...page, gap: spacing.sm, paddingBottom: spacing.xxs },
    lead: {
      fontSize: typography.size.body,
      lineHeight: typography.lineHeight.body,
      color: colors.textSecondary,
      marginTop: -spacing.xs,
    },

    // The sticky step bar needs a solid background so content scrolls under it.
    stickyBar: { width: '100%', backgroundColor: colors.background, paddingVertical: spacing.sm, zIndex: 5 },
    stickyInner: { ...page },

    // Full-width coloured band for each step.
    band: { width: '100%', paddingVertical: spacing.xl + spacing.xs },
    bandInner: { ...page, gap: spacing.lg },
    bandTop: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md },
    bandCopy: { flex: 1, minWidth: 0, gap: spacing.xxs },
    stepLabel: {
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
    },
    bandTitle: {
      fontSize: 30,
      lineHeight: 36,
      fontWeight: typography.weight.bold,
      letterSpacing: -0.6,
    },
    bandBody: {
      fontSize: typography.size.body,
      lineHeight: typography.lineHeight.body,
    },
    bigIcon: {
      width: 76,
      height: 76,
      borderRadius: 38,
      alignItems: 'center',
      justifyContent: 'center',
    },
    bigIconOnLight: { backgroundColor: 'rgba(255,255,255,0.55)' },
    bigIconOnDark: { backgroundColor: 'rgba(255,255,255,0.1)' },

    stat: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
    statValue: {
      fontSize: 44,
      lineHeight: 50,
      fontWeight: typography.weight.bold,
      letterSpacing: -1.5,
      ...typography.numeric,
    },
    statLoading: { alignItems: 'center' },
    statSkeleton: { marginVertical: 3 },
    statUnit: {
      flex: 1,
      fontSize: typography.size.body,
      lineHeight: typography.lineHeight.body,
      fontWeight: typography.weight.medium,
    },

    // Black pill button with a round arrow, like the reference design.
    cta: {
      minHeight: 60,
      borderRadius: radius.full,
      paddingLeft: spacing.lg,
      paddingRight: spacing.xs,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      // Always black: it reads on every coloured band, in light and dark mode.
      backgroundColor: INK,
      ...(Platform.OS === 'web' ? motion.webTransition : null),
    },
    ctaOnDark: { backgroundColor: colors.tiles.green.bg },
    ctaText: {
      flex: 1,
      fontSize: 17,
      fontWeight: typography.weight.semibold,
      color: '#FFFFFF',
    },
    ctaTextOnDark: { color: colors.tiles.green.fg },
    ctaArrow: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.tiles.amber.bg,
    },
    ctaArrowOnDark: { backgroundColor: colors.tiles.green.fg },
    pressed: { opacity: 0.85, transform: [{ scale: 0.98 }] },

    footer: { ...page, paddingTop: spacing.lg },
  });
};
