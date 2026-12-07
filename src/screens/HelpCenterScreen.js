import React, { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  ChevronLeft,
  ChevronRight,
  Clock3,
  Database,
  LockKeyhole,
  MessageCircleQuestion,
  MessageSquareText,
  Rocket,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import PillTabs from '../components/PillTabs';
import { animateNextLayout } from '../utils/motion';
import { ALL_ARTICLES, FAQ_IDS, HELP_CATEGORIES } from '../data/helpArticles';

const HISTORY_KEY = '@prescription_reader:help_search_history';
const HISTORY_MAX = 8;

const ICONS = { faq: MessageCircleQuestion, start: Rocket, safety: ShieldCheck, security: LockKeyhole, data: Database };

/**
 * Help Center: a green header with category icons, then a white sheet with the
 * questions. FAQ groups the most asked ones; other categories have topic tabs.
 * The search pill switches to a search view.
 */
export default function HelpCenterScreen({ navigation }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  const [category, setCategory] = useState('faq');
  const [topicIndex, setTopicIndex] = useState(0);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [history, setHistory] = useState([]);
  const [resultFilter, setResultFilter] = useState('all');
  const ink = theme.colors.tiles.green.fg;

  const categories = [{ key: 'faq', label: 'FAQ' }, ...HELP_CATEGORIES];
  // FAQ gets one pill per category, holding that category's most asked questions.
  const topics =
    category === 'faq'
      ? HELP_CATEGORIES.map((group) => ({
          label: group.label,
          articles: group.topics.flatMap((topic) => topic.articles).filter((article) => FAQ_IDS.includes(article.id)),
        })).filter((group) => group.articles.length)
      : HELP_CATEGORIES.find((item) => item.key === category)?.topics || [];
  const open = (id) => navigation.navigate('HelpArticle', { id });

  // Recent searches, newest first, kept on this device only.
  useEffect(() => {
    AsyncStorage.getItem(HISTORY_KEY)
      .then((raw) => {
        const saved = raw ? JSON.parse(raw) : [];
        if (Array.isArray(saved)) setHistory(saved.filter((item) => typeof item === 'string'));
      })
      .catch(() => {});
  }, []);

  const saveHistory = (next) => {
    setHistory(next);
    AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next)).catch(() => {});
  };
  const remember = (text) => {
    const term = text.trim();
    if (!term) return;
    const lower = term.toLowerCase();
    saveHistory([term, ...history.filter((item) => item.toLowerCase() !== lower)].slice(0, HISTORY_MAX));
  };
  const forget = (term) => {
    animateNextLayout();
    saveHistory(history.filter((item) => item !== term));
  };
  const clearHistory = () => {
    animateNextLayout();
    setHistory([]);
    AsyncStorage.removeItem(HISTORY_KEY).catch(() => {});
  };

  const results = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text) return [];
    return ALL_ARTICLES.filter((article) => `${article.q} ${article.a}`.toLowerCase().includes(text));
  }, [query]);

  // Result pills: All, then each category that has a match.
  const resultGroups = [
    { key: 'all', label: 'All', articles: results },
    ...HELP_CATEGORIES.map((group) => ({
      key: group.key,
      label: group.label,
      articles: results.filter((article) => article.category === group.key),
    })).filter((group) => group.articles.length),
  ];
  const resultIndex = Math.max(0, resultGroups.findIndex((group) => group.key === resultFilter));
  const changeQuery = (value) => {
    setQuery(value);
    setResultFilter('all');
  };

  // Green pill tabs with a count, shared by the topics and the search results.
  const renderPills = (items, selectedIndex, onSelect) => (
    <PillTabs
      items={items.map((item, index) => ({
        key: String(index),
        label: item.label,
        count: item.articles.length,
        accessibilityLabel: `${item.label}, ${item.articles.length} ${item.articles.length === 1 ? 'question' : 'questions'}`,
      }))}
      value={String(selectedIndex)}
      onChange={(key) => onSelect(Number(key))}
      bleed={theme.layout.pagePadding}
      style={styles.pills}
    />
  );

  const Row = ({ article, fromSearch }) => (
    <Pressable
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
      onPress={() => {
        if (fromSearch) remember(query);
        open(article.id);
      }}
      accessibilityRole="button"
      accessibilityLabel={article.q}
    >
      <Text style={styles.rowText}>{article.q}</Text>
      <ChevronRight size={18} color={theme.colors.muted} strokeWidth={2} />
    </Pressable>
  );

  const feedbackButton = (
    <Pressable
      style={({ pressed }) => [styles.floating, { bottom: insets.bottom + 24 }, pressed && styles.rowPressed]}
      onPress={() => navigation.navigate('Feedback')}
      accessibilityRole="button"
      accessibilityLabel="Send feedback"
    >
      <MessageSquareText size={22} color="#FFFFFF" strokeWidth={2} />
      <Text style={styles.floatingText}>Feedback</Text>
    </Pressable>
  );

  if (searching) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
        <View style={styles.searchHeader}>
          <View style={styles.searchTop}>
            <Pressable
              style={styles.back}
              onPress={() => {
                animateNextLayout();
                setSearching(false);
                changeQuery('');
              }}
              accessibilityRole="button"
              accessibilityLabel="Close search"
              hitSlop={8}
            >
              <ChevronLeft size={26} color={ink} strokeWidth={2.2} />
            </Pressable>
            <Text style={[styles.searchTitle, { color: ink }]}>Help Center</Text>
            <View style={styles.back} />
          </View>
          <View style={styles.searchField}>
            <Search size={20} color={theme.colors.muted} strokeWidth={2} />
            <TextInput
              style={styles.searchInput}
              value={query}
              onChangeText={changeQuery}
              placeholder="Enter your question or keyword"
              placeholderTextColor={theme.colors.muted}
              autoFocus
              returnKeyType="search"
              onSubmitEditing={() => remember(query)}
              accessibilityLabel="Search help"
            />
            {query ? (
              <Pressable onPress={() => changeQuery('')} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8}>
                <X size={18} color={theme.colors.muted} strokeWidth={2} />
              </Pressable>
            ) : null}
          </View>
        </View>
        <ScrollView style={styles.sheet} contentContainerStyle={styles.sheetContent} keyboardShouldPersistTaps="handled">
          {query.trim() ? (
            results.length ? (
              <>
                {renderPills(resultGroups, resultIndex, (index) => setResultFilter(resultGroups[index].key))}
                {resultGroups[resultIndex].articles.map((article) => (
                  <Row key={article.id} article={article} fromSearch />
                ))}
              </>
            ) : (
              <Text style={styles.hint}>No answers match “{query.trim()}”. Try another word, or send us feedback.</Text>
            )
          ) : history.length ? (
            <>
              <View style={styles.historyHead}>
                <Text style={styles.historyTitle}>Search history</Text>
                <Pressable onPress={clearHistory} accessibilityRole="button" accessibilityLabel="Clear all search history" hitSlop={8}>
                  <Text style={styles.clearAll}>Clear All</Text>
                </Pressable>
              </View>
              {history.map((term) => (
                <View key={term} style={styles.historyRow}>
                  <Pressable
                    style={({ pressed }) => [styles.historyTap, pressed && styles.rowPressed]}
                    onPress={() => changeQuery(term)}
                    accessibilityRole="button"
                    accessibilityLabel={`Search ${term}`}
                  >
                    <Clock3 size={18} color={theme.colors.muted} strokeWidth={2} />
                    <Text style={styles.historyText} numberOfLines={1}>
                      {term}
                    </Text>
                  </Pressable>
                  <Pressable onPress={() => forget(term)} accessibilityRole="button" accessibilityLabel={`Remove ${term}`} hitSlop={10}>
                    <X size={16} color={theme.colors.muted} strokeWidth={2} />
                  </Pressable>
                </View>
              ))}
            </>
          ) : (
            <Text style={styles.hint}>Search questions like “PIN”, “backup” or “barcode”.</Text>
          )}
        </ScrollView>
        {feedbackButton}
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable
            style={styles.back}
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={8}
          >
            <ChevronLeft size={26} color={ink} strokeWidth={2.2} />
          </Pressable>
          <View style={styles.titleRow}>
            <Text style={[styles.title, { color: ink }]} accessibilityRole="header">
              Help Center
            </Text>
            <Pressable
              style={styles.searchPill}
              onPress={() => {
                animateNextLayout();
                setSearching(true);
              }}
              accessibilityRole="button"
              accessibilityLabel="Search help"
            >
              <Search size={20} color={theme.colors.muted} strokeWidth={2} />
            </Pressable>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.noGrow}
          contentContainerStyle={styles.categories}
          accessibilityRole="tablist"
        >
          {categories.map((item) => {
            const Icon = ICONS[item.key];
            const selected = item.key === category;
            return (
              <Pressable
                key={item.key}
                style={styles.category}
                onPress={() => {
                  if (item.key === category) return;
                  animateNextLayout();
                  setCategory(item.key);
                  setTopicIndex(0);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected }}
                accessibilityLabel={item.label}
              >
                <View style={[styles.categoryIcon, selected && styles.categoryIconActive]}>
                  <Icon size={28} color={ink} strokeWidth={selected ? 2.4 : 2} />
                </View>
                <Text style={[styles.categoryLabel, { color: ink }, selected && styles.categoryLabelActive]} numberOfLines={2}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.sheetBody}>
          {topics.length ? (
            <>
              {renderPills(topics, topicIndex, setTopicIndex)}
              {(topics[topicIndex] || topics[0]).articles.map((article) => (
                <Row key={article.id} article={article} />
              ))}
            </>
          ) : null}
        </View>
      </ScrollView>
      {feedbackButton}
    </SafeAreaView>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.tiles.green.bg },
    scroll: { flexGrow: 1 },
    // Horizontal rows must not stretch to fill the height.
    noGrow: { flexGrow: 0, flexShrink: 0 },

    header: { paddingHorizontal: layout.pagePadding, paddingTop: spacing.xs, gap: spacing.md },
    back: { width: 40, height: 40, justifyContent: 'center' },
    titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
    title: { fontSize: 32, lineHeight: 38, fontWeight: typography.weight.bold, letterSpacing: -0.6, flexShrink: 1 },
    searchPill: {
      width: 84,
      height: 40,
      borderRadius: radius.full,
      backgroundColor: colors.elevated,
      justifyContent: 'center',
      paddingHorizontal: spacing.md,
    },

    categories: { paddingHorizontal: spacing.xs, paddingTop: spacing.lg, paddingBottom: spacing.md, gap: spacing.xxs },
    category: { width: 92, alignItems: 'center', gap: spacing.xs },
    categoryIcon: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
    categoryIconActive: { backgroundColor: 'rgba(4,35,15,0.14)' },
    categoryLabel: { fontSize: typography.size.small, lineHeight: 18, textAlign: 'center' },
    categoryLabelActive: { fontWeight: typography.weight.bold },

    // The white sheet with rounded top corners.
    sheetBody: {
      flexGrow: 1,
      backgroundColor: colors.background,
      borderTopLeftRadius: radius.sheet + 4,
      borderTopRightRadius: radius.sheet + 4,
      paddingHorizontal: layout.pagePadding,
      paddingTop: spacing.lg,
      paddingBottom: 140,
      gap: spacing.xs,
    },

    pills: { marginBottom: spacing.md },

    row: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      paddingVertical: spacing.sm,
    },
    rowPressed: { opacity: 0.6 },
    rowText: { flex: 1, fontSize: typography.size.body, lineHeight: 22, color: colors.text },

    floating: {
      position: Platform.OS === 'web' ? 'fixed' : 'absolute',
      right: 0,
      minWidth: 76,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.md,
      borderTopLeftRadius: 30,
      borderBottomLeftRadius: 30,
      // Black in light mode; a lighter tile with an edge so it shows in dark mode.
      backgroundColor: colors.tiles.ink.bg,
      borderWidth: 1,
      borderRightWidth: 0,
      borderColor: colors.borderStrong,
      alignItems: 'center',
      gap: 2,
    },
    floatingText: { fontSize: typography.size.caption, color: '#FFFFFF', fontWeight: typography.weight.medium },

    // Search view
    searchHeader: { paddingHorizontal: layout.pagePadding, paddingTop: spacing.xs, paddingBottom: spacing.lg, gap: spacing.md },
    searchTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
    searchTitle: { fontSize: typography.size.body, fontWeight: typography.weight.semibold },
    searchField: {
      minHeight: 52,
      borderRadius: radius.control + 2,
      backgroundColor: colors.elevated,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.md,
    },
    searchInput: {
      flex: 1,
      fontSize: typography.size.body,
      color: colors.text,
      paddingVertical: spacing.sm,
      ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : null),
    },
    sheet: {
      flex: 1,
      backgroundColor: colors.background,
      borderTopLeftRadius: radius.sheet + 4,
      borderTopRightRadius: radius.sheet + 4,
    },
    sheetContent: { paddingHorizontal: layout.pagePadding, paddingTop: spacing.lg, paddingBottom: 140 },
    hint: { fontSize: typography.size.body, lineHeight: 22, color: colors.muted },
    historyHead: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: spacing.xs,
    },
    historyTitle: { fontSize: 18, fontWeight: typography.weight.bold, color: colors.text },
    clearAll: { fontSize: typography.size.small, fontWeight: typography.weight.semibold, color: colors.muted },
    historyRow: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    historyTap: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
    historyText: { flex: 1, fontSize: typography.size.body, color: colors.text },
  });
