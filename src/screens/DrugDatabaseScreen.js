import React, { useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  AlertTriangle,
  ChevronRight,
  Download,
  FileUp,
  Pill as PillIcon,
  RotateCcw,
  Search as SearchIcon,
  ShieldAlert,
  X,
} from 'lucide-react-native';
import { Shadow, useAppTheme } from '../theme/colors';
import AppHeader from '../components/AppHeader';
import Card from '../components/Card';
import EmptyState from '../components/EmptyState';
import ConfirmDialog from '../components/ConfirmDialog';
import Toast from '../components/Toast';
import {
  formularyToCsv,
  getCategories,
  getDrugs,
  getSource,
  importFormulary,
  parseFormulary,
  resetFormulary,
  subscribeDrugs,
} from '../data/drugRegistry';
import { localDate, pickTextFile, saveTextFile } from '../utils/backupFiles';
import { FILL } from '../theme/fill';

export default function DrugDatabaseScreen({ navigation }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [search, setSearch] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [category, setCategory] = useState('All');
  const [selectedDrug, setSelectedDrug] = useState(null);
  const [source, setSource] = useState(getSource);
  const [pendingImport, setPendingImport] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [toast, setToast] = useState(null);

  useEffect(() => subscribeDrugs(setSource), []);
  // The registry is module state; `source` changes whenever it does.
  const drugs = useMemo(() => (source ? getDrugs() : []), [source]);
  const categories = useMemo(() => (source ? getCategories() : []), [source]);

  const pickFormulary = async () => {
    try {
      const picked = await pickTextFile({
        types: ['text/csv', 'text/comma-separated-values', 'application/json', 'text/plain', '*/*'],
        maxBytes: 5 * 1024 * 1024,
        tooLarge: 'This file is too large for a formulary.',
      });
      if (!picked) return;
      setPendingImport(parseFormulary(picked.text, picked.name));
    } catch (error) {
      setToast({ id: Date.now(), message: error?.message || 'This file could not be read.' });
    }
  };

  const applyImport = async () => {
    const parsed = pendingImport;
    setPendingImport(null);
    if (!parsed) return;
    await importFormulary(parsed);
    setCategory('All');
    setToast({ id: Date.now(), message: `Using ${parsed.name} · ${parsed.drugs.length} drugs` });
  };

  const applyReset = async () => {
    setConfirmReset(false);
    await resetFormulary();
    setCategory('All');
    setToast({ id: Date.now(), message: 'Back to the sample list.' });
  };

  const downloadTemplate = async () => {
    try {
      await saveTextFile(formularyToCsv(), `formulary-${localDate()}.csv`, {
        mimeType: 'text/csv',
        uti: 'public.comma-separated-values-text',
        dialogTitle: 'Save formulary CSV',
      });
    } catch {
      setToast({ id: Date.now(), message: 'The CSV could not be saved.' });
    }
  };

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return drugs.filter((drug) => {
      const matchesSearch =
        !query ||
        drug.genericName.toLowerCase().includes(query) ||
        (drug.brandName || '').toLowerCase().includes(query) ||
        drug.strengths.some((strength) => strength.toLowerCase().includes(query)) ||
        (drug.commonDosages || []).some((dosage) => dosage.toLowerCase().includes(query));
      return matchesSearch && (category === 'All' || drug.category === category);
    });
  }, [search, category, drugs]);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <AppHeader
          embedded
          title="Drugs"
          showBack
          onBack={() => navigation.goBack()}
        />
        <View style={[styles.searchRow, searchFocused && styles.searchRowFocused]}>
          <SearchIcon size={theme.icon.size} color={theme.colors.muted} strokeWidth={theme.icon.strokeWidth} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search generic name, brand, or dosage"
            placeholderTextColor={theme.colors.muted}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            autoCapitalize="words"
            autoCorrect={false}
            accessible
            accessibilityLabel="Search drug database"
            returnKeyType="search"
          />
          {search ? (
            <TouchableOpacity
              onPress={() => setSearch('')}
              accessibilityRole="button"
              accessibilityLabel="Clear drug search"
              hitSlop={8}
            >
              <X size={theme.icon.size} color={theme.colors.muted} strokeWidth={theme.icon.strokeWidth} />
            </TouchableOpacity>
          ) : null}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryScroll}
          style={styles.categoryContainer}
        >
          {categories.map((item) => {
            const selected = category === item;
            return (
              <TouchableOpacity
                key={item}
                style={[styles.categoryButton, selected && styles.categoryButtonSelected]}
                onPress={() => setCategory(item)}
                accessibilityRole="button"
                accessibilityLabel={`Category ${item}`}
                accessibilityState={{ selected }}
                activeOpacity={0.85}
              >
                <Text style={[styles.categoryText, selected && styles.categoryTextSelected]} numberOfLines={1}>
                  {item}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        <View style={styles.sourceCard}>
          <View style={styles.sourceTop}>
            <View style={styles.sourceIcon}>
              <PillIcon size={18} color={theme.colors.accents.teal.fg} strokeWidth={2} />
            </View>
            <View style={styles.sourceCopy}>
              <Text style={styles.sourceName} numberOfLines={1}>
                {source.name}
              </Text>
              <Text style={styles.sourceMeta} numberOfLines={2}>
                {source.kind === 'sample'
                  ? `${source.count} sample drugs · for demos, not clinical use`
                  : [`${source.count} drugs`, source.reviewedBy ? `reviewed by ${source.reviewedBy}` : '', source.reviewedAt || '']
                      .filter(Boolean)
                      .join(' · ')}
              </Text>
            </View>
          </View>
          <View style={styles.sourceActions}>
            <TouchableOpacity style={styles.sourceButton} onPress={pickFormulary} accessibilityRole="button" accessibilityLabel="Import formulary from a CSV or JSON file">
              <FileUp size={16} color={theme.colors.accents.teal.fg} strokeWidth={2} />
              <Text style={styles.sourceButtonText}>Import</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.sourceButton} onPress={downloadTemplate} accessibilityRole="button" accessibilityLabel="Download the current list as a CSV template">
              <Download size={16} color={theme.colors.accents.teal.fg} strokeWidth={2} />
              <Text style={styles.sourceButtonText}>CSV</Text>
            </TouchableOpacity>
            {source.kind === 'custom' ? (
              <TouchableOpacity style={styles.sourceButton} onPress={() => setConfirmReset(true)} accessibilityRole="button" accessibilityLabel="Go back to the sample list">
                <RotateCcw size={16} color={theme.colors.accents.teal.fg} strokeWidth={2} />
                <Text style={styles.sourceButtonText}>Reset</Text>
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <Text style={styles.resultCount} accessibilityRole="header">
          {filtered.length} {filtered.length === 1 ? 'drug' : 'drugs'}
          {category !== 'All' ? ` in ${category}` : ''}
        </Text>

        {filtered.length === 0 ? (
          <EmptyState
            title="No drugs found"
            subtitle="Try another generic name, brand, strength, or category."
            icon={PillIcon}
            tone="teal"
            textLink="Clear filters"
            onTextLink={() => {
              setSearch('');
              setCategory('All');
            }}
          />
        ) : (
          <Card style={styles.listCard}>
            {filtered.map((drug, index) => (
              <View key={drug.id}>
                {index > 0 ? <View style={styles.divider} /> : null}
                <TouchableOpacity
                  style={styles.row}
                  onPress={() => setSelectedDrug(drug)}
                  accessibilityRole="button"
                  accessibilityLabel={`${drug.genericName}, ${drug.brandName || 'generic'}`}
                  activeOpacity={0.6}
                >
                  <View style={styles.info}>
                    <Text style={styles.genericName} numberOfLines={1}>
                      {drug.genericName}
                    </Text>
                    <Text style={styles.secondaryText} numberOfLines={2}>
                      {[drug.brandName, drug.strengths.join(' · ')].filter(Boolean).join(' · ')}
                    </Text>
                  </View>
                  <View style={styles.categoryTag}>
                    <Text style={styles.categoryLabel} numberOfLines={1}>
                      {drug.category}
                    </Text>
                  </View>
                  <ChevronRight size={16} color={theme.colors.gray} strokeWidth={theme.icon.strokeWidth} />
                </TouchableOpacity>
              </View>
            ))}
          </Card>
        )}
      </ScrollView>

      <Modal
        visible={Boolean(selectedDrug)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedDrug(null)}
        accessibilityViewIsModal
      >
        <View style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.backdrop}
            onPress={() => setSelectedDrug(null)}
            accessibilityLabel="Close drug details"
          />
          <View style={styles.modal}>
            <View style={styles.modalHeader}>
              <View style={styles.modalTitleWrap}>
                <Text style={styles.modalTitle} numberOfLines={2}>
                  {selectedDrug?.genericName}
                </Text>
                {selectedDrug?.brandName || selectedDrug?.category ? (
                  <Text style={styles.modalSubtitle} numberOfLines={1}>
                    {[selectedDrug?.brandName, selectedDrug?.category].filter(Boolean).join(' · ')}
                  </Text>
                ) : null}
              </View>
              <TouchableOpacity
                style={styles.closeButton}
                onPress={() => setSelectedDrug(null)}
                accessibilityRole="button"
                accessibilityLabel="Close drug details"
                activeOpacity={0.9}
              >
                <X size={theme.icon.size} color={theme.colors.muted} strokeWidth={theme.icon.strokeWidth} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={styles.modalContent} showsVerticalScrollIndicator={false}>
              <Text style={[styles.detailLabel, styles.firstDetailLabel]}>Common dosages</Text>
              <Text style={styles.detailValue}>
                {(selectedDrug?.commonDosages || []).join('\n') || 'No dosages listed.'}
              </Text>
              <Text style={styles.detailLabel}>Available strengths</Text>
              <Text style={styles.detailValue}>{(selectedDrug?.strengths || []).join(', ')}</Text>
              <Text style={styles.detailLabel}>Dosage forms</Text>
              <Text style={styles.detailValue}>{(selectedDrug?.dosageForms || []).join(', ')}</Text>

              <View style={[styles.warningBlock, styles.warningAccent]}>
                <View style={styles.warningHeader}>
                  <AlertTriangle size={16} color={theme.colors.amber} strokeWidth={theme.icon.strokeWidth} />
                  <Text style={[styles.warningTitle, styles.amberTitle]}>Possible interactions</Text>
                </View>
                {(selectedDrug?.interactions || []).map((warning) => (
                  <Text key={warning} style={styles.warningItem}>
                    • {warning}
                  </Text>
                ))}
              </View>

              <View style={[styles.warningBlock, styles.dangerAccent]}>
                <View style={styles.warningHeader}>
                  <ShieldAlert size={16} color={theme.colors.red} strokeWidth={theme.icon.strokeWidth} />
                  <Text style={[styles.warningTitle, styles.dangerTitle]}>Allergy alerts</Text>
                </View>
                {(selectedDrug?.allergies || []).map((warning) => (
                  <Text key={warning} style={styles.warningItem}>
                    • {warning}
                  </Text>
                ))}
              </View>

              <Text style={styles.modalDisclaimer}>
                Reference information only. Verify against current formularies and the patient record.
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
      <ConfirmDialog
        visible={Boolean(pendingImport)}
        title="Use this formulary?"
        message={
          pendingImport
            ? `"${pendingImport.name}" has ${pendingImport.drugs.length} drugs${pendingImport.reviewedBy ? `, reviewed by ${pendingImport.reviewedBy}` : ''}. Safety checks will use it instead of the current list.`
            : ''
        }
        confirmLabel="Use it"
        onConfirm={() => void applyImport()}
        onCancel={() => setPendingImport(null)}
      />
      <ConfirmDialog
        visible={confirmReset}
        title="Go back to the sample list?"
        message="The imported formulary is removed from this device. You can import it again at any time."
        confirmLabel="Reset"
        tone="danger"
        onConfirm={() => void applyReset()}
        onCancel={() => setConfirmReset(false)}
      />
      <Toast visible={Boolean(toast)} message={toast?.message || ''} onDismiss={() => setToast(null)} />
    </SafeAreaView>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    sourceCard: {
      backgroundColor: colors.accents.teal.bg,
      borderRadius: radius.card,
      padding: spacing.md,
      gap: spacing.sm,
    },
    sourceTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
    sourceIcon: {
      width: 36,
      height: 36,
      borderRadius: 12,
      backgroundColor: colors.elevated,
      alignItems: 'center',
      justifyContent: 'center',
    },
    sourceCopy: { flex: 1, minWidth: 0 },
    sourceName: { fontSize: typography.size.body, fontWeight: typography.weight.semibold, color: colors.text },
    sourceMeta: { fontSize: typography.size.caption, color: colors.textSecondary },
    sourceActions: { flexDirection: 'row', gap: spacing.xs },
    sourceButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      minHeight: 36,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.full,
      backgroundColor: colors.elevated,
    },
    sourceButtonText: { fontSize: typography.size.small, fontWeight: typography.weight.semibold, color: colors.accents.teal.fg },
    container: { flex: 1, backgroundColor: colors.background },
    scrollContent: {
      paddingHorizontal: layout.pagePadding,
      paddingTop: spacing.xs,
      paddingBottom: layout.scrollBottomPadding,
      gap: spacing.sm,
    },
    searchRow: {
      minHeight: layout.inputHeight,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.full,
      backgroundColor: colors.surface,
    },
    searchRowFocused: {
      borderColor: colors.primary,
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
    categoryContainer: {
      marginHorizontal: -layout.pagePadding,
      flexGrow: 0,
    },
    categoryScroll: {
      paddingHorizontal: layout.pagePadding,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    categoryButton: {
      minHeight: 36,
      justifyContent: 'center',
      paddingHorizontal: 14,
      borderRadius: radius.full,
      borderWidth: layout.hairline,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
    },
    categoryButtonSelected: {
      borderColor: colors.text,
      backgroundColor: colors.text,
    },
    categoryText: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.medium,
      color: colors.text,
    },
    categoryTextSelected: {
      color: colors.background,
      fontWeight: typography.weight.semibold,
    },
    resultCount: {
      marginTop: spacing.xs,
      fontSize: typography.size.small,
      fontWeight: typography.weight.medium,
      color: colors.muted,
      ...typography.numeric,
    },
    listCard: { paddingHorizontal: 0, paddingVertical: 0, overflow: 'hidden' },
    divider: {
      height: layout.hairline,
      backgroundColor: colors.divider,
      marginLeft: spacing.md,
    },
    row: {
      minHeight: layout.listRowHeight,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      paddingLeft: spacing.md,
      paddingRight: spacing.sm,
      paddingVertical: spacing.sm,
    },
    info: { flex: 1, minWidth: 0, gap: 2 },
    genericName: {
      fontSize: 15,
      lineHeight: 20,
      fontWeight: typography.weight.semibold,
      color: colors.text,
    },
    secondaryText: {
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      color: colors.muted,
      ...typography.numeric,
    },
    categoryTag: {
      flexShrink: 1,
      maxWidth: 120,
      paddingHorizontal: spacing.xs,
      paddingVertical: 3,
      borderRadius: radius.sm,
      backgroundColor: colors.surfaceMuted,
    },
    categoryLabel: {
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      fontWeight: typography.weight.medium,
      color: colors.textSecondary,
    },
    modalOverlay: {
      ...FILL,
      backgroundColor: colors.overlay,
      alignItems: 'center',
      justifyContent: 'center',
      padding: spacing.md,
    },
    backdrop: { ...FILL },
    modal: {
      width: '100%',
      maxWidth: 420,
      maxHeight: '86%',
      backgroundColor: colors.elevated,
      borderRadius: radius.sheet,
      ...Shadow.nav,
    },
    modalHeader: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'flex-start',
      paddingLeft: spacing.lg,
      paddingRight: spacing.xs,
      paddingTop: spacing.md,
      paddingBottom: spacing.xs,
    },
    modalTitleWrap: { flex: 1, gap: 2, paddingTop: spacing.xs },
    modalTitle: {
      fontSize: 22,
      lineHeight: 28,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.snug,
      color: colors.text,
    },
    modalSubtitle: {
      fontSize: typography.size.small,
      color: colors.muted,
    },
    closeButton: {
      width: layout.touchTarget,
      height: layout.touchTarget,
      alignItems: 'center',
      justifyContent: 'center',
      borderRadius: radius.full,
    },
    modalContent: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.lg,
    },
    detailLabel: {
      fontSize: typography.size.caption,
      fontWeight: typography.weight.semibold,
      color: colors.muted,
      marginTop: spacing.md,
      marginBottom: spacing.xxs,
    },
    firstDetailLabel: { marginTop: spacing.xs },
    detailValue: {
      fontSize: typography.size.body,
      color: colors.text,
      lineHeight: typography.lineHeight.body,
    },
    warningBlock: {
      marginTop: spacing.md,
      padding: spacing.sm,
      borderRadius: radius.control,
    },
    warningAccent: { backgroundColor: colors.amberBg },
    dangerAccent: { backgroundColor: colors.redBg },
    warningHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      marginBottom: spacing.xxs,
    },
    warningTitle: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.semibold,
      color: colors.text,
    },
    amberTitle: { color: colors.amber },
    dangerTitle: { color: colors.red },
    warningItem: {
      fontSize: typography.size.small,
      color: colors.text,
      lineHeight: typography.lineHeight.small,
      marginTop: spacing.xxs,
    },
    modalDisclaimer: {
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      color: colors.muted,
      marginTop: spacing.md,
    },
  });
