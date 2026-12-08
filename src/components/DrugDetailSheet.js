import React, { useMemo } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  ArrowLeft,
  ChevronRight,
  Clock,
  Droplet,
  Pill,
  ShieldAlert,
  ShieldCheck,
  SprayCan,
  Syringe,
  Tablets,
  Wind,
  X,
} from 'lucide-react-native';
import { Shadow, useAppTheme } from '../theme/colors';
import { useModalTransition } from '../hooks/useModalTransition';
import { FILL } from '../theme/fill';

/** Accent tone for each category, shared with the drug list. */
export const CATEGORY_TONE = {
  Antibiotics: 'blue',
  'Anti-infectives': 'teal',
  Analgesics: 'amber',
  Cardiovascular: 'rose',
  Diabetes: 'violet',
  Antihistamines: 'yellow',
  Gastrointestinal: 'green',
  Respiratory: 'teal',
  Vitamins: 'yellow',
  'Mental health': 'violet',
  Other: 'blue',
};

export const toneFor = (category) => CATEGORY_TONE[category] || 'green';

/** 4000 → "4 g", 1500 → "1.5 g", 0.3 → "300 mcg", 80 → "80 mg". */
export function formatDose(mg) {
  if (typeof mg !== 'number' || !Number.isFinite(mg) || mg <= 0) return null;
  const trim = (value) => String(Math.round(value * 100) / 100);
  if (mg >= 1000) return `${trim(mg / 1000)} g`;
  if (mg < 1) return `${trim(mg * 1000)} mcg`;
  return `${trim(mg)} mg`;
}

function formIcon(form) {
  const name = form.toLowerCase();
  if (/inhaler|accuhaler|nebule/.test(name)) return Wind;
  if (/injection|\bpen\b/.test(name)) return Syringe;
  if (/syrup|suspension|drops|solution/.test(name)) return Droplet;
  if (/cream|gel|ointment|spray/.test(name)) return SprayCan;
  if (/capsule/.test(name)) return Pill;
  return Tablets;
}

const lower = (value) => String(value || '').trim().toLowerCase();

/**
 * Full details for one reference medicine, in a sheet that slides up.
 *
 * @param {{
 *   visible: boolean;
 *   drug: object | null;
 *   drugs: object[];
 *   canGoBack?: boolean;
 *   backLabel?: string;
 *   onBack?: () => void;
 *   onOpenDrug: (drug: object) => void;
 *   onClose: () => void;
 * }} props
 */
