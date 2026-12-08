import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { AlertTriangle, BarChart3, CheckCircle2, Clock3, PencilLine, ScanLine, ShieldAlert } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { useT } from '../i18n';
import EmptyState from '../components/EmptyState';
import AppHeader from '../components/AppHeader';
import FadeIn from '../components/FadeIn';
import { Skeleton, SkeletonChart, SkeletonTiles } from '../components/Skeleton';
import { storageService } from '../services/storageService';
import { computeInsights, formatDuration } from '../utils/insights';

// Status colours for the chart, checked with the dataviz validator against each
// surface. Every segment also has an icon, a label and a count in the legend.
const STATUS_COLORS = {
  light: { reviewed: '#15803D', toReview: '#D97706', flagged: '#C0262D' },
  dark: { reviewed: '#34B27A', toReview: '#CC8A1A', flagged: '#E8556A' },
};
const CHART_HEIGHT = 132;

const dayLabel = (time) => new Date(time).toLocaleDateString(undefined, { weekday: 'narrow' });
const fullDay = (time) => new Date(time).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });

export default function InsightsScreen({ navigation }) {
  const theme = useAppTheme();
  const t = useT();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(null);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      storageService.getHistory().then((history) => {
        if (active) setData(computeInsights(history));
      });
      return () => {
        active = false;
      };
    }, [])
  );

  const statusColors = theme.isDark ? STATUS_COLORS.dark : STATUS_COLORS.light;
  const { accents, tiles: solid } = theme.colors;
  // Fills for the status bar: the same green / yellow / red as Home's tiles.
  const segmentColors = { reviewed: solid.green.bg, toReview: solid.amber.bg, flagged: accents.rose.solid };

  if (!data) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <ScrollView contentContainerStyle={styles.content} scrollEnabled={false}>
          <AppHeader embedded title={t('insights.title')} showBack onBack={() => navigation.goBack()} />
          <Text style={styles.subtitle}>{t('insights.subtitle')}</Text>
          <SkeletonTiles count={4} columns={2} />
          <SkeletonChart />
          <View style={styles.card}>
            <Skeleton width="40%" height={14} />
            <Skeleton width="100%" height={18} radius={9} />
            <Skeleton width="70%" height={12} />
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  const max = Math.max(1, ...data.perDay.map((day) => day.count));
  const active = selected ?? data.perDay.length - 1;
  const statuses = [
    { key: 'reviewed', label: t('stats.reviewed'), Icon: CheckCircle2 },
    { key: 'toReview', label: t('stats.toReview'), Icon: Clock3 },
    { key: 'flagged', label: t('stats.flagged'), Icon: AlertTriangle },
  ];
  const tiles = [
    {
      label: t('insights.total'),
      value: String(data.total),
      Icon: ScanLine,
      tone: { bg: solid.green.bg, fg: solid.green.fg, text: solid.green.fg, muted: solid.green.muted },
    },
    { label: t('insights.avgReview'), value: formatDuration(data.medianReview), Icon: Clock3, tone: { bg: solid.ink.bg, fg: solid.ink.fg, text: solid.ink.fg, muted: solid.ink.muted } },
    {
      label: t('insights.corrections'),
      value: data.correctionRate === null ? '—' : `${Math.round(data.correctionRate * 100)}%`,
      Icon: PencilLine,
      tone: { bg: solid.amber.bg, fg: solid.amber.fg, text: solid.amber.fg, muted: solid.amber.muted },
    },
    { label: t('insights.alerts'), value: String(data.alerts), Icon: ShieldAlert, tone: { bg: theme.colors.surface, fg: theme.colors.text, text: theme.colors.text, muted: theme.colors.muted } },
  ];
  const topMax = Math.max(1, ...data.topMedicines.map((item) => item.count));

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppHeader
          embedded
          title={t('insights.title')}
          showBack
          onBack={() => navigation.goBack()}
        />
        <Text style={styles.subtitle}>{t('insights.subtitle')}</Text>

        {data.total === 0 ? (
          <EmptyState
            icon={BarChart3}
            title={t('insights.title')}
            subtitle={t('insights.empty')}
            actionLabel={t('home.scanTitle')}
            onAction={() => navigation.navigate('Scan', { initialMode: 'camera' })}
          />
        ) : (
          <FadeIn style={styles.loaded}>
            <View style={styles.tiles}>
              {tiles.map(({ label, value, Icon, tone }) => (
                <View key={label} style={[styles.tile, { backgroundColor: tone.bg }]} accessible accessibilityLabel={`${label}: ${value}`}>
                  <Icon size={18} color={tone.fg} strokeWidth={2} />
                  <Text style={[styles.tileValue, tone.text && { color: tone.text }]}>{value}</Text>
                  <Text style={[styles.tileLabel, tone.muted && { color: tone.muted }]} numberOfLines={1}>
                    {label}
                  </Text>
                </View>
              ))}
            </View>

            <View style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle}>{t('insights.scans')}</Text>
                <Text style={styles.readout} accessibilityLiveRegion="polite">
                  {fullDay(data.perDay[active].day)} · <Text style={styles.readoutValue}>{data.perDay[active].count}</Text>
                </Text>
              </View>
              <View style={styles.chart}>
                {data.perDay.map((day, index) => {
                  const height = day.count ? Math.max(6, (day.count / max) * CHART_HEIGHT) : 0;
                  const isActive = index === active;
                  return (
                    <Pressable
                      key={day.day}
                      style={styles.barSlot}
                      onPress={() => setSelected(index)}
                      onHoverIn={() => setSelected(index)}
                      accessibilityRole="button"
                      accessibilityLabel={`${fullDay(day.day)}: ${day.count} scans`}
                    >
                      <View style={styles.barTrack}>
                        {isActive && day.count ? <Text style={styles.barValue}>{day.count}</Text> : null}
                        <View
                          style={[
                            styles.bar,
                            { height, backgroundColor: solid.green.bg, opacity: isActive ? 1 : 0.4 },
                          ]}
                        />
                      </View>
                      <Text style={[styles.dayLabel, isActive && styles.dayLabelActive]}>{dayLabel(day.day)}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            <View style={styles.card}>
              <Text style={styles.cardTitle}>{t('insights.status')}</Text>
              <View style={styles.segmented} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                {statuses.map(({ key }) =>
                  data.status[key] ? (
                    <View key={key} style={{ flex: data.status[key], backgroundColor: segmentColors[key] }} />
                  ) : null
                )}
              </View>
              <View style={styles.legend}>
                {statuses.map(({ key, label, Icon }) => (
                  <View key={key} style={styles.legendRow} accessible accessibilityLabel={`${label}: ${data.status[key]}`}>
                    <Icon size={16} color={statusColors[key]} strokeWidth={2.2} />
                    <Text style={styles.legendLabel}>{label}</Text>
                    <Text style={styles.legendValue}>{data.status[key]}</Text>
                  </View>
                ))}
              </View>
            </View>

            {data.topMedicines.length ? (
              <View style={styles.card}>
                <Text style={styles.cardTitle}>{t('insights.top')}</Text>
                <View style={styles.topList}>
                  {data.topMedicines.map((item) => (
                    <View key={item.name} style={styles.topRow} accessible accessibilityLabel={`${item.name}: ${item.count}`}>
                      <View style={styles.topText}>
                        <Text style={styles.topName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={styles.topCount}>{item.count}</Text>
                      </View>
                      <View style={[styles.topTrack, { backgroundColor: accents.green.bg }]}>
                        <View
                          style={[styles.topBar, { width: `${(item.count / topMax) * 100}%`, backgroundColor: solid.green.bg }]}
                        />
                      </View>
                    </View>
                  ))}
                </View>
              </View>
            ) : null}
          </FadeIn>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: {
      width: '100%',
      maxWidth: 640,
      alignSelf: 'center',
      padding: layout.pagePadding,
      paddingTop: spacing.xs,
      paddingBottom: layout.bottomNavHeight + spacing.xxl,
      gap: spacing.md,
    },
    titleBlock: { paddingTop: spacing.sm, gap: 2 },
    title: {
      fontSize: typography.size.display,
      lineHeight: typography.lineHeight.display,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.tight,
      color: colors.text,
      fontFamily: typography.family,
    },
    subtitle: { fontSize: typography.size.small, color: colors.muted, fontFamily: typography.family },
    loaded: { gap: spacing.md },
    tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
    tile: {
      flexGrow: 1,
      flexBasis: '45%',
      minHeight: 96,
      borderRadius: radius.card,
      padding: spacing.md,
      gap: spacing.xxs,
      justifyContent: 'space-between',
    },
    tileValue: {
      fontSize: typography.size.title,
      lineHeight: typography.lineHeight.title,
      fontWeight: typography.weight.semibold,
      color: colors.text,
      fontFamily: typography.family,
      ...typography.numeric,
    },
    tileLabel: { fontSize: typography.size.caption, color: colors.textSecondary, fontFamily: typography.family },
    card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: spacing.md, gap: spacing.sm },
    cardHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: spacing.sm },
    cardTitle: {
      fontSize: typography.size.body,
      fontWeight: typography.weight.semibold,
      color: colors.text,
      fontFamily: typography.family,
    },
    readout: { fontSize: typography.size.caption, color: colors.muted, fontFamily: typography.family },
    readoutValue: { color: colors.text, fontWeight: typography.weight.semibold, ...typography.numeric },
    chart: { flexDirection: 'row', alignItems: 'flex-end', paddingTop: spacing.xs },
    barSlot: { flex: 1, alignItems: 'center', minHeight: layout.touchTarget },
    barTrack: {
      height: CHART_HEIGHT + 18,
      width: '100%',
      alignItems: 'center',
      justifyContent: 'flex-end',
      paddingHorizontal: 6,
      borderBottomWidth: layout.hairline,
      borderBottomColor: colors.borderStrong,
    },
    bar: { width: '100%', maxWidth: 28, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
    barValue: {
      fontSize: typography.size.caption,
      fontWeight: typography.weight.semibold,
      color: colors.text,
      marginBottom: 2,
      fontFamily: typography.family,
      ...typography.numeric,
    },
    dayLabel: {
      marginTop: 6,
      fontSize: 11,
      color: colors.muted,
      fontFamily: typography.family,
    },
    dayLabelActive: { color: colors.text, fontWeight: typography.weight.semibold },
    segmented: {
      flexDirection: 'row',
      height: 8,
      gap: 2,
      borderRadius: 4,
      overflow: 'hidden',
      marginTop: spacing.xs,
    },
    legend: { gap: spacing.xs },
    legendRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    legendLabel: { flex: 1, fontSize: typography.size.small, color: colors.textSecondary, fontFamily: typography.family },
    legendValue: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.semibold,
      color: colors.text,
      fontFamily: typography.family,
      ...typography.numeric,
    },
    topList: { gap: spacing.sm },
    topRow: { gap: 6 },
    topText: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm },
    topName: { flex: 1, fontSize: typography.size.small, color: colors.text, fontFamily: typography.family },
    topCount: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.semibold,
      color: colors.text,
      fontFamily: typography.family,
      ...typography.numeric,
    },
    topTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
    topBar: { height: 8, borderRadius: 4 },
  });
