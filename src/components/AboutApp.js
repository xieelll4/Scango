import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Lock, Pill, ShieldCheck } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import { useT } from '../i18n';
import { getDrugs } from '../data/drugRegistry';
import LogoMark from './LogoMark';

/**
 * "About" block at the bottom of Home. Deliberately quieter than the coloured
 * action tiles at the top: one plain card with the scan count, a row of three
 * facts and the privacy promise. Every figure comes from the app itself.
 *
 * @param {{ scanCount: number }} props
 */
export default function AboutApp({ scanCount }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const { accents } = theme.colors;

  const facts = [
    { key: 'checks', value: '4', label: t('about.checks'), body: t('about.checksBody'), Icon: ShieldCheck, tone: accents.green },
    {
      key: 'drugs',
      value: String(getDrugs().length),
      label: t('about.drugs'),
      body: t('about.drugsBody'),
      Icon: Pill,
      tone: accents.blue,
    },
    { key: 'uploads', value: '0', label: t('about.uploads'), body: t('about.uploadsBody'), Icon: Lock, tone: accents.violet },
  ];

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <LogoMark size={28} />
        <View style={styles.headCopy}>
          <Text style={styles.eyebrow}>{t('about.eyebrow')}</Text>
          <Text style={styles.brand} accessibilityRole="header">
            Prescription Reader
          </Text>
        </View>
      </View>

      <View
        style={styles.scans}
        accessible
        accessibilityLabel={`${scanCount} ${t('about.scans')}. ${t('about.scansBody')}`}
      >
        <Text style={styles.scansValue}>{scanCount}</Text>
        <View style={styles.scansCopy}>
          <Text style={styles.scansLabel}>{t('about.scans')}</Text>
          <Text style={styles.body}>{t('about.scansBody')}</Text>
        </View>
      </View>

      <View style={styles.divider} />

      <View style={styles.facts}>
        {facts.map((fact, index) => (
          <View
            key={fact.key}
            style={[styles.fact, index > 0 && styles.factDivided]}
            accessible
            accessibilityLabel={`${fact.value} ${fact.label}. ${fact.body}`}
          >
            <View style={[styles.factIcon, { borderColor: fact.tone.solid }]}>
              <fact.Icon size={15} color={fact.tone.solid} strokeWidth={2.2} />
            </View>
            <Text style={styles.factValue}>{fact.value}</Text>
            <Text style={styles.factLabel} numberOfLines={3}>
              {fact.label}
            </Text>
          </View>
        ))}
      </View>

      <View style={styles.note}>
        <Lock size={13} color={theme.colors.muted} strokeWidth={2.2} />
        <Text style={styles.noteText}>{t('about.uploadsBody')}</Text>
      </View>
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    card: {
      marginTop: spacing.sm,
      padding: spacing.md,
      gap: spacing.md,
      borderRadius: radius.card,
      borderWidth: layout.hairline,
      borderColor: colors.border,
      backgroundColor: colors.background,
    },
    head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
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
    scans: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    scansValue: {
      fontSize: 40,
      lineHeight: 46,
      fontWeight: typography.weight.bold,
      letterSpacing: -1.2,
      color: colors.text,
      ...typography.numeric,
    },
    scansCopy: { flex: 1, minWidth: 0, gap: 2 },
    scansLabel: { fontSize: typography.size.body, fontWeight: typography.weight.bold, color: colors.text },
    body: { fontSize: typography.size.caption, lineHeight: typography.lineHeight.caption, color: colors.muted },
    divider: { height: layout.hairline, backgroundColor: colors.divider },
    facts: { flexDirection: 'row' },
    fact: { flex: 1, minWidth: 0, alignItems: 'center', gap: 4, paddingHorizontal: spacing.xs },
    factDivided: { borderLeftWidth: layout.hairline, borderLeftColor: colors.divider },
    factIcon: {
      width: 30,
      height: 30,
      borderRadius: 15,
      borderWidth: 1.5,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 2,
    },
    factValue: {
      fontSize: 22,
      lineHeight: 26,
      fontWeight: typography.weight.bold,
      color: colors.text,
      ...typography.numeric,
    },
    factLabel: {
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      color: colors.muted,
      textAlign: 'center',
    },
    note: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 6,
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
