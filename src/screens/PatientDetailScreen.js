import React, { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { AlertTriangle, CalendarClock, Pill, ScanLine, ShieldAlert } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import Header from '../components/Header';
import { getInitials } from '../components/Avatar';
import HistoryCard from '../components/HistoryCard';
import SectionHeader from '../components/SectionHeader';
import SafetyAlerts from '../components/SafetyAlerts';
import Button from '../components/Button';
import PressableScale from '../components/PressableScale';
import FadeIn from '../components/FadeIn';
import { Skeleton, SkeletonCardList } from '../components/Skeleton';
import { storageService } from '../services/storageService';
import { groupPatients, patientAlerts, recordField, recordTime } from '../utils/patients';
import { getDrugs } from '../data/drugRegistry';
import { refillInfo, refillLabel } from '../utils/refills';
import { useT } from '../i18n';

// The app's own colours, in turn: green, yellow, black.
const MEDICINE_TONES = ['green', 'yellow', 'ink'];

/** The latest record of each medicine, newest first. */
function currentMedicines(records) {
  const seen = new Set();
  return records.filter((record) => {
    const drug = String(recordField(record, 'drugName')).trim().toLowerCase();
    if (!drug || seen.has(drug)) return false;
    seen.add(drug);
    return true;
  });
}

const formatDay = (time) => {
  const date = new Date(time);
  return time && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
    : '';
};
const shortDay = (time) => {
  const date = new Date(time);
  return time && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    : '';
};

export default function PatientDetailScreen({ navigation, route }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const key = route.params?.key;
  const fallbackName = route.params?.name || 'Patient';
  const isSample = Boolean(route.params?.sample);
  const [patient, setPatient] = useState(null);
  const [allergies, setAllergies] = useState([]);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState('');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        try {
          const history = isSample ? await storageService.getSampleScans() : await storageService.getHistory();
          const profiles = await storageService.getPatientProfiles();
          const found = groupPatients(history).find((item) => item.key === key) || null;
          if (!active) return;
          setPatient(found);
          setAllergies(profiles[key]?.allergies || []);
          setLoadError(found ? '' : 'This patient has no saved prescriptions.');
        } catch {
          if (active) setLoadError('This patient could not be loaded.');
        }
      })();
      return () => {
        active = false;
      };
    }, [key, isSample])
  );

  const alerts = useMemo(() => (patient ? patientAlerts(patient, allergies) : []), [patient, allergies]);

  const saveAllergies = async () => {
    const list = draft
      .split(/[,;\n]/)
      .map((item) => item.trim())
      .filter(Boolean)
      .slice(0, 20);
    setSaving(true);
    try {
      await storageService.savePatientProfile(patient?.name || fallbackName, { allergies: list });
      setAllergies(list);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const name = patient?.name || fallbackName;
  const { accents, tiles, pills } = theme.colors;
  const hero = tiles.green;
  const importantAlerts = alerts.filter((alert) => alert.level === 'high').length;
  const medicines = useMemo(() => (patient ? currentMedicines(patient.records) : []), [patient]);
  const stats = [
    { key: 'rx', label: 'Scans', value: patient?.records.length },
    { key: 'meds', label: 'Medicines', value: patient?.medicines.length },
    { key: 'alerts', label: 'Alerts', value: patient ? importantAlerts : undefined, alert: importantAlerts > 0 },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Header title="Patient" onBack={() => navigation.goBack()} embedded />

        {/* Hero: who this is, at a glance. */}
        <View style={[styles.hero, { backgroundColor: hero.bg }]}>
          <View style={styles.heroTop}>
            <View style={styles.heroAvatar}>
              <Text style={[styles.heroInitials, { color: hero.fg }]}>{getInitials(name)}</Text>
            </View>
            {isSample ? (
              <View style={styles.sampleTag}>
                <Text style={styles.sampleText}>Example patient</Text>
              </View>
            ) : patient?.toReview ? (
              <View style={styles.sampleTag}>
                <Text style={styles.sampleText}>{patient.toReview} to review</Text>
              </View>
            ) : null}
          </View>
          <View style={styles.heroCopy}>
            <Text style={[styles.name, { color: hero.fg }]} accessibilityRole="header" numberOfLines={2}>
              {name}
            </Text>
            {patient ? (
              <Text style={[styles.meta, { color: hero.muted }]}>Last visit {formatDay(patient.lastAt)}</Text>
            ) : (
              <Skeleton width="46%" height={12} color="rgba(4,35,15,0.12)" />
            )}
          </View>
          <View style={styles.stats}>
            {stats.map((stat) => (
              <View
                key={stat.key}
                style={[styles.stat, stat.alert && styles.statAlert]}
                accessible
                accessibilityLabel={stat.value === undefined ? `${stat.label}: loading` : `${stat.label}: ${stat.value}`}
              >
                {stat.value === undefined ? (
                  <Skeleton width={28} height={28} radius={8} color="rgba(4,35,15,0.12)" style={styles.statSkeleton} />
                ) : (
                  <View style={styles.statValueRow}>
                    {stat.alert ? <AlertTriangle size={16} color={ALERT_RED} strokeWidth={2.4} /> : null}
                    <Text style={[styles.statValue, { color: stat.alert ? ALERT_RED : hero.fg }]}>{stat.value}</Text>
                  </View>
                )}
                <Text style={[styles.statLabel, { color: stat.alert ? ALERT_RED : hero.muted }]} numberOfLines={1}>
                  {stat.label}
                </Text>
              </View>
            ))}
          </View>
          {!isSample ? (
            <PressableScale
              style={styles.heroCta}
              onPress={() => navigation.navigate('Tabs', { screen: 'Scan' })}
              accessibilityRole="button"
              accessibilityLabel="Scan a new prescription"
            >
              <ScanLine size={18} color="#FFFFFF" strokeWidth={2.2} />
              <Text style={styles.heroCtaText}>Scan a new prescription</Text>
            </PressableScale>
          ) : null}
        </View>

        {loadError ? <Text style={styles.error}>{loadError}</Text> : null}
        {!patient && !loadError ? (
          <>
            <View style={styles.section}>
              <Skeleton width="40%" height={16} />
              <View style={styles.medRow}>
                <Skeleton width={196} height={164} radius={theme.radius.card} />
                <Skeleton width={196} height={164} radius={theme.radius.card} />
              </View>
            </View>
            <View style={styles.section}>
              <Skeleton width="44%" height={16} />
              <SkeletonCardList count={2} />
            </View>
          </>
        ) : null}

        {patient ? (
          <FadeIn style={styles.loaded}>
            <View style={styles.section}>
              <SectionHeader title="Current medicines" />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.medScroll}
                contentContainerStyle={styles.medRow}
              >
                {medicines.map((record, index) => {
                  const tone = pills[MEDICINE_TONES[index % MEDICINE_TONES.length]];
                  const drug = recordField(record, 'drugName');
                  const detail = [recordField(record, 'strength'), recordField(record, 'dosageForm')].filter(Boolean).join(' · ');
                  const frequency = recordField(record, 'frequency');
                  const refill = refillInfo(record);
                  const left = refill ? Math.max(0, Math.min(1, refill.daysLeft / refill.days)) : null;
                  return (
                    <PressableScale
                      key={record.id}
                      style={[styles.med, { backgroundColor: theme.colors.surface }]}
                      onPress={() => navigation.navigate('Result', { record })}
                      accessibilityRole="button"
                      accessibilityLabel={[drug, detail, frequency, refill ? refillLabel(t, refill.daysLeft) : null]
                        .filter(Boolean)
                        .join(', ')}
                    >
                      <View style={[styles.medIcon, { backgroundColor: tone.bg }]}>
                        <Pill size={18} color={tone.fg} strokeWidth={2.2} />
                      </View>
                      <View style={styles.medCopy}>
                        <Text style={[styles.medName, { color: theme.colors.text }]} numberOfLines={1}>
                          {drug}
                        </Text>
                        {detail ? (
                          <Text style={styles.medDetail} numberOfLines={1}>
                            {detail}
                          </Text>
                        ) : null}
                        {frequency ? (
                          <Text style={styles.medDetail} numberOfLines={1}>
                            {frequency}
                          </Text>
                        ) : null}
                      </View>
                      {refill ? (
                        <View style={styles.refill}>
                          <View style={styles.track}>
                            <View
                              style={[
                                styles.fill,
                                { width: `${Math.max(6, left * 100)}%`, backgroundColor: refill.due ? accents.rose.solid : tiles.green.bg },
                              ]}
                            />
                          </View>
                          <Text style={[styles.refillText, refill.due && { color: accents.rose.fg }]} numberOfLines={1}>
                            {refillLabel(t, refill.daysLeft)}
                          </Text>
                        </View>
                      ) : (
                        <View style={styles.refill}>
                          <View style={styles.lastRow}>
                            <CalendarClock size={13} color={theme.colors.muted} strokeWidth={2} />
                            <Text style={styles.refillText} numberOfLines={1}>
                              {shortDay(recordTime(record)) || 'No date'}
                            </Text>
                          </View>
                        </View>
                      )}
                    </PressableScale>
                  );
                })}
              </ScrollView>
            </View>

            <View style={styles.section}>
              <SectionHeader
                title="Allergies"
                actionLabel={!isSample && !editing ? (allergies.length ? 'Edit' : 'Add') : undefined}
                actionAccessibilityLabel="Edit allergies"
                onAction={() => {
                  setDraft(allergies.join(', '));
                  setEditing(true);
                }}
              />
              <View style={styles.card}>
                {editing ? (
                  <>
                    <TextInput
                      style={styles.input}
                      value={draft}
                      onChangeText={setDraft}
                      placeholder="e.g. Penicillin, NSAIDs"
                      placeholderTextColor={theme.colors.muted}
                      accessibilityLabel="Allergies, separated by commas"
                      autoFocus
                    />
                    <Text style={styles.helper}>Separate with commas. Used in the safety checks for this patient.</Text>
                    <View style={styles.buttonRow}>
                      <Button label="Cancel" variant="secondary" onPress={() => setEditing(false)} style={styles.flex} />
                      <Button label={saving ? 'Saving…' : 'Save'} onPress={saveAllergies} disabled={saving} style={styles.flex} />
                    </View>
                  </>
                ) : (
                  <View style={styles.allergyRow}>
                    <View style={[styles.allergyIcon, { backgroundColor: allergies.length ? pills.ink.bg : pills.green.bg }]}>
                      <ShieldAlert size={20} color={allergies.length ? pills.ink.fg : pills.green.fg} strokeWidth={2} />
                    </View>
                    {allergies.length ? (
                      <View style={styles.chips}>
                        {allergies.map((item) => (
                          <View key={item} style={styles.chip}>
                            <Text style={styles.chipText}>{item}</Text>
                          </View>
                        ))}
                      </View>
                    ) : (
                      <View style={styles.flex}>
                        <Text style={styles.emptyTitle}>No allergies recorded</Text>
                        <Text style={styles.empty}>Add them so every scan is checked against them.</Text>
                      </View>
                    )}
                  </View>
                )}
              </View>
            </View>

            <View style={styles.section}>
              <SectionHeader title="Safety alerts" />
              <SafetyAlerts results={alerts} checkedAgainst={`${getDrugs().length} reference medicines`} />
            </View>

            <View style={styles.section}>
              <SectionHeader title={`Medication history · ${patient.records.length}`} />
              <View style={styles.cards}>
                {patient.records.map((record) => {
                  const drug = recordField(record, 'drugName') || 'Unknown medicine';
                  const strength = recordField(record, 'strength');
                  const prescriber = recordField(record, 'prescriber');
                  return (
                    <View key={record.id} style={styles.cardClip}>
                      <HistoryCard
                        item={record}
                        title={[drug, strength].filter(Boolean).join(' ')}
                        subtitle={[recordField(record, 'dosageForm'), prescriber].filter(Boolean).join(' · ')}
                        timeLabel={shortDay(recordTime(record))}
                        leading={
                          <View style={[styles.pillIcon, { backgroundColor: pills.green.bg }]}>
                            <Pill size={20} color={pills.green.fg} strokeWidth={2} />
                          </View>
                        }
                        onPress={() => navigation.navigate('Result', { record })}
                      />
                    </View>
                  );
                })}
              </View>
            </View>
          </FadeIn>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

// Alert count on the green hero: a deep red that reads on green in both themes.
const ALERT_RED = '#B42318';

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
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
    flex: { flex: 1 },
    hero: { borderRadius: radius.card + 4, padding: spacing.lg, gap: spacing.md },
    heroTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.sm },
    heroAvatar: {
      width: 64,
      height: 64,
      borderRadius: 32,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.55)',
    },
    heroInitials: { fontSize: 22, fontWeight: typography.weight.bold, letterSpacing: 0.4 },
    heroCopy: { gap: spacing.xxs },
    name: {
      fontSize: 28,
      lineHeight: 34,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.tight,
    },
    meta: { fontSize: typography.size.small, lineHeight: typography.lineHeight.small, ...typography.numeric },
    sampleTag: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
      borderRadius: radius.full,
      backgroundColor: 'rgba(4,35,15,0.12)',
    },
    sampleText: { fontSize: typography.size.caption, fontWeight: typography.weight.bold, color: '#04230F' },
    error: { color: colors.red, fontSize: typography.size.body },
    stats: { flexDirection: 'row', gap: spacing.xs },
    stat: {
      flex: 1,
      minWidth: 0,
      borderRadius: radius.control + 2,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.sm,
      gap: 2,
      backgroundColor: 'rgba(255,255,255,0.45)',
    },
    statAlert: { backgroundColor: 'rgba(255,255,255,0.85)' },
    statValueRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    statSkeleton: { marginVertical: 2 },
    statValue: {
      fontSize: 24,
      lineHeight: 30,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.snug,
      ...typography.numeric,
    },
    statLabel: {
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      fontWeight: typography.weight.semibold,
    },
    heroCta: {
      minHeight: 52,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      borderRadius: radius.full,
      backgroundColor: '#0D0F12',
    },
    heroCtaText: { color: '#FFFFFF', fontSize: typography.size.body, fontWeight: typography.weight.bold },
    loaded: { gap: spacing.lg },
    section: { gap: spacing.sm },
    medScroll: { marginHorizontal: -layout.pagePadding, flexGrow: 0 },
    medRow: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: layout.pagePadding },
    med: {
      width: 196,
      minHeight: 164,
      borderRadius: radius.card,
      padding: spacing.md,
      gap: spacing.sm,
    },
    medIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
    medCopy: { gap: 2 },
    medName: { fontSize: typography.size.subtitle, lineHeight: typography.lineHeight.subtitle, fontWeight: typography.weight.bold },
    medDetail: { fontSize: typography.size.caption, lineHeight: typography.lineHeight.caption, color: colors.textSecondary },
    refill: { gap: 6, marginTop: 'auto' },
    track: { height: 6, borderRadius: 3, backgroundColor: 'rgba(127,127,127,0.18)', overflow: 'hidden' },
    fill: { height: 6, borderRadius: 3 },
    refillText: {
      fontSize: typography.size.caption,
      fontWeight: typography.weight.semibold,
      color: colors.textSecondary,
      ...typography.numeric,
    },
    lastRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    card: {
      gap: spacing.sm,
      padding: spacing.md,
      backgroundColor: colors.surface,
      borderRadius: radius.card,
    },
    allergyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    allergyIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    emptyTitle: { fontSize: typography.size.body, fontWeight: typography.weight.semibold, color: colors.text },
    input: {
      minHeight: layout.inputHeight,
      borderRadius: radius.control,
      borderWidth: layout.hairline,
      borderColor: colors.borderStrong,
      paddingHorizontal: spacing.md,
      fontSize: typography.size.body,
      color: colors.text,
      backgroundColor: colors.elevated,
    },
    helper: { fontSize: typography.size.caption, lineHeight: typography.lineHeight.caption, color: colors.muted },
    buttonRow: { flexDirection: 'row', gap: spacing.xs },
    chips: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
    chip: {
      paddingHorizontal: spacing.sm,
      paddingVertical: 6,
      borderRadius: radius.full,
      backgroundColor: colors.pills.ink.bg,
    },
    chipText: { color: colors.pills.ink.fg, fontWeight: typography.weight.semibold, fontSize: typography.size.small },
    empty: { fontSize: typography.size.caption, lineHeight: typography.lineHeight.caption, color: colors.muted },
    cards: { gap: spacing.sm },
    cardClip: { borderRadius: radius.card, overflow: 'hidden' },
    pillIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  });
