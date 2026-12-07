import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { AlertTriangle, ArrowUpRight, CheckCircle2, Clock3, FileText, Users } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import AppHeader from '../components/AppHeader';
import { useT } from '../i18n';
import SearchInput from '../components/SearchInput';
import EmptyState from '../components/EmptyState';
import Avatar from '../components/Avatar';
import PillTabs from '../components/PillTabs';
import FadeIn from '../components/FadeIn';
import { Skeleton } from '../components/Skeleton';
import { storageService } from '../services/storageService';
import { groupPatients, patientAlerts } from '../utils/patients';

const MAX_CHIPS = 2;

/** Grey placeholder in the shape of a patient card. */
function PatientCardSkeleton({ styles, index }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <Skeleton width={48} height={48} radius={24} />
        <View style={styles.cardHead}>
          <Skeleton width={`${48 + ((index * 17) % 26)}%`} height={16} />
          <Skeleton width="34%" height={12} />
        </View>
      </View>
      <View style={styles.chips}>
        <Skeleton width={92} height={28} radius={14} />
        <Skeleton width={74} height={28} radius={14} />
      </View>
      <View style={styles.footer}>
        <Skeleton width={110} height={12} />
        <Skeleton width={72} height={22} radius={11} />
      </View>
    </View>
  );
}