export default function DrugDetailSheet({ visible, drug, drugs, canGoBack, backLabel, onBack, onOpenDrug, onClose }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const insets = useSafeAreaInsets();
  const { rendered, progress, reducedMotion } = useModalTransition(visible);
  const { colors } = theme;

  // Interactions are checked both ways, so list drugs that name this one too.
  const related = useMemo(() => {
    if (!drug) return [];
    const self = lower(drug.genericName);
    const byName = new Map(drugs.map((item) => [lower(item.genericName), item]));
    const names = new Set((drug.interactsWith || []).map(lower));
    drugs.forEach((item) => {
      if (item !== drug && (item.interactsWith || []).map(lower).includes(self)) names.add(lower(item.genericName));
    });
    names.delete(self);
    return [...names]
      .map((name) => ({ name, match: byName.get(name) }))
      .sort((a, b) => (a.match?.genericName || a.name).localeCompare(b.match?.genericName || b.name));
  }, [drug, drugs]);

  const slide = {
    transform: [
      { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [reducedMotion ? 0 : 640, 0] }) },
    ],
    opacity: reducedMotion ? progress : 1,
  };

  if (!drug) return null;

  const tone = colors.accents[toneFor(drug.category)];
  const maxDose = formatDose(drug.maxDailyMg);
  const strengths = drug.strengths || [];
  const forms = drug.dosageForms || [];
  const dosages = drug.commonDosages || [];
  const interactions = drug.interactions || [];
  const allergies = drug.allergies || [];
  const allergyGroups = drug.allergyGroups || [];
  const aliases = (drug.aliases || []).filter((alias) => lower(alias) !== lower(drug.brandName));

  const checks = [
    maxDose ? `Flags a total above ${maxDose} a day.` : 'No daily limit is checked; the dose is set by the doctor.',
    related.length
      ? `Warns when taken with ${related.length} other ${related.length === 1 ? 'medicine' : 'medicines'} on this list.`
      : 'No interactions with other medicines on this list.',
    allergyGroups.length
      ? `Warns if the patient is allergic to ${allergyGroups.join(', ')}.`
      : 'Warns if the patient is allergic to this medicine.',
  ];

  return (
    <Modal visible={rendered} transparent animationType="none" onRequestClose={onClose} accessibilityViewIsModal>
      <View style={styles.overlay}>
        <Animated.View style={[styles.backdrop, { opacity: progress }]}>
          <Pressable style={FILL} onPress={onClose} accessibilityLabel="Close drug details" />
        </Animated.View>
        <Animated.View style={[styles.sheet, { paddingBottom: insets.bottom }, slide]}>
          <View style={styles.grabber} />
          <View style={styles.topBar}>
            {canGoBack ? (
              <Pressable
                style={styles.backButton}
                onPress={onBack}
                accessibilityRole="button"
                accessibilityLabel={`Back to ${backLabel}`}
                hitSlop={6}
              >
                <ArrowLeft size={16} color={colors.text} strokeWidth={2.2} />
                <Text style={styles.backText} numberOfLines={1}>
                  {backLabel}
                </Text>
              </Pressable>
            ) : (
              <View style={[styles.categoryPill, { backgroundColor: tone.bg }]}>
                <View style={[styles.categoryDot, { backgroundColor: tone.solid }]} />
                <Text style={[styles.categoryPillText, { color: tone.fg }]}>{drug.category || 'Medicine'}</Text>
              </View>
            )}
            <Pressable style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close drug details">
              <X size={20} color={colors.text} strokeWidth={2} />
            </Pressable>
          </View>

          <ScrollView key={drug.id} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
            {/* Identity */}
            <View style={styles.identity}>
              <View style={[styles.bigIcon, { backgroundColor: tone.bg }]}>
                <Pill size={28} color={tone.fg} strokeWidth={2} />
              </View>
              <View style={styles.identityCopy}>
                <Text style={styles.title} accessibilityRole="header" numberOfLines={3}>
                  {drug.genericName}
                </Text>
                <Text style={styles.brand} numberOfLines={2}>
                  {drug.brandName ? `Sold as ${drug.brandName}` : 'Generic medicine'}
                  {canGoBack && drug.category ? ` · ${drug.category}` : ''}
                </Text>
              </View>
            </View>
            {aliases.length ? (
              <View style={styles.aliasRow}>
                <Text style={styles.aliasLabel}>Also written as</Text>
                {aliases.map((alias) => (
                  <View key={alias} style={styles.aliasChip}>
                    <Text style={styles.aliasText}>{alias}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {/* Stat tiles */}
            <View style={styles.stats}>
              <View style={[styles.stat, styles.statWide, { backgroundColor: colors.tiles.ink.bg }]}>
                <Text style={[styles.statLabel, { color: colors.tiles.ink.muted }]}>Max per day</Text>
                <Text style={[styles.statValue, { color: colors.tiles.ink.fg }]} numberOfLines={1} adjustsFontSizeToFit>
                  {maxDose || 'By doctor'}
                </Text>
                <Text style={[styles.statHint, { color: colors.tiles.ink.muted }]} numberOfLines={1}>
                  {maxDose ? 'usual adult limit' : 'individualised'}
                </Text>
              </View>
              <View style={[styles.stat, { backgroundColor: colors.accents.amber.bg }]}>
                <Text style={[styles.statLabel, { color: colors.accents.amber.fg }]}>Interacts</Text>
                <Text style={[styles.statValue, { color: colors.accents.amber.fg }]}>{related.length}</Text>
                <Text style={[styles.statHint, { color: colors.accents.amber.fg }]} numberOfLines={1}>
                  {related.length === 1 ? 'medicine' : 'medicines'}
                </Text>
              </View>
              <View style={[styles.stat, { backgroundColor: colors.accents.rose.bg }]}>
                <Text style={[styles.statLabel, { color: colors.accents.rose.fg }]}>Allergy</Text>
                <Text style={[styles.statValue, { color: colors.accents.rose.fg }]}>{allergies.length}</Text>
                <Text style={[styles.statHint, { color: colors.accents.rose.fg }]} numberOfLines={1}>
                  {allergies.length === 1 ? 'alert' : 'alerts'}
                </Text>
              </View>
            </View>

            {/* Strengths and forms */}
            <Section title="Strengths" count={strengths.length} styles={styles}>
              <View style={styles.chips}>
                {strengths.length ? (
                  strengths.map((strength) => (
                    <View key={strength} style={styles.strengthChip}>
                      <Text style={styles.strengthText}>{strength}</Text>
                    </View>
                  ))
                ) : (
                  <Text style={styles.empty}>No strengths listed.</Text>
                )}
              </View>
            </Section>

            <Section title="Forms" count={forms.length} styles={styles}>
              <View style={styles.chips}>
                {forms.length ? (
                  forms.map((form) => {
                    const Icon = formIcon(form);
                    return (
                      <View key={form} style={styles.formChip}>
                        <Icon size={15} color={tone.fg} strokeWidth={2} />
                        <Text style={styles.formText}>{form}</Text>
                      </View>
                    );
                  })
                ) : (
                  <Text style={styles.empty}>No forms listed.</Text>
                )}
              </View>
            </Section>

            {/* Usual dosing */}
            <Section title="Usual adult dosing" styles={styles}>
              <View style={styles.listCard}>
                {dosages.length ? (
                  dosages.map((dosage, index) => (
                    <View key={dosage} style={[styles.doseRow, index > 0 && styles.doseRowDivider]}>
                      <View style={[styles.doseIcon, { backgroundColor: tone.bg }]}>
                        <Clock size={14} color={tone.fg} strokeWidth={2.2} />
                      </View>
                      <Text style={styles.doseText}>{dosage}</Text>
                    </View>
                  ))
                ) : (
                  <Text style={styles.empty}>No usual dosing listed.</Text>
                )}
              </View>
            </Section>

            {/* Interactions */}
            <Section title="Interactions" styles={styles}>
              <View style={[styles.toneCard, { backgroundColor: colors.amberBg }]}>
                <View style={styles.toneHeader}>
                  <AlertTriangle size={16} color={colors.accents.amber.fg} strokeWidth={2.2} />
                  <Text style={[styles.toneTitle, { color: colors.accents.amber.fg }]}>Take care when combining</Text>
                </View>
                {interactions.length ? (
                  interactions.map((note) => (
                    <View key={note} style={styles.bulletRow}>
                      <View style={[styles.bullet, { backgroundColor: colors.accents.amber.solid }]} />
                      <Text style={styles.bulletText}>{note}</Text>
                    </View>
                  ))
                ) : (
                  <Text style={styles.bulletText}>No notable interactions listed.</Text>
                )}
                {related.length ? (
                  <>
                    <Text style={styles.subLabel}>The app warns when it is prescribed with</Text>
                    <View style={styles.chips}>
                      {related.map(({ name, match }) =>
                        match ? (
                          <Pressable
                            key={name}
                            style={({ pressed }) => [styles.linkChip, pressed && styles.pressed]}
                            onPress={() => onOpenDrug(match)}
                            accessibilityRole="button"
                            accessibilityLabel={`Open ${match.genericName}`}
                          >
                            <Text style={styles.linkText}>{match.genericName}</Text>
                            <ChevronRight size={14} color={colors.muted} strokeWidth={2.2} />
                          </Pressable>
                        ) : (
                          <View key={name} style={styles.linkChip}>
                            <Text style={styles.linkText}>{name}</Text>
                          </View>
                        ),
                      )}
                    </View>
                  </>
                ) : null}
              </View>
            </Section>

            {/* Allergies */}
            <Section title="Allergy alerts" styles={styles}>
              <View style={[styles.toneCard, { backgroundColor: colors.redBg }]}>
                <View style={styles.toneHeader}>
                  <ShieldAlert size={16} color={colors.accents.rose.fg} strokeWidth={2.2} />
                  <Text style={[styles.toneTitle, { color: colors.accents.rose.fg }]}>Avoid if allergic to</Text>
                </View>
                {allergies.length ? (
                  allergies.map((note) => (
                    <View key={note} style={styles.bulletRow}>
                      <View style={[styles.bullet, { backgroundColor: colors.accents.rose.solid }]} />
                      <Text style={styles.bulletText}>{note}</Text>
                    </View>
                  ))
                ) : (
                  <Text style={styles.bulletText}>No allergy alerts listed.</Text>
                )}
                {allergyGroups.length ? (
                  <View style={[styles.chips, styles.groupChips]}>
                    {allergyGroups.map((group) => (
                      <View key={group} style={styles.groupChip}>
                        <Text style={[styles.groupText, { color: colors.accents.rose.fg }]}>{group} group</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
              </View>
            </Section>

            {/* How the app uses this entry */}
            <Section title="Used in safety checks" styles={styles}>
              <View style={styles.listCard}>
                {checks.map((check, index) => (
                  <View key={check} style={[styles.doseRow, index > 0 && styles.doseRowDivider]}>
                    <View style={[styles.doseIcon, { backgroundColor: colors.accents.green.bg }]}>
                      <ShieldCheck size={14} color={colors.accents.green.fg} strokeWidth={2.2} />
                    </View>
                    <Text style={styles.doseText}>{check}</Text>
                  </View>
                ))}
              </View>
            </Section>

            <Text style={styles.disclaimer}>
              Reference information for adults only. It does not cover every use, age or kidney and liver condition.
              Always follow your doctor and pharmacist.
            </Text>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

function Section({ title, count, styles, children }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle} accessibilityRole="header">
          {title}
        </Text>
        {count ? <Text style={styles.sectionCount}>{count}</Text> : null}
      </View>
      {children}
    </View>
  );
}

const createStyles = ({ colors, spacing, radius, typography }) =>
  StyleSheet.create({
    overlay: { ...FILL, justifyContent: 'flex-end' },
    backdrop: { ...FILL, backgroundColor: colors.overlay },
    sheet: {
      backgroundColor: colors.elevated,
      borderTopLeftRadius: radius.sheet,
      borderTopRightRadius: radius.sheet,
      maxHeight: '92%',
      ...Shadow.nav,
    },
    grabber: {
      alignSelf: 'center',
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.surfaceMuted,
      marginTop: spacing.xs,
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingLeft: spacing.lg,
      paddingRight: spacing.sm,
      paddingTop: spacing.xs,
    },
    categoryPill: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      height: 30,
      borderRadius: radius.full,
    },
    categoryDot: { width: 7, height: 7, borderRadius: 4 },
    categoryPillText: { fontSize: typography.size.caption, fontWeight: typography.weight.semibold },
    backButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      height: 32,
      paddingHorizontal: 12,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
      maxWidth: '70%',
    },
    backText: { fontSize: typography.size.caption, fontWeight: typography.weight.semibold, color: colors.text },
    close: {
      width: 40,
      height: 40,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.surface,
    },
    content: { paddingHorizontal: spacing.lg, paddingTop: spacing.md, paddingBottom: spacing.xl, gap: spacing.md },
    identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
    bigIcon: { width: 60, height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    identityCopy: { flex: 1, minWidth: 0, gap: 2 },
    title: {
      fontSize: 24,
      lineHeight: 30,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.snug,
      color: colors.text,
    },
    brand: { fontSize: typography.size.small, lineHeight: typography.lineHeight.small, color: colors.textSecondary },
    aliasRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginTop: -spacing.xs },
    aliasLabel: { fontSize: typography.size.caption, color: colors.muted, marginRight: 2 },
    aliasChip: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radius.full, backgroundColor: colors.surface },
    aliasText: { fontSize: typography.size.caption, color: colors.text, textTransform: 'capitalize' },
    stats: { flexDirection: 'row', gap: spacing.xs },
    stat: { flex: 1, minWidth: 0, borderRadius: 18, padding: 12, gap: 2 },
    statWide: { flex: 1.35 },
    statLabel: { fontSize: 12, fontWeight: typography.weight.semibold },
    statValue: {
      fontSize: 22,
      lineHeight: 28,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.snug,
      ...typography.numeric,
    },
    statHint: { fontSize: 12 },
    section: { gap: spacing.xs },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    sectionTitle: { fontSize: typography.size.body, lineHeight: 22, fontWeight: typography.weight.bold, color: colors.text },
    sectionCount: {
      fontSize: 12,
      fontWeight: typography.weight.semibold,
      color: colors.muted,
      backgroundColor: colors.surface,
      paddingHorizontal: 8,
      lineHeight: 20,
      borderRadius: radius.full,
      overflow: 'hidden',
      ...typography.numeric,
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    strengthChip: {
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
    },
    strengthText: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.semibold,
      color: colors.text,
      ...typography.numeric,
    },
    formChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
    },
    formText: { fontSize: typography.size.small, color: colors.text },
    listCard: { borderRadius: radius.card, backgroundColor: colors.surface, paddingHorizontal: spacing.sm },
    doseRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm, paddingVertical: 12 },
    doseRowDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider },
    doseIcon: { width: 28, height: 28, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
    doseText: {
      flex: 1,
      fontSize: typography.size.small,
      lineHeight: 20,
      color: colors.text,
      paddingTop: 4,
    },
    toneCard: { borderRadius: radius.card, padding: spacing.md, gap: 8 },
    toneHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 2 },
    toneTitle: { fontSize: typography.size.small, fontWeight: typography.weight.bold },
    bulletRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
    bullet: { width: 6, height: 6, borderRadius: 3, marginTop: 7 },
    bulletText: { flex: 1, fontSize: typography.size.small, lineHeight: 20, color: colors.text },
    subLabel: {
      fontSize: 12,
      fontWeight: typography.weight.semibold,
      color: colors.textSecondary,
      marginTop: spacing.xs,
    },
    linkChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 2,
      paddingLeft: 12,
      paddingRight: 8,
      paddingVertical: 7,
      borderRadius: radius.full,
      backgroundColor: colors.elevated,
    },
    linkText: { fontSize: typography.size.caption, fontWeight: typography.weight.semibold, color: colors.text },
    pressed: { opacity: 0.6 },
    groupChips: { marginTop: 2 },
    groupChip: {
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: radius.full,
      backgroundColor: colors.elevated,
    },
    groupText: { fontSize: 12, fontWeight: typography.weight.semibold, textTransform: 'capitalize' },
    empty: { fontSize: typography.size.small, color: colors.muted },
    disclaimer: {
      fontSize: 12,
      lineHeight: 17,
      color: colors.muted,
      textAlign: 'center',
      paddingHorizontal: spacing.sm,
    },
  });
