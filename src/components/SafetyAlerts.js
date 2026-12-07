import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AlertOctagon, AlertTriangle, Info, ShieldCheck } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';

const ICONS = { high: AlertOctagon, medium: AlertTriangle, info: Info };
const LABELS = { high: 'Important', medium: 'Check', info: 'Note' };

/**
 * Safety-check results as a card list. With no results it shows a calm
 * "no alerts" line, so the pharmacist can see the check ran.
 * @param {{ results: {id?: string, key?: string, level: 'high'|'medium'|'info', title: string, detail: string}[], checkedAgainst?: string }} props
 */
export default function SafetyAlerts({ results, checkedAgainst }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const tone = {
    high: { bg: theme.colors.redBg, fg: theme.colors.red },
    medium: { bg: theme.colors.amberSoft, fg: theme.colors.amber },
    info: { bg: theme.colors.surfaceMuted, fg: theme.colors.textSecondary },
  };

  if (!results.length) {
    return (
      <View style={[styles.clear, { backgroundColor: theme.colors.successBg }]}>
        <ShieldCheck size={18} color={theme.colors.success} strokeWidth={2} />
        <Text style={styles.clearText}>
          No alerts{checkedAgainst ? ` · checked against ${checkedAgainst}` : ''}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.list} accessibilityRole="list">
      {results.map((item) => {
        const Icon = ICONS[item.level] || Info;
        const colors = tone[item.level] || tone.info;
        return (
          <View
            key={item.key || item.id}
            style={[styles.item, { backgroundColor: colors.bg }]}
            accessible
            accessibilityLabel={`${LABELS[item.level]}: ${item.title}. ${item.detail}`}
          >
            <Icon size={18} color={colors.fg} strokeWidth={2} />
            <View style={styles.copy}>
              <Text style={[styles.title, { color: colors.fg }]}>{item.title}</Text>
              <Text style={styles.detail}>{item.detail}</Text>
            </View>
          </View>
        );
      })}
      {checkedAgainst ? <Text style={styles.footnote}>Checked against {checkedAgainst}.</Text> : null}
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography }) =>
  StyleSheet.create({
    list: { gap: spacing.xs },
    item: {
      flexDirection: 'row',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.card,
    },
    copy: { flex: 1, minWidth: 0, gap: 2 },
    title: {
      fontSize: typography.size.body,
      lineHeight: typography.lineHeight.body,
      fontWeight: typography.weight.semibold,
    },
    detail: {
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      color: colors.textSecondary,
    },
    clear: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      padding: spacing.md,
      borderRadius: radius.card,
    },
    clearText: {
      flex: 1,
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      color: colors.textSecondary,
      fontWeight: typography.weight.medium,
    },
    footnote: { fontSize: typography.size.caption, color: colors.muted, marginTop: 2 },
  });