const shortDate = (time) => {
  const date = new Date(time);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

export default function PatientsScreen({ navigation }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const t = useT();
  const [patients, setPatients] = useState(null);
  const [usingSamples, setUsingSamples] = useState(false);
  const [query, setQuery] = useState('');
  const [view, setView] = useState('all');
  const [error, setError] = useState('');

  useFocusEffect(
    useCallback(() => {
      let active = true;
      (async () => {
        try {
          const [history, profiles] = await Promise.all([
            storageService.getHistory(),
            storageService.getPatientProfiles(),
          ]);
          const source = history.length ? history : await storageService.getSampleScans();
          const grouped = groupPatients(source).map((patient) => ({
            ...patient,
            alertCount: patientAlerts(patient, profiles[patient.key]?.allergies || []).filter(
              (alert) => alert.level === 'high'
            ).length,
          }));
          if (!active) return;
          setUsingSamples(!history.length);
          setPatients(grouped);
          setError('');
        } catch {
          if (active) setError('Patients could not be loaded.');
        }
      })();
      return () => {
        active = false;
      };
    }, [])
  );

  const counts = useMemo(
    () => ({
      alerts: patients?.filter((patient) => patient.alertCount > 0).length || 0,
      review: patients?.filter((patient) => patient.toReview > 0).length || 0,
    }),
    [patients]
  );

  const filtered = useMemo(() => {
    const text = query.trim().toLowerCase();
    return (patients || []).filter((patient) => {
      if (view === 'alerts' && !patient.alertCount) return false;
      if (view === 'review' && !patient.toReview) return false;
      if (!text) return true;
      return (
        patient.name.toLowerCase().includes(text) ||
        patient.medicines.some((medicine) => medicine.toLowerCase().includes(text))
      );
    });
  }, [patients, query, view]);

  const { accents } = theme.colors;
  const viewOptions = [
    { value: 'all', label: 'All', count: patients?.length ?? 0 },
    { value: 'review', label: t('stats.toReview'), count: counts.review },
    { value: 'alerts', label: 'Alerts', count: counts.alerts },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <AppHeader
          embedded
          title={t('patients.title')}
          showBack
          onBack={() => navigation.goBack()}
        />
        <View style={styles.controls}>
          <PillTabs
            bleed={theme.layout.pagePadding}
            items={viewOptions.map((option) => ({ key: option.value, count: patients ? option.count : '–', label: option.label }))}
            value={view}
            onChange={setView}
            accessibilityLabel="Filter patients"
          />
          <SearchInput value={query} onChangeText={setQuery} placeholder={t('patients.search')} />
        </View>

        {usingSamples && patients?.length ? (
          <Text style={styles.sampleNote}>Example patients are shown until you save your first scan.</Text>
        ) : null}

        {error ? (
          <Text style={styles.error}>{error}</Text>
        ) : !patients ? (
          <View style={styles.list} accessibilityLabel="Loading">
            {[0, 1, 2, 3].map((index) => (
              <PatientCardSkeleton key={index} styles={styles} index={index} />
            ))}
          </View>
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={Users}
            tone="rose"
            title={query || view !== 'all' ? 'No matching patients' : 'No patients yet'}
            subtitle={
              query || view !== 'all'
                ? 'Try another name, medicine or filter.'
                : 'Patients appear here after you save a scan.'
            }
            textLink={query || view !== 'all' ? 'Clear filters' : undefined}
            onTextLink={() => {
              setQuery('');
              setView('all');
            }}
          />
        ) : (
          <FadeIn style={styles.list}>
            {filtered.map((patient) => {
              const extra = patient.medicines.length - MAX_CHIPS;
              const last = shortDate(patient.lastAt);
              return (
                <Pressable
                  key={patient.key}
                  style={({ pressed, hovered }) => [styles.card, hovered && styles.cardHover, pressed && styles.cardPressed]}
                  onPress={() =>
                    navigation.navigate('PatientDetail', { key: patient.key, name: patient.name, sample: patient.isSample })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={`${patient.name}, ${patient.records.length} prescriptions${
                    patient.toReview ? `, ${patient.toReview} to review` : ''
                  }${patient.alertCount ? `, ${patient.alertCount} safety alerts` : ''}${last ? `, last visit ${last}` : ''}`}
                >
                  <View style={styles.cardTop}>
                    <Avatar name={patient.name} size={48} />
                    <View style={styles.cardHead}>
                      <Text style={styles.name} numberOfLines={1}>
                        {patient.name}
                      </Text>
                      {last ? <Text style={styles.meta}>Last visit · {last}</Text> : null}
                    </View>
                    <View style={styles.open}>
                      <ArrowUpRight size={18} color={theme.colors.text} strokeWidth={2.2} />
                    </View>
                  </View>

                  {patient.medicines.length ? (
                    <View style={styles.chips}>
                      {patient.medicines.slice(0, MAX_CHIPS).map((medicine) => (
                        <View key={medicine} style={styles.chip}>
                          <Text style={styles.chipText} numberOfLines={1}>
                            {medicine}
                          </Text>
                        </View>
                      ))}
                      {extra > 0 ? (
                        <View style={styles.chip}>
                          <Text style={styles.chipText}>+{extra}</Text>
                        </View>
                      ) : null}
                    </View>
                  ) : null}

                  <View style={styles.footer}>
                    <View style={styles.rx}>
                      <FileText size={14} color={theme.colors.muted} strokeWidth={2} />
                      <Text style={styles.rxText}>
                        {patient.records.length} {patient.records.length === 1 ? 'prescription' : 'prescriptions'}
                      </Text>
                    </View>
                    <View style={styles.badges}>
                      {patient.toReview ? (
                        <View style={[styles.badge, { backgroundColor: accents.amber.bg }]}>
                          <Clock3 size={12} color={accents.amber.fg} strokeWidth={2.4} />
                          <Text style={[styles.badgeText, { color: accents.amber.fg }]}>{patient.toReview} to review</Text>
                        </View>
                      ) : null}
                      {patient.alertCount ? (
                        <View style={[styles.badge, { backgroundColor: accents.rose.bg }]}>
                          <AlertTriangle size={12} color={accents.rose.fg} strokeWidth={2.4} />
                          <Text style={[styles.badgeText, { color: accents.rose.fg }]}>
                            {patient.alertCount} {patient.alertCount === 1 ? 'alert' : 'alerts'}
                          </Text>
                        </View>
                      ) : !patient.toReview ? (
                        <View style={[styles.badge, { backgroundColor: accents.green.bg }]}>
                          <CheckCircle2 size={12} color={accents.green.fg} strokeWidth={2.4} />
                          <Text style={[styles.badgeText, { color: accents.green.fg }]}>All clear</Text>
                        </View>
                      ) : null}
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </FadeIn>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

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
    controls: { gap: spacing.sm },
    sampleNote: {
      marginTop: -spacing.sm,
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      color: colors.muted,
    },
    error: { color: colors.red, fontSize: typography.size.body },
    list: { gap: spacing.sm },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: spacing.md,
      gap: spacing.md,
    },
    cardHover: { backgroundColor: colors.surfaceMuted },
    cardPressed: { transform: [{ scale: 0.98 }], opacity: 0.9 },
    cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    cardHead: { flex: 1, minWidth: 0, gap: 4 },
    name: {
      fontSize: typography.size.subtitle,
      lineHeight: typography.lineHeight.subtitle,
      fontWeight: typography.weight.bold,
      color: colors.text,
    },
    meta: { fontSize: typography.size.caption, lineHeight: typography.lineHeight.caption, color: colors.muted, ...typography.numeric },
    open: {
      width: 36,
      height: 36,
      borderRadius: radius.full,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
    },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
    chip: {
      maxWidth: '48%',
      paddingHorizontal: spacing.sm,
      paddingVertical: 6,
      borderRadius: radius.full,
      backgroundColor: colors.background,
    },
    chipText: { fontSize: typography.size.caption, fontWeight: typography.weight.semibold, color: colors.textSecondary },
    footer: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.sm,
      paddingTop: spacing.sm,
      borderTopWidth: layout.hairline,
      borderTopColor: colors.divider,
    },
    rx: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
    rxText: { fontSize: typography.size.caption, fontWeight: typography.weight.medium, color: colors.muted, ...typography.numeric },
    badges: { flexDirection: 'row', gap: 6, flexShrink: 0 },
    badge: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 3,
      borderRadius: radius.full,
    },
    badgeText: { fontSize: typography.size.caption, fontWeight: typography.weight.bold, ...typography.numeric },
  });
