import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AlertTriangle, Bell, BellCheck, Check, CheckCheck, Clock3, FileDown, FileText, Flag } from 'lucide-react-native';
import { pillFor, useAppTheme } from '../theme/colors';
import AppHeader from '../components/AppHeader';
import EmptyState from '../components/EmptyState';
import Disclaimer from '../components/Disclaimer';
import Button from '../components/Button';
import FadeIn from '../components/FadeIn';
import { SkeletonCardList } from '../components/Skeleton';
import PressableScale from '../components/PressableScale';
import { useNotifications } from '../hooks/useNotifications';
import { NOTIFICATION_TYPES } from '../services/notificationService';

export default function NotificationsScreen({ navigation }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { notifications, unreadCount, loading, error, refresh, markAllRead, markRead } = useNotifications();

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <AppHeader embedded title="Notifications" showBack onBack={() => navigation.goBack()} />
        <View style={styles.summary} accessible={false}>
          <View style={styles.summaryIcon}>
            {unreadCount > 0 ? (
              <Bell size={22} color={theme.colors.tiles.ink.fg} strokeWidth={2.2} />
            ) : (
              <BellCheck size={22} color={theme.colors.tiles.ink.fg} strokeWidth={2.2} />
            )}
            {unreadCount > 0 ? <View style={styles.summaryBadge} /> : null}
          </View>
          <View style={styles.summaryCopy}>
            <Text style={styles.summaryValue} accessibilityRole="header">
              {unreadCount > 0 ? `${unreadCount} unread` : 'All caught up'}
            </Text>
            <Text style={styles.summaryText}>
              {notifications.length} in total
            </Text>
          </View>
          {unreadCount > 0 ? (
            <PressableScale
              style={styles.markAll}
              onPress={markAllRead}
              accessibilityRole="button"
              accessibilityLabel="Mark all notifications as read"
              hitSlop={6}
            >
              <CheckCheck size={16} color={theme.colors.tiles.green.fg} strokeWidth={2.4} />
              <Text style={styles.markAllText}>Read all</Text>
            </PressableScale>
          ) : null}
        </View>

        {error ? (
          <View style={styles.errorBanner} accessible accessibilityRole="alert">
            <Text style={styles.errorText}>Could not refresh notifications.</Text>
            <Button label="Retry" variant="text" onPress={() => void refresh()} />
          </View>
        ) : null}

        {loading ? (
          <SkeletonCardList count={4} />
        ) : notifications.length === 0 ? (
          <EmptyState
            title="No notifications yet"
            subtitle="Scan reviews, flags and low-confidence results will show up here."
            icon={FileText}
            tone="amber"
          />
        ) : (
          <FadeIn style={styles.groups}>
            {[
              {
                key: 'new',
                title: 'New',
                items: notifications.filter((item) => !item.read),
              },
              {
                key: 'earlier',
                title: 'Earlier',
                items: notifications.filter((item) => item.read),
              },
            ]
              .filter((group) => group.items.length > 0)
              .map((group) => (
                <View key={group.key} style={styles.group}>
                  <Text style={styles.groupTitle} accessibilityRole="header">
                    {group.title}
                  </Text>
                  <View style={styles.cards}>
                    {group.items.map((item) => {
                      const kind = notificationKind(item, theme.colors);
                      return (
                        <PressableScale
                          key={item.id}
                          style={[styles.card, !item.read && styles.cardUnread]}
                          onPress={() => markRead(item.id)}
                          accessibilityRole="button"
                          accessibilityLabel={`${item.read ? '' : 'Unread. '}${item.title}. ${item.message}. ${item.time}`}
                          accessibilityHint={item.read ? undefined : 'Marks it as read'}
                        >
                          <View style={[styles.icon, { backgroundColor: pillFor(theme.colors, kind.pill).bg }]}>
                            <kind.Icon size={20} color={pillFor(theme.colors, kind.pill).fg} strokeWidth={2.2} />
                          </View>
                          <View style={styles.cardContent}>
                            <View style={styles.cardTop}>
                              <Text style={[styles.cardTitle, item.read && styles.cardTitleRead]} numberOfLines={1}>
                                {item.title}
                              </Text>
                              {!item.read ? <View style={styles.unreadDot} /> : null}
                            </View>
                            <Text style={styles.cardMessage} numberOfLines={2}>
                              {item.message}
                            </Text>
                            <View style={styles.cardFooter}>
                              <View style={[styles.tag, { backgroundColor: pillFor(theme.colors, kind.pill).bg }]}>
                                <Text style={[styles.tagText, { color: pillFor(theme.colors, kind.pill).fg }]}>{kind.label}</Text>
                              </View>
                              <Text style={styles.cardTime} numberOfLines={1}>
                                {item.time}
                              </Text>
                            </View>
                          </View>
                        </PressableScale>
                      );
                    })}
                  </View>
                </View>
              ))}
          </FadeIn>
        )}

        <Disclaimer compact />
      </ScrollView>
    </SafeAreaView>
  );
}

