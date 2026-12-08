import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import {
  ArrowDownUp,
  CalendarDays,
  ChevronDown,
  Download,
  FileText,
  ScanLine,
  Search as SearchIcon,
  WifiOff,
  X,
} from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { useDebouncedValue } from '../hooks/useDebouncedValue';
import { HISTORY_STATUS_FILTERS, isPending, matchesStatus } from '../utils/statusUtils';
import { exportCsv, exportPdf } from '../utils/exportUtils';
import { storageService } from '../services/storageService';
import { sessionService } from '../services/sessionService';
import { notificationService, NOTIFICATION_TYPES } from '../services/notificationService';
import AppHeader from '../components/AppHeader';
import { matchesSearch } from '../utils/patients';
import { useT } from '../i18n';
import HistoryCard from '../components/HistoryCard';
import PillTabs from '../components/PillTabs';
import HistoryEmptyState from '../components/HistoryEmptyState';
import Disclaimer from '../components/Disclaimer';
import SwipeableRow from '../components/SwipeableRow';
import BottomSheet from '../components/BottomSheet';
import Toast from '../components/Toast';
import { SkeletonCardList } from '../components/Skeleton';

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first', short: 'Newest' },
  { value: 'oldest', label: 'Oldest first', short: 'Oldest' },
  { value: 'patient', label: 'Patient A-Z', short: 'A–Z' },
];

const DATE_OPTIONS = [
  { value: 'all', label: 'All dates' },
  { value: 'today', label: 'Today' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: 'custom', label: 'Custom range' },
];

const DEFAULT_FILTERS = {
  status: 'All',
  sort: 'newest',
  range: 'all',
  from: '',
  to: '',
  search: '',
};

const QUERY_KEYS = ['status', 'sort', 'range'];

const normalizeChoice = (value, options, fallback) =>
  options.some((option) => option.value === value) ? value : fallback;

function readQuery() {
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !window.location) return null;
  const params = new URLSearchParams(window.location.search);
  if (!QUERY_KEYS.some((key) => params.has(key))) return null;
  const status = params.get('status');
  return {
    ...DEFAULT_FILTERS,
    status: ['All', 'Reviewed', 'Pending', 'Flagged'].includes(status) ? status : 'All',
    sort: normalizeChoice(params.get('sort'), SORT_OPTIONS, DEFAULT_FILTERS.sort),
    range: normalizeChoice(params.get('range'), DATE_OPTIONS, DEFAULT_FILTERS.range),
  };
}

