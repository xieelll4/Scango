import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, DatabaseBackup, Download, FlaskConical, Moon, ShieldCheck, Sun, SunMoon, Trash2, Upload, UserPen, X } from 'lucide-react-native';
import { useAppTheme } from '../theme/colors';
import AppHeader from '../components/AppHeader';
import { getInitials } from '../components/Avatar';
import PressableScale from '../components/PressableScale';
import FadeIn from '../components/FadeIn';
import CollapsibleRow from '../components/CollapsibleRow';
import { animateNextLayout } from '../utils/motion';
import { groupPatients } from '../utils/patients';
import Card from '../components/Card';
import Button from '../components/Button';
import ConfirmDialog from '../components/ConfirmDialog';
import Toast from '../components/Toast';
import Disclaimer from '../components/Disclaimer';
import { Skeleton } from '../components/Skeleton';
import { useProfile } from '../hooks/useProfile';
import { sessionService } from '../services/sessionService';
import { storageService } from '../services/storageService';
import { notificationService } from '../services/notificationService';
import { isEncryptionAvailable } from '../services/secureStorage';
import { pickBackupFile, saveBackupFile } from '../utils/backupFiles';
import { isMockRecord } from '../data/mockRecords';
import AccountsPanel from '../components/AccountsPanel';
import { LANGUAGES, useLanguage, useT } from '../i18n';

const APPEARANCE_OPTIONS = [
  { value: 'system', label: 'System', Icon: SunMoon },
  { value: 'light', label: 'Light', Icon: Sun },
  { value: 'dark', label: 'Dark', Icon: Moon },
];

// Mini previews of each theme: page colour and two "card" bars.
const PREVIEWS = {
  light: { page: '#FFFFFF', card: '#F1F2F4', accent: '#3DDC7E' },
  dark: { page: '#0B0D10', card: '#23262E', accent: '#34CF74' },
};

const LANGUAGE_CODES = { en: 'EN', fil: 'FIL' };

function ThemePreview({ mode, styles }) {
  const half = (scheme, side) => (
    <View style={[styles.previewHalf, { backgroundColor: PREVIEWS[scheme].page }, side]}>
      <View style={[styles.previewBar, { backgroundColor: PREVIEWS[scheme].accent, width: '46%' }]} />
      <View style={[styles.previewBar, { backgroundColor: PREVIEWS[scheme].card }]} />
      <View style={[styles.previewBar, { backgroundColor: PREVIEWS[scheme].card, width: '70%' }]} />
    </View>
  );
  if (mode === 'system') {
    return (
      <View style={styles.preview}>
        {half('light', styles.previewLeft)}
        {half('dark', styles.previewRight)}
      </View>
    );
  }
  return <View style={styles.preview}>{half(mode, styles.previewFull)}</View>;
}

