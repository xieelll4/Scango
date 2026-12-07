import React, { useCallback, useMemo, useState } from 'react';
import {
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { ArrowUpRight, PillBottle } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { useT } from '../i18n';
import { refillLabel, refillsDue } from '../utils/refills';
import { recordField } from '../utils/patients';
import { formatRelativeTime } from '../utils/confidenceUtils';
import { isPending } from '../utils/statusUtils';
import { storageService } from '../services/storageService';
import { greetingForHour, useGreeting } from '../hooks/useGreeting';
import { useUnreadCount } from '../hooks/useNotifications';
import AppHeader from '../components/AppHeader';
import AboutApp from '../components/AboutApp';
import SectionHeader from '../components/SectionHeader';
import HistoryCard from '../components/HistoryCard';
import PressableScale from '../components/PressableScale';
import HomeBento from '../components/HomeBento';
import Disclaimer from '../components/Disclaimer';
import { navBottomOffset } from '../utils/navLayout';

export default function HomeScreen({ navigation }) {
  const theme = useAppTheme();
  const insets = useSafeAreaInsets();
  const styles = useMemo(() => createStyles(theme, insets.bottom), [theme, insets.bottom]);
  const t = useT();
  const { name } = useGreeting();
  const salutation = greetingForHour(new Date().getHours());
  const unreadCount = useUnreadCount();
  const [scans, setScans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(false);

  const loadScans = useCallback(async () => {
    setError(false);
    try {
      const history = await storageService.getHistory();
      setScans(history);
    } catch {
      setScans([]);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const refreshScans = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadScans();
    } finally {
      setRefreshing(false);
    }
  }, [loadScans]);

  useFocusEffect(
    useCallback(() => {
      loadScans();
    }, [loadScans])
  );

  const counts = useMemo(
    () => ({
      All: scans.length,
      Pending: scans.filter(isPending).length,
    }),
    [scans]
  );

  const todayScans = useMemo(() => {
    const today = new Date();
    return scans.filter((item) => {
      const timestamp = new Date(item.date || item.createdAt || 0);
      return !Number.isNaN(timestamp.getTime()) && timestamp.toDateString() === today.toDateString();
    });
  }, [scans]);

  const todayCounts = useMemo(
    () => ({
      Total: todayScans.length,
      Reviewed: todayScans.filter((item) => item.status === 'Reviewed').length,
      Pending: todayScans.filter(isPending).length,
      Flagged: todayScans.filter((item) => item.status === 'Flagged').length,
    }),
    [todayScans]
  );

  const statusLine = useMemo(() => {
    if (todayCounts.Total === 0) return 'No scans yet today.';
    return `${todayCounts.Total} scanned today · ${todayCounts.Reviewed} reviewed`;
  }, [todayCounts.Reviewed, todayCounts.Total]);

  const refills = useMemo(() => refillsDue(scans).slice(0, 3), [scans]);
  const refillText = (daysLeft) => refillLabel(t, daysLeft);

  const needsReview = useMemo(() => scans.filter(isPending).slice(0, 2), [scans]);
  const hasReviewSection = !loading && counts.Pending > 0;

  const openResult = (item) =>
    navigation.navigate('Result', {
      imageUri: item.imageUri,
      fileName: item.fileName,
      record: item,
    });

  const showHistory = (status) => {
    navigation.navigate('History', { status });
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView
        style={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refreshScans}
            tintColor={theme.colors.primaryDark}
            colors={[theme.colors.primaryDark]}
            accessibilityLabel="Refresh prescription scans"
          />
        }
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <AppHeader
          embedded
          compactBrand
          userName={name}
          onNotification={() => navigation.navigate('Notifications')}
          onProfile={() => navigation.navigate('Profile')}
          hasUnread={unreadCount > 0}
        />
        <View style={styles.greetingSection}>
          <Text style={styles.greeting} accessibilityRole="header">
            <Text style={styles.salutation}>{salutation},</Text>
            {'\n'}
            {name}
          </Text>
          <Text style={styles.date} accessibilityRole="text">
            {error ? "Today's scans couldn't be loaded." : statusLine}
          </Text>
        </View>

        <HomeBento
          pending={counts.Pending}
          loading={loading}
          onCamera={() => navigation.navigate('Scan', { initialMode: 'camera' })}
          onGallery={() => navigation.navigate('Scan', { initialMode: 'gallery' })}
          onReview={() => showHistory('Pending')}
        />

        {!loading && todayCounts.Total > 0 ? (
          <View
            style={styles.today}
            accessible
            accessibilityLabel={`Today: ${todayCounts.Total} scanned, ${todayCounts.Reviewed} reviewed, ${
              todayCounts.Pending
            } to review, ${todayCounts.Flagged} flagged`}
          >
            <View style={styles.todayHead}>
              <Text style={styles.todayTitle}>Today</Text>
              <Text style={styles.todayTotal}>
                <Text style={styles.todayTotalValue}>{todayCounts.Total}</Text> scanned
              </Text>
            </View>
            <View style={styles.todayBar}>
              {[
                { key: 'Reviewed', color: theme.colors.accents.green.solid },
                { key: 'Pending', color: theme.colors.tiles.amber.bg },
                { key: 'Flagged', color: theme.colors.accents.rose.solid },
              ]
                .filter((part) => todayCounts[part.key] > 0)
                .map((part) => (
                  <View key={part.key} style={[styles.todaySegment, { flex: todayCounts[part.key], backgroundColor: part.color }]} />
                ))}
            </View>
            <View style={styles.todayLegend}>
              {[
                { key: 'Reviewed', label: t('stats.reviewed'), color: theme.colors.accents.green.solid },
                { key: 'Pending', label: t('stats.toReview'), color: theme.colors.tiles.amber.bg },
                { key: 'Flagged', label: t('stats.flagged'), color: theme.colors.accents.rose.solid },
              ].map((part) => (
                <View key={part.key} style={styles.legendItem}>
                  <View style={[styles.legendDot, { backgroundColor: part.color }]} />
                  <Text style={styles.legendValue}>{todayCounts[part.key]}</Text>
                  <Text style={styles.legendLabel} numberOfLines={1}>
                    {part.label}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {refills.length ? (
          <View style={styles.section}>
            <SectionHeader title={`${t('home.refills')} (${refills.length})`} />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.refillScroll}
              contentContainerStyle={[styles.refillRow, refills.length === 1 && styles.refillRowSingle]}
            >
              {refills.map(({ record, info }) => {
                const overdue = info.daysLeft <= 0;
                const left = Math.max(0, Math.min(1, info.daysLeft / info.days));
                const drug = [recordField(record, 'drugName'), recordField(record, 'strength')].filter(Boolean).join(' ');
                return (
                  <PressableScale
                    key={record.id}
                    style={[styles.refillCard, refills.length === 1 && styles.refillCardSingle]}
                    onPress={() => openResult(record)}
                    accessibilityRole="button"
                    accessibilityLabel={`${recordField(record, 'patientName')}, ${drug}, ${refillText(info.daysLeft)}`}
                  >
                    <View style={styles.refillTop}>
                      <View style={styles.refillIcon}>
                        <PillBottle size={18} color="#FFFFFF" strokeWidth={2.2} />
                      </View>
                      <View style={[styles.daysPill, overdue && styles.daysPillOverdue]}>
                        <Text style={[styles.daysText, overdue && styles.daysTextOverdue]}>{refillText(info.daysLeft)}</Text>
                      </View>
                    </View>
                    <View style={styles.refillCopy}>
                      <Text style={styles.refillName} numberOfLines={1}>
                        {recordField(record, 'patientName') || 'Unknown patient'}
                      </Text>
                      <Text style={styles.refillDrug} numberOfLines={1}>
                        {drug}
                      </Text>
                    </View>
                    <View style={styles.refillTrack}>
                      <View style={[styles.refillFill, { width: `${Math.max(4, left * 100)}%` }]} />
                    </View>
                  </PressableScale>
                );
              })}
            </ScrollView>
          </View>
        ) : null}

        {hasReviewSection ? (
          <View style={styles.section}>
            <SectionHeader
              title={`${t('stats.toReview')} (${counts.Pending})`}
              actionLabel={t('common.seeAll')}
              onAction={() => showHistory('Pending')}
              actionAccessibilityLabel={`See all ${counts.Pending} prescriptions to review`}
            />
            <View style={styles.cards}>
              {needsReview.map((item) => (
                <View key={item.id} style={styles.cardClip}>
                  <HistoryCard
                    item={item}
                    timeLabel={formatRelativeTime(item.date || item.createdAt)}
                    onPress={() => openResult(item)}
                  />
                </View>
              ))}
              {counts.Pending > needsReview.length ? (
                <PressableScale
                  style={styles.moreRow}
                  onPress={() => showHistory('Pending')}
                  accessibilityRole="button"
                  accessibilityLabel={`See ${counts.Pending - needsReview.length} more to review`}
                >
                  <Text style={styles.moreText}>{counts.Pending - needsReview.length} more to review</Text>
                  <ArrowUpRight size={16} color={theme.colors.text} strokeWidth={2.2} />
                </PressableScale>
              ) : null}
            </View>
          </View>
        ) : null}

        <AboutApp scanCount={scans.length} />

        <Disclaimer compact />
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout, motion, shadow }, bottomInset) =>
  StyleSheet.create({
    today: { backgroundColor: colors.surface, borderRadius: radius.tile, padding: spacing.md, gap: spacing.sm },
    todayHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
    todayTitle: { fontSize: typography.size.subtitle, fontWeight: typography.weight.bold, color: colors.text },
    todayTotal: { fontSize: typography.size.small, color: colors.muted },
    todayTotalValue: { fontWeight: typography.weight.bold, color: colors.text, ...typography.numeric },
    todayBar: {
      flexDirection: 'row',
      gap: 3,
      height: 10,
      borderRadius: 5,
      overflow: 'hidden',
      backgroundColor: colors.background,
    },
    todaySegment: { height: 10 },
    todayLegend: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.xs },
    legendItem: { flexDirection: 'row', alignItems: 'center', gap: 5, flexShrink: 1 },
    legendDot: { width: 8, height: 8, borderRadius: 4 },
    legendValue: { fontSize: typography.size.small, fontWeight: typography.weight.bold, color: colors.text, ...typography.numeric },
    legendLabel: { flexShrink: 1, fontSize: typography.size.caption, color: colors.muted },
    refillScroll: { marginHorizontal: -layout.pagePadding, flexGrow: 0 },
    refillRow: { gap: spacing.sm, paddingHorizontal: layout.pagePadding },
    refillRowSingle: { flexGrow: 1 },
    refillCard: {
      width: 250,
      borderRadius: radius.tile,
      padding: spacing.md,
      gap: spacing.md,
      backgroundColor: colors.accents.rose.bg,
    },
    refillCardSingle: { flex: 1, width: undefined },
    refillTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.xs },
    refillIcon: {
      width: 36,
      height: 36,
      borderRadius: 18,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.accents.rose.solid,
    },
    daysPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full, backgroundColor: colors.background },
    daysPillOverdue: { backgroundColor: colors.accents.rose.solid },
    daysText: { fontSize: typography.size.caption, fontWeight: typography.weight.bold, color: colors.accents.rose.fg, ...typography.numeric },
    daysTextOverdue: { color: '#FFFFFF' },
    refillCopy: { gap: 2 },
    refillName: { fontSize: typography.size.subtitle, fontWeight: typography.weight.bold, color: colors.text },
    refillDrug: { fontSize: typography.size.small, color: colors.textSecondary },
    refillTrack: { height: 6, borderRadius: 3, backgroundColor: 'rgba(127,127,127,0.18)', overflow: 'hidden' },
    refillFill: { height: 6, borderRadius: 3, backgroundColor: colors.accents.rose.solid },
    cards: { gap: spacing.sm },
    cardClip: { borderRadius: radius.card, overflow: 'hidden' },
    moreRow: {
      minHeight: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
    },
    moreText: { fontSize: typography.size.small, fontWeight: typography.weight.bold, color: colors.text },
    container: { flex: 1, backgroundColor: colors.background },
    scroll: { flex: 1, width: '100%' },
    scrollContent: {
      width: '100%',
      maxWidth: 540,
      alignSelf: 'center',
      paddingHorizontal: layout.pagePadding,
      paddingTop: spacing.xs,
      paddingBottom:
        Platform.OS === 'web'
          ? 'calc(112px + env(safe-area-inset-bottom))'
          : Math.max(layout.scrollBottomPadding, navBottomOffset(bottomInset, layout) + layout.bottomNavHeight + spacing.lg),
      gap: spacing.lg,
    },
    greetingSection: {
      gap: spacing.xxs,
      // Pulls the greeting up under the header (the scroll gap alone is too loose).
      marginTop: -spacing.sm,
    },
    greeting: {
      fontSize: 30,
      lineHeight: 38,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.tight,
      color: colors.text,
      textAlign: 'left',
    },
    salutation: {
      fontWeight: typography.weight.regular,
      color: colors.textSecondary,
    },
    date: {
      fontSize: typography.size.body,
      lineHeight: typography.lineHeight.body,
      color: colors.muted,
      textAlign: 'left',
    },
    section: {
      gap: spacing.sm,
    },
  });