function writeQuery({ status, sort, range }) {
  if (
    Platform.OS !== 'web' ||
    typeof window === 'undefined' ||
    !window.location ||
    !window.history?.pushState
  ) {
    return;
  }
  const params = new URLSearchParams(window.location.search);
  const set = (key, value, fallback) => {
    if (value && value !== fallback) params.set(key, value);
    else params.delete(key);
  };
  set('status', status, DEFAULT_FILTERS.status);
  set('sort', sort, DEFAULT_FILTERS.sort);
  set('range', range, DEFAULT_FILTERS.range);
  params.delete('from');
  params.delete('to');
  const query = params.toString();
  const next = `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next !== current) window.history.pushState({ historyFilters: true }, '', next);
}

const startOfToday = () => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  return date;
};

const rangeFor = (range) => {
  if (range === 'all' || range === 'custom') return { from: '', to: '' };
  const to = new Date();
  const from = startOfToday();
  if (range === '7d') from.setDate(from.getDate() - 7);
  if (range === '30d') from.setDate(from.getDate() - 30);
  return { from: from.toISOString(), to: to.toISOString() };
};

const isValidDate = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(new Date(value).getTime());

const groupTitleFor = (value) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Undated';
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return 'Today';
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday';
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

function ToolButton({ label, onPress, icon: Icon, active = false, accessibilityLabel }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createControlStyles(theme), [theme]);
  const tint = active ? theme.colors.primary : theme.colors.textSecondary;

  return (
    <Pressable
      style={({ pressed, hovered }) => [
        styles.control,
        active && styles.controlActive,
        !active && (pressed || hovered) && styles.controlHovered,
      ]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <Icon size={14} color={tint} strokeWidth={2} />
      <Text style={[styles.label, { color: tint }]} numberOfLines={1}>
        {label}
      </Text>
      <ChevronDown size={14} color={tint} strokeWidth={2} />
    </Pressable>
  );
}

export default function HistoryScreen({ navigation, route }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const [initialQuery] = useState(() => {
    const query = readQuery() || DEFAULT_FILTERS;
    const routeStatus = route?.params?.status;
    return {
      ...query,
      status: HISTORY_STATUS_FILTERS.some((option) => option.value === routeStatus)
        ? routeStatus
        : query.status,
    };
  });
  const [searchInput, setSearchInput] = useState('');
  const [filters, setFilters] = useState({
    status: initialQuery.status,
    sort: initialQuery.sort,
    range: initialQuery.range,
    from: initialQuery.from,
    to: initialQuery.to,
  });
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [offline, setOffline] = useState(() =>
    Platform.OS === 'web' && typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [sheet, setSheet] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState(null);
  const [draftFrom, setDraftFrom] = useState(initialQuery.from);
  const [draftTo, setDraftTo] = useState(initialQuery.to);
  const [focusedControl, setFocusedControl] = useState(null);
  const applyingPopRef = useRef(false);
  const skipFirstWriteRef = useRef(true);
  const search = useDebouncedValue(searchInput, 250);

  useEffect(() => {
    if (
      Platform.OS !== 'web' ||
      typeof window === 'undefined' ||
      typeof window.addEventListener !== 'function'
    ) {
      return undefined;
    }
    const onPop = () => {
      const next = readQuery() || DEFAULT_FILTERS;
      applyingPopRef.current = true;
      setFilters({
        status: next.status,
        sort: next.sort,
        range: next.range,
        from: next.from,
        to: next.to,
      });
    };
    const goOnline = () => setOffline(false);
    const goOffline = () => setOffline(true);
    window.addEventListener('popstate', onPop);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('popstate', onPop);
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    if (skipFirstWriteRef.current) {
      skipFirstWriteRef.current = false;
      return;
    }
    if (applyingPopRef.current) {
      applyingPopRef.current = false;
      return;
    }
    writeQuery({ status: filters.status, sort: filters.sort, range: filters.range });
  }, [filters.status, filters.sort, filters.range]);

  const loadHistory = useCallback(async () => {
    setError(false);
    try {
      setHistory(await storageService.getHistory());
    } catch {
      setHistory([]);
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      const routeStatus = route?.params?.status;
      if (HISTORY_STATUS_FILTERS.some((option) => option.value === routeStatus)) {
        setFilters((previous) => ({ ...previous, status: routeStatus }));
      }
      loadHistory();
    }, [loadHistory, route?.params?.status])
  );

  const effectiveRange = useMemo(() => {
    if (filters.range === 'custom') return { from: filters.from, to: filters.to };
    return rangeFor(filters.range);
  }, [filters.range, filters.from, filters.to]);

  const statusBase = useMemo(() => {
    return history.filter((item) => {
      if (!matchesSearch(item, search)) return false;
      if (!effectiveRange.from && !effectiveRange.to) return true;
      const timestamp = new Date(item.createdAt || item.date || 0).getTime();
      if (Number.isNaN(timestamp)) return false;
      if (effectiveRange.from && timestamp < new Date(effectiveRange.from).getTime()) return false;
      if (effectiveRange.to && timestamp > new Date(effectiveRange.to).getTime() + 86400000) return false;
      return true;
    });
  }, [history, search, effectiveRange]);

  const statusCounts = useMemo(
    () => ({
      All: statusBase.length,
      Reviewed: statusBase.filter((item) => item.status === 'Reviewed').length,
      Pending: statusBase.filter(isPending).length,
      Flagged: statusBase.filter((item) => item.status === 'Flagged').length,
    }),
    [statusBase]
  );

  const filtered = useMemo(
    () => statusBase.filter((item) => matchesStatus(item, filters.status)),
    [statusBase, filters.status]
  );

  const sorted = useMemo(() => {
    const items = [...filtered];
    if (filters.sort === 'oldest') {
      return items.sort(
        (a, b) =>
          new Date(a.createdAt || a.date || 0).getTime() -
          new Date(b.createdAt || b.date || 0).getTime()
      );
    }
    if (filters.sort === 'patient') {
      return items.sort((a, b) =>
        (a.patientName || '').localeCompare(b.patientName || '', undefined, {
          sensitivity: 'base',
        })
      );
    }
    return items.sort(
      (a, b) =>
        new Date(b.createdAt || b.date || 0).getTime() -
        new Date(a.createdAt || a.date || 0).getTime()
    );
  }, [filtered, filters.sort]);

  const sections = useMemo(() => {
    const groups = new Map();
    sorted.forEach((item) => {
      const title = groupTitleFor(item.createdAt || item.date);
      if (!groups.has(title)) groups.set(title, []);
      groups.get(title).push(item);
    });
    return Array.from(groups, ([title, data]) => ({ title, data }));
  }, [sorted]);

  const sortOption = SORT_OPTIONS.find((option) => option.value === filters.sort) || SORT_OPTIONS[0];
  const rangeLabel =
    filters.range === 'custom' && filters.from && filters.to
      ? `${filters.from} to ${filters.to}`
      : DATE_OPTIONS.find((option) => option.value === filters.range)?.label || 'All dates';
  const hasActiveFilters = Boolean(
    search || filters.status !== 'All' || filters.range !== 'all'
  );

  const clearAll = useCallback(() => {
    setSearchInput('');
    setFilters({ ...DEFAULT_FILTERS });
  }, []);

  const openDateSheet = useCallback(() => {
    setDraftFrom(filters.from);
    setDraftTo(filters.to);
    setSheet('date');
  }, [filters.from, filters.to]);

  const closeSheet = useCallback(() => setSheet(null), []);
  const dismissToast = useCallback(() => setToast(null), []);

  const runExport = useCallback(
    async (format) => {
      if (!sessionService.can('export')) {
        setToast({ id: Date.now(), message: 'Your role cannot export prescription data.' });
        return;
      }
      if (filtered.length === 0) {
        setToast({ id: Date.now(), message: 'No results to export.' });
        return;
      }
      setExporting(true);
      try {
        if (format === 'csv') await exportCsv(filtered);
        else await exportPdf(filtered);
        notificationService.recordExport(filtered.length);
      } catch {
        setToast({ id: Date.now(), message: 'The file could not be created. Please try again.' });
      } finally {
        setExporting(false);
      }
    },
    [filtered]
  );

  const updateStatus = useCallback(async (item, status, message) => {
    const previous = item.status || 'Needs Review';
    const previousConfirmedAt = item.confirmedAt;
    const appliedAt = new Date().toISOString();
    setHistory((prev) =>
      prev.map((entry) => (entry.id === item.id ? { ...entry, status, confirmedAt: appliedAt } : entry))
    );
    try {
      await storageService.updatePrescription(item.id, { status, confirmedAt: appliedAt });
    } catch {
      setHistory((prev) =>
        prev.map((entry) =>
          entry.id === item.id
            ? { ...entry, status: previous, confirmedAt: previousConfirmedAt }
            : entry
        )
      );
      setToast({
        id: Date.now(),
        message: 'Could not save this status. Please try again.',
      });
      return;
    }

    if (status === 'Reviewed') {
      notificationService.recordEvent(NOTIFICATION_TYPES.REVIEWED, {
        id: item.id,
        patientName: item.patientName,
        at: appliedAt,
      });
    }
    setToast({
      id: Date.now(),
      message,
      actionLabel: 'Undo',
      onAction: async () => {
        setHistory((prev) =>
          prev.map((entry) =>
            entry.id === item.id
              ? { ...entry, status: previous, confirmedAt: previousConfirmedAt }
              : entry
          )
        );
        setToast(null);
        try {
          await storageService.updatePrescription(item.id, {
            status: previous,
            confirmedAt: previousConfirmedAt,
          });
        } catch {
          setHistory((prev) =>
            prev.map((entry) =>
              entry.id === item.id ? { ...entry, status, confirmedAt: appliedAt } : entry
            )
          );
          setToast({
            id: Date.now(),
            message: 'Could not undo this status change. Please try again.',
          });
        }
      },
    });
  }, []);

  const canReview = sessionService.can('confirm');
  const statusPills = HISTORY_STATUS_FILTERS.map((option) => ({
    value: option.value,
    label: option.value === 'Pending' ? t('stats.toReview') : option.label,
  }));
  // All, To review, Reviewed, Flagged
  statusPills.splice(1, 0, statusPills.splice(2, 1)[0]);

  const sortSheetOptions = SORT_OPTIONS.map((option) => ({
    ...option,
    selected: option.value === filters.sort,
    onPress: () => setFilters((prev) => ({ ...prev, sort: option.value })),
  }));

  const dateSheetOptions = [
    ...DATE_OPTIONS.slice(0, 4).map((option) => ({
      ...option,
      selected: option.value === filters.range,
      onPress: () =>
        setFilters((prev) => ({ ...prev, range: option.value, from: '', to: '' })),
    })),
    {
      ...DATE_OPTIONS[4],
      selected: filters.range === 'custom',
      disabled: !isValidDate(draftFrom) || !isValidDate(draftTo),
      onPress: () =>
        setFilters((prev) => ({ ...prev, range: 'custom', from: draftFrom, to: draftTo })),
    },
  ];

  const exportSheetOptions = [
    { label: 'CSV', onPress: () => void runExport('csv'), disabled: exporting },
    { label: 'PDF', onPress: () => void runExport('pdf'), disabled: exporting },
    { label: 'Cancel', onPress: () => {} },
  ];

  const renderEmptyState = () => {
    const isFirstScan = history.length === 0 && !hasActiveFilters;
    const title = isFirstScan
      ? 'Your history starts with a scan'
      : filters.status === 'Pending'
        ? 'Nothing needs review'
        : 'No matching prescriptions';
    const subtitle = isFirstScan
      ? 'Save a prescription scan to find it here for review and export.'
      : filters.status === 'Pending'
        ? 'Every scanned prescription has been reviewed.'
        : 'Try another search or clear your filters.';

    return (
      <HistoryEmptyState
        title={title}
        subtitle={subtitle}
        icon={isFirstScan ? ScanLine : FileText}
        actionVariant={isFirstScan ? 'primary' : 'secondary'}
        actionLabel={isFirstScan ? 'Scan a prescription' : 'Clear filters'}
        onAction={isFirstScan ? () => navigation.navigate('Scan') : clearAll}
        showScanIcon={isFirstScan}
      />
    );
  };

  // Scrolls with the list, so nothing stays pinned at the top.
  const listHeader = (
    <View style={styles.listHeader}>
      <AppHeader
        title={t('history.title')}
        actions={
          <TouchableOpacity
            style={[styles.headerButton, focusedControl === 'export' && styles.focused]}
            onPress={() => setSheet('export')}
            onFocus={() => setFocusedControl('export')}
            onBlur={() => setFocusedControl(null)}
            accessibilityRole="button"
            accessibilityLabel="Export filtered history"
            activeOpacity={0.9}
          >
            <Download size={theme.icon.size} color={theme.colors.muted} strokeWidth={theme.icon.strokeWidth} />
          </TouchableOpacity>
        }
      />
      {offline ? (
        <View style={styles.offlineBanner} accessible accessibilityRole="status">
          <WifiOff size={18} color={theme.colors.amber} strokeWidth={theme.icon.strokeWidth} />
          <Text style={styles.offlineText}>Offline. Saved scans are still available.</Text>
        </View>
      ) : null}

      {error ? (
        <View style={styles.errorBanner} accessible accessibilityRole="alert">
          <Text style={styles.errorText}>Could not load history.</Text>
          <TouchableOpacity
            onPress={loadHistory}
            accessibilityRole="button"
            accessibilityLabel="Retry loading history"
            hitSlop={8}
          >
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <View style={styles.controls}>
        <PillTabs
          bleed={theme.layout.pagePadding}
          items={statusPills.map((pill) => ({
            key: pill.value,
            count: loading ? '–' : statusCounts[pill.value],
            label: pill.label,
            accessibilityLabel: loading ? pill.label : `${pill.label}: ${statusCounts[pill.value]}`,
          }))}
          value={filters.status}
          onChange={(status) => setFilters((prev) => ({ ...prev, status }))}
          accessibilityLabel="Filter by status"
        />
        <View style={[styles.searchRow, focusedControl === 'search' && styles.searchRowFocused]}>
          <SearchIcon size={theme.icon.size} color={theme.colors.muted} strokeWidth={theme.icon.strokeWidth} />
          <TextInput
            style={styles.searchInput}
            value={searchInput}
            onChangeText={setSearchInput}
            placeholder={t('history.search')}
            placeholderTextColor={theme.colors.muted}
            onFocus={() => setFocusedControl('search')}
            onBlur={() => setFocusedControl(null)}
            autoCapitalize="words"
            autoCorrect={false}
            accessible
            accessibilityLabel="Search patient or drug"
            returnKeyType="search"
          />
          {searchInput ? (
            <TouchableOpacity
              style={styles.clearSearchButton}
              onPress={() => setSearchInput('')}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
              hitSlop={8}
            >
              <X size={theme.icon.size} color={theme.colors.muted} strokeWidth={theme.icon.strokeWidth} />
            </TouchableOpacity>
          ) : null}
        </View>

        <View style={styles.resultsBar}>
          {hasActiveFilters ? (
            <Pressable
              onPress={clearAll}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Clear all filters"
            >
              <Text style={styles.clearAll}>Clear</Text>
            </Pressable>
          ) : null}
          <View style={styles.flex} />
          <ToolButton
            icon={ArrowDownUp}
            label={sortOption.short}
            active={filters.sort !== DEFAULT_FILTERS.sort}
            onPress={() => setSheet('sort')}
            accessibilityLabel={`Sort: ${sortOption.label}. Change sort`}
          />
          <ToolButton
            icon={CalendarDays}
            label={filters.range === 'all' ? 'Dates' : rangeLabel}
            active={filters.range !== DEFAULT_FILTERS.range}
            onPress={openDateSheet}
            accessibilityLabel={`Date range: ${rangeLabel}. Change date range`}
          />
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <View style={styles.body}>
        {loading ? (
          <ScrollView contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
            {listHeader}
            <View style={styles.loadingList}>
              <SkeletonCardList count={4} />
            </View>
          </ScrollView>
        ) : (
          <SectionList
            style={styles.historyList}
            sections={sections}
            keyExtractor={(item) => item.id || String(item.createdAt)}
            renderSectionHeader={({ section }) => (
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionHeaderText} accessibilityRole="header">
                  {section.title}
                </Text>
              </View>
            )}
            renderItem={({ item }) => (
              <View style={styles.rowCard}>
                <SwipeableRow
                  onReview={
                    item.status === 'Reviewed' || !canReview
                      ? undefined
                      : () =>
                          navigation.navigate('Result', {
                            imageUri: item.imageUri,
                            fileName: item.fileName,
                            record: item,
                          })
                  }
                  onFlag={
                    item.status === 'Flagged' || !canReview
                      ? undefined
                      : () => updateStatus(item, 'Flagged', 'Flagged for follow-up')
                  }
                  reviewedDisabled={item.status === 'Reviewed'}
                  flaggedDisabled={item.status === 'Flagged'}
                >
                  <HistoryCard
                    item={item}
                    onPress={() =>
                      navigation.navigate('Result', {
                        imageUri: item.imageUri,
                        fileName: item.fileName,
                        record: item,
                      })
                    }
                  />
                </SwipeableRow>
              </View>
            )}
            stickySectionHeadersEnabled={false}
            ListHeaderComponent={listHeader}
            ListEmptyComponent={<View style={styles.emptyWrap}>{renderEmptyState()}</View>}
            ListFooterComponent={
              sections.length ? (
                <View style={styles.footer}>
                  <Disclaimer compact />
                </View>
              ) : null
            }
            contentContainerStyle={styles.listContent}
            keyboardShouldPersistTaps="handled"
          />
        )}
      </View>

      <BottomSheet
        visible={sheet === 'sort'}
        title="Sort history"
        options={sortSheetOptions}
        onClose={closeSheet}
      />
      <BottomSheet
        visible={sheet === 'date'}
        title="Date range"
        onClose={closeSheet}
        options={dateSheetOptions}
      >
        <View style={styles.customRange}>
          <View style={styles.dateField}>
            <Text style={styles.dateLabel}>From (YYYY-MM-DD)</Text>
            <TextInput
              style={[styles.dateInput, focusedControl === 'from' && styles.focused]}
              value={draftFrom}
              onChangeText={setDraftFrom}
              onFocus={() => setFocusedControl('from')}
              onBlur={() => setFocusedControl(null)}
              placeholder="2026-01-01"
              placeholderTextColor={theme.colors.muted}
              keyboardType="numbers-and-punctuation"
              accessible
              accessibilityLabel="Start date"
            />
          </View>
          <View style={styles.dateField}>
            <Text style={styles.dateLabel}>To (YYYY-MM-DD)</Text>
            <TextInput
              style={[styles.dateInput, focusedControl === 'to' && styles.focused]}
              value={draftTo}
              onChangeText={setDraftTo}
              onFocus={() => setFocusedControl('to')}
              onBlur={() => setFocusedControl(null)}
              placeholder="2026-12-31"
              placeholderTextColor={theme.colors.muted}
              keyboardType="numbers-and-punctuation"
              accessible
              accessibilityLabel="End date"
            />
          </View>
        </View>
      </BottomSheet>
      <BottomSheet
        visible={sheet === 'export'}
        title="Export results"
        message="The file contains patient information. Store it securely."
        options={exportSheetOptions}
        onClose={closeSheet}
      />

      <Toast
        visible={Boolean(toast)}
        message={toast?.message || ''}
        actionLabel={toast?.actionLabel}
        onAction={toast?.onAction}
        onDismiss={dismissToast}
      />
    </SafeAreaView>
  );
}

const createControlStyles = ({ colors, spacing, radius, typography, motion }) =>
  StyleSheet.create({
    control: {
      minHeight: 34,
      maxWidth: 150,
      flexShrink: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 10,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      ...(Platform.OS === 'web' ? motion.webTransition : null),
    },
    controlHovered: { backgroundColor: colors.surfaceMuted },
    controlActive: { backgroundColor: colors.primarySoft },
    label: {
      flexShrink: 1,
      fontSize: typography.size.caption,
      fontWeight: typography.weight.semibold,
      ...typography.numeric,
    },
  });

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    body: { flex: 1 },
    headerButton: {
      width: layout.touchTarget,
      height: layout.touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.full,
    },
    focused: {
      outlineColor: colors.primary,
      outlineWidth: 2,
      outlineOffset: 2,
      outlineStyle: 'solid',
    },
    offlineBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: layout.pagePadding,
      paddingVertical: spacing.sm,
      borderBottomWidth: layout.hairline,
      borderBottomColor: colors.divider,
    },
    offlineText: {
      flex: 1,
      fontSize: typography.size.small,
      color: colors.amber,
    },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      marginHorizontal: layout.pagePadding,
      marginTop: spacing.sm,
      padding: spacing.sm,
      backgroundColor: colors.redBg,
      borderRadius: radius.control,
    },
    errorText: {
      flex: 1,
      fontSize: typography.size.small,
      color: colors.red,
    },
    retryText: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.semibold,
      color: colors.red,
    },
    controls: {
      width: '100%',
      maxWidth: 540,
      alignSelf: 'center',
      paddingHorizontal: layout.pagePadding,
      paddingTop: spacing.xs,
      gap: spacing.sm,
    },
    searchRow: {
      minHeight: layout.inputHeight,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingLeft: spacing.sm,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
    },
    searchRowFocused: {
      borderColor: colors.primary,
    },
    clearSearchButton: {
      width: layout.touchTarget,
      height: layout.touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.full,
    },
    searchInput: {
      flex: 1,
      minWidth: 0,
      fontSize: typography.size.body,
      color: colors.text,
      paddingVertical: 0,
      ...(Platform.OS === 'web'
        ? { outlineStyle: 'none', outlineWidth: 0, boxShadow: 'none' }
        : null),
    },
    resultsBar: {
      minHeight: 36,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    flex: { flex: 1 },
    clearAll: {
      fontSize: typography.size.small,
      color: colors.primary,
      fontWeight: typography.weight.semibold,
    },
    footer: { paddingTop: spacing.lg },
    customRange: {
      flexDirection: 'row',
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    dateField: { flex: 1, minWidth: 0 },
    dateLabel: {
      fontSize: typography.size.small,
      color: colors.muted,
      marginBottom: spacing.xs,
    },
    dateInput: {
      height: layout.inputHeight,
      borderWidth: layout.hairline,
      borderColor: colors.borderStrong,
      borderRadius: radius.control,
      backgroundColor: colors.surface,
      color: colors.text,
      paddingHorizontal: spacing.sm,
      fontSize: typography.size.small,
      ...typography.numeric,
    },
    sectionHeader: {
      paddingTop: spacing.sm,
      paddingBottom: spacing.xs,
      backgroundColor: colors.background,
    },
    sectionHeaderText: {
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
      color: colors.muted,
    },
    listContent: {
      width: '100%',
      maxWidth: 540,
      alignSelf: 'center',
      paddingBottom: layout.scrollBottomPadding,
      paddingHorizontal: layout.pagePadding,
      flexGrow: 1,
    },
    // The header stays at the top; only the empty message is centred below it.
    emptyWrap: { flexGrow: 1, justifyContent: 'center' },
    historyList: { flex: 1 },
    // Each record is its own card; the swipe actions show inside its rounded corners.
    rowCard: {
      width: '100%',
      marginBottom: spacing.sm,
      overflow: 'hidden',
      borderRadius: radius.card,
      backgroundColor: colors.surface,
    },
    // Cancels the list's side padding; the header and controls pad themselves.
    listHeader: { marginHorizontal: -layout.pagePadding },
    loadingList: {
      paddingTop: spacing.sm,
      gap: spacing.sm,
    },
  });