/** Icon, colour and tag for each kind of notification. */
function notificationKind(item, colors) {
  const { accents } = colors;
  if (item.type === NOTIFICATION_TYPES.REVIEWED || item.icon === 'check') {
    return { Icon: Check, tone: accents.green, pill: 'green', label: 'Reviewed' };
  }
  if (item.type === NOTIFICATION_TYPES.FLAGGED) return { Icon: Flag, tone: accents.rose, pill: 'ink', label: 'Flagged' };
  if (item.type === NOTIFICATION_TYPES.LOW_CONFIDENCE || item.icon === 'warning') {
    return { Icon: AlertTriangle, tone: accents.yellow, pill: 'yellow', label: 'Low confidence' };
  }
  if (item.type === NOTIFICATION_TYPES.AWAITING_REVIEW) return { Icon: Clock3, tone: accents.amber, pill: 'yellow', label: 'To review' };
  if (item.type === NOTIFICATION_TYPES.EXPORT) return { Icon: FileDown, tone: accents.blue, pill: 'neutral', label: 'Export' };
  return { Icon: FileText, tone: accents.violet, pill: 'neutral', label: 'Update' };
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    scrollContent: {
      width: '100%',
      maxWidth: 540,
      alignSelf: 'center',
      paddingHorizontal: layout.pagePadding,
      paddingTop: spacing.xs,
      paddingBottom: layout.scrollBottomPadding,
      gap: spacing.md + spacing.xxs,
    },
    summary: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      padding: spacing.md,
      borderRadius: radius.tile,
      backgroundColor: colors.tiles.ink.bg,
    },
    summaryIcon: {
      width: 48,
      height: 48,
      borderRadius: 16,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.1)',
    },
    summaryBadge: {
      position: 'absolute',
      top: 11,
      right: 12,
      width: 9,
      height: 9,
      borderRadius: 5,
      borderWidth: 1.5,
      borderColor: colors.tiles.ink.bg,
      backgroundColor: colors.tiles.green.bg,
    },
    summaryCopy: { flex: 1, minWidth: 0, gap: 2 },
    summaryValue: {
      fontSize: 20,
      lineHeight: 26,
      fontWeight: typography.weight.bold,
      color: colors.tiles.ink.fg,
      ...typography.numeric,
    },
    summaryText: { fontSize: typography.size.caption, color: colors.tiles.ink.muted, ...typography.numeric },
    markAll: {
      minHeight: 36,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.full,
      backgroundColor: colors.tiles.green.bg,
    },
    markAllText: { fontSize: typography.size.caption, fontWeight: typography.weight.bold, color: colors.tiles.green.fg },
    errorBanner: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      backgroundColor: colors.redBg,
      borderRadius: radius.control,
      paddingHorizontal: spacing.md,
    },
    errorText: {
      flex: 1,
      fontSize: typography.size.small,
      color: colors.red,
    },
    group: { gap: spacing.sm },
    groupTitle: {
      fontSize: typography.size.caption,
      fontWeight: typography.weight.bold,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
      color: colors.muted,
    },
    cards: { gap: spacing.sm },
    card: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.card,
      backgroundColor: colors.surface,
    },
    cardUnread: { borderWidth: 1.5, borderColor: colors.tiles.green.bg, padding: spacing.md - 1.5 },
    icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
    cardContent: { flex: 1, minWidth: 0, gap: 4 },
    cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    cardTitle: {
      flexShrink: 1,
      fontSize: typography.size.subtitle,
      lineHeight: typography.lineHeight.subtitle,
      fontWeight: typography.weight.bold,
      color: colors.text,
    },
    cardTitleRead: { fontWeight: typography.weight.semibold, color: colors.textSecondary },
    unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.tiles.green.bg },
    cardMessage: { fontSize: typography.size.small, lineHeight: typography.lineHeight.small, color: colors.muted },
    cardFooter: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      marginTop: 4,
    },
    tag: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: radius.full },
    tagText: { fontSize: typography.size.caption, fontWeight: typography.weight.bold },
    cardTime: { fontSize: typography.size.caption, color: colors.muted, ...typography.numeric },
    groups: { gap: spacing.md + spacing.xxs },
  });