export default function ProfileScreen({ navigation }) {
  const theme = useAppTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { profile, loading, error, refresh, saveProfile } = useProfile();
  const t = useT();
  const { language, setLanguage } = useLanguage();
  const [draftName, setDraftName] = useState(null);
  const [draftLicense, setDraftLicense] = useState(null);
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [appearanceError, setAppearanceError] = useState('');
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [clearingHistory, setClearingHistory] = useState(false);
  const [clearHistoryError, setClearHistoryError] = useState('');
  const [toast, setToast] = useState(null);
  const [mockCount, setMockCount] = useState(0);
  const [stats, setStats] = useState(null);
  const [editing, setEditing] = useState(false);
  const [mockBusy, setMockBusy] = useState(false);
  const [backupBusy, setBackupBusy] = useState('');
  // Shown under Privacy & data.
  const [encrypted, setEncrypted] = useState(null);

  useEffect(() => {
    let active = true;
    isEncryptionAvailable().then((value) => active && setEncrypted(value));
    return () => {
      active = false;
    };
  }, []);
  const [pendingRestore, setPendingRestore] = useState(null);
  const [backupError, setBackupError] = useState('');

  useEffect(() => {
    storageService
      .getHistory()
      .then((history) => {
        setMockCount(history.filter(isMockRecord).length);
        setStats({
          scans: history.length,
          reviewed: history.filter((item) => item.status === 'Reviewed').length,
          patients: groupPatients(history).length,
        });
      })
      .catch(() => {});
  }, []);

  const toggleMockData = async () => {
    setMockBusy(true);
    try {
      if (mockCount) {
        const removed = await storageService.removeMockRecords();
        setMockCount(0);
        setToast({ id: Date.now(), message: `Removed ${removed} mock records` });
      } else {
        const added = await storageService.addMockRecords();
        setMockCount(added);
        setToast({ id: Date.now(), message: `Added ${added} mock records` });
      }
    } catch {
      setToast({ id: Date.now(), message: 'Mock data could not be changed. Please try again.' });
    } finally {
      setMockBusy(false);
    }
  };

  const handleBackup = async () => {
    setBackupError('');
    setBackupBusy('backup');
    try {
      const backup = await storageService.buildBackup();
      await saveBackupFile(backup);
      setToast({ id: Date.now(), message: `Backup saved · ${backup.records.length} records` });
    } catch {
      setBackupError('The backup could not be created. Please try again.');
    } finally {
      setBackupBusy('');
    }
  };

  const handlePickRestore = async () => {
    setBackupError('');
    setBackupBusy('restore');
    try {
      const backup = await pickBackupFile();
      if (!backup) return;
      if (backup.format !== 'prescription-reader-backup' || !Array.isArray(backup.records)) {
        throw new Error('This file is not a Prescription Reader backup.');
      }
      setPendingRestore(backup);
    } catch (error) {
      setBackupError(error?.message || 'The backup could not be read.');
    } finally {
      setBackupBusy('');
    }
  };

  const handleRestore = async () => {
    const backup = pendingRestore;
    setPendingRestore(null);
    setBackupBusy('restore');
    try {
      const result = await storageService.restoreBackup(backup);
      setToast({
        id: Date.now(),
        message: result.added
          ? `Restored ${result.added} ${result.added === 1 ? 'record' : 'records'}${result.skipped ? ` · ${result.skipped} already here` : ''}`
          : 'Nothing new to restore: these records are already on this device.',
      });
    } catch (error) {
      setBackupError(error?.message || 'The backup could not be restored.');
    } finally {
      setBackupBusy('');
    }
  };

  const name = draftName ?? profile.name;
  const license = draftLicense ?? (profile.licenseNo || '');
  const dirty = name.trim() !== profile.name || license.trim() !== (profile.licenseNo || '');

  const handleRefresh = async () => {
    const loaded = await refresh();
    if (loaded) {
      setDraftName(null);
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      setValidationError('Display name is required.');
      return;
    }
    setValidationError('');
    setSaving(true);
    try {
      await saveProfile({ name, role: profile.role, licenseNo: license });
      setDraftName(null);
      setDraftLicense(null);
      animateNextLayout();
      setEditing(false);
      setToast({ id: Date.now(), message: 'Profile saved.' });
    } catch {
      setValidationError('Could not save the profile. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const handleAppearanceChange = async (mode) => {
    setAppearanceError('');
    try {
      await theme.setThemeMode(mode);
    } catch {
      setAppearanceError('Could not save your appearance preference. Please try again.');
    }
  };

  const handleClearHistory = async () => {
    setConfirmClearHistory(false);
    setClearHistoryError('');
    setClearingHistory(true);
    try {
      await storageService.clearHistory();
      notificationService.clearScanNotifications();
      setMockCount(0);
      setToast({ id: Date.now(), message: 'Scan records deleted from this app.' });
    } catch {
      setClearHistoryError('Could not delete scan records. Please try again.');
    } finally {
      setClearingHistory(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <AppHeader
          embedded
          title="Settings"
          showBack
          onBack={() => navigation.goBack()}
        />
        {error ? (
          <View style={styles.errorBanner} accessible accessibilityRole="alert">
            <Text style={styles.errorText}>Could not load your profile.</Text>
            <Button label="Retry" variant="text" onPress={() => void handleRefresh()} />
          </View>
        ) : null}

        <View style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.heroAvatar}>
              {loading ? (
                <Skeleton width={30} height={20} color="rgba(4,35,15,0.12)" />
              ) : (
                <Text style={styles.heroInitials}>{getInitials(profile.name)}</Text>
              )}
            </View>
            <View style={styles.heroTag}>
              <View style={styles.heroTagDot} />
              <Text style={styles.heroTagText}>Local workspace</Text>
            </View>
          </View>
          <View style={styles.heroCopy}>
            {loading ? (
              <>
                <Skeleton width={160} height={26} color="rgba(4,35,15,0.12)" />
                <Skeleton width={120} height={12} color="rgba(4,35,15,0.12)" />
              </>
            ) : (
              <>
                <Text style={styles.profileName} accessibilityRole="header" numberOfLines={1}>
                  {profile.name}
                </Text>
                <Text style={styles.workspaceText}>
                  {profile.licenseNo ? `Pharmacist · Lic. ${profile.licenseNo}` : 'Pharmacist · No licence no. yet'}
                </Text>
              </>
            )}
          </View>
          <View style={styles.stats}>
            {[
              { key: 'scans', label: 'Scans' },
              { key: 'reviewed', label: 'Reviewed' },
              { key: 'patients', label: 'Patients' },
            ].map((stat) => (
              <View
                key={stat.key}
                style={styles.stat}
                accessible
                accessibilityLabel={stats ? `${stat.label}: ${stats[stat.key]}` : `${stat.label}: loading`}
              >
                {stats ? (
                  <Text style={styles.statValue}>{stats[stat.key]}</Text>
                ) : (
                  <Skeleton width={28} height={26} radius={8} color="rgba(4,35,15,0.12)" style={styles.statSkeleton} />
                )}
                <Text style={styles.statLabel}>{stat.label}</Text>
              </View>
            ))}
          </View>
          <PressableScale
            style={styles.heroCta}
            onPress={() => {
              animateNextLayout();
              setEditing((value) => !value);
            }}
            accessibilityRole="button"
            accessibilityState={{ expanded: editing }}
            accessibilityLabel="Edit profile"
          >
            {editing ? <X size={18} color="#FFFFFF" strokeWidth={2.2} /> : <UserPen size={18} color="#FFFFFF" strokeWidth={2.2} />}
            <Text style={styles.heroCtaText}>{editing ? 'Close' : 'Edit profile'}</Text>
          </PressableScale>
        </View>

        {editing ? (
          <FadeIn>
            <Card style={styles.editCard}>
              <View style={styles.fieldGroup}>
                <Text style={styles.fieldLabel}>Display name</Text>
                <View style={styles.inputRow}>
                  <TextInput
                    style={[styles.input, validationError ? styles.inputError : null]}
                    value={name}
                    onChangeText={(value) => {
                      setDraftName(value);
                      setValidationError('');
                    }}
                    onSubmitEditing={() => {
                      if (dirty) void handleSave();
                    }}
                    returnKeyType="done"
                    placeholder="Display name"
                    placeholderTextColor={theme.colors.gray}
                    autoCapitalize="words"
                    autoCorrect={false}
                    accessible
                    accessibilityLabel="Display name"
                  />
                  <Button
                    label="Save"
                    onPress={() => void handleSave()}
                    disabled={!dirty || saving}
                    loading={saving}
                    style={styles.saveButton}
                    accessibilityLabel="Save display name and licence number"
                  />
                </View>
                <Text style={[styles.fieldLabel, styles.licenseLabel]}>PRC licence no.</Text>
                <TextInput
                  style={styles.licenseInput}
                  value={license}
                  onChangeText={setDraftLicense}
                  returnKeyType="done"
                  onSubmitEditing={() => {
                    if (dirty) void handleSave();
                  }}
                  placeholder="e.g. 0123456"
                  placeholderTextColor={theme.colors.gray}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  accessibilityLabel="Licence number"
                />
                {validationError ? (
                  <Text style={styles.validationError} accessibilityRole="alert">
                    {validationError}
                  </Text>
                ) : (
                  <Text style={styles.helperText}>Shown on sign-offs and PDF summaries.</Text>
                )}
              </View>
            </Card>
          </FadeIn>
        ) : null}

        <View style={styles.section}>
          <Text style={styles.sectionLabel} accessibilityRole="header">
            Appearance
          </Text>
          <View style={styles.optionRow}>
            {APPEARANCE_OPTIONS.map((option) => {
              const selected = theme.themeMode === option.value;
              return (
                <Pressable
                  key={option.value}
                  style={({ pressed }) => [styles.option, selected && styles.optionSelected, pressed && styles.optionPressed]}
                  onPress={() => {
                    if (!selected) void handleAppearanceChange(option.value);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${option.label} theme`}
                >
                  <ThemePreview mode={option.value} styles={styles} />
                  <View style={styles.optionFoot}>
                    <option.Icon size={14} color={selected ? theme.colors.text : theme.colors.muted} strokeWidth={2.2} />
                    <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>{option.label}</Text>
                  </View>
                  {selected ? (
                    <View style={styles.optionCheck}>
                      <Check size={12} color={theme.colors.tiles.green.fg} strokeWidth={3} />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          <Text style={[styles.subLabel]}>{t('profile.language')}</Text>
          <View style={styles.optionRow}>
            {LANGUAGES.map((item) => {
              const selected = language === item.code;
              return (
                <Pressable
                  key={item.code}
                  style={({ pressed }) => [styles.option, styles.langOption, selected && styles.optionSelected, pressed && styles.optionPressed]}
                  onPress={() => {
                    if (!selected) void setLanguage(item.code);
                  }}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={item.label}
                >
                  <View style={[styles.langCode, selected && styles.langCodeSelected]}>
                    <Text style={[styles.langCodeText, selected && styles.langCodeTextSelected]}>
                      {LANGUAGE_CODES[item.code] || item.code.toUpperCase()}
                    </Text>
                  </View>
                  <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>{item.label}</Text>
                  {selected ? (
                    <View style={styles.optionCheck}>
                      <Check size={12} color={theme.colors.tiles.green.fg} strokeWidth={3} />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
          {appearanceError ? (
            <Text style={styles.validationError} accessibilityRole="alert">
              {appearanceError}
            </Text>
          ) : null}
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel} accessibilityRole="header">
            {t('profile.pharmacists')}
          </Text>
          <AccountsPanel onMessage={(message) => setToast({ id: Date.now(), message })} />
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel} accessibilityRole="header">
            Data
          </Text>
          <View style={styles.dataCards}>
            <Card style={styles.listCard}>
              <CollapsibleRow
                icon={DatabaseBackup}
                iconTone="teal"
                title="Backup & restore"
                subtitle="Save records to a file, or bring them back"
              >
                <Text style={styles.bodyText}>
                  The backup is a .json file with your records and patient allergies. Photos are included. It is not encrypted, so keep it somewhere safe.
                </Text>
                <View style={styles.backupButtons}>
                  <Button
                    label="Back up"
                    icon={Download}
                    variant="secondary"
                    onPress={() => void handleBackup()}
                    loading={backupBusy === 'backup'}
                    disabled={Boolean(backupBusy)}
                    style={styles.flex}
                  />
                  <Button
                    label="Restore"
                    icon={Upload}
                    variant="secondary"
                    onPress={() => void handlePickRestore()}
                    loading={backupBusy === 'restore'}
                    disabled={Boolean(backupBusy) || !sessionService.can('confirm')}
                    style={styles.flex}
                  />
                </View>
                <Text style={styles.helperText}>Restoring only adds records missing from this device. Nothing is overwritten.</Text>
                {backupError ? (
                  <Text style={styles.validationError} accessibilityRole="alert">
                    {backupError}
                  </Text>
                ) : null}
              </CollapsibleRow>

            </Card>
            <Card style={styles.listCard}>

              <CollapsibleRow
                icon={FlaskConical}
                iconTone="violet"
                title="Mock data"
                subtitle={mockCount ? `${mockCount} example records added` : 'Preview the app with example records'}
              >
                <Text style={styles.bodyText}>
                  Adds {mockCount || 16} example prescriptions with invented patients, so Home, Flow, History, Patients and Insights
                  have cards to show. Removing them leaves your real scans untouched.
                </Text>
                <Button
                  label={mockCount ? 'Remove mock data' : 'Add mock data'}
                  icon={mockCount ? Trash2 : FlaskConical}
                  variant="secondary"
                  onPress={() => void toggleMockData()}
                  loading={mockBusy}
                  disabled={mockBusy}
                />
              </CollapsibleRow>

            </Card>
            <Card style={styles.listCard}>

              <CollapsibleRow
                icon={ShieldCheck}
                iconTone="green"
                title="Privacy & data"
                subtitle="How your scans are stored"
              >
                <View style={styles.fact}>
                  <Text style={styles.factTitle}>
                    {encrypted ? 'Stored on this device, encrypted' : 'Stored on this device'}
                  </Text>
                  <Text style={styles.bodyText}>
                    {encrypted
                      ? 'Records and patient details are encrypted in app storage and are not synced to any server. Device backups may keep an encrypted copy.'
                      : 'Records use browser storage and are not encrypted or synced to any server. Browser backups may retain them.'}
                  </Text>
                </View>
                <View style={styles.fact}>
                  <Text style={styles.factTitle}>Text reading</Text>
                  <Text style={styles.bodyText}>
                    With AI reading off, photos are read on this phone and never leave it; the free text reader is downloaded once from jsDelivr without any prescription data. When AI reading is switched on, an image is sent only after you approve it on the results screen. On web, Google Fonts may be requested; prescription records are not included in that request.
                  </Text>
                </View>
              </CollapsibleRow>

            </Card>
            <Card style={styles.listCard}>

              <CollapsibleRow
                icon={Trash2}
                tone="danger"
                title="Delete data"
                subtitle="Remove all scan records from this app"
              >
                <Text style={styles.bodyText}>
                  Deleting removes records, their saved photos and patient details from this app. Photos in your camera roll and device or browser backups are not deleted.
                </Text>
                <Button
                  label="Delete all scan records"
                  variant="dangerSubtle"
                  icon={Trash2}
                  onPress={() => setConfirmClearHistory(true)}
                  disabled={!sessionService.can('delete') || clearingHistory}
                  loading={clearingHistory}
                />
                {!sessionService.can('delete') ? (
                  <Text style={styles.helperText}>Scan record deletion is unavailable in this workspace.</Text>
                ) : null}
                {clearHistoryError ? (
                  <Text style={styles.validationError} accessibilityRole="alert">
                    {clearHistoryError}
                  </Text>
                ) : null}
              </CollapsibleRow>
            </Card>
          </View>
        </View>

        <Disclaimer compact />

      </ScrollView>

      <ConfirmDialog
        visible={confirmClearHistory}
        title="Delete all scan records?"
        message="This permanently removes scan records and extracted details from this app. Temporary image files may remain in app cache; original photos and device/browser backups are not deleted. This cannot be undone."
        confirmLabel="Delete all"
        tone="danger"
        onConfirm={() => void handleClearHistory()}
        onCancel={() => setConfirmClearHistory(false)}
      />
      <ConfirmDialog
        visible={Boolean(pendingRestore)}
        title="Restore this backup?"
        message={
          pendingRestore
            ? `The file has ${pendingRestore.records.length} ${pendingRestore.records.length === 1 ? 'record' : 'records'}${pendingRestore.exportedAt ? ` from ${new Date(pendingRestore.exportedAt).toLocaleDateString()}` : ''}. Records already on this device are kept as they are.`
            : ''
        }
        confirmLabel="Restore"
        onConfirm={() => void handleRestore()}
        onCancel={() => setPendingRestore(null)}
      />
      <Toast
        visible={Boolean(toast)}
        message={toast?.message || ''}
        onDismiss={() => setToast(null)}
      />
    </SafeAreaView>
  );
}

const createStyles = ({ colors, spacing, radius, typography, layout }) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    scrollContent: {
      width: '100%',
      maxWidth: 540,
      alignSelf: 'center',
      paddingHorizontal: layout.pagePadding,
      paddingTop: spacing.xxs,
      paddingBottom: layout.scrollBottomPadding,
      gap: spacing.md + spacing.xxs,
    },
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
    hero: { borderRadius: radius.card + 4, padding: spacing.lg, gap: spacing.md, backgroundColor: colors.tiles.green.bg },
    heroTop: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
    heroAvatar: {
      width: 64,
      height: 64,
      borderRadius: 32,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(255,255,255,0.55)',
    },
    heroInitials: { fontSize: 22, fontWeight: typography.weight.bold, letterSpacing: 0.4, color: colors.tiles.green.fg },
    heroTag: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingHorizontal: spacing.sm,
      paddingVertical: 5,
      borderRadius: radius.full,
      backgroundColor: 'rgba(4,35,15,0.12)',
    },
    heroTagDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.tiles.green.fg },
    heroTagText: { fontSize: typography.size.caption, fontWeight: typography.weight.bold, color: colors.tiles.green.fg },
    heroCopy: { gap: spacing.xxs },
    profileName: {
      fontSize: 28,
      lineHeight: 34,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.tight,
      color: colors.tiles.green.fg,
    },
    workspaceText: {
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      color: colors.tiles.green.muted,
    },
    stats: { flexDirection: 'row', gap: spacing.xs },
    stat: {
      flex: 1,
      minWidth: 0,
      gap: 2,
      paddingVertical: spacing.sm,
      paddingHorizontal: spacing.sm,
      borderRadius: radius.control + 2,
      backgroundColor: 'rgba(255,255,255,0.45)',
    },
    statValue: {
      fontSize: 24,
      lineHeight: 30,
      fontWeight: typography.weight.bold,
      color: colors.tiles.green.fg,
      ...typography.numeric,
    },
    statSkeleton: { marginVertical: 2 },
    statLabel: { fontSize: typography.size.caption, fontWeight: typography.weight.semibold, color: colors.tiles.green.muted },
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
    editCard: { padding: spacing.md },
    subLabel: {
      marginTop: spacing.xs,
      fontSize: typography.size.small,
      fontWeight: typography.weight.semibold,
      color: colors.textSecondary,
    },
    optionRow: { flexDirection: 'row', gap: spacing.xs },
    option: {
      flex: 1,
      minWidth: 0,
      padding: spacing.xs,
      paddingBottom: spacing.sm,
      gap: spacing.xs,
      borderRadius: radius.card,
      borderWidth: 2,
      borderColor: 'transparent',
      backgroundColor: colors.surface,
    },
    optionSelected: { borderColor: colors.tiles.green.bg },
    optionPressed: { transform: [{ scale: 0.97 }] },
    optionFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5 },
    optionLabel: { fontSize: typography.size.small, fontWeight: typography.weight.semibold, color: colors.muted, textAlign: 'center' },
    optionLabelSelected: { color: colors.text, fontWeight: typography.weight.bold },
    optionCheck: {
      position: 'absolute',
      top: 6,
      right: 6,
      width: 20,
      height: 20,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.tiles.green.bg,
    },
    preview: {
      height: 64,
      flexDirection: 'row',
      borderRadius: radius.control,
      overflow: 'hidden',
      borderWidth: layout.hairline,
      borderColor: colors.border,
    },
    previewHalf: { flex: 1, padding: 8, gap: 5 },
    previewFull: {},
    previewLeft: {},
    previewRight: {},
    previewBar: { height: 7, borderRadius: 4, width: '100%' },
    langOption: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm },
    langCode: {
      minWidth: 40,
      height: 40,
      paddingHorizontal: 6,
      borderRadius: 20,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.background,
    },
    langCodeSelected: { backgroundColor: colors.tiles.green.bg },
    langCodeText: { fontSize: typography.size.caption, fontWeight: '800', color: colors.muted, letterSpacing: 0.5 },
    langCodeTextSelected: { color: colors.tiles.green.fg },
    dataCards: { gap: spacing.sm },
    section: { gap: spacing.xs },
    // Same look as components/SectionHeader.
    sectionLabel: {
      fontSize: 18,
      lineHeight: 24,
      fontWeight: typography.weight.bold,
      letterSpacing: typography.tracking.snug,
      color: colors.text,
    },
    card: {
      gap: spacing.sm,
      padding: spacing.sm,
    },
    listCard: { gap: 0, padding: 0, overflow: 'hidden' },
    flex: { flex: 1 },
    backupButtons: { flexDirection: 'row', gap: spacing.xs },
    fieldGroup: { gap: spacing.xs },
    fieldLabel: {
      fontSize: typography.size.small,
      fontWeight: typography.weight.semibold,
      color: colors.text,
    },
    inputRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
    input: {
      flex: 1,
      minWidth: 0,
      height: layout.inputHeight,
      borderWidth: layout.hairline,
      borderColor: colors.borderStrong,
      borderRadius: radius.control,
      backgroundColor: colors.background,
      paddingHorizontal: spacing.sm,
      color: colors.text,
      fontSize: typography.size.body,
    },
    inputError: { borderColor: colors.red },
    licenseInput: {
      alignSelf: 'stretch',
      height: layout.inputHeight,
      minHeight: layout.inputHeight,
      borderWidth: layout.hairline,
      borderColor: colors.borderStrong,
      borderRadius: radius.control,
      backgroundColor: colors.background,
      paddingHorizontal: spacing.sm,
      color: colors.text,
      fontSize: typography.size.body,
    },
    licenseLabel: { marginTop: spacing.xs },
    saveButton: { minWidth: 84 },
    helperText: {
      fontSize: typography.size.caption,
      lineHeight: typography.lineHeight.caption,
      color: colors.muted,
    },
    validationError: { fontSize: typography.size.small, color: colors.red },
    fact: { gap: 2 },
    factTitle: {
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      fontWeight: typography.weight.semibold,
      color: colors.text,
    },
    bodyText: {
      fontSize: typography.size.small,
      lineHeight: typography.lineHeight.small,
      color: colors.muted,
    },
  });
