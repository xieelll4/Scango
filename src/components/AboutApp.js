import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Lock, Pill, ScanText, ShieldCheck } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { useT } from '../i18n';
import { getDrugs } from '../data/drugRegistry';
import LogoMark from './LogoMark';

/**
 * "About" block at the bottom of Home, in the same bento style as the action
 * tiles at the top: a dark tile with the scan count, three coloured tiles with
 * what the app checks, and the privacy promise. Every figure comes from the
 * app itself.
 *
 * @param {{ scanCount: number }} props
 */
export default function AboutApp({ scanCount }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const { tiles, accents } = theme.colors;

  const facts = [
    { key: 'checks', value: '4', label: t('about.checks'), body: t('about.checksBody'), Icon: ShieldCheck, tile: tiles.green },
    {
      key: 'drugs',
      value: String(getDrugs().length),
      label: t('about.drugs'),
      body: t('about.drugsBody'),
      Icon: Pill,
      tile: tiles.amber,
    },
    {
      key: 'uploads',
      value: '0',
      label: t('about.uploads'),
      body: t('about.uploadsBody'),
      Icon: Lock,
      tile: { bg: accents.violet.bg, fg: accents.violet.fg, muted: accents.violet.fg },
    },
  ];

  return (
    <View style={styles.wrap}>
      <View style={styles.head}>
        <LogoMark size={30} />
        <View style={styles.headCopy}>
          <Text style={styles.eyebrow}>{t('about.eyebrow')}</Text>
          <Text style={styles.brand} accessibilityRole="header">
            Prescription Reader
          </Text>
        </View>
      </View>

      <View
        style={styles.hero}
        accessible
        accessibilityLabel={`${scanCount} ${t('about.scans')}. ${t('about.scansBody')}`}
      >
        <View style={styles.heroGlow} pointerEvents="none" />
        <View style={styles.heroIcon}>
          <ScanText size={22} color={tiles.green.fg} strokeWidth={2.2} />
        </View>
        <Text style={styles.heroValue}>{scanCount}</Text>
        <Text style={styles.heroLabel}>{t('about.scans')}</Text>
        <Text style={styles.heroBody}>{t('about.scansBody')}</Text>
      </View>

      <View style={styles.facts}>
        {facts.map((fact) => (
          <View
            key={fact.key}
            style={[styles.fact, { backgroundColor: fact.tile.bg }]}
            accessible
            accessibilityLabel={`${fact.value} ${fact.label}. ${fact.body}`}
          >
            <View style={styles.factIcon}>
              <fact.Icon size={16} color={fact.tile.fg} strokeWidth={2.2} />
            </View>
            <Text style={[styles.factValue, { color: fact.tile.fg }]}>{fact.value}</Text>
            <Text style={[styles.factLabel, { color: fact.tile.muted }]} numberOfLines={3}>
              {fact.label}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.note}>
        <Lock size={14} color={theme.colors.muted} strokeWidth={2.2} />
        <Text style={styles.noteText}>{t('about.uploadsBody')}</Text>
      </View>
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography }) =>
  StyleSheet.create({
    wrap: { marginTop: spacing.sm, gap: spacing.sm },
    head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: 2, marginBottom: 2 },
    headCopy: { flex: 1, minWidth: 0 },
    eyebrow: {
      fontSize: typography.size.caption,
      fontWeight: typography.weight.semibold,
      letterSpacing: 1.2,
      textTransform: 'uppercase',
      color: colors.muted,
    },
    brand: {
      fontSize: typography.size.subtitle,
      lineHeight: typography.lineHeight.subtitle,
      fontWeight: typography.weight.bold,
      color: colors.text,
    },
    hero: {
      overflow: 'hidden',
      padding: spacing.md,
      paddingTop: spacing.md,
      gap: 2,
      borderRadius: radius.tile,
      backgroundColor: colors.tiles.ink.bg,
    },
    // A soft circle in the corner, like the Scan tile at the top of Home.
    heroGlow: {
      position: 'absolute',
      right: -50,
      top: -60,
      width: 180,
      height: 180,
      borderRadius: 90,
      backgroundColor: 'rgba(61,220,126,0.16)',
    },
    // Green like the Scan tile, so the count reads as "your scans".
    heroIcon: {
      width: 44,
      height: 44,
      borderRadius: 15,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.tiles.green.bg,
      marginBottom: spacing.sm,
    },
    heroValue: {
      fontSize: 44,
      lineHeight: 50,
      fontWeight: typography.weight.bold,
      letterSpacing: -1.4,
      color: colors.tiles.ink.fg,
      ...typography.numeric,
    },
    heroLabel: { fontSize: typography.size.body, fontWeight: typography.weight.bold, color: colors.tiles.ink.fg },
    heroBody: {
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      color: colors.tiles.ink.muted,
    },
    facts: { flexDirection: 'row', gap: spacing.sm },
    fact: { flex: 1, minWidth: 0, minHeight: 132, padding: spacing.sm, gap: 2, borderRadius: radius.tile - 4 },
    factIcon: {
      width: 30,
      height: 30,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.45)',
      marginBottom: spacing.xs,
    },
    factValue: {
      fontSize: 26,
      lineHeight: 30,
      fontWeight: typography.weight.bold,
      letterSpacing: -0.6,
      ...typography.numeric,
    },
    factLabel: { fontSize: typography.size.caption, lineHeight: 16, fontWeight: typography.weight.semibold },
    note: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: spacing.xs,
      padding: spacing.sm,
      borderRadius: radius.control,
      backgroundColor: colors.surface,
    },
    noteText: {
      flex: 1,
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      color: colors.textSecondary,
    },
  });
