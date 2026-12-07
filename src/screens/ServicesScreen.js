import React, { useMemo } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  BarChart3,
  Barcode,
  CircleHelp,
  ClipboardCheck,
  Clock3,
  Image as ImageIcon,
  MessageSquareText,
  Pill,
  ScanLine,
  Settings,
  ShieldCheck,
  Users,
} from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { useT } from '../i18n';
import AppHeader from '../components/AppHeader';

/**
 * Every feature in one place, grouped under coloured banners
 * (green and black alternate), each with a grid of icon tiles.
 */
export default function ServicesScreen({ navigation }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();

  const groups = [
    {
      title: t('services.prescriptions'),
      items: [
        { key: 'scan', label: t('tabs.scan'), Icon: ScanLine, onPress: () => navigation.navigate('Scan', { initialMode: 'camera' }) },
        { key: 'upload', label: t('home.upload'), Icon: ImageIcon, onPress: () => navigation.navigate('Scan', { initialMode: 'gallery' }) },
        { key: 'history', label: t('tabs.history'), Icon: Clock3, onPress: () => navigation.navigate('History') },
        { key: 'review', label: t('stats.toReview'), Icon: ClipboardCheck, onPress: () => navigation.navigate('History', { status: 'Pending' }) },
      ],
    },
    {
      title: t('services.pharmacy'),
      items: [
        { key: 'drugs', label: t('tools.drugs'), Icon: Pill, onPress: () => navigation.navigate('Drugs') },
        { key: 'check', label: t('tools.check'), Icon: Barcode, onPress: () => navigation.navigate('DispenseCheck') },
        { key: 'patients', label: t('tabs.patients'), Icon: Users, onPress: () => navigation.navigate('Patients') },
      ],
    },
    {
      title: t('services.reports'),
      items: [
        { key: 'insights', label: t('tools.insights'), Icon: BarChart3, onPress: () => navigation.navigate('Insights') },
      ],
    },
    {
      title: t('services.help'),
      items: [
        { key: 'help', label: t('services.helpCenter'), Icon: CircleHelp, onPress: () => navigation.navigate('HelpCenter') },
        { key: 'security', label: t('services.security'), Icon: ShieldCheck, onPress: () => navigation.navigate('Security') },
        { key: 'feedback', label: t('services.feedback'), Icon: MessageSquareText, onPress: () => navigation.navigate('Feedback') },
        { key: 'settings', label: t('tools.settings'), Icon: Settings, onPress: () => navigation.navigate('Profile') },
      ],
    },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <AppHeader
          embedded
          title={t('services.title')}
        />

        {groups.map((group, index) => {
          const banner = index % 2 === 0 ? theme.colors.tiles.green : theme.colors.tiles.ink;
          return (
            <View key={group.title} style={styles.group}>
              <View style={[styles.banner, { backgroundColor: banner.bg }]}>
                <Text style={[styles.bannerText, { color: banner.fg }]} accessibilityRole="header">
                  {group.title}
                </Text>
              </View>
              <View style={styles.grid}>
                {group.items.map(({ key, label, Icon, onPress }) => (
                  <Pressable
                    key={key}
                    style={styles.item}
                    onPress={onPress}
                    accessibilityRole="button"
                    accessibilityLabel={label}
                  >
                    {({ pressed, hovered }) => (
                      <>
                        <View style={[styles.iconTile, (pressed || hovered) && styles.iconTileActive]}>
                          <Icon size={28} color={theme.colors.text} strokeWidth={2} />
                        </View>
                        <Text style={styles.itemLabel} numberOfLines={2}>
                          {label}
                        </Text>
                      </>
                    )}
                  </Pressable>
                ))}
              </View>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const TILE = 64;

const createStyles = ({ colors, spacing, radius, typography, layout, motion }) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: {
      width: '100%',
      maxWidth: 540,
      alignSelf: 'center',
      paddingHorizontal: layout.pagePadding,
      paddingTop: spacing.xs,
      paddingBottom: layout.scrollBottomPadding,
      gap: spacing.lg,
    },
    group: { gap: spacing.md },
    banner: {
      minHeight: 52,
      borderRadius: radius.control + 4,
      paddingHorizontal: spacing.md + spacing.xxs,
      justifyContent: 'center',
    },
    bannerText: {
      fontSize: 17,
      lineHeight: 22,
      fontWeight: typography.weight.bold,
    },
    grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md },
    item: {
      width: '25%',
      alignItems: 'center',
      gap: spacing.xs,
    },
    iconTile: {
      width: TILE,
      height: TILE,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
      ...(Platform.OS === 'web' ? motion.webTransition : null),
    },
    iconTileActive: { backgroundColor: colors.surfaceMuted, transform: [{ scale: 0.96 }] },
    itemLabel: {
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      color: colors.text,
      textAlign: 'center',
      paddingHorizontal: 2,
    },
  });
